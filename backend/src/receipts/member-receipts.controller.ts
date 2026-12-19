import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { IsBase64, MaxLength } from 'class-validator';
import { randomUUID } from 'crypto';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { DatabaseService } from '../database.service';
import { ReceiptsWebhookService } from './receipts-webhook.service';
import { toLocalEcuadorPhone } from './phone-resolution.service';

class MemberReceiptDto {
  @IsBase64()
  @MaxLength(6990508)
  imageBase64: string;
}

export function receiptMime(image: Buffer) {
  if (image.length > 5242880) throw new BadRequestException('Máximo 5 MB.');
  if (image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    return 'image/png';
  if (image.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (
    image.toString('ascii', 0, 4) === 'RIFF' &&
    image.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp';
  throw new BadRequestException('Usa un comprobante PNG, JPEG o WebP.');
}

@Roles('user')
@Controller('member-receipts')
export class MemberReceiptsController {
  constructor(
    private readonly db: DatabaseService,
    private readonly receipts: ReceiptsWebhookService,
  ) {}

  private async member(userId: string, groupId: string) {
    const result = await this.db.query(
      `SELECT u.telefono, u.whatsapp_verified, g.slug FROM group_members gm
             JOIN users u ON u.id = gm.user_id JOIN savings_groups g ON g.id = gm.group_id
             WHERE gm.user_id = $1 AND gm.group_id = $2`,
      [userId, groupId],
    );
    const row = result.rows[0] as
      | { telefono: string; whatsapp_verified: boolean; slug: string }
      | undefined;
    if (!row) throw new ForbiddenException('No perteneces al grupo.');
    return row;
  }

  @Get(':group')
  async history(
    @CurrentUser() user: AuthUser,
    @Param('group', ParseUUIDPipe) group: string,
  ) {
    await this.member(user.sub, group);
    const result = await this.db.query(
      `SELECT id, received_at, CASE WHEN voucher_id IS NOT NULL THEN 'applied'
             WHEN dismissed_at IS NOT NULL THEN 'dismissed' WHEN processed_at IS NULL THEN 'processing'
             ELSE 'review' END AS status FROM whatsapp_receipt_intakes
             WHERE message_id LIKE $1 ORDER BY received_at DESC LIMIT 30`,
      [`mobile:${user.sub}:${group}:%`],
    );
    return result.rows as { id: string; received_at: Date; status: string }[];
  }

  @Post(':group')
  async send(
    @CurrentUser() user: AuthUser,
    @Param('group', ParseUUIDPipe) group: string,
    @Body() dto: MemberReceiptDto,
  ) {
    const member = await this.member(user.sub, group);
    const local = toLocalEcuadorPhone(member.telefono);
    if (!member.whatsapp_verified || !/^09\d{8}$/.test(local))
      throw new ForbiddenException(
        'Verifica tu número de WhatsApp antes de enviar.',
      );
    const result = await this.receipts.ingest({
      messageId: `mobile:${user.sub}:${group}:${randomUUID().replaceAll('-', '').slice(0, 18)}`,
      phone: '593' + local.slice(1),
      caption: '#grupo:' + member.slug,
      imageBase64: dto.imageBase64,
      mimetype: receiptMime(Buffer.from(dto.imageBase64, 'base64')),
    });
    return { duplicate: result.deduped };
  }
}
