import { amendOrder } from './amend-order';
import type { AmendOrderDto } from './dto/business.dto';
import { lockBusiness } from './lock-business';
import type { BusinessOptionsDto } from './dto/inventory.dto';
import { currentRecipes, pricingOffers } from './current-prices';
import { businessContext, currentBusinessId } from './business-context';
import { savePanelIdentity, type PanelIdentity } from './panel-identity';
import {
  validateDefaults,
  type CostDefaultsDto,
} from './dto/cost-defaults.dto';
import { CashDto, LinkExpenseDto } from './dto/cash.dto';
import { cashBook, recordCash, linkExpense } from './cash';
import { priceReview, replacementRecipes } from './price-review';
import { monthlyInsights } from './insights';
import { inventory } from './inventory.service';
import { agenda } from './orders.service';
import { shopping, type Production } from './shopping';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { DatabaseService } from '../database.service';
import type {
  PanelIdentityDto,
  OfferDto,
  RecipeDto,
  ProductDto,
  QuoteDto,
} from './dto/business.dto';
import {
  simulationTerms,
  batchCost,
  batchReview,
  calculate,
  dependencies,
  type StoredRecipe,
} from './costing';

type Offer = OfferDto & { id: string };
type Version = { family: string; revision: number };
type Product = Version &
  Omit<ProductDto, 'photo' | 'recipe'> & {
    id: string;
    recipe: string | null;
  };
type Business = { id: string; name: string };

@Injectable()
export class BusinessesService {
  constructor(private db: DatabaseService) {}
  private async rows<T extends object>(sql: string, values: unknown[]) {
    return (await this.db.getPool().query<T>(sql, values)).rows;
  }
  async summary(owner: string) {
    const shop = await businessContext(this.db.getPool(), owner);
    return shop ? { id: shop.id, name: shop.name } : null;
  }
  private async business(owner: string) {
    const shop = await this.summary(owner);
    if (!shop) throw new NotFoundException('Primero crea tu negocio.');
    return shop.id;
  }
  identity(owner: string, d: PanelIdentityDto) {
    return savePanelIdentity(this.db.getPool(), owner, d);
  }
  linkExpense(owner: string, dto: LinkExpenseDto) {
    return linkExpense(this.db, owner, dto);
  }
  cash(owner: string, dto: CashDto) {
    return recordCash(this.db, owner, dto);
  }
  async insights(owner: string, month: string) {
    return monthlyInsights(
      this.db.getPool(),
      await this.business(owner),
      month,
    );
  }
  async create(owner: string, name: string, activity?: 'preparations') {
    const [shop] = await this.rows<Business>(
      'INSERT INTO businesses(owner_id,name,activity) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,name',
      [owner, name, activity ?? null],
    );
    if (!shop)
      throw new ConflictException(
        'Ya tienes un negocio. Actualiza la pantalla.',
      );
    return shop;
  }
  private recipes(id: string) {
    return this.rows<StoredRecipe>(
      'SELECT id,request_id AS "requestId",family,revision,name,portions,active,waiting,hourly,extras,steps,stages,photo IS NOT NULL AS pictured,ingredients,components FROM business_recipes WHERE business_id=$1 ORDER BY created_at DESC',
      [id],
    );
  }
  private async next(
    id: string,
    table: 'business_recipes' | 'business_products',
    previous?: string,
  ) {
    if (!previous) return { family: randomUUID(), revision: 1 };
    const [base] = await this.rows<Version>(
      `SELECT family,revision FROM ${table} WHERE business_id=$1 AND id=$2`,
      [id, previous],
    );
    if (!base) throw new NotFoundException('Versión no disponible.');
    return { family: base.family, revision: base.revision + 1 };
  }
  // La clave única impide que dos editores creen sucesores de una misma versión.
  private async insertVersion(
    sql: string,
    args: unknown[],
    retry?: { id: string; request: string; fingerprint: string },
  ) {
    const [row] = await this.rows<{
      id: string;
      revision: number;
      family: string;
    }>(
      sql +
        (retry
          ? ' ON CONFLICT DO NOTHING'
          : ' ON CONFLICT (business_id,family,revision) DO NOTHING') +
        ' RETURNING id,revision,family',
      args,
    );
    if (!row && retry) {
      const [prior] = await this.rows<Version & { id: string }>(
        'SELECT id,family,revision FROM business_recipes WHERE business_id=$1 AND request_id=$2 AND request_fingerprint=$3',
        [retry.id, retry.request, retry.fingerprint],
      );
      if (prior) return prior;
    }
    if (!row)
      throw new ConflictException(
        'Ya hay una versión más reciente. Actualiza antes de editar.',
      );
    return row;
  }
  private async quotePage(id: string, before?: string) {
    const rows = await this.rows<{
      id: string;
      created_at: Date;
      snapshot: Production;
      webRequest: boolean;
    }>(
      `SELECT q.*, EXISTS (SELECT 1 FROM business_inquiries i
        WHERE i.business_id=$1 AND i.quote=q.id AND NOT i.archived) AS "webRequest"
       FROM (SELECT id,created_at,snapshot FROM business_quotes
         WHERE business_id=$1 AND NOT (snapshot ? 'counter') AND ($2::uuid IS NULL OR (created_at,id) <
           (SELECT created_at,id FROM business_quotes WHERE business_id=$1 AND id=$2))
         ORDER BY created_at DESC,id DESC LIMIT 51) q
       ORDER BY q.created_at DESC,q.id DESC`,
      [id, before ?? null],
    );
    return {
      moreQuotes: rows.length > 50,
      quotes: rows.slice(0, 50).map((q) => ({
        ...q,
        snapshot: { ...q.snapshot, shopping: shopping(q.snapshot) },
      })),
    };
  }
  async earlierQuotes(owner: string, before: string) {
    return this.quotePage(await this.business(owner), before);
  }
  async saveDefaults(owner: string, dto: CostDefaultsDto) {
    const values = validateDefaults(dto.values);
    const [row] = await this.rows<{ revision: number }>(
      `UPDATE businesses SET cost_defaults=$2::jsonb,cost_revision=cost_revision+1 WHERE id=${currentBusinessId} AND cost_revision=$3 RETURNING cost_revision AS revision`,
      [owner, JSON.stringify(values), dto.revision],
    );
    if (!row)
      throw new ConflictException(
        'Los costos cambiaron. Actualiza el negocio antes de volver a guardar.',
      );
    return { revision: row.revision, values };
  }
  async amend(owner: string, d: AmendOrderDto) {
    const next = d.line
      ? await this.quote(owner, {
          product: d.line.product,
          offers: d.line.offers,
          price: d.line.price,
          quantity: d.line.quantity,
          goal: d.line.goal,
          extra: d.line.extra,
          replacement: true,
          save: false,
        })
      : undefined;
    if (next && d.line?.expectedCost !== next.cost)
      throw new ConflictException(
        'Cambió el costo. Revisa el pedido otra vez.',
      );
    return lockBusiness(this.db, owner, (c, id) => amendOrder(c, id, d, next));
  }
  options(owner: string, d: BusinessOptionsDto) {
    return lockBusiness(this.db, owner, async (c, id) => {
      const result = await c.query<{ version: number }>(
        `UPDATE businesses SET inventory_mode=$3, manual_products=$4,
        inventory_strict=CASE WHEN $3='off' THEN inventory_strict ELSE $3='strict' END,
        inventory_paused_at=CASE WHEN $3='off' AND inventory_mode<>'off' THEN clock_timestamp() ELSE inventory_paused_at END,
        stock_version=stock_version+1 WHERE id=$1 AND activity='preparations' AND stock_version=$2 RETURNING stock_version AS version`,
        [id, d.version, d.inventoryMode, d.manualProducts],
      );
      if (!result.rowCount)
        throw new ConflictException(
          'El negocio cambió. Actualiza antes de guardar.',
        );
      return result.rows[0];
    });
  }
  async dashboard(owner: string) {
    const shop = await this.summary(owner);
    if (!shop) return { shop: null };
    const args = [shop.id];
    const [stock, schedule, offers, recipes, products, history, calendar] =
      await Promise.all([
        inventory(this.db, shop.id),
        agenda(this.db, shop.id),
        pricingOffers(this.db.getPool(), shop.id, false),
        this.recipes(shop.id),
        this.rows<Product & { pictured: boolean }>(
          'SELECT id,family,revision,name,icon,recipe,stock_offer AS "stockOffer",portions,packaging,price,photo IS NOT NULL AS pictured FROM business_products WHERE business_id=$1 ORDER BY created_at DESC',
          args,
        ),
        this.quotePage(shop.id),
        this.rows<{
          activity: 'preparations' | null;
          identity: PanelIdentity | null;
          inquiryIds: string[];
          latestInquiry: {name:string;product:string;quantity:number;total:number;delivery:string;lines:number} | null;
          catalogLogo: string | null;
          catalogVersion: number | null;
          closed: string[] | null;
          web: boolean;
          revision: number;
          defaults: Record<string, string>;
        }>(
          `SELECT b.activity,b.panel_identity AS identity, c.logo AS "catalogLogo",c.version AS "catalogVersion", c.closed, b.cost_revision AS revision, b.cost_defaults AS defaults, soma_access(b.owner_id,'business') IN ('legacy','web') AS web,
           ARRAY(SELECT DISTINCT coalesce(i.cart,i.id)::text
             FROM business_inquiries i LEFT JOIN business_orders o USING(business_id,quote)
             WHERE i.business_id=b.id AND NOT i.archived AND o.quote IS NULL) AS "inquiryIds",
           (SELECT json_build_object('name',max(i.name),'product',min(i.product::text),'quantity',sum(i.quantity),
              'total',sum(i.price::bigint*i.quantity),'delivery',to_char(min(i.delivery),'YYYY-MM-DD'),'lines',count(*))
             FROM business_inquiries i LEFT JOIN business_orders o USING(business_id,quote)
             WHERE i.business_id=b.id AND NOT i.archived AND o.quote IS NULL
             GROUP BY coalesce(i.cart,i.id) ORDER BY max(i.created_at) DESC LIMIT 1) AS "latestInquiry"
           FROM businesses b LEFT JOIN business_catalogs c ON c.business_id=b.id WHERE b.id=$1`,
          args,
        ),
      ]);
    // Una sola reserva por presentación. Mantener el mayor umbral configurado
    // entre sus precios anteriores hasta que el negocio lo cambie.
    const minimums = new Map<string, number>();
    for (const offer of offers) {
      const key = stock.versions[offer.id] ?? offer.id;
      minimums.set(key, Math.max(offer.minimum, minimums.get(key) ?? 0));
    }
    for (const offer of offers)
      offer.minimum = minimums.get(stock.versions[offer.id] ?? offer.id)!;
    const { pending, ...agendaData } = schedule;
    for (const q of history.quotes) pending.delete(q.id);
    return {
      shop,
      activity: calendar[0].activity,
      identity: calendar[0].identity,
      catalogMark:
        calendar[0].web && calendar[0].catalogLogo
          ? {
              logo: calendar[0].catalogLogo,
              version: calendar[0].catalogVersion,
            }
          : null,
      costDefaults: {
        revision: calendar[0].revision,
        values: calendar[0].defaults,
      },
      latestInquiry: process.env.SOMA_LOCAL_CATALOG === '1' && calendar[0]?.web
        ? calendar[0].latestInquiry : undefined,
      inquiryIds: process.env.SOMA_LOCAL_CATALOG === '1' && calendar[0]?.web
        ? calendar[0].inquiryIds : undefined,
      localCatalog:
        process.env.SOMA_LOCAL_CATALOG === '1' && calendar[0]?.web === true,
      cash: await cashBook(this.db.getPool(), shop.id),
      priceReview: priceReview(products, recipes, offers),
      stock,
      ...agendaData,
      olderPlans: Object.fromEntries(
        Array.from(pending, ([id, snapshot]) => [
          id,
          { ...snapshot, shopping: shopping(snapshot) },
        ]),
      ),

      offers,
      recipes,
      products,
      ...history,
      closedDays: calendar[0]?.closed ?? [],
    };
  }
  async offer(owner: string, o: OfferDto) {
    const id = await this.business(owner);
    return (
      await this.rows<{ id: string }>(
        'INSERT INTO business_offers(business_id,name,supplier,unit,size,cents,icon) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        [id, o.name, o.supplier, o.unit, o.size, o.cents, o.icon ?? null],
      )
    )[0];
  }
  private async offers(id: string, ids: string[]) {
    const rows = await this.rows<Offer>(
      'SELECT id,name,supplier,unit,size,cents FROM business_offers WHERE business_id=$1 AND id=ANY($2::uuid[])',
      [id, ids],
    );
    return ids.map((key) => {
      const offer = rows.find((o) => o.id === key);
      if (!offer) throw new BadRequestException('Oferta no disponible.');
      return offer;
    });
  }
  private async recipeDraft(owner: string, r: RecipeDto) {
    const id = await this.business(owner);
    if (!r.ingredients.length && !r.components?.length)
      throw new BadRequestException('Agrega un ingrediente o una subreceta.');
    for (const part of r.components ?? []) {
      if (
        part.uses &&
        part.uses.reduce((sum, use) => sum + use.quantity, 0) !== part.quantity
      )
        throw new BadRequestException(
          'La distribución de la preparación no coincide con sus porciones.',
        );
    }
    if (r.stages?.length) {
      for (const kind of ['active', 'waiting'] as const) {
        const total = r.stages.reduce(
          (sum, s) => sum + (s.kind === kind ? s.minutes : 0),
          0,
        );
        if (total !== r[kind])
          throw new BadRequestException(
            'Los tiempos no coinciden con las etapas.',
          );
      }
    }
    const version = await this.next(id, 'business_recipes', r.previous);
    const offers = await this.offers(
      id,
      r.ingredients.map((i) => i.offer),
    );
    const ingredients = offers.map((o, i) => ({
      ...o,
      quantity: r.ingredients[i].quantity,
      waste: r.ingredients[i].waste ?? 0,
    }));
    const catalog = r.components?.length ? await this.recipes(id) : [];
    if (r.components?.length)
      dependencies({ ...r, ingredients }, catalog, version.family);
    const [draft, ...parts] = await currentRecipes(this.db.getPool(), id, [
      { ...r, ...version, id: version.family, ingredients },
      ...catalog,
    ]);
    return { id, version, ingredients: draft.ingredients, catalog: parts };
  }
  async previewRecipe(owner: string, r: RecipeDto) {
    const { ingredients, catalog } = await this.recipeDraft(owner, r);
    const { totals, preparations } = batchReview(
      { ...r, ingredients },
      catalog,
    );
    return {
      ...totals,
      parts: preparations.map(
        ({ recipe, batches, required, spare, minutes }) => ({
          id: recipe.id,
          name: recipe.name,
          revision: recipe.revision,
          batches,
          required,
          spare,
          minutes,
        }),
      ),
    };
  }
  async recipe(owner: string, r: RecipeDto) {
    const { id, version, ingredients } = await this.recipeDraft(owner, r);
    const retry = r.requestId
      ? {
          id,
          request: r.requestId,
          fingerprint: createHash('sha256')
            .update(JSON.stringify(r))
            .digest('hex'),
        }
      : undefined;
    return this.insertVersion(
      'INSERT INTO business_recipes(business_id,name,portions,active,waiting,hourly,extras,steps,ingredients,components,family,revision,stages,request_id,request_fingerprint,photo) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$16,$17,COALESCE($14::bytea,(SELECT photo FROM business_recipes WHERE business_id=$1 AND id=$15)))',
      [
        id,
        r.name,
        r.portions,
        r.active,
        r.waiting,
        r.hourly,
        r.extras,
        r.steps,
        JSON.stringify(ingredients),
        JSON.stringify(r.components ?? []),
        version.family,
        version.revision,
        JSON.stringify(r.stages ?? []),
        await this.preparePhoto(r),
        r.removePhoto ? null : (r.previous ?? null),
        retry?.request,
        retry?.fingerprint,
      ],
      retry,
    );
  }
  async recipeCost(owner: string, key: string, quantity?: number) {
    const id = await this.business(owner);
    const recipe = await this.findRecipe(id, key);
    const catalog = recipe.components?.length ? await this.recipes(id) : [];
    const [root, ...parts] = await currentRecipes(this.db.getPool(), id, [
      recipe,
      ...catalog,
    ]);
    return batchCost(root, parts, quantity);
  }
  private async findRecipe(id: string, key: string) {
    const [recipe] = await this.rows<StoredRecipe>(
      'SELECT id,family,revision,name,portions,active,waiting,hourly,extras,steps,ingredients,components FROM business_recipes WHERE business_id=$1 AND id=$2',
      [id, key],
    );
    if (!recipe) throw new BadRequestException('Receta no disponible.');
    return recipe;
  }
  private async preparePhoto(p: Pick<ProductDto, 'photo'>) {
    let photo: Buffer | null = null;
    if (p.photo) {
      try {
        const input = Buffer.from(p.photo, 'base64');
        if (input.subarray(0, 3).toString('hex') !== 'ffd8ff')
          throw new Error();
        photo = await sharp(input, { limitInputPixels: 24000000 })
          .rotate()
          .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 90 })
          .toBuffer();
      } catch {
        throw new BadRequestException('Selecciona otra foto JPEG.');
      }
    }
    return photo;
  }
  async product(owner: string, p: ProductDto) {
    const shop = await businessContext(this.db.getPool(), owner);
    if (!shop) throw new NotFoundException('Primero crea tu negocio.');
    const existingManual =
      shop.activity === 'preparations' &&
      !p.recipe &&
      !shop.manualProducts &&
      p.previous
        ? (
            await this.rows<{ id: string }>(
              'SELECT id FROM business_products WHERE business_id=$1 AND id=$2 AND recipe IS NULL AND stock_offer IS NULL',
              [shop.id, p.previous],
            )
          ).length > 0
        : false;
    if (
      shop.activity === 'preparations' &&
      ((!p.recipe &&
        ((!shop.manualProducts && !existingManual) || p.portions !== 1)) ||
        p.stockOffer)
    )
      throw new BadRequestException(
        'Elige una receta para crear la presentación de tu preparación.',
      );
    const { id } = shop;
    if (p.stockOffer) {
      const [unit] = await this.rows<{ id: string }>(
        "SELECT id FROM business_offers WHERE business_id=$1 AND id=$2 AND unit='u'",
        [id, p.stockOffer],
      );
      if (!unit || p.recipe || p.portions !== 1)
        throw new BadRequestException(
          'Elige una compra por unidades para un producto sin receta.',
        );
    } else if (p.previous && p.stockOffer === undefined) {
      const [linked] = await this.rows<{ id: string }>(
        'SELECT id FROM business_products WHERE business_id=$1 AND id=$2 AND stock_offer IS NOT NULL',
        [id, p.previous],
      );
      if (linked)
        throw new ConflictException(
          'Revisa el vínculo de inventario antes de guardar.',
        );
    }
    if (p.recipe) await this.findRecipe(id, p.recipe);
    const photo = await this.preparePhoto(p);
    const version = await this.next(id, 'business_products', p.previous);
    return this.insertVersion(
      `INSERT INTO business_products(business_id,name,recipe,portions,price,packaging,photo,family,revision,icon,stock_offer)
    VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::bytea,(SELECT photo FROM business_products WHERE business_id=$1 AND id=$8)),$9,$10,$11,$12)`,
      [
        id,
        p.name,
        p.recipe ?? null,
        p.portions,
        p.price,
        p.packaging,
        photo,
        p.removePhoto ? null : (p.previous ?? null),
        version.family,
        version.revision,
        p.icon ?? null,
        p.stockOffer ?? null,
      ],
    );
  }
  async photo(
    owner: string,
    key: string,
    table:
      | 'business_products'
      | 'business_recipes'
      | 'business_quotes' = 'business_products',
    thumbnail = false,
  ) {
    const [row] = await this.rows<{ photo: Buffer }>(
      `SELECT photo FROM ${table} WHERE business_id=$1 AND id=$2 AND photo IS NOT NULL`,
      [await this.business(owner), key],
    );
    if (!row) throw new NotFoundException();
    const photo = thumbnail
      ? await sharp(row.photo)
          .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer()
      : row.photo;
    return { photo: photo.toString('base64') };
  }
  async link(owner: string, key: string, recipe: string) {
    const id = await this.business(owner);
    await this.findRecipe(id, recipe);
    const [row] = await this.rows<{ id: string }>(
      'UPDATE business_products SET recipe=$3 WHERE business_id=$1 AND id=$2 AND recipe IS NULL AND stock_offer IS NULL AND NOT EXISTS (SELECT 1 FROM business_products newer WHERE newer.business_id=$1 AND newer.family=business_products.family AND newer.revision>business_products.revision) RETURNING id',
      [id, key, recipe],
    );
    if (!row)
      throw new ConflictException('Producto no disponible o ya vinculado.');
    return row;
  }
  async prepareQuote(owner: string, q: QuoteDto) {
    const id = await this.business(owner);
    const [product] = await this.rows<Product>(
      'SELECT id,family,revision,name,icon,recipe,portions,packaging,price FROM business_products WHERE business_id=$1 AND id=$2',
      [id, q.product],
    );
    if (!product?.recipe)
      throw new BadRequestException('Vincula una receta primero.');
    const recipe = await this.findRecipe(id, product.recipe);
    if (q.offers.length !== recipe.ingredients.length)
      throw new BadRequestException('Revisa los insumos.');
    if (q.simulation && q.extra)
      throw new BadRequestException('Revisa las condiciones de la simulación.');
    if (
      q.day &&
      new Date(q.day + 'T00:00:00Z').toJSON()?.slice(0, 10) !== q.day
    )
      throw new BadRequestException('Revisa la fecha tentativa.');
    const price = q.price + (q.extra?.charge ?? 0);
    if (price > 10_000_000)
      throw new BadRequestException(
        'El precio con el adicional supera el límite.',
      );
    const terms = simulationTerms(q, product, recipe);
    const stored = recipe.ingredients;
    const offers = await this.offers(id, q.offers);
    recipe.ingredients = recipe.ingredients.map((item, i) => {
      const next = offers[i];
      if (
        next.unit !== item.unit ||
        next.name.toLowerCase() !== item.name.toLowerCase()
      )
        throw new BadRequestException('El insumo o la unidad no coincide.');
      if (next.id === item.id) return item;
      return { ...next, quantity: item.quantity, waste: item.waste ?? 0 };
    });
    const catalog = recipe.components?.length ? await this.recipes(id) : [];
    const order = { ...q, price };
    const base = calculate(recipe, product, order, catalog);
    let totals = base;
    let priced = recipe;
    const changes = new Set<string>();
    const current = await pricingOffers(
      this.db.getPool(),
      id,
      q.replacement === undefined,
    );
    const useCurrent = q.replacement ?? true;
    if (current.length) {
      // Conservar los identificadores de consumo. Solo se estima el precio de reposición.
      const used = [recipe, ...base.preparations.map((p) => p.recipe)];
      const [root, ...parts] = replacementRecipes(used, current);
      const purchased = new Set(
        current.filter((o) => o.purchaseDay).map((o) => o.id),
      );
      root.ingredients = root.ingredients.map((item, i) =>
        stored[i].id !== item.id && !purchased.has(item.id)
          ? recipe.ingredients[i]
          : item,
      );
      [root, ...parts].forEach((r, index) =>
        r.ingredients.forEach((item, i) => {
          if (item.cents !== used[index].ingredients[i].cents)
            changes.add(item.name);
        }),
      );
      if (useCurrent && changes.size) {
        priced = root;
        totals = calculate(root, product, order, parts);
      }
    }
    if (
      q.save &&
      q.expectedCost !== undefined &&
      q.expectedCost !== totals.cost
    )
      throw new ConflictException({
        code: 'QUOTE_COST_CHANGED',
        message: 'Cambió el costo. Vuelve a calcular antes de guardar.',
      });
    let client = q.client;
    if (q.customer) {
      const [record] = await this.rows<{ name: string }>(
        'SELECT name FROM business_customers WHERE business_id=$1 AND id=$2 AND id <> business_id',
        [id, q.customer],
      );
      if (!record)
        throw new BadRequestException('Revisa el cliente seleccionado.');
      client = record.name;
    }
    const photo = q.save && q.photo ? await this.preparePhoto(q) : null;
    const snapshot = {
      ...(terms && { simulation: terms }),
      ...(changes.size && {
        pricing: {
          names: [...changes],
          original: base.cost,
          replacement: useCurrent,
        },
      }),
      ...(q.extra && { extra: q.extra }),
      ...(q.notes && { notes: q.notes }),
      ...(client && { client }),
      ...(q.customer && { customer: q.customer }),
      ...(q.day && { day: q.day }),
      ...(photo && { reference: true }),
      product,
      recipe: priced,
      quantity: q.quantity,
      price,
      goal: q.goal,
      ...totals,
    };
    return { id, snapshot, photo };
  }
  async quote(owner: string, q: QuoteDto) {
    const { id, snapshot, photo } = await this.prepareQuote(owner, q);
    const result = { ...snapshot, shopping: shopping(snapshot) };
    if (!q.save) return result;
    const [saved] = await this.rows<{ id: string; created_at: Date }>(
      'INSERT INTO business_quotes(business_id,product,snapshot,photo) VALUES ($1,$2,$3,$4) RETURNING id,created_at',
      [id, q.product, JSON.stringify(snapshot), photo],
    );
    return { ...result, ...saved };
  }
}
