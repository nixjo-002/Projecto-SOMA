import { memberReceipt, memberReceiptQuery } from './member-receipt-history';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBase64, IsOptional, IsUUID, MaxLength } from 'class-validator';
import { randomUUID } from 'crypto';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { DatabaseService } from '../database.service';
import { ReceiptsWebhookService } from './receipts-webhook.service';
import { PhoneResolutionService, toLocalEcuadorPhone, type DependentMatch } from './phone-resolution.service';
import { fullNameSql } from '../common/member-name';

class MemberReceiptDto {
  @IsBase64()
  @MaxLength(6990508)
  imageBase64: string;

  // «¿Por quién pagas?»: otras personas que este pago también cubre, elegidas de
  // `GET :group/people`. Sus nombres se agregan al texto del comprobante, el mismo camino
  // que cuando el socio los escribe en WhatsApp (dependent-mention.ts): no cambia ninguna
  // regla de asignación, solo dice a quién buscar.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  forUserIds?: string[];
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
    private readonly phones: PhoneResolutionService,
  ) {}

  /** Personas por las que este socio puede pagar en el grupo: las que el comprobante ya
   *  considera suyas (familia por teléfono o responsable, parientes y avalados). */
  private async candidates(userId: string, groupId: string, telefono: string): Promise<DependentMatch[]> {
    const matches = await this.phones.findByPhone(telefono, undefined, { userId, groupId });
    const match = matches.find((m) => m.userId === userId && m.groupId === groupId);
    return (match?.dependents ?? []).filter((d) => d.userId !== userId);
  }

  private async member(userId: string, groupId: string) {
    const result = await this.db.query(
      `SELECT u.telefono, u.whatsapp_verified, g.slug,
             EXISTS (SELECT 1 FROM annual_closeouts ac WHERE ac.group_id = g.id
                     AND ac.year = g.cycle_year AND ac.status = 'frozen') AS frozen
             FROM group_members gm
             JOIN users u ON u.id = gm.user_id JOIN savings_groups g ON g.id = gm.group_id
             WHERE gm.user_id = $1 AND gm.group_id = $2`,
      [userId, groupId],
    );
    const row = result.rows[0] as
      | { telefono: string; whatsapp_verified: boolean; slug: string; frozen: boolean }
      | undefined;
    if (!row) throw new ForbiddenException('No perteneces al grupo.');
    return row;
  }

  @Get(':group')
  async history(
    @CurrentUser() user: AuthUser,
    @Param('group', ParseUUIDPipe) group: string,
    @Query('receipt', new ParseUUIDPipe({ optional: true })) receipt?: string,
  ) {
    await this.member(user.sub, group);
    const result = await this.db.query(memberReceiptQuery, [
      `mobile:${user.sub}:${group}:%`,
      user.sub,
      group,
      receipt ?? null,
    ]);
    return result.rows.map(memberReceipt);
  }

  @Get(':group/people')
  async people(
    @CurrentUser() user: AuthUser,
    @Param('group', ParseUUIDPipe) group: string,
  ) {
    const member = await this.member(user.sub, group);
    const candidates = await this.candidates(user.sub, group, member.telefono);
    if (!candidates.length) return [];
    const names = await this.db.query(
      `SELECT u.id, ${fullNameSql('u')} AS name FROM users u WHERE u.id = ANY($1::uuid[])`,
      [candidates.map((c) => c.userId)],
    );
    const byId = new Map((names.rows as { id: string; name: string }[]).map((r) => [r.id, r.name]));
    return candidates
      .map((c) => ({ id: c.userId, name: byId.get(c.userId) || c.firstName }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  @Post(':group')
  async send(
    @CurrentUser() user: AuthUser,
    @Param('group', ParseUUIDPipe) group: string,
    @Body() dto: MemberReceiptDto,
  ) {
    const member = await this.member(user.sub, group);
    if (member.frozen)
      throw new BadRequestException('El ciclo ya está cerrado y no recibe comprobantes.');
    const local = toLocalEcuadorPhone(member.telefono);
    if (!member.whatsapp_verified || !/^09\d{8}$/.test(local))
      throw new ForbiddenException(
        'Verifica tu número de WhatsApp antes de enviar.',
      );
    let caption = '#grupo:' + member.slug;
    const forIds = [...new Set(dto.forUserIds ?? [])];
    if (forIds.length) {
      const candidates = await this.candidates(user.sub, group, member.telefono);
      const chosen = forIds.map((id) => candidates.find((c) => c.userId === id));
      if (chosen.some((c) => !c))
        throw new BadRequestException('Solo puedes elegir personas de tu familia en este grupo.');
      caption += '\nMi parte y pago de ' + chosen.map((c) => c!.firstName).join(', ');
    }
    const result = await this.receipts.ingest({
      messageId: `mobile:${user.sub}:${group}:${randomUUID().replaceAll('-', '').slice(0, 18)}`,
      phone: '593' + local.slice(1),
      caption,
      imageBase64: dto.imageBase64,
      mimetype: receiptMime(Buffer.from(dto.imageBase64, 'base64')),
    });
    return { duplicate: result.deduped };
  }
}
