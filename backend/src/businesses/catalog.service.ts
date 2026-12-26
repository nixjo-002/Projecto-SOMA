import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { lockBusiness } from './lock-business';
import type { CatalogDto, InquiryDto, ReviewDto } from './dto/catalog.dto';
import { calculate, type StoredRecipe } from './costing';
import { shopping } from './shopping';

type Settings = CatalogDto & { code: string };
type Inquiry = InquiryDto & {
  quote: string | null;
  price: number;
  archived: boolean;
};
type Product = {
  id: string;
  family: string;
  revision: number;
  name: string;
  recipe: string;
  price: number;
  portions: number;
  packaging: number;
};
function available() {
  if (process.env.SOMA_LOCAL_CATALOG !== '1')
    throw new NotFoundException('Catálogo no disponible.');
}
@Injectable()
export class CatalogService {
  constructor(private db: DatabaseService) {}
  settings(owner: string) {
    available();
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [catalog],
      } = await c.query<Settings>(
        'SELECT code,version,theme,enabled,intro,products FROM business_catalogs WHERE business_id=$1',
        [id],
      );
      const { rows: requests } = await c.query(
        `SELECT i.id,i.name,i.phone,i.product,i.quantity,i.price,i.notes,i.quote,
 to_char(i.delivery,'YYYY-MM-DD"T"HH24:MI') AS delivery
 FROM business_inquiries i LEFT JOIN business_orders o USING(business_id,quote)
 WHERE i.business_id=$1 AND NOT i.archived AND o.quote IS NULL ORDER BY i.created_at DESC`,
        [id],
      );
      return { catalog: catalog ?? null, requests };
    });
  }
  save(owner: string, d: CatalogDto) {
    available();
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [prior],
      } = await c.query<Settings>(
        'SELECT version FROM business_catalogs WHERE business_id=$1',
        [id],
      );
      if ((prior?.version ?? 0) !== d.version)
        throw new ConflictException(
          'El catálogo cambió. Actualiza antes de guardar.',
        );
      if (d.enabled && !d.products.length)
        throw new BadRequestException('Elige al menos un producto.');
      const { rows } = await c.query(
        'SELECT DISTINCT family FROM business_products WHERE business_id=$1 AND id=ANY($2::uuid[]) AND recipe IS NOT NULL',
        [id, d.products],
      );
      if (rows.length !== d.products.length)
        throw new BadRequestException(
          'Elige una versión por producto con receta.',
        );
      const {
        rows: [catalog],
      } = await c.query<Settings>(
        `INSERT INTO business_catalogs(business_id,enabled,theme,intro,products) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(business_id) DO UPDATE SET version=business_catalogs.version+1,enabled=$2,theme=$3,intro=$4,products=$5
 RETURNING code,version,theme,enabled,intro,products`,
        [id, d.enabled, d.theme, d.intro.trim(), d.products],
      );
      return catalog;
    });
  }
  async storefront(code: string) {
    available();
    const {
      rows: [row],
    } = await this.db.getPool().query<{
      name: string;
      version: number;
      theme: string;
      intro: string;
      items: unknown[];
    }>(
      `
 SELECT b.name,c.version,c.theme,c.intro,jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'price',p.price,'pictured',p.photo IS NOT NULL)
 ORDER BY array_position(c.products,p.id)) AS items
 FROM business_catalogs c JOIN businesses b ON b.id=c.business_id
 JOIN business_products p ON p.business_id=c.business_id AND p.id=ANY(c.products)
 WHERE c.code=$1 AND c.enabled GROUP BY b.name,c.business_id`,
      [code],
    );
    if (!row) throw new NotFoundException('Catálogo no disponible.');
    return row;
  }
  async photo(code: string, product: string) {
    available();
    const {
      rows: [row],
    } = await this.db.getPool().query<{ photo: Buffer }>(
      `SELECT p.photo FROM business_catalogs c JOIN business_products p USING(business_id)
 WHERE c.code=$1 AND c.enabled AND p.id=$2 AND p.id=ANY(c.products) AND p.photo IS NOT NULL`,
      [code, product],
    );
    if (!row) throw new NotFoundException();
    return row.photo;
  }
  async submit(code: string, d: InquiryDto) {
    available();
    const stamp = Date.parse(d.delivery + ':00-05:00');
    if (
      !Number.isFinite(stamp) ||
      new Date(stamp - 18000000).toISOString().slice(0, 16) !== d.delivery ||
      stamp <= Date.now()
    )
      throw new BadRequestException('Elige una fecha y hora futuras.');
    const result = await this.db.getPool().query(
      `
 WITH active AS (SELECT * FROM business_catalogs WHERE code=$1 AND enabled AND version=$2 FOR SHARE)
 INSERT INTO business_inquiries AS i(business_id,id,product,price,quantity,name,phone,delivery,notes)
 SELECT a.business_id,$3,p.id,p.price,$5,$6,$7,$8,$9 FROM active a JOIN business_products p USING(business_id)
 WHERE p.id=$4 AND p.id=ANY(a.products)
 ON CONFLICT(business_id,id) DO UPDATE SET id=i.id WHERE
 (i.product,i.quantity,i.name,i.phone,i.delivery,i.notes)=(excluded.product,excluded.quantity,excluded.name,excluded.phone,excluded.delivery,excluded.notes)
 `,
      [
        code,
        d.version,
        d.id,
        d.product,
        d.quantity,
        d.name,
        d.phone,
        d.delivery,
        d.notes.trim(),
      ],
    );
    if (!result.rowCount)
      throw new ConflictException(
        'La selección cambió. Actualiza el catálogo.',
      );
    return { received: true };
  }
  review(owner: string, d: ReviewDto) {
    available();
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [request],
      } = await c.query<Inquiry>(
        'SELECT product,quantity,quote,price,archived FROM business_inquiries WHERE business_id=$1 AND id=$2 FOR UPDATE',
        [id, d.id],
      );
      if (!request || request.archived)
        throw new NotFoundException('Solicitud no disponible.');
      if (d.action === 'archive') {
        await c.query(
          'UPDATE business_inquiries SET archived=true WHERE business_id=$1 AND id=$2',
          [id, d.id],
        );
        return { archived: true };
      }
      if (!request.quote) {
        const {
          rows: [product],
        } = await c.query<Product>(
          'SELECT id,family,revision,name,recipe,price,portions,packaging FROM business_products WHERE business_id=$1 AND id=$2',
          [id, request.product],
        );
        const { rows: recipes } = await c.query<StoredRecipe>(
          'SELECT id,name,family,revision,steps,portions,active,waiting,hourly,extras,ingredients,components FROM business_recipes WHERE business_id=$1',
          [id],
        );
        const recipe = recipes.find((r) => r.id === product.recipe);
        if (!recipe) throw new BadRequestException('Receta no disponible.');
        const inputs = {
          quantity: request.quantity,
          price: request.price,
          goal: 0,
        };
        const snapshot = {
          product,
          recipe,
          ...inputs,
          ...calculate(recipe, product, inputs, recipes),
        };
        const {
          rows: [quote],
        } = await c.query<{ id: string }>(
          'INSERT INTO business_quotes(business_id,product,snapshot) VALUES($1,$2,$3) RETURNING id',
          [id, product.id, JSON.stringify(snapshot)],
        );
        request.quote = quote.id;
        await c.query(
          'UPDATE business_inquiries SET quote=$3 WHERE business_id=$1 AND id=$2',
          [id, d.id, quote.id],
        );
      }
      const {
        rows: [quote],
      } = await c.query<{
        id: string;
        created_at: Date;
        snapshot: Parameters<typeof shopping>[0];
      }>(
        `SELECT q.id,q.created_at,q.snapshot FROM business_quotes q WHERE q.business_id=$1 AND q.id=$2 AND NOT EXISTS(SELECT 1 FROM business_orders WHERE business_id=$1 AND quote=$2)`,
        [id, request.quote],
      );
      if (!quote)
        throw new ConflictException('Ya existe un pedido para esta solicitud.');
      return {
        ...quote,
        snapshot: { ...quote.snapshot, shopping: shopping(quote.snapshot) },
      };
    });
  }
}
