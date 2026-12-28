import { supplyVersions, pendingPackages } from './supply-versions';
import { businessContext } from './business-context';
import { planStockBatch } from './stock-batch';
import type { StoredRecipe } from './costing';
import { counterCart } from './counter-sale';
import { linkExpenseLocked } from './cash';
import { receiveInvoice } from './invoice';
import type { InvoiceDto } from './dto/invoice.dto';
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
  CounterSaleDto,
  CounterCartDto,
  StockBatchDto,
  RecountDto,
  OpeningDto,
  PurchaseDto,
  MinimumDto,
  SupplierDto,
  SupplyDto,
  SupplyActionDto,
  ContactDto,
  DiscardDto,
  ProductionDto,
  StartDto,
  FinishDto,
} from './dto/inventory.dto';

function checkDay(day?: string) {
  if (
    !day ||
    !/^20\d\d-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    throw new BadRequestException('Fecha inválida.');
}
type Reader = Pick<Pool, 'query'>;
async function readLots(c: Reader, id: string, usableOnly = false) {
  const { rows } = await c.query<Lot>(
    `SELECT id,offer,to_char(expiry,'YYYY-MM-DD') AS expiry,purchased_offer AS "purchasedOffer",recipe,source,amount::float8,remaining::float8,cents::float8,
 to_char(created_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI') AS created
 FROM business_lots WHERE business_id=$1 AND remaining>0
 AND (NOT $2::boolean OR expiry IS NULL OR expiry >= (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date)
 ORDER BY expiry NULLS LAST,created_at,id`,
    [id, usableOnly],
  );
  return rows;
}
// An updated price creates a new offer ID for the same package.
const openedPackage = `(lower(o.name),lower(o.supplier),o.unit,o.size) IN (
  SELECT lower(previous.name),lower(previous.supplier),previous.unit,previous.size
  FROM business_stock_events e JOIN business_offers previous
    ON previous.business_id=e.business_id AND previous.id=(e.detail->>'offer')::uuid
  WHERE e.business_id=$1 AND e.kind='opening'
)`;

export async function inventory(db: DatabaseService, id: string) {
  const pool = db.getPool();
  const {
    rows: [shop],
  } = await pool.query<{
    inventoryMode: 'off' | 'flexible' | 'strict';
    inventoryStrict: boolean;
    pausedAt: string | null;
    manualProducts: boolean;
    stock_version: number;
    today: string;
    openings: string[];
  }>(
    `SELECT stock_version,CASE WHEN activity='preparations' THEN inventory_mode ELSE 'strict' END AS "inventoryMode",manual_products AS "manualProducts",inventory_strict AS "inventoryStrict",to_char(inventory_paused_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI') AS "pausedAt",
      ARRAY(SELECT o.id FROM business_offers o WHERE o.business_id=$1 AND ${openedPackage}) AS openings,
      to_char(clock_timestamp() AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS today
      FROM businesses WHERE id=$1`,
    [id],
  );
  const lots = shop.inventoryMode === 'off' ? [] : await readLots(pool, id);
  const versions = await supplyVersions(pool, id);
  const {
    rows: [activity],
  } = await pool.query<{ usage: Record<string, number>; losses: number }>(
    `
   WITH period AS (SELECT ($2::date-27)::timestamp AT TIME ZONE 'America/Guayaquil' AS lo,
    ($2::date+1)::timestamp AT TIME ZONE 'America/Guayaquil' AS hi),
   runs AS (
    SELECT production->'steps' AS steps FROM business_orders CROSS JOIN period
    WHERE business_id=$1 AND status='delivered' AND completed_at>=lo AND completed_at<hi AND production->>'withoutStock' IS DISTINCT FROM 'true'
    UNION ALL
    SELECT detail->'batchSteps' FROM business_stock_events CROSS JOIN period
    WHERE business_id=$1 AND kind='finish' AND detail ? 'batchSteps' AND created_at>=lo AND created_at<hi
   ), withdrawals AS (
    SELECT ingredient->>'offer' AS offer,(ingredient->>'amount')::bigint AS amount
    FROM runs CROSS JOIN LATERAL jsonb_array_elements(steps) step
    CROSS JOIN LATERAL jsonb_array_elements(step->'supplies') ingredient
    UNION ALL
    SELECT detail->>'offer',(detail->>'units')::bigint*100
    FROM business_stock_events CROSS JOIN period
    WHERE business_id=$1 AND kind='finish' AND detail ? 'units' AND detail->>'counter'='true'
      AND created_at>=lo AND created_at<hi
   ), used AS (
    SELECT offer,sum(amount) AS amount FROM withdrawals GROUP BY offer)
   SELECT coalesce((SELECT jsonb_object_agg(offer,amount) FROM used WHERE offer IS NOT NULL),'{}') AS usage,
    (SELECT coalesce(sum((detail->>'cents')::bigint),0)::float8 FROM business_stock_events CROSS JOIN period
    WHERE business_id=$1 AND kind='discard' AND created_at>=lo AND created_at<hi) AS losses`,
    [id, shop.today],
  );
  const { rows: supplies } = await pool.query(
    `SELECT number,offer,packs,received,cancelled,to_char(expected,'YYYY-MM-DD') AS expected FROM business_supply_orders WHERE business_id=$1 AND ((NOT cancelled AND received<packs) OR number>(SELECT coalesce(max(number),0)-50 FROM business_supply_orders WHERE business_id=$1)) ORDER BY number DESC`,
    [id],
  );
  const { rows: invoiceAliases } = await pool.query(
    'SELECT ruc,code,description,unit,size,offer FROM business_invoice_aliases WHERE business_id=$1',
    [id],
  );
  // Los atajos de compra también funcionan con el inventario pausado.
  // Solo cantidades y precios. Nunca se reutilizan pagos o vencimientos.
  const { rows: recentPurchases } = await pool.query(
    `SELECT detail->>'purchasedOffer' AS offer, detail->'packs' AS packs,
        detail->'cents' AS cents, detail->'size' AS size, detail->>'unit' AS unit,
        coalesce(detail->>'purchased',to_char(created_at AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD')) AS day
      FROM business_stock_events
      WHERE business_id=$1 AND kind='purchase' AND detail->>'purchasedOffer' IS NOT NULL
        AND detail->>'replaces' IS NULL
      ORDER BY version DESC LIMIT 50`,
    [id],
  );
  const { rows: events } = await pool.query(
    `SELECT version,kind,quote,detail-'batchSteps' AS detail,to_char(created_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI') AS created FROM business_stock_events WHERE business_id=$1 AND detail->>'withoutStock' IS DISTINCT FROM 'true' ORDER BY version DESC LIMIT 50`,
    [id],
  );
  return {
    inventoryMode: shop.inventoryMode,
    manualProducts: shop.manualProducts,
    inventoryStrict: shop.inventoryStrict,
    pausedAt: shop.pausedAt,
    version: shop.stock_version,
    versions,
    openings: shop.openings,
    today: shop.today,
    ...activity,
    supplies,
    invoiceAliases,
    recentPurchases,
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
  private async verify(
    c: PoolClient,
    id: string,
    version: number,
    required = false,
  ) {
    const match = await c.query<{ mode: string }>(
      `SELECT CASE WHEN activity='preparations' THEN inventory_mode ELSE 'strict' END AS mode FROM businesses WHERE id=$1 AND stock_version=$2`,
      [id, version],
    );
    if (!match.rowCount)
      throw new ConflictException(
        'El inventario cambió. Cierra esta pantalla y revisa los movimientos antes de repetir.',
      );
    const mode = match.rows[0].mode;
    if (required && mode === 'off')
      throw new ConflictException('El inventario está desactivado.');
    return mode;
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
  private async supplierKey(c: Reader, id: string, offer: string) {
    const {
      rows: [row],
    } = await c.query<{ key: string }>(
      'SELECT lower(supplier) AS key FROM business_offers WHERE business_id=$1 AND id=$2',
      [id, offer],
    );
    if (!row) throw new NotFoundException('Proveedor no disponible.');
    return row.key;
  }
  async supplier(owner: string, d: SupplierDto) {
    const pool = this.db.getPool();
    const shop = await businessContext(pool, owner);
    if (!shop) throw new NotFoundException('Negocio no disponible.');
    const key = await this.supplierKey(pool, shop.id, d.offer);
    const args = [shop.id, key];
    const {
      rows: [profile],
    } = await pool.query<{
      contact: string;
      phone: string;
      notes: string;
      revision: number;
    }>(
      'SELECT contact,phone,notes,revision FROM business_supplier_contacts WHERE business_id=$1 AND supplier=$2',
      args,
    );
    const { rows } = await pool.query(
      `SELECT version,detail,to_char(created_at AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI') AS created FROM business_stock_events
     WHERE business_id=$1 AND kind='purchase' AND lower(detail->>'supplier')=$2 AND ($3::int=0 OR version<$3) ORDER BY version DESC LIMIT 21`,
      [...args, d.before],
    );
    // El historial se pagina, los totales incluyen todas las entregas de este proveedor.
    const totals =
      d.before === 0
        ? (
            await pool.query<{ purchased: number; remaining: number }>(
              `SELECT
       (SELECT coalesce(sum((detail->>'cents')::bigint),0)::float8 FROM business_stock_events
        WHERE business_id=$1 AND kind='purchase' AND lower(detail->>'supplier')=$2) AS purchased,
       (SELECT coalesce(sum(b.cents - coalesce(p.paid,0)),0)::float8
        FROM business_cash b
        LEFT JOIN business_invoices inv ON inv.business_id=b.business_id AND inv.bill=b.sequence
        LEFT JOIN business_supply_orders s ON s.business_id=b.business_id AND s.number=b.supply
        LEFT JOIN business_offers o ON o.business_id=s.business_id AND o.id=s.offer
        LEFT JOIN (SELECT bill,sum(cents) AS paid FROM business_cash
                   WHERE business_id=$1 AND kind='payment' GROUP BY bill) p ON p.bill=b.sequence
        WHERE b.business_id=$1 AND b.kind='bill' AND lower(coalesce(inv.supplier,o.supplier))=$2) AS remaining`,
              [shop.id, key],
            )
          ).rows[0]
        : undefined;
    return {
      totals,
      profile: profile ?? { contact: '', phone: '', notes: '', revision: 0 },
      history: rows.slice(0, 20),
      more: rows.length > 20,
    };
  }
  contact(owner: string, d: ContactDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const key = await this.supplierKey(c, id, d.offer);
      const args = [id, key, d.contact.trim(), d.phone.trim(), d.notes.trim()];
      const {
        rows: [row],
      } = await c.query<{ revision: number }>(
        d.revision === 0
          ? 'INSERT INTO business_supplier_contacts(business_id,supplier,contact,phone,notes) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING revision'
          : 'UPDATE business_supplier_contacts SET contact=$3,phone=$4,notes=$5,revision=revision+1 WHERE business_id=$1 AND supplier=$2 AND revision=$6 RETURNING revision',
        d.revision === 0 ? args : [...args, d.revision],
      );
      if (!row)
        throw new ConflictException(
          'La ficha cambió. Vuelve a abrirla antes de guardar.',
        );
      return row;
    });
  }
  minimum(owner: string, d: MinimumDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      if (
        (
          await c.query(
            "SELECT 1 FROM businesses WHERE id=$1 AND activity='preparations' AND inventory_mode='off'",
            [id],
          )
        ).rowCount
      )
        throw new ConflictException('El inventario está desactivado.');
      const versions = await supplyVersions(c, id);
      const current = versions[d.offer.toLowerCase()] ?? d.offer.toLowerCase();
      const ids = [
        current,
        ...Object.keys(versions).filter((key) => versions[key] === current),
      ];
      const result = await c.query(
        `UPDATE business_offers SET minimum=$3 WHERE business_id=$1 AND id=ANY($2::uuid[])
          AND (unit<>'u' OR $3::bigint%100=0)
          AND (SELECT max(minimum) FROM business_offers WHERE business_id=$1 AND id=ANY($2::uuid[]))=$4`,
        [id, ids, d.minimum, d.previous],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'Revisa el mínimo y actualiza el inventario.',
        );
      return { minimum: d.minimum };
    });
  }
  supply(owner: string, d: SupplyDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      checkDay(d.expected);
      if ((await pendingPackages(c, id))(d.offer.toLowerCase()))
        throw new ConflictException(
          'Ya existe una orden pendiente para esta presentación.',
        );
      const result = await c.query(
        `INSERT INTO business_supply_orders(business_id,number,offer,packs,expected)
      SELECT $1,$2,$3,$4,$5 WHERE EXISTS(SELECT 1 FROM business_offers WHERE business_id=$1 AND id=$3)
      AND $2::integer=(SELECT coalesce(max(number),0)+1 FROM business_supply_orders WHERE business_id=$1)
      ON CONFLICT DO NOTHING`,
        [id, d.number, d.offer, d.packs, d.expected],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'Revisa la oferta y las órdenes pendientes antes de continuar.',
        );
      return { number: d.number };
    });
  }
  receive(owner: string, d: SupplyActionDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      const {
        rows: [line],
      } = await c.query<{
        offer: string;
        packs: number;
        received: number;
      }>(
        `SELECT s.offer,s.packs,s.received FROM business_supply_orders s WHERE s.business_id=$1 AND s.number=$2 AND NOT s.cancelled AND s.received<s.packs FOR UPDATE OF s`,
        [id, d.number],
      );
      if (!line) throw new ConflictException('Orden cerrada o no disponible.');
      if (d.cancel) {
        await c.query(
          'UPDATE business_supply_orders SET cancelled=true WHERE business_id=$1 AND number=$2',
          [id, d.number],
        );
        return { number: d.number };
      }
      if (d.packs > line.packs - line.received || d.paid > d.cents)
        throw new BadRequestException(
          'Revisa los paquetes pendientes y el importe pagado.',
        );
      await c.query(
        'UPDATE business_supply_orders SET received=received+$3 WHERE business_id=$1 AND number=$2',
        [id, d.number, d.packs],
      );
      return this.addLot(
        c,
        id,
        {
          version: d.version,
          offer: line.offer,
          paid: d.paid,
          due: d.paid < d.cents ? d.due : undefined,
          expiry: d.expiry,
          packs: d.packs,
          cents: d.cents,
        },
        d.number,
      );
    });
  }
  invoice(owner: string, d: InvoiceDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      return receiveInvoice(c, id, d, (detail) =>
        this.record(c, id, 'purchase', detail),
      );
    });
  }
  batch(owner: string, d: StockBatchDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version, true);
      if (d.expiry !== undefined) {
        checkDay(d.expiry);
        const valid = await c.query(
          "SELECT 1 WHERE $1::date >= (statement_timestamp() AT TIME ZONE 'America/Guayaquil')::date",
          [d.expiry],
        );
        if (!valid.rowCount)
          throw new BadRequestException('La fecha de caducidad ya pasó.');
      }
      const { rows: catalog } = await c.query<StoredRecipe>(
        'SELECT id,family,revision,name,portions,active,waiting,hourly,extras,ingredients,components FROM business_recipes WHERE business_id=$1',
        [id],
      );
      const lots = await readLots(c, id, true);
      const before = new Map(lots.map((l) => [l.id, l.remaining]));
      const { review, output, detail } = planStockBatch(
        catalog,
        lots,
        d,
        await supplyVersions(c, id),
      );
      if (!d.confirm) return review;
      const { version } = await this.record(c, id, 'finish', {
        ...detail,
        expiry: d.expiry,
      });
      for (const lot of lots)
        if (before.get(lot.id) !== lot.remaining)
          await c.query(
            'UPDATE business_lots SET remaining=$3 WHERE business_id=$1 AND id=$2',
            [id, lot.id, lot.remaining],
          );
      for (const line of output)
        await c.query(
          'INSERT INTO business_lots(business_id,batch_version,recipe,amount,remaining,cents,expiry) VALUES($1,$2,$3,$4,$4,$5,$6)',
          [id, version, line.recipe, line.amount, line.cents, d.expiry ?? null],
        );
      return { ...review, version };
    });
  }
  counterSale(owner: string, d: CounterSaleDto) {
    const result = this.counterCart(owner, { ...d, items: [d] });
    return result.then((r) => (d.confirm ? r.saved[0] : r.items[0]));
  }
  counterCart(owner: string, d: CounterCartDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const mode = await this.verify(c, id, d.version);
      const { saved, ...review } = await counterCart(
        c,
        id,
        d,
        mode === 'off',
        mode === 'flexible',
      );
      for (const line of saved)
        await this.record(
          c,
          id,
          'finish',
          {
            name: 'Venta de mostrador · ' + line.name,
            cents: line.cost,
            counter: true,
            ...(line.stockOffer
              ? { units: line.required, offer: line.stockOffer }
              : { portions: line.source === 'stock' ? line.required : 0 }),
          },
          line.quote,
        );
      return { ...review, quote: saved[0]?.quote, saved };
    });
  }
  recount(owner: string, d: RecountDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version, true);
      const {
        rows: [lot],
      } = await c.query<Lot & { unit: string; name: string }>(
        `SELECT l.id,l.recipe,l.amount::float8,l.remaining::float8,l.cents::float8,coalesce(o.unit,'porciones') AS unit,coalesce(o.name,r.name) AS name
        FROM business_lots l LEFT JOIN business_offers o ON (o.business_id,o.id)=(l.business_id,l.offer)
        LEFT JOIN business_recipes r ON (r.business_id,r.id)=(l.business_id,l.recipe)
        WHERE l.business_id=$1 AND l.id=$2 AND l.remaining>0 AND (l.expiry IS NULL OR l.expiry>=(clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date) FOR UPDATE OF l`,
        [id, d.lot],
      );
      if (
        !lot ||
        lot.remaining === d.amount ||
        (lot.unit === 'u' && d.amount % 100 !== 0)
      )
        throw new ConflictException('Revisa la cantidad actual del lote.');
      const value =
        lot.cents - share(lot.cents, lot.amount - lot.remaining, lot.amount);
      const cents = share(value, d.amount, lot.remaining);
      if (cents > 100000000000)
        throw new BadRequestException('Revisa la cantidad del recuento.');
      await c.query(
        'UPDATE business_lots SET remaining=0 WHERE business_id=$1 AND id=$2',
        [id, lot.id],
      );
      if (d.amount)
        await c.query(
          `INSERT INTO business_lots(business_id,offer,recipe,source,batch_version,purchased_offer,expiry,amount,remaining,cents)
        SELECT business_id,offer,recipe,source,batch_version,purchased_offer,expiry,$3,$3,$4 FROM business_lots WHERE business_id=$1 AND id=$2`,
          [id, lot.id, d.amount, cents],
        );
      return this.record(c, id, 'count', {
        lot: lot.id,
        name: lot.name,
        unit: lot.unit,
        prepared: !!lot.recipe,
        before: lot.remaining,
        after: d.amount,
        cents,
        previousValue: value,
      });
    });
  }
  opening(owner: string, d: OpeningDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version, true);
      const {
        rows: [offer],
      } = await c.query<{
        name: string;
        unit: string;
        supplier: string;
        today: string;
        opened: boolean;
      }>(
        `
        SELECT name,unit,supplier,
          to_char(clock_timestamp() AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS today,
          ${openedPackage} AS opened
        FROM business_offers o WHERE business_id=$1 AND id=$2`,
        [id, d.offer],
      );
      if (!offer) throw new NotFoundException('Ingrediente no disponible.');
      if (offer.opened)
        throw new ConflictException(
          'Ya registraste el inventario inicial de esta presentación.',
        );
      if (offer.unit === 'u' && d.amount % 100 !== 0)
        throw new BadRequestException('Usa unidades enteras.');
      if (d.expiry !== undefined) {
        checkDay(d.expiry);
        if (d.expiry < offer.today)
          throw new BadRequestException('El ingrediente ya caducó.');
      }
      const {
        rows: [lot],
      } = await c.query<{ id: string }>(
        `
        INSERT INTO business_lots(business_id,offer,amount,remaining,cents,expiry)
        VALUES($1,$2,$3,$3,$4,$5) RETURNING id`,
        [id, d.offer, d.amount, d.cents, d.expiry],
      );
      return this.record(c, id, 'opening', {
        offer: d.offer.toLowerCase(),
        lot: lot.id,
        name: offer.name,
        supplier: offer.supplier,
        unit: offer.unit,
        amount: d.amount,
        cents: d.cents,
        expiry: d.expiry,
      });
    });
  }
  purchase(owner: string, d: PurchaseDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version);
      return this.addLot(c, id, d);
    });
  }
  private async addLot(
    c: PoolClient,
    id: string,
    d: PurchaseDto,
    supply?: number,
  ) {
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
    if (d.replace) {
      const {
        rows: [target],
      } = await c.query<{ name: string; unit: string }>(
        'SELECT name,unit FROM business_offers WHERE business_id=$1 AND id=$2',
        [id, d.replace],
      );
      if (
        d.equivalent !== true ||
        !target ||
        d.replace === d.offer ||
        target.unit !== offer.unit ||
        target.name.toLowerCase() !== offer.name.toLowerCase()
      )
        throw new BadRequestException(
          'Verifica el insumo, la unidad y la equivalencia.',
        );
    }
    if (d.expiry !== undefined) checkDay(d.expiry);
    if (d.purchased !== undefined) {
      checkDay(d.purchased);
      const allowed = await c.query(
        `SELECT 1 WHERE $2::date <= (clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date
          AND NOT EXISTS (SELECT FROM business_cash WHERE business_id=$1 AND kind='close' AND label >= $3)`,
        [id, d.purchased, d.purchased.slice(0, 7)],
      );
      if (!allowed.rowCount || (d.due && d.due < d.purchased))
        throw new BadRequestException(
          'Revisa la compra y su vencimiento. Elige una fecha no futura de un mes abierto.',
        );
    }
    const paid = d.paid === undefined ? d.cents : d.paid;
    if (
      !Number.isSafeInteger(paid) ||
      paid < 0 ||
      paid > d.cents ||
      (paid === d.cents && d.due !== undefined)
    )
      throw new BadRequestException('Revisa el pago y el vencimiento.');
    if (paid < d.cents) {
      checkDay(d.due);
      if (d.cents - paid > 100000000)
        throw new BadRequestException('El saldo supera el máximo por cuenta.');
      // Una compra directa a crédito ya fue recibida. No modifica las órdenes pendientes.
      if (supply === undefined) {
        const result = await c.query<{ number: number }>(
          `INSERT INTO business_supply_orders(business_id,number,offer,packs,received,expected)
           SELECT $1,coalesce(max(number),0)+1,$2,$3,$3,(clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date
           FROM business_supply_orders WHERE business_id=$1 RETURNING number`,
          [id, d.offer, d.packs],
        );
        supply = result.rows[0].number;
      }
      await c.query(
        `INSERT INTO business_cash(business_id,sequence,kind,label,cents,due,supply,day)
         SELECT $1,coalesce(max(sequence),0)+1,'bill',$2,$3,$4,$5,coalesce($6::date,(clock_timestamp() AT TIME ZONE 'America/Guayaquil')::date) FROM business_cash WHERE business_id=$1`,
        [
          id,
          '#' + supply + ' ' + offer.supplier,
          d.cents - paid,
          d.due,
          supply,
          d.purchased,
        ],
      );
    }
    const amount = offer.size * d.packs * 100;
    const {
      rows: [lot],
    } = await c.query<{ id: string }>(
      "INSERT INTO business_lots(business_id,offer,amount,remaining,cents,purchased_offer,expiry) SELECT $1,$2,$3,$3,$4,$5,$6 FROM businesses WHERE id=$1 AND (activity IS DISTINCT FROM 'preparations' OR inventory_mode<>'off') RETURNING id",
      [
        id,
        d.replace ?? d.offer,
        amount,
        d.cents,
        d.replace ? d.offer : null,
        d.expiry,
      ],
    );
    const result = await this.record(c, id, 'purchase', {
      ...offer,
      ...(supply === undefined ? {} : { supply, paid }),
      purchased: d.purchased,
      purchasedOffer: d.offer,
      expiry: d.expiry,
      replaces: d.replace,
      packs: d.packs,
      amount,
      cents: d.cents,
      ...(lot ? { lot: lot.id } : { withoutStock: true }),
    });
    return {
      ...result,
      received:
        lot && offer.unit === 'u'
          ? [
              {
                offer: (d.replace ?? d.offer).toLowerCase(),
                units: amount / 100,
                cents: d.cents,
              },
            ]
          : [],
    };
  }
  discard(owner: string, d: DiscardDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      await this.verify(c, id, d.version, true);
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
      const mode = await this.verify(c, id, d.version);
      const withoutStock = mode === 'off' || !!d.withoutStock;
      if (
        withoutStock &&
        (mode === 'strict' || d.reuse.length || ('uses' in d && d.uses.length))
      )
        throw new ConflictException(
          'Revisa la opción de inventario antes de iniciar.',
        );
      const order = await this.order(c, id, d.quote);
      if (order.status !== 'confirmed' || order.production)
        throw new ConflictException('El pedido ya no se puede iniciar.');
      const lots = withoutStock ? [] : await readLots(c, id, true);
      const before = new Map(lots.map((l) => [l.id, l.remaining]));
      const run = planRun(
        order.snapshot,
        lots,
        d.reuse,
        !withoutStock && 'uses' in d ? d.uses : undefined,
        withoutStock ? {} : await supplyVersions(c, id),
        withoutStock,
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
          ...(withoutStock && { withoutStock: true }),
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
      const mode = await this.verify(c, id, d.version);
      const { production, status } = await this.order(c, id, d.quote);
      if (status !== 'preparing' || !production)
        throw new ConflictException(
          'Este pedido no tiene una preparación abierta.',
        );
      const result = closeRun(
        mode === 'off' ? { ...production, withoutStock: true } : production,
        d,
      );
      if (
        (production.withoutStock || mode === 'off') &&
        result.results.some((line) => line.keep)
      )
        throw new ConflictException(
          'No se pueden guardar sobrantes sin inventario.',
        );
      const dated = result.results.filter((line) => line.expiry !== undefined);
      if (dated.length) {
        const {
          rows: [{ today }],
        } = await c.query<{ today: string }>(
          "SELECT to_char(clock_timestamp() AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS today",
        );
        for (const line of dated) {
          checkDay(line.expiry);
          if (!line.keep || line.expiry! < today)
            throw new BadRequestException(
              'Revisa la fecha de uso de los sobrantes de ' + line.name + '.',
            );
        }
      }
      if (!d.confirm) return result;
      for (const line of result.results)
        if (line.keep)
          await c.query(
            'INSERT INTO business_lots(business_id,source,recipe,amount,remaining,cents,expiry) VALUES($1,$2,$3,$4,$4,$5,$6)',
            [
              id,
              d.quote,
              line.recipe,
              line.keep,
              line.held,
              line.expiry ?? null,
            ],
          );
      await c.query(
        "UPDATE business_orders SET status='ready',production=$3 WHERE business_id=$1 AND quote=$2",
        [id, d.quote, { ...production, result }],
      );
      if (d.expenseSequence !== undefined) {
        const {
          rows: [expense],
        } = await c.query<{ cents: number }>(
          `SELECT cents FROM business_cash WHERE business_id=$1 AND sequence=$2 AND kind='expense'`,
          [id, d.expenseSequence],
        );
        if (!expense)
          throw new ConflictException('Actualiza el gasto de Caja.');
        await linkExpenseLocked(c, id, {
          sequence: d.expenseSequence,
          quote: d.quote,
          cents: expense.cents,
        });
      }
      await this.record(
        c,
        id,
        'finish',
        {
          name: production.steps.at(-1)!.name,
          ...(production.withoutStock && { withoutStock: true }),
          cents: result.total,
          retained: result.retained,
        },
        d.quote,
      );
      return result;
    });
  }
}
