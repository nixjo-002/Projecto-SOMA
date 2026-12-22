import { Injectable, Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database.service';
import { ChargesService } from '../charges/charges.service';
import { NotificationQueueService } from '../notifications/notification-queue.service';
import { advanceFeeDisplay } from '../notifications/notification-automation.service';
import { checkOverdue } from '../notifications/fine-utils';
import { buildBalanceReplyMessage, payToFromConfig, BalanceReplyPerson } from '../messaging/message-catalog';
import { ContactRow, phoneKey, recipientsFromRow } from '../messaging/recipients';
import { greetingNameSql } from '../common/member-name';
import { openGroupSql } from '../groups/group-closed';
import { BalanceCharge, isBalanceQuestion, summarizeBalance } from './balance-inquiry';
import { isGroupChat } from './loan-inquiry.service';

/** Una respuesta por teléfono cada tantos minutos (lo que llegue antes solo se registra). */
export const BALANCE_REPLY_EVERY_MINUTES = 10;
/** Y como mucho tantas al día por teléfono. */
export const BALANCE_REPLIES_PER_DAY = 6;

export type BalanceInquiryOutcome = 'replied' | 'repeated' | 'unknown_sender';

interface MemberRow extends ContactRow {
    group_id: string;
    group_name: string;
    modules_config: unknown;
    status: string;
    member_name: string;
}

const EC_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
const ecDay = (d: Date): string => EC_DAY.format(d);
const ecMonthKey = (d: Date): string => ecDay(d).slice(0, 7);

/**
 * «Saldo» por WhatsApp (docs/saldo-por-whatsapp.md). Por chat privado, el socio pregunta cuánto
 * debe y SOMA le responde con lo atrasado (multa al día incluida) y su próximo pago, por cada
 * persona por la que responde ese teléfono (la misma regla que los recordatorios), en cada grupo
 * abierto. Un número que no es de ningún socio no recibe nada.
 */
@Injectable()
export class BalanceInquiryService {
    private readonly logger = new Logger(BalanceInquiryService.name);

    constructor(
        private readonly db: DatabaseService,
        private readonly charges: ChargesService,
        private readonly queue: NotificationQueueService,
    ) { }

    /** `null` si el texto no pregunta el saldo (o vino de un grupo): sigue el flujo normal. */
    async handle(input: { phone: string; text: string; textMessageId: string | null; chatJid?: string | null }): Promise<BalanceInquiryOutcome | null> {
        if (isGroupChat(input.chatJid) || !isBalanceQuestion(input.text)) return null;
        try {
            return await this.respond(input);
        } catch (error) {
            this.logger.error(`No se pudo responder el saldo de ${input.phone}`, error as Error);
            return null;
        }
    }

    private async respond(input: { phone: string; textMessageId: string | null }): Promise<BalanceInquiryOutcome> {
        const key = phoneKey(input.phone);
        const rows = await this.membersAnsweredBy(key);
        if (!rows.length) return 'unknown_sender';

        const recent = await this.db.query(
            `SELECT COUNT(*) FILTER (WHERE created_at > NOW() - make_interval(mins => $2::int))::int AS recent,
                    COUNT(*)::int AS today
               FROM notification_logs
              -- Mismo número escrito 09… o 5939… (phoneKey).
              WHERE subtype = 'balance_inquiry'
                AND regexp_replace(regexp_replace(phone, '\\D', '', 'g'), '^0(9)', '593\\1') = $1
                AND created_at > NOW() - INTERVAL '24 hours'`,
            [key, BALANCE_REPLY_EVERY_MINUTES],
        );
        const counts = recent.rows[0] as { recent: number; today: number } | undefined;
        if ((counts?.recent ?? 0) > 0 || (counts?.today ?? 0) >= BALANCE_REPLIES_PER_DAY) return 'repeated';

        const byGroup = new Map<string, MemberRow[]>();
        for (const row of rows) byGroup.set(row.group_id, [...(byGroup.get(row.group_id) ?? []), row]);
        for (const [groupId, members] of byGroup) {
            await this.replyForGroup(groupId, members, input, key);
        }
        return 'replied';
    }

    /** Socios de grupos abiertos cuyos avisos llegan a este teléfono (propios o como jefe/responsable). */
    private async membersAnsweredBy(key: string): Promise<MemberRow[]> {
        const res = await this.db.query(
            `SELECT gm.group_id, g.name AS group_name, g.modules_config, gm.status,
                    gm.user_id, ${greetingNameSql('u')} AS first_name, u.is_soma, u.telefono, gm.notification_mode,
                    h.id AS head_id, ${greetingNameSql('h')} AS head_first_name, h.telefono AS head_telefono,
                    -- Una cuenta adicional ya se llama «Cuenta Mateo de Ana»: sin apellido detrás.
                    CASE WHEN to_jsonb(u)->>'account_owner_id' IS NOT NULL THEN trim(u.first_name)
                         ELSE trim(concat_ws(' ', trim(u.first_name), trim(u.second_name))) END AS member_name
               FROM group_members gm
               JOIN users u ON u.id = gm.user_id
               JOIN savings_groups g ON g.id = gm.group_id
               LEFT JOIN users h ON h.id = gm.family_head_id
              WHERE gm.status IN ('active', 'suspended') AND ${openGroupSql('g')}
                AND (regexp_replace(coalesce(u.telefono, ''), '\\D', '', 'g') <> '' OR h.id IS NOT NULL)
              ORDER BY g.cycle_year, gm.joined_at`,
            [],
        );
        return (res.rows as MemberRow[]).filter((row) => recipientsFromRow(row).some((r) => r.phoneKey === key));
    }

    private async replyForGroup(groupId: string, members: MemberRow[], input: { phone: string; textMessageId: string | null }, key: string): Promise<void> {
        const now = new Date();
        const monthKey = ecMonthKey(now);
        const today = ecDay(now);
        const config = (members[0].modules_config ?? {}) as { fees?: { paymentDayOfMonth?: unknown } };
        const userIds = members.map((m) => m.user_id);
        const chargeRes = await this.db.query(
            `SELECT * FROM charges WHERE group_id = $1 AND user_id = ANY($2::uuid[]) AND status IN ('pending', 'partial')`,
            [groupId, userIds],
        );
        const balanceCharges: BalanceCharge[] = [];
        for (const charge of chargeRes.rows as Array<Record<string, unknown>>) {
            const base = Number(charge.amount) - (Number(charge.paid_amount || 0) - Number(charge.fine_amount || 0));
            const realDue = charge.due_date ? new Date(charge.due_date as Date) : null;
            // Atrasado = ya pasó su fecha (la gestión o el capital consolidado también, aunque no multen).
            const overdue = !!realDue && ecDay(realDue) < today;
            const fines = checkOverdue({ type: String(charge.type), status: String(charge.status), due_date: realDue as Date, interest_waived: charge.interest_waived as boolean }, now);
            const fine = fines ? await this.charges.liveFineForCharge(this.db as unknown as PoolClient, charge, groupId, now) : 0;
            // La cuota de diciembre adelantada se anuncia con la fecha de enero mientras no pase.
            const shown = advanceFeeDisplay(charge as { type: string; part?: number; period?: string; due_date: Date }, monthKey, config.fees?.paymentDayOfMonth);
            const shownDue = shown?.dueDate ? new Date(shown.dueDate) : null;
            const dueDate = shownDue && ecDay(shownDue) >= today ? shownDue : realDue;
            balanceCharges.push({ userId: String(charge.user_id), base: Math.max(0, base), fine, overdue, dueDate });
        }

        // Quien escribió va primero; si escribe por otros (jefe, responsable de SOMA), se le saluda a él.
        const ordered = [...members].sort((a, b) => Number(phoneKey(b.telefono) === key && !b.is_soma) - Number(phoneKey(a.telefono) === key && !a.is_soma));
        const own = ordered.find((m) => phoneKey(m.telefono) === key && !m.is_soma);
        const readerName = own ? (own.first_name || '').trim() : (ordered[0].head_first_name || '').trim();
        const people: BalanceReplyPerson[] = ordered.map((m) => {
            const summary = summarizeBalance(m.user_id, balanceCharges, m.status === 'suspended');
            return {
                name: m.is_soma ? 'SOMA' : m.member_name,
                isReader: m === own,
                overdue: summary.overdue,
                overdueFine: summary.overdueFine,
                next: summary.next,
                suspendedTotal: summary.suspendedTotal,
            };
        });
        const text = buildBalanceReplyMessage({
            firstName: readerName || 'socio',
            groupName: members[0].group_name,
            people,
            payTo: payToFromConfig(members[0].modules_config),
        });
        const receiptKey = `balance:${input.textMessageId ?? `${key}:${now.getTime()}`}:${groupId}`;
        const log = await this.db.query(
            `INSERT INTO notification_logs (group_id, user_id, phone, category, subtype, message, status, receipt_key)
             VALUES ($1, $2, $3, 'custom', 'balance_inquiry', $4, 'queued', $5)
             ON CONFLICT (receipt_key) WHERE receipt_key IS NOT NULL DO NOTHING
             RETURNING id`,
            [groupId, (own ?? ordered[0]).user_id, input.phone, text, receiptKey],
        );
        const logId = (log.rows[0] as { id: string } | undefined)?.id;
        if (logId) await this.queue.enqueue(input.phone, text, async () => { }, { priority: 'high', logIds: [logId] });
    }
}
