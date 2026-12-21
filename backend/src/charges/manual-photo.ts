import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import type { PoolClient } from 'pg';
import sharp from 'sharp';

// La imagen se adjunta a un pago confirmado manualmente. No entra en la cola OCR.
export async function decodeManualPhoto(base64: string) {
  try {
    const input = Buffer.from(base64, 'base64');
    if (
      input.length > 614400 ||
      input.subarray(0, 3).toString('hex') !== 'ffd8ff'
    )
      throw new Error();
    return await sharp(input, { limitInputPixels: 4096000 })
      .rotate()
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch {
    throw new BadRequestException('La foto del comprobante no es válida.');
  }
}

export async function attachManualPhoto(
  client: PoolClient,
  voucher: string,
  photo: Buffer,
) {
  const hash = createHash('sha256').update(photo).digest('hex');
  const directory = resolve(
    process.env.RECEIPTS_STORAGE_PATH || '/app/storage/receipts',
    'manual',
  );
  const path = resolve(directory, hash + '.jpg');
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    hash,
  ]);
  const duplicate = await client.query(
    'SELECT 1 FROM vouchers WHERE image_url = $1 LIMIT 1',
    [path],
  );
  if (duplicate.rows.length)
    throw new ConflictException(
      'Esta fotografía ya está vinculada a otro pago.',
    );
  await client.query('UPDATE vouchers SET image_url = $1 WHERE id = $2', [
    path,
    voucher,
  ]);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temp = resolve(directory, randomUUID() + '.tmp');
  try {
    await writeFile(temp, photo, { mode: 0o600, flag: 'wx' });
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

// Solo las fotografías normalizadas por attachManualPhoto. Nunca sirve una URL externa.
export async function readManualPhoto(path?: string | null) {
  const missing = new NotFoundException('Fotografía no disponible.');
  if (!path || !/^[a-f0-9]{64}\.jpg$/.test(basename(path))) throw missing;
  const expected = resolve(
    process.env.RECEIPTS_STORAGE_PATH || '/app/storage/receipts',
    'manual',
    basename(path),
  );
  if (path !== expected) throw missing;
  try {
    if ((await realpath(path)) !== expected) throw missing;
    return await readFile(expected);
  } catch {
    throw missing;
  }
}
