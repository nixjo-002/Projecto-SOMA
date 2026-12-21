import { ConflictException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import sharp from 'sharp';
import { attachManualPhoto, decodeManualPhoto } from './manual-photo';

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
  expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining('pg_advisory_xact_lock'), expect.any(Array));
  expect(query).toHaveBeenCalledTimes(2);
});
