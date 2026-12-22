import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { fullNameSql } from '../common/member-name';
import { evaluateOpenCharges } from './open-charges';
import { ChargesService } from './charges.service';
import { buildMemberStatement, StatementAllocationRow, StatementChargeRow, StatementLoanRow, StatementTransferRow } from './member-statement';
import { renderMemberStatementPdf } from './member-statement-pdf';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Estado de cuenta del socio en PDF (docs/estado-de-cuenta.md). Solo lee: no escribe nada. */
@Injectable()
export class MemberStatementService {
    constructor(
        private readonly db: DatabaseService,
        private readonly charges: ChargesService,
    ) {}

    async pdfFor(userId: string, groupSlugOrId: string, now: Date = new Date()): Promise<{ file: Buffer; filename: string }> {
        const groupRes = await this.db.query(
            `SELECT g.id, g.name, g.cycle_year, g.modules_config, gm.status AS member_status, ${fullNameSql('u')} AS member_name
               FROM savings_groups g
               JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = $2
               JOIN users u ON u.id = gm.user_id
              WHERE ${UUID.test(groupSlugOrId) ? 'g.id = $1::uuid' : 'g.slug = $1'}`,
            [groupSlugOrId, userId],
        );
        const group = groupRes.rows[0] as {
            id: string; name: string; cycle_year: number;
            modules_config: { fees?: { paymentDayOfMonth?: unknown } } | null; member_status: string; member_name: string;
        } | undefined;
        if (!group) {
            const exists = await this.db.query(`SELECT 1 FROM savings_groups WHERE ${UUID.test(groupSlugOrId) ? 'id = $1::uuid' : 'slug = $1'}`, [groupSlugOrId]);
            if (exists.rows.length) throw new ForbiddenException('No perteneces a este grupo');
            throw new NotFoundException('Grupo no encontrado');
        }

        const [chargeRes, allocationRes, transferRes, loanRes] = await Promise.all([
            this.db.query(`SELECT * FROM charges WHERE group_id = $1 AND user_id = $2`, [group.id, userId]),
            this.db.query(
                `SELECT va.voucher_id, v.date AS paid_on, v.transaction_id, v.bank_name, v.amount AS voucher_amount,
                        va.charge_id, va.amount, va.fine_amount
                   FROM voucher_allocations va
                   JOIN vouchers v ON v.id = va.voucher_id
                   JOIN charges c ON c.id = va.charge_id
                  WHERE c.group_id = $1 AND c.user_id = $2
                  ORDER BY v.date, va.created_at`,
                [group.id, userId],
            ),
            this.db.query(
                `SELECT t.to_charge_id, t.amount, t.fine_amount, t.date, (t.from_user_id = t.to_user_id) AS own
                   FROM internal_transfers t
                  WHERE t.group_id = $1 AND t.to_user_id = $2`,
                [group.id, userId],
            ),
            this.db.query(
                `SELECT id, amount, created_at, term_months, interest_rate FROM loans WHERE group_id = $1 AND user_id = $2`,
                [group.id, userId],
            ),
        ]);
        const chargeRows = chargeRes.rows as Array<Record<string, unknown>>;
        const open = await evaluateOpenCharges(this.charges, this.db, group.id, chargeRows, group.modules_config?.fees?.paymentDayOfMonth, now);
        const suspended = group.member_status === 'suspended';
        const statement = buildMemberStatement({
            charges: chargeRows as unknown as StatementChargeRow[],
            allocations: allocationRes.rows as StatementAllocationRow[],
            transfers: transferRes.rows as StatementTransferRow[],
            loans: loanRes.rows as StatementLoanRow[],
            open,
            userId,
            suspended,
        });
        const file = await renderMemberStatementPdf(
            { memberName: group.member_name, groupName: group.name, cycleYear: Number(group.cycle_year), generatedAt: now, suspended },
            statement,
        );
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(now);
        return { file, filename: `estado-de-cuenta-${group.cycle_year}-${day}.pdf` };
    }
}
