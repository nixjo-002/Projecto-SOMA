import sharp from 'sharp';
import { BadRequestException } from '@nestjs/common';

export async function proofImage(value?: string) {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, 'base64');
    if (
      raw.subarray(0, 3).toString('hex') !== 'ffd8ff' &&
      raw.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
    )
      throw Error();
    return await sharp(raw, { limitInputPixels: 24000000 })
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new BadRequestException(
      'Selecciona un comprobante JPEG o PNG válido.',
    );
  }
}
