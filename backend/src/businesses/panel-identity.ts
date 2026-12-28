import { currentBusinessId } from './business-context';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Pool } from 'pg';
import sharp from 'sharp';
import type { PanelIdentityDto } from './dto/business.dto';

export type PanelIdentity = {
  revision: number;
  name: string;
  theme: string;
  logo: string | null;
};

async function thumbnail(encoded: string, fromCatalog: boolean) {
  try {
    const raw = Buffer.from(encoded, 'base64');
    const image = sharp(raw, { limitInputPixels: 24000000 });
    const { format } = await image.metadata();
    if (!format || !(fromCatalog ? ['webp'] : ['jpeg', 'png']).includes(format))
      throw Error();
    return (
      await image
        .rotate()
        .resize(160, 160, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 87 })
        .toBuffer()
    ).toString('base64');
  } catch {
    throw new BadRequestException(
      'Elige un logotipo PNG o JPEG válido de hasta 675 kB.',
    );
  }
}

export async function savePanelIdentity(
  pool: Pool,
  owner: string,
  d: PanelIdentityDto,
) {
  let logo: string | null = null;
  if (d.action === 'catalog') {
    const {
      rows: [catalog],
    } = await pool.query<{ logo: string }>(
      `SELECT c.logo FROM businesses b JOIN business_catalogs c ON c.business_id=b.id
 WHERE b.id=${currentBusinessId} AND c.version=$2 AND soma_access($1,'business') IN ('legacy','web')`,
      [owner, d.catalogVersion],
    );
    if (!catalog?.logo)
      throw new ConflictException(
        'El logo del catálogo cambió. Actualiza el panel.',
      );
    logo = await thumbnail(catalog.logo, true);
  } else if (d.action === 'upload') logo = await thumbnail(d.logo!, false);
  const {
    rows: [updated],
  } = await pool.query<{ identity: PanelIdentity }>(
    `
 UPDATE businesses SET panel_identity=jsonb_build_object(
 'revision',$2::int+1,'name',$3::text,'theme',$4::text,
 'logo',CASE WHEN $5::boolean THEN panel_identity->>'logo' ELSE $6::text END)
 WHERE id=${currentBusinessId} AND coalesce((panel_identity->>'revision')::int,0)=$2
 RETURNING panel_identity AS identity`,
    [owner, d.revision, d.name, d.theme, d.action === 'keep', logo],
  );
  if (!updated)
    throw new ConflictException(
      'El panel cambió. Ciérralo y actualiza antes de volver a guardar.',
    );
  return updated.identity;
}
