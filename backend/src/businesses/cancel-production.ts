import { ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { share, type Run } from './production';

// El llamador bloquea el negocio y comprueba estado y cobros antes de cancelar.
// Cada devolución conserva el origen y la fecha de caducidad. No modifica retiros posteriores.
export async function cancelProduction(
  c: PoolClient,
  id: string,
  quote: string,
  usedPercent = 100,
) {
  const {
    rows: [row],
  } = await c.query<{ production: Run | null }>(
    "SELECT production FROM business_orders WHERE business_id=$1 AND quote=$2 AND status='preparing' FOR UPDATE",
    [id, quote],
  );
  const run = row?.production;
  if (!run) return;
  let cost = 0,
    returned = 0;
  const movements: { lot: string; amount: number; cents: number }[] = [];
  for (const step of run.steps) {
    // Acumular antes de redondear evita perder una unidad repartida entre dos lotes.
    const returns = (draws: typeof step.prior, scale: number) => {
      let total = 0,
        allocated = 0;
      return draws.map((draw) => {
        total += draw.amount;
        const target =
          Math.floor((total * (100 - usedPercent)) / (100 * scale)) * scale;
        const amount = target - allocated;
        allocated = target;
        return { draw, amount };
      });
    };
    const tracked = returns(step.prior, 1);
    for (const item of step.supplies) {
      if (run.withoutStock) cost += share(item.cents, usedPercent, 100);
      else tracked.push(...returns(item.draws, item.unit === 'u' ? 100 : 1));
    }
    for (const { draw, amount } of tracked) {
      const cents = share(draw.cents, amount, draw.amount);
      cost += draw.cents - cents;
      if (!amount) continue;
      const insert = await c.query(
        `INSERT INTO business_lots(business_id,offer,recipe,source,batch_version,purchased_offer,expiry,amount,remaining,cents)
        SELECT business_id,offer,recipe,source,batch_version,purchased_offer,expiry,$3,$3,$4 FROM business_lots
        WHERE business_id=$1 AND id=$2`,
        [id, draw.lot, amount, cents],
      );
      if (!insert.rowCount)
        throw new ConflictException(
          'Revisa el lote original antes de cancelar.',
        );
      returned += cents;
      movements.push({ lot: draw.lot, amount, cents });
    }
  }
  const cancellation = { usedPercent, cost, returned, movements };
  await c.query(
    "UPDATE business_orders SET production=jsonb_set(production,'{cancellation}',$3::jsonb) WHERE business_id=$1 AND quote=$2",
    [id, quote, cancellation],
  );
  if (movements.length)
    await c.query(
      `WITH changed AS (UPDATE businesses SET stock_version=stock_version+1 WHERE id=$1 RETURNING stock_version)
    INSERT INTO business_stock_events(business_id,version,kind,quote,detail)
    SELECT $1,stock_version,'return',$2,$3 FROM changed`,
      [
        id,
        quote,
        { name: run.steps.at(-1)?.name, cents: returned, usedPercent },
      ],
    );
}
