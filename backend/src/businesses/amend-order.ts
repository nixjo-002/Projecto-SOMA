import { ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AmendOrderDto } from './dto/business.dto';

type Line = {
  quote: string;
  customer: string;
  cart: string | null;
  status: string;
  delivery: string;
  revision: number;
  payments: number;
  paid: number;
  discount: number;
  minutes: number;
  starts: Date;
  finishes: Date;
  notes: string;
};
type Replacement = {
  product: { id: string };
  sale: number;
  minutes: number;
  shopping: unknown;
};

// El grupo conserva su franja final y cada línea conserva la imputación real de anticipos.
export async function amendOrder(
  c: PoolClient,
  id: string,
  d: AmendOrderDto,
  next?: Replacement,
) {
  const stale = () =>
    new ConflictException('El pedido cambió. Actualiza antes de modificarlo.');
  const { rows } = await c.query<Line>(
    `SELECT o.quote,o.customer,o.sale_cart AS cart,o.status,o.notes,o.starts,o.finishes,
    to_char(o.delivery AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI') AS delivery,
    jsonb_array_length(o.revisions) AS revision,o.discount::float8,
    (extract(epoch from o.finishes-o.starts)/60)::int AS minutes,
    (SELECT count(*)::int FROM business_collections WHERE business_id=o.business_id AND quote=o.quote) AS payments,
    (SELECT coalesce(sum(cents),0)::float8 FROM business_collections WHERE business_id=o.business_id AND quote=o.quote) AS paid
    FROM business_orders target JOIN business_orders o ON target.business_id=o.business_id
      AND (o.quote=target.quote OR o.sale_cart=target.sale_cart)
    JOIN businesses b ON b.id=o.business_id
    WHERE target.business_id=$1 AND target.quote=$2 AND b.stock_version=$3 AND b.activity='preparations'
    ORDER BY o.finishes DESC,o.starts DESC,o.quote FOR UPDATE OF o`,
    [id, d.quote, d.version],
  );
  const line = rows.find((row) => row.quote === d.quote);
  if (
    !line ||
    line.delivery !== d.delivery ||
    line.revision !== d.revision ||
    line.payments !== d.payments ||
    line.status !== d.status ||
    rows.some((l) => l.status === 'delivered' || l.status === 'cancelled')
  )
    throw stale();
  let through = 0;
  if (line.cart) {
    const history = await c.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM business_sale_payments WHERE business_id=$1 AND cart=$2',
      [id, line.cart],
    );
    through = history.rows[0].count;
    if (d.cartPayments !== through) throw stale();
  }
  if (
    d.remove &&
    (next ||
      !line.cart ||
      through ||
      rows.length < 2 ||
      line.status !== 'confirmed' ||
      line.payments ||
      d.customer !== line.customer)
  )
    throw new ConflictException(
      'Solo puedes quitar una línea sin movimientos de una venta con varios productos.',
    );
  if (
    next &&
    (line.status !== 'confirmed' ||
      next.sale <= line.discount ||
      next.sale - line.discount < line.paid)
  )
    throw new ConflictException(
      'Revisa la preparación, el descuento y el anticipo. Devuelve primero el exceso cobrado.',
    );
  if (d.customer !== line.customer) {
    if (
      rows.some((r) => r.status !== 'confirmed') ||
      !(
        await c.query(
          'SELECT 1 FROM business_customers WHERE business_id=$1 AND id=$2 AND id<>business_id',
          [id, d.customer],
        )
      ).rowCount
    )
      throw new ConflictException(
        'Revisa el cliente. Solo se cambia antes de preparar.',
      );
  }
  if (
    !d.remove &&
    !next &&
    d.customer === line.customer &&
    d.notes.trim() === line.notes
  )
    throw new ConflictException('No hay cambios para guardar.');
  if (next && next.minutes !== line.minutes) {
    let end = line.finishes.getTime();
    const earlier = rows.slice(rows.indexOf(line));
    const slots = earlier.map((r) => {
      const finish = new Date(end);
      end -= (r === line ? next.minutes : r.minutes) * 60000;
      return { quote: r.quote, start: new Date(end), finish };
    });
    if (
      end < Date.now() ||
      earlier.some((r) => r.status !== 'confirmed') ||
      (
        await c.query(
          `SELECT 1 FROM business_orders WHERE business_id=$1 AND NOT (quote=ANY($2::uuid[]))
       AND status IN ('confirmed','preparing') AND starts<finishes AND starts<$4 AND finishes>$3 LIMIT 1`,
          [id, earlier.map((r) => r.quote), new Date(end), line.finishes],
        )
      ).rowCount
    )
      throw new ConflictException(
        'No hay tiempo libre para este cambio. Revisa la agenda antes de continuar.',
      );
    for (const slot of slots)
      await c.query(
        'UPDATE business_orders SET starts=$3,finishes=$4 WHERE business_id=$1 AND quote=$2',
        [id, slot.quote, slot.start, slot.finish],
      );
  }
  for (const row of rows) {
    if (
      row !== line &&
      row.customer === d.customer &&
      !(next && next.minutes !== line.minutes)
    )
      continue;
    await c.query(
      `UPDATE business_orders o SET revisions=revisions||jsonb_build_array(jsonb_build_object(
      'at',to_char(statement_timestamp() AT TIME ZONE 'America/Guayaquil','DD/MM/YYYY HH24:MI'),
      'snapshot',q.snapshot,'through',$7::int,'cart',o.sale_cart,'discount',o.discount,'customerName',(SELECT name FROM business_customers WHERE business_id=o.business_id AND id=o.customer),'customer',o.customer,'notes',o.notes,'starts',$5::timestamptz,'finishes',$6::timestamptz)),
      customer=$3,notes=$4 FROM business_quotes q WHERE o.business_id=$1 AND o.quote=$2 AND q.business_id=o.business_id AND q.id=o.quote`,
      [
        id,
        row.quote,
        d.customer,
        row === line ? d.notes.trim() : row.notes,
        row.starts,
        row.finishes,
        through,
      ],
    );
  }
  if (d.remove) {
    await c.query(
      "UPDATE business_orders SET sale_cart=NULL,discount=0,status='cancelled',completed_at=statement_timestamp() WHERE business_id=$1 AND quote=$2",
      [id, d.quote],
    );
  }
  if (next) {
    // La foto se conserva. El histórico incluye la cotización anterior íntegra.
    await c.query(
      `UPDATE business_quotes SET product=$3,snapshot=($4::jsonb-'shopping') ||
      jsonb_strip_nulls(jsonb_build_object('reference',snapshot->'reference','day',snapshot->'day','notes',nullif($5,'')))
      WHERE business_id=$1 AND id=$2`,
      [id, d.quote, next.product.id, next, d.notes.trim()],
    );
  }
  await c.query(
    'UPDATE businesses SET stock_version=stock_version+1 WHERE id=$1',
    [id],
  );
  return { revision: d.revision + 1 };
}
