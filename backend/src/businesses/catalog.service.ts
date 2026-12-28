import { currentRecipes } from './current-prices';
import { recordVisit, catalogStats } from './catalog-stats';
import { activeCampaign, inspectCampaign, priceLines } from './campaign';
import type { PoolClient } from 'pg';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { lockBusiness } from './lock-business';
import sharp from 'sharp';
import { checkDelivery, submitCart, trackCart } from './cart';
import type {
  VisitDto,
  CampaignCheckDto,
  CouponDto,
  CatalogMediaDto,
  CatalogImageDto,
  CartDto,
  CatalogDto,
  ListingDto,
  ProfileDto,
  InquiryDto,
  ReviewDto,
} from './dto/catalog.dto';
import { calculate, type StoredRecipe } from './costing';
import { shopping } from './shopping';

type Settings = Omit<CatalogDto, 'categories' | 'listings'> & {
  listings: Record<string, Omit<ListingDto, 'product'>>;
  code: string;
  categories: Record<string, string>;
};
type Inquiry = InquiryDto & {
  variantGroup: string | null;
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
function imageIds(
  profile: ProfileDto | undefined,
  listings: Settings['listings'],
) {
  return [
    ...(profile?.sections ?? []).flatMap((section) =>
      section.kind === 'featured' ? [] : section.refs,
    ),
    profile?.logoId,
    profile?.cover,
    profile?.mobileCover,
    profile?.cardImage,
    ...Object.values(listings).flatMap((l) => [l.image, ...(l.gallery ?? [])]),
  ]
    .filter((id): id is string => !!id)
    .map((id) => id.toLowerCase());
}
function available() {
  if (process.env.SOMA_LOCAL_CATALOG !== '1')
    throw new NotFoundException('Catálogo no disponible.');
}
@Injectable()
export class CatalogService {
  constructor(private db: DatabaseService) {}
  visit(code: string, d: VisitDto) {
    available();
    return recordVisit(this.db.getPool(), code, d);
  }
  stats(owner: string, days: number) {
    available();
    return catalogStats(this.db.getPool(), owner, days);
  }
  settings(owner: string) {
    available();
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [catalog],
      } = await c.query<Settings>(
        'SELECT code,slug,version,theme,enabled,intro,products,accent,logo,categories,closed,profile,listings FROM business_catalogs WHERE business_id=$1',
        [id],
      );
      const { rows: requests } = await c.query(
        `SELECT i.id,i.cart,i.variant_group AS "variantGroup",i.name,i.phone,i.product,i.quantity,i.price,i.notes,i.quote,
 to_char(i.delivery,'YYYY-MM-DD"T"HH24:MI') AS delivery
 FROM business_inquiries i LEFT JOIN business_orders o USING(business_id,quote)
 WHERE i.business_id=$1 AND NOT i.archived AND o.quote IS NULL ORDER BY i.created_at DESC,i.cart,i.product`,
        [id],
      );
      if (!catalog) return { catalog: null, requests };
      const { rows: images } = await c.query<{ id: string; thumb: string }>(
        'SELECT id,thumb FROM business_catalog_images WHERE business_id=$1 AND id=ANY($2::uuid[])',
        [id, imageIds(catalog.profile, catalog.listings)],
      );
      return {
        catalog: {
          ...catalog,
          images: Object.fromEntries(images.map((i) => [i.id, i.thumb])),
        },
        requests,
      };
    });
  }
  async media(owner: string, d: CatalogMediaDto) {
    available();
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [catalog],
      } = await c.query<Settings>(
        'SELECT profile,listings,logo FROM business_catalogs WHERE business_id=$1',
        [id],
      );
      const used = catalog ? imageIds(catalog.profile, catalog.listings) : [];
      if (d.action === 'import-logo') {
        if (!catalog?.logo)
          throw new BadRequestException('No hay un logotipo guardado.');
        const raw = Buffer.from(catalog.logo, 'base64');
        return this.insertImage(
          c,
          id,
          await sharp(raw).flatten({ background: '#fff' }).jpeg().toBuffer(),
          (
            await sharp(raw)
              .resize(220, 160, { fit: 'inside', withoutEnlargement: true })
              .webp()
              .toBuffer()
          ).toString('base64'),
          'logo',
          'Logotipo',
          catalog.logo,
        );
      }
      if (d.action === 'list') {
        const filter = d.filter ?? 'all';
        const { rows } = await c.query<{
          id: string;
          title: string;
          kind: string;
          favorite: boolean;
        }>(
          `
        SELECT id,title,kind,favorite FROM business_catalog_images WHERE business_id=$1
        AND strpos(lower(title),lower($2))>0
        AND ($3='all' OR kind=$3 OR ($3='favorites' AND favorite) OR ($3='unused' AND NOT(id=ANY($4::uuid[]))))
        ORDER BY created_at DESC,id`,
          [id, d.search?.trim() ?? '', filter, used],
        );
        const offset = d.offset ?? 0;
        const page = rows.slice(offset, offset + 12);
        const { rows: thumbs } = await c.query<{ id: string; thumb: string }>(
          'SELECT id,thumb FROM business_catalog_images WHERE business_id=$1 AND id=ANY($2::uuid[])',
          [id, page.map((i) => i.id)],
        );
        const {
          rows: [count],
        } = await c.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM business_catalog_images WHERE business_id=$1',
          [id],
        );
        return {
          total: rows.length,
          count: count.n,
          items: page.map((i) => ({
            ...i,
            used: used.includes(i.id),
            thumb: thumbs.find((t) => t.id === i.id)?.thumb,
          })),
        };
      }
      const target = d.id!.toLowerCase();
      if (d.action === 'delete' && used.includes(target))
        throw new ConflictException(
          'Quita la imagen del catálogo y guarda los cambios antes de eliminarla.',
        );
      const result =
        d.action === 'delete'
          ? await c.query(
              'DELETE FROM business_catalog_images WHERE business_id=$1 AND id=$2',
              [id, target],
            )
          : d.action === 'rename'
            ? await c.query(
                'UPDATE business_catalog_images SET title=$3 WHERE business_id=$1 AND id=$2',
                [id, target, d.title!.trim()],
              )
            : await c.query(
                'UPDATE business_catalog_images SET favorite=$3 WHERE business_id=$1 AND id=$2',
                [id, target, d.favorite],
              );
      if (!result.rowCount)
        throw new NotFoundException('Imagen no disponible.');
      return { ok: true };
    });
  }
  private async insertImage(
    c: PoolClient,
    id: string,
    photo: Buffer,
    thumb: string,
    kind: string,
    title: string,
    logo?: string,
  ) {
    const {
      rows: [row],
    } = await c.query<{ id: string; thumb: string }>(
      `
    INSERT INTO business_catalog_images(business_id,photo,thumb,kind,title,logo_webp)
    SELECT $1,$2,$3,$4,$5,$6 WHERE (SELECT count(*) FROM business_catalog_images WHERE business_id=$1)<128 RETURNING id,thumb`,
      [id, photo, thumb, kind, title, logo],
    );
    if (!row)
      throw new BadRequestException(
        'La biblioteca está llena. Elimina una imagen sin uso para añadir otra.',
      );
    return row;
  }
  async image(
    owner: string,
    image: string,
    kind: CatalogImageDto['kind'] = 'photo',
    title = '',
  ) {
    available();
    let photo: Buffer, thumb: string, logo: string | undefined;
    try {
      const input = sharp(Buffer.from(image, 'base64'), {
        limitInputPixels: 24000000,
      });
      const meta = await input.metadata();
      if (!['jpeg', 'png'].includes(meta.format ?? '')) throw Error();
      input.rotate();
      photo = await input
        .clone()
        .flatten({ background: '#fff' })
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      thumb = (
        await input
          .clone()
          .resize(220, 160, { fit: 'inside', withoutEnlargement: true })
          .webp()
          .toBuffer()
      ).toString('base64');
      if (meta.hasAlpha || kind === 'logo')
        logo = (
          await input
            .clone()
            .resize(384, 384, { fit: 'inside', withoutEnlargement: true })
            .webp()
            .toBuffer()
        ).toString('base64');
    } catch {
      throw new BadRequestException('Elige una foto JPEG o PNG válida.');
    }
    const label =
      title.trim() ||
      {
        photo: 'Producto',
        cover: 'Portada',
        logo: 'Logotipo',
        promo: 'Promoción',
      }[kind];
    return lockBusiness(this.db, owner, (c, id) =>
      this.insertImage(c, id, photo, thumb, kind, label, logo),
    );
  }
  async save(owner: string, d: CatalogDto) {
    available();
    const categories: Record<string, string> = {};
    for (const { product, label } of d.categories ?? []) {
      if (!d.products.includes(product))
        throw new BadRequestException('Categoría sin producto.');
      if (label.trim()) categories[product.toLowerCase()] = label.trim();
    }
    for (const day of d.closed ?? []) {
      const stamp = Date.parse(day + 'T00:00:00Z');
      if (
        !Number.isFinite(stamp) ||
        new Date(stamp).toISOString().slice(0, 10) !== day
      )
        throw new BadRequestException('Revisa las fechas cerradas.');
    }
    let logo = d.logo;
    if (logo) {
      try {
        const raw = Buffer.from(logo, 'base64');
        if (
          raw.subarray(0, 3).toString('hex') !== 'ffd8ff' &&
          raw.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' &&
          !(
            raw.toString('ascii', 0, 4) === 'RIFF' &&
            raw.toString('ascii', 8, 12) === 'WEBP'
          )
        )
          throw Error();
        logo = (
          await sharp(raw, { limitInputPixels: 24000000 })
            .rotate()
            .resize(384, 384, { fit: 'inside', withoutEnlargement: true })
            .webp()
            .toBuffer()
        ).toString('base64');
      } catch {
        throw new BadRequestException(
          'Elige un logotipo JPEG, PNG o WebP válido.',
        );
      }
    }
    return lockBusiness(this.db, owner, async (c, id) => {
      const {
        rows: [prior],
      } = await c.query<Settings>(
        'SELECT version,profile,listings FROM business_catalogs WHERE business_id=$1',
        [id],
      );
      if ((prior?.version ?? 0) !== d.version)
        throw new ConflictException(
          'El catálogo cambió. Actualiza antes de guardar.',
        );
      if (d.enabled && !d.products.length)
        throw new BadRequestException('Elige al menos un producto.');
      const { rows } = await c.query<{
        id: string;
        family: string;
        name: string;
      }>(
        'SELECT id, family, name FROM business_products WHERE business_id=$1 AND id=ANY($2::uuid[]) AND recipe IS NOT NULL',
        [id, d.products],
      );
      if (new Set(rows.map((p) => p.family)).size !== d.products.length)
        throw new BadRequestException(
          'Elige una versión por producto con receta.',
        );
      const profile = d.profile ?? prior?.profile;
      for (const section of profile?.sections ?? []) {
        if (
          (section.kind === 'banner' && section.refs.length !== 1) ||
          (section.kind === 'carousel' && section.refs.length < 2) ||
          (section.kind === 'featured' &&
            section.refs.some((ref) => !d.products.includes(ref)))
        )
          throw new BadRequestException(
            'Revisa las imágenes y productos de tus secciones.',
          );
      }
      if (profile?.logoId) {
        if (d.logo !== undefined) {
          if (d.profile)
            throw new BadRequestException('Elige un solo logotipo.');
          delete profile.logoId;
        } else if (profile.logoId !== prior?.profile?.logoId) {
          const {
            rows: [asset],
          } = await c.query<{ photo: Buffer; logo_webp: string | null }>(
            'SELECT photo,logo_webp FROM business_catalog_images WHERE business_id=$1 AND id=$2',
            [id, profile.logoId],
          );
          if (!asset) throw new BadRequestException('Logotipo no disponible.');
          logo =
            asset.logo_webp ??
            (
              await sharp(asset.photo)
                .resize(384, 384, { fit: 'inside', withoutEnlargement: true })
                .webp()
                .toBuffer()
            ).toString('base64');
        }
      } else if (prior?.profile?.logoId && d.profile && d.logo === undefined)
        logo = '';
      const listings: Settings['listings'] = {};
      for (const product of d.products) {
        const key = product.toLowerCase();
        const old = prior?.listings[key];
        if (!d.listings && old) listings[key] = old;
      }
      for (const { product, ...line } of d.listings ?? []) {
        const gallery = (line.gallery ?? []).map((id) => id.toLowerCase());
        if (line.gallery) line.gallery = gallery;
        if (
          !d.products.includes(product) ||
          (line.hiddenPhoto && (line.image || gallery.length)) ||
          gallery.length > 4 ||
          new Set(gallery).size !== gallery.length ||
          (line.image && gallery.includes(line.image.toLowerCase()))
        )
          throw new BadRequestException('Revisa el producto y su imagen.');
        const group = line.variantGroup?.trim().replace(/\s+/g, ' ');
        if (group) line.variantGroup = group;
        else delete line.variantGroup;
        listings[product.toLowerCase()] = line;
      }
      const variants = new Set<string>();
      for (const { id: product, name } of rows) {
        const group = listings[product]?.variantGroup;
        if (!group) continue;
        const key = JSON.stringify([group, name.trim().replace(/\s+/g, ' ')])
          .normalize('NFC')
          .toLowerCase();
        if (variants.has(key))
          throw new BadRequestException(
            'Cada variante necesita un nombre distinto en ' + group + '.',
          );
        variants.add(key);
      }
      if (profile?.campaign && d.enabled) {
        const selected = Object.fromEntries(
          d.products.map((product) => [product, listings[product] ?? {}]),
        );
        const review = await inspectCampaign(c, id, profile.campaign, selected);
        const blocked = review.find((item) => !item.valid);
        if (blocked)
          throw new BadRequestException(
            'Revisa la promoción de ' +
              blocked.name +
              '. El precio debe bajar y cubrir el margen.',
          );
      }
      const ids = [...new Set(imageIds(profile, listings))];
      const { rows: images } = await c.query<{ id: string; thumb: string }>(
        'SELECT id,thumb FROM business_catalog_images WHERE business_id=$1 AND id=ANY($2::uuid[])',
        [id, ids],
      );
      if (images.length !== ids.length)
        throw new BadRequestException(
          'Hay imágenes no disponibles. Vuelve a seleccionarlas.',
        );
      const {
        rows: [catalog],
      } = await c.query<Settings>(
        `INSERT INTO business_catalogs(business_id,enabled,theme,intro,products,accent,logo,categories,closed,profile,listings) VALUES($1,$2,$3,$4,$5,coalesce($6,''),coalesce($7,''),$8,coalesce($9::text[],'{}'),$10,$11)
 ON CONFLICT(business_id) DO UPDATE SET version=business_catalogs.version+1,enabled=$2,theme=$3,intro=$4,products=$5,accent=coalesce($6,business_catalogs.accent),logo=coalesce($7,business_catalogs.logo),categories=$8,closed=coalesce($9::text[],business_catalogs.closed),profile=$10,listings=$11
 RETURNING code,slug,version,theme,enabled,intro,products,accent,logo,categories,closed,profile,listings`,
        [
          id,
          d.enabled,
          d.theme,
          d.intro.trim(),
          d.products,
          d.accent,
          logo,
          categories,
          d.closed,
          profile ?? {},
          listings,
        ],
      );
      if (d.slug && d.slug !== catalog.slug) {
        const claim = await c.query(
          `INSERT INTO business_catalog_addresses(slug,business_id) VALUES($1,$2)
           ON CONFLICT(slug) DO UPDATE SET slug=excluded.slug
           WHERE business_catalog_addresses.business_id=excluded.business_id`,
          [d.slug, id],
        );
        if (!claim.rowCount)
          throw new ConflictException(
            'Esa dirección ya está en uso. Prueba con otra.',
          );
        await c.query(
          'UPDATE business_catalogs SET slug=$1 WHERE business_id=$2',
          [d.slug, id],
        );
        catalog.slug = d.slug;
      }
      return {
        ...catalog,
        images: Object.fromEntries(images.map((i) => [i.id, i.thumb])),
      };
    });
  }
  inspect(owner: string, d: CampaignCheckDto) {
    available();
    return lockBusiness(this.db, owner, (db, id) =>
      inspectCampaign(
        db,
        id,
        d.campaign,
        Object.fromEntries(d.listings.map((item) => [item.product, item])),
      ),
    );
  }
  async coupon(code: string, d: CouponDto) {
    available();
    const {
      rows: [row],
    } = await this.db
      .getPool()
      .query<{ profile: ProfileDto }>(
        'SELECT profile FROM business_catalogs WHERE code=$1 AND enabled AND version=$2',
        [code, d.version],
      );
    const campaign = activeCampaign(row?.profile.campaign);
    if (campaign?.kind !== 'coupon' || campaign.code !== d.coupon)
      throw new BadRequestException('Cupón no válido.');
    return { valid: true };
  }
  async byAddress(slug: string) {
    available();
    const {
      rows: [row],
    } = await this.db.getPool().query<{ code: string }>(
      `SELECT c.code FROM business_catalog_addresses a JOIN business_catalogs c USING(business_id)
       WHERE a.slug=$1 AND c.enabled`,
      [slug],
    );
    if (!row) throw new NotFoundException('Catálogo no disponible.');
    return { code: row.code, shop: await this.storefront(row.code) };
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
      profile: ProfileDto;
    }>(
      `
 SELECT coalesce(nullif(trim(c.profile->>'name'),''),b.name) AS name,c.profile-'logoId' AS profile,c.version,c.theme,c.intro,c.accent,c.logo,c.closed,jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'price',coalesce((c.listings->p.id::text->>'price')::int,p.price),'description',coalesce(c.listings->p.id::text->>'description',''),'category',coalesce(c.categories->>p.id::text,''),'variantGroup',coalesce(c.listings->p.id::text->>'variantGroup',''),'gallery',coalesce(c.listings->p.id::text->'gallery','[]'::jsonb),'pictured',(c.listings->p.id::text->>'image' IS NOT NULL OR (p.photo IS NOT NULL AND coalesce(c.listings->p.id::text->>'hiddenPhoto','false')='false')))
 ORDER BY array_position(c.products,p.id)) AS items
 FROM business_catalogs c JOIN businesses b ON b.id=c.business_id
 JOIN business_products p ON p.business_id=c.business_id AND p.id=ANY(c.products)
 WHERE c.code=$1 AND c.enabled GROUP BY b.name,c.business_id`,
      [code],
    );
    if (!row) throw new NotFoundException('Catálogo no disponible.');
    const { campaign, ...profile } = row.profile;
    const current = activeCampaign(campaign);
    return {
      ...row,
      profile,
      ...(current
        ? {
            offer: {
              kind: current.kind,
              percent: current.percent,
              products: current.products,
              end: current.end,
            },
          }
        : {}),
    };
  }
  async photo(code: string, product: string, size?: 'card' | 'thumb') {
    available();
    const {
      rows: [row],
    } = await this.db.getPool().query<{ photo: Buffer }>(
      `SELECT coalesce(i.photo,p.photo) AS photo FROM business_catalogs c JOIN business_products p USING(business_id)
 LEFT JOIN business_catalog_images i ON i.business_id=c.business_id AND i.id=(c.listings->p.id::text->>'image')::uuid
 WHERE c.code=$1 AND c.enabled AND p.id=$2 AND p.id=ANY(c.products) AND coalesce(c.listings->p.id::text->>'hiddenPhoto','false')='false' AND (i.id IS NOT NULL OR (p.photo IS NOT NULL AND c.listings->p.id::text->>'image' IS NULL))
 UNION ALL SELECT i.photo FROM business_catalogs c JOIN business_catalog_images i USING(business_id)
 WHERE c.code=$1 AND c.enabled AND i.id=$2 AND (i.id::text IN (c.profile->>'cover',c.profile->>'mobileCover',c.profile->>'cardImage')
 OR EXISTS (SELECT 1 FROM unnest(c.products) AS chosen(pid)
   WHERE (c.listings->chosen.pid::text->'gallery') ? i.id::text
     AND coalesce(c.listings->chosen.pid::text->>'hiddenPhoto','false')='false')
 OR EXISTS (SELECT 1 FROM jsonb_array_elements(c.profile->'sections') AS block WHERE block->>'kind' IN ('banner','carousel','gallery') AND (block->'refs') ? i.id::text))`,
      [code, product],
    );
    if (!row) throw new NotFoundException();
    if (size === 'thumb') {
      return sharp(row.photo)
        .resize(180, 180, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
    }
    if (size === 'card' && row.photo.length > 120000) {
      const small = await sharp(row.photo)
        .resize(960, 960, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 87 })
        .toBuffer();
      if (small.length < row.photo.length) return small;
    }
    return row.photo;
  }
  async submit(code: string, d: InquiryDto) {
    available();
    checkDelivery(d.delivery);
    const db = await this.db.getPool().connect();
    try {
      await db.query('BEGIN');
      const {
        rows: [store],
      } = await db.query<Settings & { business_id: string }>(
        'SELECT business_id,profile,listings,products,closed FROM business_catalogs WHERE code=$1 AND enabled AND version=$2 FOR SHARE',
        [code, d.version],
      );
      const product = d.product.toLowerCase();
      if (
        !store ||
        !store.products.includes(product) ||
        store.closed?.includes(d.delivery.slice(0, 10))
      )
        throw new ConflictException(
          'La selección cambió. Actualiza el catálogo.',
        );
      const [line] = await priceLines(
        db,
        store.business_id,
        store,
        [{ product, quantity: d.quantity }],
        d,
      );
      const result = await db.query(
        `INSERT INTO business_inquiries AS i(business_id,id,product,price,quantity,name,phone,delivery,notes,visit,promo_kind,list_price,variant_group)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
 ON CONFLICT(business_id,id) DO UPDATE SET id=i.id WHERE
 i.cart IS NULL AND i.price=excluded.price AND (i.product,i.quantity,i.name,i.phone,i.delivery,i.notes)=(excluded.product,excluded.quantity,excluded.name,excluded.phone,excluded.delivery,excluded.notes)`,
        [
          store.business_id,
          d.id,
          product,
          line.price,
          d.quantity,
          d.name,
          d.phone,
          d.delivery,
          d.notes.trim(),
          d.visit,
          line.promo,
          line.list,
          store.listings[product]?.variantGroup ?? null,
        ],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'La selección cambió. Actualiza el catálogo.',
        );
      await db.query('COMMIT');
      return { received: true };
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }
  cart(code: string, d: CartDto) {
    available();
    return submitCart(this.db.getPool(), code, d);
  }
  track(code: string, tracking: string) {
    available();
    return trackCart(this.db.getPool(), code, tracking);
  }
  review(owner: string, d: ReviewDto) {
    available();
    return lockBusiness(this.db, owner, async (c, id) => {
      return this.reviewLocked(c, id, d);
    });
  }
  async reviewLocked(c: PoolClient, id: string, d: ReviewDto) {
    available();
    const {
      rows: [request],
    } = await c.query<Inquiry>(
      'SELECT variant_group AS "variantGroup",product,quantity,quote,price,archived FROM business_inquiries WHERE business_id=$1 AND id=$2 FOR UPDATE',
      [id, d.id],
    );
    if (!request || request.archived)
      throw new NotFoundException('Solicitud no disponible.');
    if (d.action === 'archive') {
      const archived = await c.query(
        `UPDATE business_inquiries i SET archived=true WHERE business_id=$1 AND id=$2
         AND NOT EXISTS (SELECT 1 FROM business_orders o WHERE o.business_id=i.business_id AND o.quote=i.quote)`,
        [id, d.id],
      );
      if (!archived.rowCount)
        throw new ConflictException('Ya existe un pedido para esta solicitud.');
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
      const priced = await currentRecipes(c, id, recipes);
      const recipe = priced.find((r) => r.id === product.recipe);
      if (!recipe) throw new BadRequestException('Receta no disponible.');
      const inputs = {
        quantity: request.quantity,
        price: request.price,
        goal: 0,
      };
      const snapshot = {
        product: request.variantGroup
          ? { ...product, name: request.variantGroup + ' · ' + product.name }
          : product,
        recipe,
        ...inputs,
        ...calculate(recipe, product, inputs, priced),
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
  }
}
