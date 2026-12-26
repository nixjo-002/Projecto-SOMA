import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import sharp from 'sharp';
import { DatabaseService } from '../database.service';
import type {
  OfferDto,
  RecipeDto,
  ProductDto,
  QuoteDto,
} from './dto/business.dto';
import { calculate, type Recipe } from './costing';

type Offer = OfferDto & { id: string };
type Product = Omit<ProductDto, 'photo' | 'recipe'> & {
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
    const [shop] = await this.rows<Business>(
      'SELECT id,name FROM businesses WHERE owner_id=$1',
      [owner],
    );
    return shop ?? null;
  }
  private async business(owner: string) {
    const shop = await this.summary(owner);
    if (!shop) throw new NotFoundException('Primero crea tu negocio.');
    return shop.id;
  }
  async create(owner: string, name: string) {
    const [shop] = await this.rows<Business>(
      'INSERT INTO businesses(owner_id,name) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id,name',
      [owner, name],
    );
    if (!shop)
      throw new ConflictException(
        'Ya tienes un negocio. Actualiza la pantalla.',
      );
    return shop;
  }
  async dashboard(owner: string) {
    const shop = await this.summary(owner);
    if (!shop) return { shop: null };
    const args = [shop.id];
    const [offers, recipes, products, quotes] = await Promise.all([
      this.rows<Offer & { created_at: Date }>(
        'SELECT id,name,supplier,unit,size,cents,created_at FROM business_offers WHERE business_id=$1 ORDER BY created_at DESC',
        args,
      ),
      this.rows<Recipe & { id: string }>(
        'SELECT id,name,portions,active,waiting,hourly,extras,steps,ingredients FROM business_recipes WHERE business_id=$1 ORDER BY created_at DESC',
        args,
      ),
      this.rows<Product & { pictured: boolean }>(
        'SELECT id,name,recipe,portions,packaging,price,photo IS NOT NULL AS pictured FROM business_products WHERE business_id=$1 ORDER BY created_at DESC',
        args,
      ),
      this.rows<{ id: string; created_at: Date; snapshot: unknown }>(
        'SELECT id,created_at,snapshot FROM business_quotes WHERE business_id=$1 ORDER BY created_at DESC LIMIT 50',
        args,
      ),
    ]);
    return { shop, offers, recipes, products, quotes };
  }
  async offer(owner: string, o: OfferDto) {
    const id = await this.business(owner);
    return (
      await this.rows<{ id: string }>(
        'INSERT INTO business_offers(business_id,name,supplier,unit,size,cents) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [id, o.name, o.supplier, o.unit, o.size, o.cents],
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
  async recipe(owner: string, r: RecipeDto) {
    const id = await this.business(owner);
    const offers = await this.offers(
      id,
      r.ingredients.map((i) => i.offer),
    );
    const ingredients = offers.map((o, i) => ({
      ...o,
      quantity: r.ingredients[i].quantity,
    }));
    return (
      await this.rows<{ id: string }>(
        'INSERT INTO business_recipes(business_id,name,portions,active,waiting,hourly,extras,steps,ingredients) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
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
        ],
      )
    )[0];
  }
  private async findRecipe(id: string, key: string) {
    const [recipe] = await this.rows<Recipe>(
      'SELECT id,name,portions,active,waiting,hourly,extras,steps,ingredients FROM business_recipes WHERE business_id=$1 AND id=$2',
      [id, key],
    );
    if (!recipe) throw new BadRequestException('Receta no disponible.');
    return recipe;
  }
  async product(owner: string, p: ProductDto) {
    const id = await this.business(owner);
    if (p.recipe) await this.findRecipe(id, p.recipe);
    let photo: Buffer | null = null;
    if (p.photo) {
      try {
        const input = Buffer.from(p.photo, 'base64');
        if (input.subarray(0, 3).toString('hex') !== 'ffd8ff')
          throw new Error();
        photo = await sharp(input, { limitInputPixels: 24000000 })
          .rotate()
          .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
          .jpeg()
          .toBuffer();
      } catch {
        throw new BadRequestException('Selecciona otra foto JPEG.');
      }
    }
    return (
      await this.rows<{ id: string }>(
        'INSERT INTO business_products(business_id,name,recipe,portions,price,packaging,photo) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        [id, p.name, p.recipe ?? null, p.portions, p.price, p.packaging, photo],
      )
    )[0];
  }
  async photo(owner: string, key: string) {
    const [row] = await this.rows<{ photo: Buffer }>(
      'SELECT photo FROM business_products WHERE business_id=$1 AND id=$2 AND photo IS NOT NULL',
      [await this.business(owner), key],
    );
    if (!row) throw new NotFoundException();
    return { photo: row.photo.toString('base64') };
  }
  async link(owner: string, key: string, recipe: string) {
    const id = await this.business(owner);
    await this.findRecipe(id, recipe);
    const [row] = await this.rows<{ id: string }>(
      'UPDATE business_products SET recipe=$3 WHERE business_id=$1 AND id=$2 AND recipe IS NULL RETURNING id',
      [id, key, recipe],
    );
    if (!row)
      throw new ConflictException('Producto no disponible o ya vinculado.');
    return row;
  }
  async quote(owner: string, q: QuoteDto) {
    const id = await this.business(owner);
    const [product] = await this.rows<Product>(
      'SELECT id,name,recipe,portions,packaging,price FROM business_products WHERE business_id=$1 AND id=$2',
      [id, q.product],
    );
    if (!product?.recipe)
      throw new BadRequestException('Vincula una receta primero.');
    const recipe = await this.findRecipe(id, product.recipe);
    if (q.offers.length !== recipe.ingredients.length)
      throw new BadRequestException('Revisa los insumos.');
    const offers = await this.offers(id, q.offers);
    recipe.ingredients = recipe.ingredients.map((item, i) => {
      const next = offers[i];
      if (
        next.unit !== item.unit ||
        next.name.toLowerCase() !== item.name.toLowerCase()
      )
        throw new BadRequestException('El insumo o la unidad no coincide.');
      return { ...next, quantity: item.quantity };
    });
    const snapshot = {
      product,
      recipe,
      quantity: q.quantity,
      price: q.price,
      goal: q.goal,
      ...calculate(recipe, product, q),
    };
    // Las ofertas y recetas son inmutables. El cliente solo elige sus identificadores.
    if (q.save)
      await this.db
        .getPool()
        .query(
          'INSERT INTO business_quotes(business_id,product,snapshot) VALUES ($1,$2,$3)',
          [id, q.product, JSON.stringify(snapshot)],
        );
    return snapshot;
  }
}
