import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { priceLines } from './campaign';
import type { ProfileDto, CartDto } from './dto/catalog.dto';

export function checkDelivery(delivery: string) {
  const stamp = Date.parse(delivery + ':00-05:00');
  if (
    !Number.isFinite(stamp) ||
    new Date(stamp - 18000000).toISOString().slice(0, 16) !== delivery ||
    stamp <= Date.now()
  )
    throw new BadRequestException('Elige una fecha y hora futuras.');
}

// Serializa también los reintentos que llegan mientras se actualiza la vitrina.
export async function submitCart(pool: Pool, code: string, d: CartDto) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const {
      rows: [store],
    } = await c.query<{
      business_id: string;
      version: number;
      closed: string[];
      products: string[];
      profile: ProfileDto;
      listings: Record<string, { price?: number; variantGroup?: string }>;
    }>(
      'SELECT business_id,version,closed,products,profile,listings FROM business_catalogs WHERE code=$1 AND enabled FOR UPDATE',
      [code],
    );
    if (!store) throw new NotFoundException('Catálogo no disponible.');
    const id = store.business_id;
    const lines = d.items.map((i) => ({
      product: i.product.toLowerCase(),
      quantity: i.quantity,
      variant: store.listings[i.product.toLowerCase()]?.variantGroup,
      notes: [i.instruction?.trim(), d.notes.trim()].filter(Boolean).join('\n'),
    }));
    if (lines.some((line) => line.notes.length > 500))
      throw new BadRequestException('Reduce las indicaciones del pedido.');
    const {
      rows: [prior],
    } = await c.query<{ tracking: string; same: boolean }>(
      `
 SELECT b.tracking, count(*)=$3 AND ($8::bigint IS NULL OR sum(i.price::bigint*i.quantity)=$8) AND bool_and(i.name=$4 AND i.phone=$5 AND i.delivery=$6 AND
   EXISTS(SELECT 1 FROM jsonb_to_recordset($7::jsonb) x(product uuid,quantity int,notes text) WHERE x.product=i.product AND x.quantity=i.quantity AND x.notes=i.notes)) AS same
 FROM business_carts b JOIN business_inquiries i ON i.business_id=b.business_id AND i.cart=b.id
 WHERE b.business_id=$1 AND b.id=$2 GROUP BY b.tracking
 `,
      [
        id,
        d.id,
        lines.length,
        d.name,
        d.phone,
        d.delivery,
        JSON.stringify(lines),
        d.expectedTotal,
      ],
    );
    if (prior) {
      if (!prior.same)
        throw new ConflictException('El carrito ya se envió con otros datos.');
      await c.query('COMMIT');
      return { received: true, tracking: prior.tracking };
    }
    checkDelivery(d.delivery);
    if (
      store.version !== d.version ||
      store.closed.includes(d.delivery.slice(0, 10)) ||
      !lines.length ||
      new Set(lines.map((l) => l.product)).size !== lines.length ||
      lines.some((l) => !store.products.includes(l.product))
    )
      throw new ConflictException(
        'Revisa la fecha y los productos del catálogo.',
      );
    const {
      rows: [cart],
    } = await c.query<{ tracking: string }>(
      'INSERT INTO business_carts(business_id,id) VALUES($1,$2) RETURNING tracking',
      [id, d.id],
    );
    const priced = await priceLines(c, id, store, lines, d);
    const saved = await c.query(
      `INSERT INTO business_inquiries(business_id,id,cart,product,quantity,price,name,phone,delivery,notes,visit,promo_kind,list_price,variant_group)
 SELECT p.business_id,gen_random_uuid(),$2,p.id,x.quantity,x.price,$3,$4,$5,x.notes,$7,x.promo,x.list,x.variant
 FROM jsonb_to_recordset($6::jsonb) x(product uuid,quantity int,price int,promo text,list int,notes text,variant text)
 JOIN business_products p ON p.business_id=$1 AND p.id=x.product`,
      [id, d.id, d.name, d.phone, d.delivery, JSON.stringify(priced), d.visit],
    );
    if (saved.rowCount !== lines.length)
      throw new ConflictException('Productos no disponibles.');
    await c.query('COMMIT');
    return { received: true, tracking: cart.tracking };
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

// El seguimiento permanece disponible al pausar ventas y no incluye datos de contacto.
export async function trackCart(pool: Pool, code: string, tracking: string) {
  const { rows } = await pool.query<{
    name: string;
    quantity: number;
    price: number;
    status: string;
    delivery: string;
  }>(
    `
 SELECT concat_ws(' · ',i.variant_group,p.name) AS name,i.quantity,i.price,coalesce(o.discount,0)::float8 AS discount,COALESCE(o.status,CASE WHEN i.archived THEN 'declined' ELSE 'pending' END) AS status,
 to_char(coalesce(o.delivery AT TIME ZONE 'America/Guayaquil',i.delivery),'YYYY-MM-DD"T"HH24:MI') AS delivery
 FROM business_carts b JOIN business_catalogs c USING(business_id)
 JOIN business_inquiries i ON i.business_id=b.business_id AND i.cart=b.id
 JOIN business_products p ON p.business_id=i.business_id AND p.id=i.product
 LEFT JOIN business_orders o ON NOT i.archived AND o.business_id=i.business_id AND o.quote=i.quote
 WHERE c.code=$1 AND b.tracking=$2 ORDER BY p.name,p.id`,
    [code, tracking],
  );
  if (!rows.length) throw new NotFoundException('Seguimiento no disponible.');
  return { items: rows };
}
