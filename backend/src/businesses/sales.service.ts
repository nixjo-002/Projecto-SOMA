import { cancelProduction } from './cancel-production';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { proofImage } from '../common/proof-image';
import { DatabaseService } from '../database.service';
import { CatalogService } from './catalog.service';
import { lockBusiness } from './lock-business';
import { timeSlot } from './orders.service';
import { allocateSale } from './sale-allocation';
import type {
  BookDto,
  ReceiptDto,
  SalePaymentDto,
  SaleStatusDto,
} from './dto/sales.dto';

type Line = {
  id: string;
  quote: string | null;
  name: string;
  phone: string;
  notes: string;
  minutes: number;
  gross: number;
};
type Balance = {
  quote: string;
  sale: number;
  paid: number;
  sequence: number;
  status: string;
};

async function pending(c: PoolClient, id: string, cart: string) {
  const { rows } = await c.query<Line>(
    `
 SELECT i.id,i.quote,i.name,i.phone,i.notes,
 (q.snapshot->>'minutes')::integer AS minutes,i.quantity::bigint*i.price AS gross
 FROM business_inquiries i LEFT JOIN business_quotes q ON q.business_id=i.business_id AND q.id=i.quote
 LEFT JOIN business_orders o ON o.business_id=i.business_id AND o.quote=i.quote
 WHERE i.business_id=$1 AND i.cart=$2 AND NOT i.archived AND o.quote IS NULL
 AND NOT EXISTS (SELECT 1 FROM business_orders prior WHERE prior.business_id=$1 AND prior.sale_cart=$2)
 ORDER BY i.product FOR UPDATE OF i`,
    [id, cart],
  );
  if (!rows.length) throw new NotFoundException('Carrito no disponible.');
  return rows;
}
async function balances(c: PoolClient, id: string, cart: string) {
  const { rows } = await c.query<Balance>(
    `
 SELECT o.quote,o.status,((q.snapshot->>'sale')::bigint-o.discount+coalesce(sum(p.cents) FILTER (WHERE p.commercial),0))::float8 AS sale,
 coalesce(sum(p.cents),0)::float8 AS paid,count(p.sequence)::int AS sequence
 FROM business_orders o JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
 LEFT JOIN business_collections p ON p.business_id=o.business_id AND p.quote=o.quote
 WHERE o.business_id=$1 AND o.sale_cart=$2
 GROUP BY o.business_id,o.quote,q.snapshot ORDER BY o.quote`,
    [id, cart],
  );
  if (!rows.length) throw new NotFoundException('Venta no disponible.');
  return rows;
}

async function collect(
  c: PoolClient,
  id: string,
  d: SalePaymentDto,
  proof: Buffer | null,
) {
  const {
    cart,
    sequence,
    payment: { cents, method, reference, commercial = false, correction },
  } = d;
  if (correction !== undefined && (cents >= 0 || commercial))
    throw new ConflictException('Revisa el tipo de ajuste.');
  const args = [
    id,
    cart,
    sequence,
    cents,
    method,
    reference.trim(),
    proof,
    commercial,
    correction ?? null,
  ];
  const {
    rows: [previous],
  } = await c.query<{ same: boolean }>(
    `SELECT cents=$4 AND method=$5 AND reference=$6 AND proof IS NOT DISTINCT FROM $7::bytea AND commercial=$8 AND correction IS NOT DISTINCT FROM $9::boolean AS same FROM business_sale_payments WHERE business_id=$1 AND cart=$2 AND sequence=$3`,
    args,
  );
  if (previous?.same) return { repeated: true };
  const lines = await balances(c, id, cart);
  const {
    rows: [last],
  } = await c.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM business_sale_payments WHERE business_id=$1 AND cart=$2',
    [id, cart],
  );
  if (
    (commercial &&
      (cents >= 0 || lines.some((l) => l.status !== 'delivered'))) ||
    previous ||
    last.count + 1 !== sequence ||
    lines.some((l) => l.status === 'cancelled')
  )
    throw new ConflictException(
      'La venta cambió. Actualiza antes de registrar el movimiento.',
    );
  if (correction) {
    const {
      rows: [balance],
    } = await c.query<{ remaining: number }>(
      'SELECT coalesce(sum(cents),0)::float8 AS remaining FROM business_sale_payments WHERE business_id=$1 AND cart=$2 AND method=$3',
      [id, cart, method],
    );
    if (balance.remaining < -cents)
      throw new ConflictException(
        'El ajuste supera lo recibido por ese medio de pago.',
      );
  }
  const parts = allocateSale(
    Math.abs(cents),
    lines.map((l) => (cents > 0 ? l.sale - l.paid : l.paid)),
  );
  await c.query(
    'INSERT INTO business_sale_payments(business_id,cart,sequence,cents,method,reference,proof,commercial,correction) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    args,
  );
  for (const [i, line] of lines.entries()) {
    if (parts[i])
      await c.query(
        'INSERT INTO business_collections(business_id,quote,sequence,cents,method,commercial,correction) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [
          id,
          line.quote,
          line.sequence + 1,
          Math.sign(cents) * parts[i],
          method,
          commercial,
          correction ?? null,
        ],
      );
  }
  return { repeated: false };
}

@Injectable()
export class SalesService {
  constructor(
    private db: DatabaseService,
    private catalog: CatalogService,
  ) {}
  preview(owner: string, cart: string) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const rows = await pending(c, id, cart);
      const lines = [];
      for (const r of rows) {
        const quote = await this.catalog.reviewLocked(c, id, {
          id: r.id,
          action: 'quote',
        });
        if (!('id' in quote)) throw new ConflictException();
        lines.push(quote);
      }
      return { lines };
    });
  }
  async book(owner: string, d: BookDto) {
    if (d.advance && d.advance.cents <= 0)
      throw new BadRequestException('Revisa el anticipo.');
    const proof = await proofImage(d.advance?.proof);
    return lockBusiness(this.db, owner, async (c, id) => {
      const lines = await pending(c, id, d.cart);
      if (
        lines.length !== d.quotes.length ||
        lines.some((l, i) => !l.quote || l.quote !== d.quotes[i])
      )
        throw new ConflictException(
          'Los productos cambiaron. Revisa el carrito.',
        );
      const {
        rows: [store],
      } = await c.query<{ closed: string[] }>(
        'SELECT closed FROM business_catalogs WHERE business_id=$1',
        [id],
      );
      if (store.closed.includes(d.delivery.slice(0, 10)))
        throw new ConflictException('El negocio está cerrado ese día.');
      const discounts = allocateSale(
        d.discount,
        lines.map((l) => Number(l.gross)),
      );
      let customer = d.customer;
      if (customer === 'new') {
        const {
          rows: [created],
        } = await c.query<{ id: string }>(
          'INSERT INTO business_customers(business_id,name,phone) VALUES ($1,$2,$3) RETURNING id',
          [id, lines[0].name, lines[0].phone],
        );
        customer = created.id;
      } else if (
        !(
          await c.query(
            'SELECT 1 FROM business_customers WHERE business_id=$1 AND id=$2',
            [id, customer],
          )
        ).rowCount
      )
        throw new NotFoundException('Cliente no disponible.');
      let buffer = d.buffer;
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i];
        const slot = timeSlot(
          { quote: d.quotes[i], delivery: d.delivery, buffer },
          line.minutes,
        );
        if (
          line.minutes &&
          (
            await c.query(
              "SELECT 1 FROM business_orders WHERE business_id=$1 AND status IN ('confirmed','preparing') AND starts<finishes AND starts<$3 AND finishes>$2 LIMIT 1",
              [id, slot.starts, slot.finishes],
            )
          ).rowCount
        )
          throw new ConflictException(
            'La producción se cruza con otro pedido. Cambia la entrega o la anticipación.',
          );
        await c.query(
          'INSERT INTO business_orders(business_id,quote,customer,delivery,starts,finishes,notes,sale_cart,discount) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [
            id,
            line.quote,
            customer,
            slot.delivery,
            slot.starts,
            slot.finishes,
            line.notes,
            d.cart,
            discounts[i],
          ],
        );
        buffer += line.minutes;
      }
      if (d.advance)
        await collect(
          c,
          id,
          { cart: d.cart, sequence: 1, payment: d.advance },
          proof,
        );
      return { cart: d.cart };
    });
  }
  async payment(owner: string, d: SalePaymentDto) {
    const proof = await proofImage(d.payment.proof);
    return lockBusiness(this.db, owner, (c, id) => collect(c, id, d, proof));
  }
  receipt(owner: string, d: ReceiptDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [entry],
      } = await c.query<{ proof: Buffer }>(
        'SELECT proof FROM business_sale_payments WHERE business_id=$1 AND cart=$2 AND sequence=$3 AND proof IS NOT NULL',
        [id, d.cart, d.sequence],
      );
      if (!entry) throw new NotFoundException('Comprobante no disponible.');
      return { photo: entry.proof.toString('base64') };
    });
  }
  status(owner: string, d: SaleStatusDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const rows = await balances(c, id, d.cart);
      if (rows.every((l) => l.status === d.status)) return { status: d.status };
      if (
        d.previousStatuses &&
        rows
          .map((l) => l.status)
          .sort()
          .join() !== [...d.previousStatuses].sort().join()
      )
        throw new ConflictException(
          'La producción cambió. Revisa la venta antes de cancelar.',
        );
      const payments = await c.query(
        'SELECT 1 FROM business_sale_payments WHERE business_id=$1 AND cart=$2',
        [id, d.cart],
      );
      if (payments.rowCount !== d.payments)
        throw new ConflictException(
          'Cambiaron los cobros. Actualiza la venta.',
        );
      if (d.status === 'delivered' && rows.some((l) => l.status !== 'ready'))
        throw new ConflictException('Faltan productos por preparar.');
      if (
        d.status === 'cancelled' &&
        rows.some((l) => l.paid || l.status === 'delivered')
      )
        throw new ConflictException(
          'Revisa la entrega y devuelve los cobros antes de cancelar.',
        );
      if (d.status === 'cancelled')
        for (const line of rows)
          if (line.status === 'preparing')
            await cancelProduction(c, id, line.quote, d.usedPercent);
      await c.query(
        'UPDATE business_orders SET status=$3,completed_at=statement_timestamp() WHERE business_id=$1 AND sale_cart=$2',
        [id, d.cart, d.status],
      );
      return { status: d.status };
    });
  }
}
