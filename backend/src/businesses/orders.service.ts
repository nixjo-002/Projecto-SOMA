import type { BusinessesService } from './businesses.service';
import { cancelProduction } from './cancel-production';
import { lockBusiness } from './lock-business';
import { shoppingFor, type Production } from './shopping';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database.service';
import type {
  CustomerDto,
  OrderDto,
  ScheduleDto,
  MoveOrderDto,
  StatusDto,
  CollectionDto,
  PaymentDueDto,
} from './dto/orders.dto';

type Status = 'confirmed' | StatusDto['status'];
type Entry = Omit<CollectionDto, 'quote'> & { created: string };
type Order = {
  paymentDue: string | null;
  cart: string | null;
  webRequest: boolean;
  production:
    | (import('./production').Run & {
        result?: ReturnType<typeof import('./production').closeRun>;
      })
    | null;
  quote: string;
  customer: string;
  status: Status;
  delivery: string;
  starts: string;
  finishes: string;
  buffer: number;
  notes: string;
  quantity: number;
  product: string;
  sale: number;
  entries: Entry[];
};
type Total = { sale: number; minutes: number };
const localTime = (field: string) =>
  `to_char(${field} AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD"T"HH24:MI')`;

export async function agenda(db: DatabaseService, id: string) {
  const pool = db.getPool();
  const customers = await pool.query<{
    id: string;
    name: string;
    phone: string;
  }>(
    'SELECT id,name,phone FROM business_customers WHERE business_id=$1 ORDER BY name,id',
    [id],
  );
  const orders = await pool.query<Order & { plan: Production | null }>(
    `
 SELECT jsonb_array_length(o.revisions) AS revision,
 (SELECT jsonb_agg(jsonb_build_object('at',r->'at','through',r->'through','customerName',r->'customerName','name',r#>'{snapshot,product,name}','quantity',r#>'{snapshot,quantity}','sale',(r#>>'{snapshot,sale}')::bigint-coalesce((r->>'discount')::bigint,o.discount),'notes',r->'notes','customer',r->'customer') ORDER BY pos) FROM jsonb_array_elements(o.revisions) WITH ORDINALITY h(r,pos)) AS changes,
 o.pickup_history AS "pickupHistory",to_char(o.payment_due,'YYYY-MM-DD') AS "paymentDue", EXISTS (SELECT 1 FROM business_inquiries i WHERE i.business_id=o.business_id AND i.quote=o.quote AND NOT i.archived) AS "webRequest",o.sale_cart AS cart,o.discount::float8 AS discount,(q.snapshot->>'cost')::float8 AS estimated,
 CASE WHEN o.production IS NOT NULL AND o.status IN ('delivered','cancelled','ready')
      THEN jsonb_set((o.production-'prior') #- '{cancellation,movements}','{steps}','[]')
      ELSE o.production END AS production,CASE WHEN o.status IN ('confirmed','preparing','ready') THEN q.snapshot END AS plan, o.quote,o.customer,o.status,o.notes,${localTime('delivery')} AS delivery,
 ${localTime('starts')} AS starts,${localTime('finishes')} AS finishes,
 (extract(epoch FROM delivery-finishes)/60)::integer AS buffer,
 q.snapshot->'quantity' AS quantity,q.snapshot->'product'->>'name' AS product,((q.snapshot->>'sale')::bigint-o.discount+coalesce((SELECT sum(cents) FROM business_collections WHERE business_id=o.business_id AND quote=o.quote AND commercial),0))::float8 AS sale,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('sequence',sequence,'cents',cents,'method',method,'commercial',commercial,'correction',correction,'created',${localTime('created_at')}) ORDER BY sequence)
 FROM business_collections c WHERE c.business_id=o.business_id AND c.quote=o.quote),'[]'::jsonb) AS entries
 FROM business_orders o JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
 WHERE o.business_id=$1 ORDER BY o.delivery,o.quote`,
    [id],
  );
  const { rows: salePayments } = await pool.query(
    `SELECT cart,sequence,cents::float8,method,reference,commercial,correction,proof IS NOT NULL AS pictured,${localTime('created_at')} AS created
    FROM business_sale_payments WHERE business_id=$1 ORDER BY cart,sequence`,
    [id],
  );
  const days = new Map<string, Production[]>();
  const pending = new Map<string, Production>();
  const list = orders.rows.map(({ plan, ...row }) => {
    if (plan) {
      pending.set(row.quote, plan);
      if (row.status === 'confirmed') {
        const key = row.starts.slice(0, 10);
        const group = days.get(key) ?? [];
        group.push(plan);
        days.set(key, group);
      }
    }
    return row;
  });
  const purchases = Object.fromEntries(
    Array.from(days, ([day, plans]) => [
      day,
      { ...shoppingFor(plans), count: plans.length },
    ]),
  );
  return {
    salePayments,
    customers: customers.rows,
    orders: list,
    purchases,
    pending,
  };
}

export function timeSlot(dto: ScheduleDto, minutes: number, now = Date.now()) {
  const end = Date.parse(dto.delivery + ':00-05:00');
  const finish = end - dto.buffer * 60000;
  const start = finish - minutes * 60000;
  if (
    !Number.isFinite(end) ||
    new Date(end - 5 * 3600000).toISOString().slice(0, 16) !== dto.delivery
  )
    throw new BadRequestException('Revisa la fecha de entrega.');
  if (!Number.isSafeInteger(minutes) || minutes < 0 || start < now)
    throw new ConflictException(
      'No alcanza el tiempo para preparar el pedido. Elige una entrega posterior.',
    );
  return {
    delivery: new Date(end),
    starts: new Date(start),
    finishes: new Date(finish),
  };
}
export function canChange(from: Status, to: StatusDto['status'], paid: number) {
  if (to === 'cancelled')
    return from !== 'delivered' && from !== 'cancelled' && paid === 0;
  return (
    (from === 'preparing' && to === 'ready') ||
    (from === 'ready' && to === 'delivered')
  );
}

@Injectable()
export class OrdersService {
  constructor(private db: DatabaseService) {}

  setPaymentDue(owner: string, d: PaymentDueDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const target = d.grouped
        ? 'o.sale_cart=$2'
        : 'o.quote=$2 AND o.sale_cart IS NULL';
      // Las devoluciones comerciales reducen tanto la venta como lo cobrado.
      const { rows } = await c.query<{
        status: Status;
        previous: string | null;
        today: string;
        balance: number;
      }>(
        `SELECT o.status,to_char(o.payment_due,'YYYY-MM-DD') AS previous,
          to_char(clock_timestamp() AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS today,
          ((q.snapshot->>'sale')::bigint-o.discount-coalesce((
            SELECT sum(cents) FROM business_collections p
            WHERE p.business_id=o.business_id AND p.quote=o.quote AND NOT p.commercial
          ),0))::float8 AS balance
         FROM business_orders o JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
         WHERE o.business_id=$1 AND ${target} FOR UPDATE OF o`,
        [id, d.id],
      );
      if (!rows.length) throw new NotFoundException('Pedido no encontrado.');
      const balance = rows.reduce((sum, r) => sum + r.balance, 0);
      if (
        rows.some((r) => r.status === 'cancelled') ||
        balance <= 0 ||
        balance !== d.balance
      )
        throw new ConflictException(
          'El saldo cambió. Actualiza los pedidos antes de continuar.',
        );
      const day = d.day || null;
      if (rows.every((r) => r.previous === day)) return { paymentDue: day };
      if (rows.some((r) => (r.previous ?? '') !== d.previous))
        throw new ConflictException(
          'La fecha cambió. Actualiza los pedidos antes de continuar.',
        );
      if (
        day &&
        (day < rows[0].today ||
          !Number.isFinite(Date.parse(day)) ||
          new Date(day).toISOString().slice(0, 10) !== day)
      )
        throw new BadRequestException('Elige una fecha válida desde hoy.');
      await c.query(
        `UPDATE business_orders o SET payment_due=$3 WHERE o.business_id=$1 AND ${target}`,
        [id, d.id, day],
      );
      return { paymentDue: day };
    });
  }

  customer(owner: string, d: CustomerDto) {
    return lockBusiness(this.db, owner, (c, id) =>
      this.createCustomer(c, id, d),
    );
  }

  private async createCustomer(c: PoolClient, id: string, d: CustomerDto) {
    const {
      rows: [row],
    } = await c.query<{ id: string }>(
      'INSERT INTO business_customers(business_id,name,phone) VALUES ($1,$2,$3) RETURNING id',
      [id, d.name, d.phone],
    );
    return row;
  }

  private async reserve(c: PoolClient, id: string, d: ScheduleDto) {
    const {
      rows: [q],
    } = await c.query<{ snapshot: Total; blocked: boolean }>(
      `SELECT snapshot, EXISTS (
        SELECT 1 FROM business_inquiries i JOIN business_catalogs c USING(business_id)
        WHERE i.business_id=$1 AND i.quote=$2 AND NOT i.archived AND $3=ANY(c.closed)
      ) AS blocked FROM business_quotes WHERE business_id=$1 AND id=$2`,
      [id, d.quote, d.delivery.slice(0, 10)],
    );
    if (!q) throw new NotFoundException('Cotización no disponible.');
    if (q.blocked)
      throw new ConflictException(
        'Fecha bloqueada para pedidos web. Elige otro día.',
      );
    const slot = timeSlot(d, q.snapshot.minutes);
    if (q.snapshot.minutes > 0) {
      const {
        rows: [other],
      } = await c.query<{ start: string; finish: string }>(
        `SELECT ${localTime('starts')} AS start,${localTime('finishes')} AS finish FROM business_orders WHERE business_id=$1 AND quote<>$2 AND status IN ('confirmed','preparing') AND starts<finishes AND starts<$4 AND finishes>$3 ORDER BY starts LIMIT 1`,
        [id, d.quote, slot.starts, slot.finishes],
      );
      if (other)
        throw new ConflictException(
          'Ya hay producción de ' +
            other.start.replace('T', ' ') +
            ' a ' +
            other.finish.replace('T', ' ') +
            '. Ajusta la entrega o la anticipación.',
        );
    }
    return slot;
  }
  order(
    owner: string,
    d: OrderDto,
    prepared?: Awaited<ReturnType<BusinessesService['prepareQuote']>>,
  ) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const existing = await c.query(
        `SELECT 1 FROM business_orders WHERE business_id=$1 AND quote=$2`,
        [id, d.quote],
      );
      if (existing.rowCount)
        throw new ConflictException(
          'Esta cotización ya tiene un pedido. Actualiza la agenda.',
        );
      const {
        rows: [source],
      } = await c.query<{ id: string }>(
        'SELECT id FROM business_inquiries WHERE business_id=$1 AND quote=$2 AND NOT archived',
        [id, d.quote],
      );
      if (source?.id !== d.inquiry)
        throw new ConflictException(
          'Esta solicitud cambió o pertenece a la tienda. Revisa la bandeja de Presencia digital.',
        );
      if ((d.customer === 'new') !== !!d.newCustomer)
        throw new BadRequestException(
          'Elige un cliente o indica los datos del nuevo contacto.',
        );
      let customerId = d.customer;
      if (!d.newCustomer) {
        const customer = await c.query(
          'SELECT 1 FROM business_customers WHERE business_id=$1 AND id=$2 AND id<>business_id',
          [id, customerId],
        );
        if (!customer.rowCount)
          throw new NotFoundException('Cliente no disponible.');
      }
      // Una reserva directa y su precio se guardan en la misma transacción.
      if (d.newQuote) {
        if (!prepared || prepared.id !== id || d.inquiry)
          throw new ConflictException(
            'Revisa el negocio y el precio del pedido.',
          );
        const inserted = await c.query(
          'INSERT INTO business_quotes(business_id,id,product,snapshot,photo) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
          [
            id,
            d.quote,
            prepared.snapshot.product.id,
            JSON.stringify(prepared.snapshot),
            prepared.photo,
          ],
        );
        if (!inserted.rowCount)
          throw new ConflictException(
            'Este precio ya se guardó. Actualiza los pedidos.',
          );
      }
      const slot = await this.reserve(c, id, d);
      if (d.newCustomer)
        customerId = (await this.createCustomer(c, id, d.newCustomer)).id;
      await c.query(
        'INSERT INTO business_orders(business_id,quote,customer,delivery,starts,finishes,notes) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [
          id,
          d.quote,
          customerId,
          slot.delivery,
          slot.starts,
          slot.finishes,
          d.notes.trim(),
        ],
      );
      return { quote: d.quote };
    });
  }
  move(owner: string, d: MoveOrderDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      if (d.pickupOnly) {
        const { delivery } = timeSlot({ ...d, buffer: 0 }, 0);
        const moved = await c.query(
          `UPDATE business_orders SET delivery=$3, pickup_history=pickup_history || jsonb_build_array(${localTime('delivery')})
           WHERE business_id=$1 AND quote=$2 AND sale_cart IS NULL AND status IN ('preparing','ready')
           AND ${localTime('delivery')}=$4 AND delivery<>$3 AND finishes <= $3
           AND NOT EXISTS (SELECT 1 FROM business_inquiries i JOIN business_catalogs c USING(business_id)
             WHERE i.business_id=$1 AND i.quote=$2 AND NOT i.archived AND $5=ANY(c.closed))`,
          [id, d.quote, delivery, d.previous, d.delivery.slice(0, 10)],
        );
        if (!moved.rowCount)
          throw new ConflictException(
            'Actualiza el pedido y elige una hora disponible después de la preparación.',
          );
        return { quote: d.quote };
      }
      const slot = await this.reserve(c, id, d);
      const result = await c.query(
        `UPDATE business_orders SET delivery=$3,starts=$4,finishes=$5 WHERE business_id=$1 AND quote=$2 AND sale_cart IS NULL AND status='confirmed' AND ${localTime('delivery')}=$6 AND delivery-finishes=$7*interval '1 minute'`,
        [
          id,
          d.quote,
          slot.delivery,
          slot.starts,
          slot.finishes,
          d.previous,
          d.previousBuffer,
        ],
      );
      if (!result.rowCount)
        throw new ConflictException('El pedido cambió. Actualiza la agenda.');
      return { quote: d.quote };
    });
  }
  private async balance(c: PoolClient, id: string, quote: string) {
    const {
      rows: [row],
    } = await c.query<{
      status: Status;
      sale: number;
      started: boolean;
      grouped: boolean;
      delivery: string;
      paid: string;
      count: number;
    }>(
      `
 SELECT o.status,${localTime('o.delivery')} AS delivery,o.sale_cart IS NOT NULL AS grouped,o.production IS NOT NULL AS started,((q.snapshot->'sale')::bigint + coalesce(sum(c.cents) FILTER (WHERE c.commercial),0))::float8 AS sale,
 COALESCE(SUM(c.cents),0)::text AS paid,COUNT(c.sequence)::int AS count
 FROM business_orders o JOIN business_quotes q ON q.business_id=o.business_id AND q.id=o.quote
 LEFT JOIN business_collections c ON c.business_id=o.business_id AND c.quote=o.quote
 WHERE o.business_id=$1 AND o.quote=$2 GROUP BY o.status,o.delivery,o.sale_cart,o.production IS NOT NULL,q.snapshot->'sale'`,
      [id, quote],
    );
    if (!row) throw new NotFoundException('Pedido no disponible.');
    if (row.grouped)
      throw new ConflictException(
        'Gestiona el cobro o la entrega desde la venta completa.',
      );
    return { ...row, paid: Number(row.paid) };
  }
  status(owner: string, d: StatusDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const row = await this.balance(c, id, d.quote);
      if (row.status === d.status) return { status: d.status };
      if (
        (d.previousStatus !== undefined && d.previousStatus !== row.status) ||
        (d.previousDelivery !== undefined &&
          d.previousDelivery !== row.delivery) ||
        (d.payments !== undefined && d.payments !== row.count)
      )
        throw new ConflictException(
          'El pedido cambió. Revisa la entrega, la producción y los cobros antes de confirmar.',
        );
      // Solo los pedidos iniciados antes de incorporar inventario pueden cerrarse sin consumos.
      if (d.status === 'preparing' || (d.status === 'ready' && row.started))
        throw new ConflictException(
          'Usa la pantalla de producción para actualizar el inventario.',
        );
      if (!canChange(row.status, d.status, row.paid))
        throw new ConflictException(
          d.status === 'cancelled' && row.paid
            ? 'Registra la devolución antes de cancelar.'
            : 'El estado cambió. Actualiza la agenda.',
        );
      if (d.status === 'cancelled' && row.status === 'preparing')
        await cancelProduction(c, id, d.quote, d.usedPercent);
      await c.query(
        `UPDATE business_orders SET status=$3, completed_at=CASE WHEN $3 IN ('delivered','cancelled') THEN clock_timestamp() END WHERE business_id=$1 AND quote=$2`,
        [id, d.quote, d.status],
      );
      return { status: d.status };
    });
  }
  collection(owner: string, d: CollectionDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      if (d.correction !== undefined && (d.cents >= 0 || d.commercial))
        throw new BadRequestException('Revisa el tipo de ajuste.');
      const row = await this.balance(c, id, d.quote);
      // El número de movimiento se fija al abrir el formulario. Un reintento
      // conserva el número incluso si el servidor ya confirmó el primer envío.
      if (d.sequence <= row.count) {
        const same = await c.query(
          'SELECT 1 FROM business_collections WHERE business_id=$1 AND quote=$2 AND sequence=$3 AND cents=$4 AND method=$5 AND commercial=$6 AND correction IS NOT DISTINCT FROM $7::boolean',
          [
            id,
            d.quote,
            d.sequence,
            d.cents,
            d.method,
            d.commercial ?? false,
            d.correction ?? null,
          ],
        );
        if (same.rowCount) return { sequence: d.sequence, repeated: true };
      }
      if (row.status === 'cancelled' || d.sequence !== row.count + 1)
        throw new ConflictException('El pedido cambió. Actualiza el saldo.');
      if (d.commercial && (row.status !== 'delivered' || d.cents >= 0))
        throw new ConflictException('Solo se reembolsa una venta entregada.');
      const next = row.paid + d.cents;
      if (next > row.sale || next < 0)
        throw new ConflictException(
          'El importe supera el saldo o lo recibido.',
        );
      if (d.correction) {
        const {
          rows: [balance],
        } = await c.query<{ remaining: number }>(
          'SELECT coalesce(sum(cents),0)::float8 AS remaining FROM business_collections WHERE business_id=$1 AND quote=$2 AND method=$3',
          [id, d.quote, d.method],
        );
        if (balance.remaining < -d.cents)
          throw new ConflictException(
            'El ajuste supera lo recibido por ese medio de pago.',
          );
      }
      await c.query(
        'INSERT INTO business_collections(business_id,quote,sequence,cents,method,commercial,correction) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [
          id,
          d.quote,
          d.sequence,
          d.cents,
          d.method,
          d.commercial ?? false,
          d.correction ?? null,
        ],
      );
      return { sequence: d.sequence, repeated: false };
    });
  }
}
