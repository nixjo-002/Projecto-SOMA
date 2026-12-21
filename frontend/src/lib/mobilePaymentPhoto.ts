import sharp from 'sharp';

// Mantiene el límite habitual de 1 MB de batch-pay, incluso al codificar en base64.
export async function paymentPhoto(input: unknown): Promise<string | null> {
  if (typeof input !== 'string' || input.length > 6990508 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input)) return null;
  const bytes = Buffer.from(input, 'base64');
  if (bytes.length > 5242880 || bytes.toString('base64') !== input) return null;
  try {
    const source = sharp(bytes, { limitInputPixels: 50000000 });
    const { format, pages } = await source.metadata();
    if (!format || !['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) !== 1) return null;
    for (const size of [2000, 1440, 1080]) {
      const jpeg = await source.clone().rotate().flatten({ background: 'white' })
        .resize(size, size, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
      if (jpeg.length <= 614400) return jpeg.toString('base64');
    }
  } catch {
    return null;
  }
  return null;
}
