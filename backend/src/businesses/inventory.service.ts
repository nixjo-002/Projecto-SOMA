import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient, Pool } from 'pg';
import { DatabaseService } from '../database.service';
import { lockBusiness } from './lock-business';
import {
  type Lot,
  type Snapshot,
  type Run,
  withdraw,
  planRun,
  closeRun,
  share,
} from './production';
import type {
  PurchaseDto,
  DiscardDto,
  ProductionDto,
  StartDto,
  FinishDto,
} from './dto/inventory.dto';

type Reader = Pick<Pool, 'query'>;
async function readLots(c: Reader, id: string) {
  const { rows } = await c.query<Lot>(
    `SELECT id,offer,recipe,source,amount::float8,remaining::float8,cents::float8,
 to_char(created_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI') AS created
 FROM business_lots WHERE business_id=$1 AND remaining>0 ORDER BY created_at,id`,
    [id],
  );
  return rows;
}
export async function inventory(db: DatabaseService, id: string) {
  const pool = db.getPool();
  const {
    rows: [shop],
  } = await pool.query<{ stock_version: number }>(
    'SELECT stock_version FROM businesses WHERE id=$1',
    [id],
  );
  const lots = await readLots(pool, id);
  const { rows: events } = await pool.query(
    `SELECT version,kind,quote,detail,to_char(created_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI') AS created FROM business_stock_events WHERE business_id=$1 ORDER BY version DESC LIMIT 50`,
    [id],
  );
  return {
    version: shop.stock_version,
    lots: lots.map((l) => ({
      ...l,
      value: l.cents - share(l.cents, l.amount - l.remaining, l.amount),
    })),
    events,
  };
}
@Injectable()
export class InventoryService {
  constructor(private db: DatabaseService) {}
  private async verify(c: PoolClient, id: string, version: number) {
    const match = await c.query(
      'SELECT 1 FROM businesses WHERE id=$1 AND stock_version=$2',
      [id, version],
    );
    if (!match.rowCount)
      throw new ConflictException(
        'El inventario cambió. Cierra esta pantalla y revisa los movimientos antes de repetir.',
      );
  }
  private async record(
    c: PoolClient,
    id: string,
    kind: string,
    detail: object,
    quote?: string,
  ) {
    const {
      rows: [row],
    } = await c.query<{ version: number }>(
      'UPDATE businesses SET stock_version=stock_version+1 WHERE id=$1 RETURNING stock_version AS version',
      [id],
    );
    await c.query(
      'INSERT INTO business_stock_events(business_id,version,kind,detail,quote) VALUES($1,$2,$3,$4,$5)',
      [id, row.version, kind, detail, quote ?? null],
    );
    return row;
  }
  purchase(owner: string, d: PurchaseDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      const {
        rows: [offer],
      } = await c.query<{
        size: number;
        name: string;
        supplier: string;
        unit: string;
      }>(
        'SELECT size,name,supplier,unit FROM business_offers WHERE business_id=$1 AND id=$2',
        [id, d.offer],
      );
      if (!offer) throw new NotFoundException('Oferta no disponible.');
      const amount = offer.size * d.packs * 100;
      const {
        rows: [lot],
      } = await c.query<{ id: string }>(
        'INSERT INTO business_lots(business_id,offer,amount,remaining,cents) VALUES($1,$2,$3,$3,$4) RETURNING id',
        [id, d.offer, amount, d.cents],
      );
      return this.record(c, id, 'purchase', {
        ...offer,
        packs: d.packs,
        amount,
        cents: d.cents,
        lot: lot.id,
      });
    });
  }
  discard(owner: string, d: DiscardDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      const lot = (await readLots(c, id)).find((l) => l.id === d.lot);
      if (!lot) throw new NotFoundException('Lote no disponible.');
      const {
        rows: [item],
      } = lot.offer
        ? await c.query<{ unit: string; name: string }>(
            'SELECT unit,name FROM business_offers WHERE business_id=$1 AND id=$2',
            [id, lot.offer],
          )
        : await c.query<{ unit: string; name: string }>(
            "SELECT 'porciones' AS unit,name FROM business_recipes WHERE business_id=$1 AND id=$2",
            [id, lot.recipe],
          );
      if (item.unit === 'u' && d.amount % 100)
        throw new BadRequestException('Usa unidades enteras.');
      const draw = withdraw(lot, d.amount);
      await c.query(
        'UPDATE business_lots SET remaining=$3 WHERE business_id=$1 AND id=$2',
        [id, lot.id, lot.remaining],
      );
      return this.record(c, id, 'discard', {
        ...item,
        ...draw,
        reason: d.reason.trim(),
        prepared: !!lot.recipe,
      });
    });
  }
  private async order(c: PoolClient, id: string, quote: string) {
    const {
      rows: [row],
    } = await c.query<{
      snapshot: Snapshot;
      status: string;
      production: Run | null;
    }>(
      `SELECT jsonb_set(q.snapshot,'{sale}',to_jsonb((q.snapshot->>'sale')::bigint-o.discount)) AS snapshot,o.status,o.production FROM business_orders o JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote WHERE o.business_id=$1 AND o.quote=$2 FOR UPDATE OF o`,
      [id, quote],
    );
    if (!row) throw new NotFoundException('Pedido no disponible.');
    return row;
  }
  start(owner: string, d: ProductionDto | StartDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      const order = await this.order(c, id, d.quote);
      if (order.status !== 'confirmed' || order.production)
        throw new ConflictException('El pedido ya no se puede iniciar.');
      const lots = await readLots(c, id);
      const before = new Map(lots.map((l) => [l.id, l.remaining]));
      const run = planRun(
        order.snapshot,
        lots,
        d.reuse,
        'uses' in d ? d.uses : undefined,
      );
      if (!('uses' in d)) return run;
      for (const l of lots)
        if (before.get(l.id) !== l.remaining)
          await c.query(
            'UPDATE business_lots SET remaining=$3 WHERE business_id=$1 AND id=$2',
            [id, l.id, l.remaining],
          );
      await c.query(
        "UPDATE business_orders SET status='preparing',production=$3 WHERE business_id=$1 AND quote=$2",
        [id, d.quote, run],
      );
      await this.record(
        c,
        id,
        'start',
        {
          name: run.steps.at(-1)!.name,
          cents: run.steps.reduce(
            (sum, s) =>
              sum + s.reusedCost + s.supplies.reduce((v, i) => v + i.cents, 0),
            0,
          ),
        },
        d.quote,
      );
      return run;
    });
  }
  finish(owner: string, d: FinishDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      const { production, status } = await this.order(c, id, d.quote);
      if (status !== 'preparing' || !production)
        throw new ConflictException(
          'Este pedido no tiene una preparación abierta.',
        );
      const result = closeRun(production, d);
      if (!d.confirm) return result;
      for (const line of result.results)
        if (line.keep)
          await c.query(
            'INSERT INTO business_lots(business_id,source,recipe,amount,remaining,cents) VALUES($1,$2,$3,$4,$4,$5)',
            [id, d.quote, line.recipe, line.keep, line.held],
          );
      await c.query(
        "UPDATE business_orders SET status='ready',production=$3 WHERE business_id=$1 AND quote=$2",
        [id, d.quote, { ...production, result }],
      );
      await this.record(
        c,
        id,
        'finish',
        {
          name: production.steps.at(-1)!.name,
          cents: result.total,
          retained: result.retained,
        },
        d.quote,
      );
      return result;
    });
  }
}
