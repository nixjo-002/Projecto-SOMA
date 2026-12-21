import { ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import sharp from 'sharp';
import {
  attachManualPhoto,
  decodeManualPhoto,
  readManualPhoto,
} from './manual-photo';

it('rechaza archivos truncados aunque declaren una cabecera de foto', async () => {
  await expect(decodeManualPhoto('/9j/')).rejects.toThrow('no es válida');
});

it('bloquea la imagen repetida antes de cambiar el voucher', async () => {
  const input = await sharp({
    create: { width: 10, height: 10, channels: 3, background: 'white' },
  })
    .jpeg()
    .toBuffer();
  const photo = await decodeManualPhoto(input.toString('base64'));
  const query = jest
    .fn()
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{}] });
  await expect(
    attachManualPhoto({ query } as unknown as PoolClient, 'v', photo),
  ).rejects.toBeInstanceOf(ConflictException);
  expect(query).toHaveBeenNthCalledWith(
    1,
    expect.stringContaining('pg_advisory_xact_lock'),
    expect.any(Array),
  );
  expect(query).toHaveBeenCalledTimes(2);
});

it('solo permite fotos normalizadas dentro de la carpeta manual', async () => {
  const fs = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const dir = await fs.mkdtemp(tmpdir() + '/soma-photo-');
  const old = process.env.RECEIPTS_STORAGE_PATH;
  process.env.RECEIPTS_STORAGE_PATH = dir;
  try {
    await fs.mkdir(dir + '/manual');
    const name = 'a'.repeat(64) + '.jpg';
    const file = dir + '/manual/' + name;
    await fs.writeFile(file, 'demo');
    expect((await readManualPhoto(file)).toString()).toBe('demo');
    await expect(readManualPhoto(dir + '/' + name)).rejects.toMatchObject({
      status: 404,
    });
    await expect(readManualPhoto(null)).rejects.toMatchObject({ status: 404 });
    const link = dir + '/manual/' + 'b'.repeat(64) + '.jpg';
    await fs.symlink(file, link);
    await expect(readManualPhoto(link)).rejects.toMatchObject({ status: 404 });
  } finally {
    if (old === undefined) delete process.env.RECEIPTS_STORAGE_PATH;
    else process.env.RECEIPTS_STORAGE_PATH = old;
    await fs.rm(dir, { recursive: true });
  }
});
