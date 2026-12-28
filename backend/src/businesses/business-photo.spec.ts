import { BusinessesController } from './businesses.controller';
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { DatabaseService } from '../database.service';
import { BusinessesService } from './businesses.service';
import { CatalogService } from './catalog.service';

const query = jest.fn<Promise<{ rows: object[] }>, [string, unknown[]]>();
const db = { getPool: () => ({ query }) } as unknown as DatabaseService;

it('conserva el encuadre en la ficha y reduce solo la miniatura', async () => {
  const service = new BusinessesService(db);
  const input = await sharp({
    create: { width: 1200, height: 2400, channels: 3, background: 'white' },
  })
    .jpeg()
    .toBuffer();
  query
    .mockResolvedValueOnce({ rows: [{ id: 'shop' }] })
    .mockResolvedValueOnce({ rows: [{ id: 'item' }] });
  await service.product('owner', {
    name: 'Pan',
    portions: 1,
    packaging: 0,
    price: 120,
    photo: input.toString('base64'),
  });
  const photo = query.mock.calls[1][1][6] as Buffer;
  expect(await sharp(photo).metadata()).toMatchObject({
    width: 800,
    height: 1600,
  });
  query
    .mockResolvedValueOnce({ rows: [{ id: 'shop' }] })
    .mockResolvedValueOnce({ rows: [{ photo }] });
  const small = await service.photo('owner', 'item', 'business_products', true);
  expect(
    await sharp(Buffer.from(small.photo, 'base64')).metadata(),
  ).toMatchObject({ width: 160, height: 320 });
});

it('entrega tarjetas ligeras sin degradar la foto principal', async () => {
  const env = process.env.SOMA_LOCAL_CATALOG;
  process.env.SOMA_LOCAL_CATALOG = '1';
  try {
    const photo = await sharp(randomBytes(1200 * 800 * 3), {
      raw: { width: 1200, height: 800, channels: 3 },
    })
      .jpeg()
      .toBuffer();
    query.mockResolvedValue({ rows: [{ photo }] });
    const service = new CatalogService(db);
    const thumb = await service.photo('shop', 'item', 'thumb');
    expect(await sharp(thumb).metadata()).toMatchObject({
      width: 180,
      height: 120,
    });
    const card = await service.photo('shop', 'item', 'card');
    expect(card.length).toBeLessThan(photo.length);
    expect(await sharp(card).metadata()).toMatchObject({
      width: 960,
      height: 640,
    });
    expect(await service.photo('shop', 'item')).toBe(photo);
  } finally {
    if (env === undefined) delete process.env.SOMA_LOCAL_CATALOG;
    else process.env.SOMA_LOCAL_CATALOG = env;
  }
});

it('limita la referencia del taller al negocio actual y conserva su proporción', async () => {
  const service = new BusinessesService(db);
  const controller = new BusinessesController(service);
  const photo = await sharp({
    create: { width: 900, height: 600, channels: 3, background: 'white' },
  })
    .jpeg()
    .toBuffer();
  query
    .mockResolvedValueOnce({ rows: [{ id: 'shop' }] })
    .mockResolvedValueOnce({ rows: [{ photo }] });
  const user = { sub: 'owner', role: 'user' as const };
  const small = await controller.quoteThumbnail(user, 'quote');
  expect(query).toHaveBeenLastCalledWith(
    expect.stringContaining(
      'FROM business_quotes WHERE business_id=$1 AND id=$2',
    ),
    ['shop', 'quote'],
  );
  expect(
    await sharp(Buffer.from(small.photo, 'base64')).metadata(),
  ).toMatchObject({ width: 320, height: 213 });
  query
    .mockResolvedValueOnce({ rows: [{ id: 'shop' }] })
    .mockResolvedValueOnce({ rows: [] });
  await expect(controller.quoteThumbnail(user, 'other')).rejects.toMatchObject({
    status: 404,
  });
});
