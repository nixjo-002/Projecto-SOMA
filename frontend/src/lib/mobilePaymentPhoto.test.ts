import { expect, it } from 'vitest';
import sharp from 'sharp';
import { paymentPhoto } from './mobilePaymentPhoto';
import { bodyLimitFor } from './requestBody';

it('normaliza la evidencia, quita metadatos y cabe dentro del límite de pagos', async () => {
  const input = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: '#ffffff' } })
    .withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const photo = await paymentPhoto(input.toString('base64'));
  expect(photo).toBeTruthy();
  expect(photo!.length).toBeLessThanOrEqual(819200);
  const result = await sharp(Buffer.from(photo!, 'base64')).metadata();
  expect(result.format).toBe('jpeg');
  expect(result.height).toBe(2000);
  expect(result.exif).toBeUndefined();
});

it('rechaza archivos no válidos y limita la excepción de tamaño al formulario', async () => {
  expect(await paymentPhoto(Buffer.from('<svg/>').toString('base64'))).toBeNull();
  expect(await paymentPhoto('a'.repeat(6990509))).toBeNull();
  expect(await paymentPhoto('bad!')).toBeNull();
  expect(bodyLimitFor('/api/mobile/manage/groups/caja/payment/aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa')).toBe(8 * 1024 * 1024);
  expect(bodyLimitFor('/api/mobile/manage/groups/caja/cash')).toBe(1024 * 1024);
});
