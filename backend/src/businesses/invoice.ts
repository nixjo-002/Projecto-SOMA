import { pendingPackages } from './supply-versions';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { InvoiceDto } from './dto/invoice.dto';

function day(s: string) {
  if (
    !/^20\d\d-\d\d-\d\d$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    throw new BadRequestException('Revisa las fechas de la factura.');
}
type Item = {
  id: string;
  name: string;
  unit: string;
  size: number;
  supplier: string;
};
const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

// Called under lockBusiness. One bill per document, one purchase event per line
// for existing lot, cash and price-history reports.
export async function receiveInvoice(
  c: PoolClient,
  id: string,
  d: InvoiceDto,
  record: (detail: object) => Promise<{ version: number }>,
) {
  day(d.issued);
  day(d.purchased);
  const supplier = d.supplier.trim();
  if (d.due) day(d.due);
  const debt = d.cents - d.paid;
  if (
    debt < 0 ||
    (d.due && d.due < d.purchased) ||
    Boolean(debt) !== Boolean(d.due) ||
    d.lines.reduce((s, l) => s + l.cents, 0) !== d.cents
  )
    throw new BadRequestException(
      'Revisa el pago, el vencimiento y el total de las líneas.',
    );
  if (d.accessKey) {
    const key = d.accessKey;
    if (
      key.slice(8, 10) !== '01' ||
      key.slice(10, 23) !== d.ruc ||
      key[23] !== '2' ||
      key.slice(24, 39) !== d.number.replaceAll('-', '') ||
      key.slice(0, 8) !== d.issued.split('-').reverse().join('')
    )
      throw new BadRequestException(
        'La clave no corresponde a la factura, al emisor o a la fecha.',
      );
  }
  const {
    rows: [status],
  } = await c.query<{ today: string; closed: boolean; duplicate: boolean }>(
    `SELECT to_char(clock_timestamp() AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS today,
 EXISTS(SELECT FROM business_cash WHERE business_id=$1 AND kind='close' AND label>=$2) AS closed,
 EXISTS(SELECT FROM business_invoices WHERE business_id=$1 AND ((ruc=$3 AND number=$4) OR access_key=$5)) AS duplicate`,
    [id, d.purchased.slice(0, 7), d.ruc, d.number, d.accessKey ?? null],
  );
  if (status.duplicate)
    throw new ConflictException(
      'Esta factura ya está registrada. Revisa el historial de inventario.',
    );
  if (status.closed || d.purchased > status.today || d.issued > status.today)
    throw new BadRequestException(
      'Revisa las fechas. No puedes registrar una compra futura ni en un mes cerrado.',
    );
  const { rows: items } = await c.query<Item>(
    'SELECT id,name,unit,size,supplier FROM business_offers WHERE business_id=$1 ORDER BY created_at DESC',
    [id],
  );
  const pending = await pendingPackages(c, id);
  const lines = [];
  let allocated = 0,
    subtotal = 0,
    version = d.version;
  const aliases = new Map<string, string>();
  for (const line of d.lines) {
    if (line.expiry) {
      day(line.expiry);
      if (line.expiry < status.today)
        throw new BadRequestException('El lote ya está vencido.');
    }
    const target = items.find((i) => i.id === line.offer);
    if (
      line.offer &&
      (!target || target.unit !== line.unit || !same(target.name, line.name))
    )
      throw new BadRequestException(
        'Revisa el ingrediente elegido y su unidad.',
      );
    const name = target?.name ?? line.name.trim();
    let source = items.find(
      (i) =>
        same(i.name, name) &&
        same(i.supplier, supplier) &&
        i.size === line.size &&
        i.unit === line.unit,
    );
    if (!source) {
      const price = Math.round(line.cents / line.packs);
      if (price < 1 || price > 10000000)
        throw new BadRequestException(
          'Revisa el precio por paquete de ' + name + '.',
        );
      const result = await c.query<Item>(
        'INSERT INTO business_offers(business_id,name,supplier,unit,size,cents) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,name,unit,size,supplier',
        [id, name, supplier, line.unit, line.size, price],
      );
      source = result.rows[0];
      items.unshift(source);
    }
    const offer = target?.id ?? source.id;
    if (pending(offer) || pending(source.id))
      throw new ConflictException(
        'Hay una orden pendiente de ' +
          name +
          '. Revisa esa entrega antes de registrar la factura.',
      );
    const amount = line.size * line.packs * 100;
    const {
      rows: [lot],
    } = await c.query<{ id: string }>(
      "INSERT INTO business_lots(business_id,offer,amount,remaining,cents,purchased_offer,expiry) SELECT $1,$2,$3,$3,$4,$5,$6 FROM businesses WHERE id=$1 AND (activity IS DISTINCT FROM 'preparations' OR inventory_mode<>'off') RETURNING id",
      [
        id,
        offer,
        amount,
        line.cents,
        offer === source.id ? null : source.id,
        line.expiry ?? null,
      ],
    );
    subtotal += line.cents;
    const cumulative = Number(
      (BigInt(subtotal) * BigInt(d.paid) + BigInt(Math.floor(d.cents / 2))) /
        BigInt(d.cents),
    );
    const paid = cumulative - allocated;
    allocated = cumulative;
    version = (
      await record({
        name,
        supplier,
        amount,
        unit: line.unit,
        size: line.size,
        packs: line.packs,
        paid,
        cents: line.cents,
        ...(lot ? { lot: lot.id } : { withoutStock: true }),
        purchasedOffer: source.id,
        invoice: d.number,
        purchased: d.purchased,
      })
    ).version;
    lines.push({ ...line, offer, source: source.id, lot: lot?.id });
    if (line.remember) {
      const args = [
        id,
        d.ruc,
        line.code.trim(),
        line.description.trim().toUpperCase(),
        line.unit,
        line.size,
      ];
      const k = JSON.stringify(args);
      if (aliases.has(k) && aliases.get(k) !== offer)
        throw new BadRequestException(
          'Una descripción tiene dos ingredientes distintos. Desactiva Recordar en esas líneas.',
        );
      aliases.set(k, offer);
      await c.query(
        `INSERT INTO business_invoice_aliases(business_id,ruc,code,description,unit,size,offer) VALUES($1,$2,$3,$4,$5,$6,$7)
 ON CONFLICT(business_id,ruc,code,description,unit,size) DO UPDATE SET offer=EXCLUDED.offer`,
        [...args, offer],
      );
    }
  }
  let bill: number | null = null;
  if (debt) {
    const result = await c.query<{ sequence: number }>(
      `INSERT INTO business_cash(business_id,sequence,kind,label,cents,due,day)
 SELECT $1,coalesce(max(sequence),0)+1,'bill',$2,$3,$4,$5 FROM business_cash WHERE business_id=$1 RETURNING sequence`,
      [id, (d.number + ' ' + supplier).slice(0, 100), debt, d.due, d.purchased],
    );
    bill = result.rows[0].sequence;
  }
  await c.query(
    `INSERT INTO business_invoices(business_id,ruc,number,access_key,supplier,issued,purchased,cents,paid,bill,lines) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      id,
      d.ruc,
      d.number,
      d.accessKey ?? null,
      supplier,
      d.issued,
      d.purchased,
      d.cents,
      d.paid,
      bill,
      JSON.stringify(lines),
    ],
  );
  return {
    version,
    bill,
    received: lines
      .filter((line) => line.lot && line.unit === 'u')
      .map((line) => ({
        offer: line.offer,
        units: line.size * line.packs,
        cents: line.cents,
      })),
  };
}
