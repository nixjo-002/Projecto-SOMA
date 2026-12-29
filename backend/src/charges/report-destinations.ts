import { adminFeePayoutsReady } from '../capital/admin-fee-advances';
import { rowsOf, type Queryable } from '../capital/group-cash';
import { SOMA_FINES_ROWS_SQL, somaFinesConfig } from '../capital/soma-fines';
import { fullNameSql } from '../common/member-name';
import { adminFeePayoutConfig } from './admin-fee-payout';

// El cargo de gestión pertenece al mes facturado. Las multas se reconocen
// por fecha de cobro en Ecuador, igual que los movimientos del informe.
export async function reportDestinations(
  db: Queryable,
  groupId: string,
  year: number,
  modules: unknown,
) {
  const config = adminFeePayoutConfig(modules);
  const fines = await db.query(
    `SELECT to_char(s.at - interval '5 hours','YYYY-MM-DD') AS day,
            s.amount, s.charge_type AS concept, s.via, ${fullNameSql('u')} AS member
       FROM (${SOMA_FINES_ROWS_SQL}) s
       LEFT JOIN users u ON u.id=s.user_id
      WHERE s.at >= $2::timestamp AND s.at < $3::timestamp
      ORDER BY s.at DESC, s.id`,
    [groupId, year + '-01-01 05:00', year + 1 + '-01-01 05:00'],
  );
  const result = {
    fines: fines.rows,
    toFund: somaFinesConfig(modules).enabled,
  };
  if (!(await adminFeePayoutsReady(db))) return result;

  const [destination] = config.enabled
    ? rowsOf<{ name: string }>(
        await db.query(
          `SELECT ${fullNameSql('u')} AS name FROM personal_profiles p
             JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND p.is_active`,
          [config.recipientUserId],
        ),
      )
    : [];

  const unassigned = await db.query(
    `SELECT c.period, sum(c.amount) AS total,
            sum(least(c.amount, greatest(0, coalesce(c.paid_amount,0)-coalesce(c.fine_amount,0)))) AS paid,
            to_char(min(c.due_date) - interval '5 hours' + interval '1 day','YYYY-MM-DD') AS cut
       FROM charges c
      WHERE c.group_id=$1 AND c.type='adminFee' AND c.amount>0
        AND NOT EXISTS (SELECT 1 FROM admin_fee_payout_items i
                        WHERE i.charge_id=c.id AND i.reversed_at IS NULL)
      GROUP BY c.period ORDER BY c.period`,
    [groupId],
  );
  const payouts = await db.query(
    `SELECT p.period, to_char(p.paid_on,'YYYY-MM-DD') AS day, p.total,
            p.paid_total AS paid, p.covered_savings AS savings, p.covered_fund AS fund,
            ${fullNameSql('u')} AS recipient, coalesce(a.outstanding,0) AS outstanding,
            coalesce(t.kind='income' AND t.user_id=p.recipient_user_id AND t.amount=p.total,false) AS matched
       FROM admin_fee_payouts p
       LEFT JOIN users u ON u.id=p.recipient_user_id
       LEFT JOIN personal_transactions t ON t.id=p.personal_transaction_id
       LEFT JOIN (SELECT payout_id, sum(deficit) AS outstanding FROM admin_fee_advances
                   WHERE group_id=$1 GROUP BY payout_id) a ON a.payout_id=p.id
      WHERE p.group_id=$1 AND p.reversed_at IS NULL
      ORDER BY p.paid_on DESC, p.id`,
    [groupId],
  );
  const receipts = await db.query(
    `SELECT c.period, to_char(r.at - interval '5 hours','YYYY-MM-DD') AS day,
            r.via, sum(r.base) AS amount
       FROM charges c JOIN (
         SELECT va.charge_id, v.date AS at, va.amount-coalesce(va.fine_amount,0) AS base, 'payment' AS via
           FROM voucher_allocations va JOIN vouchers v ON v.id=va.voucher_id
         UNION ALL
         SELECT to_charge_id,date,amount-coalesce(fine_amount,0),'savings'
           FROM internal_transfers WHERE group_id=$1
       ) r ON r.charge_id=c.id
      WHERE c.group_id=$1 AND c.type='adminFee' AND r.base>0
      GROUP BY 1,2,3 ORDER BY 2 DESC,1`,
    [groupId],
  );
  return {
    ...result,
    administration: {
      automatic: config.enabled,
      since: config.since,
      recipient: destination?.name ?? null,
      unsettled: unassigned.rows,
      payouts: payouts.rows,
      receipts: receipts.rows,
    },
  };
}
