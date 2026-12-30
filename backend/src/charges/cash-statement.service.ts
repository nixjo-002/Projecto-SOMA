import { reversalHistory } from './reversal-history';
import { BadRequestException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { serialQueries } from '../capital/serial-queries';
import { mobileLedger, mobileStatement } from './mobile-statement';
import { rowsOf, type Queryable } from '../capital/group-cash';
import {
  buildCashStatement,
  CashEntryInput,
  orderCashEntries,
} from './cash-statement';
import { fullNameSql } from '../common/member-name';
import { adminFeePayoutsReady } from '../capital/admin-fee-advances';
import { listSomaFines } from '../capital/soma-fines';
import { fromCents, toCents } from '../common/money';
import { money } from '../messaging/message-catalog';
import { periodLabel } from './admin-fee-payout';

import { paymentBreakdown, type PaymentAllocation } from './payment-breakdown';

// Los nombres llegan con mayúsculas inconsistentes: se muestran "Rosa Chicaiza".
const displayName = (name: string) =>
  name
    .toLocaleLowerCase('es')
    .replace(
      /\p{L}+/gu,
      (word) => word[0].toLocaleUpperCase('es') + word.slice(1),
    );

interface PaymentRow {
  id: string;
  amount: string;
  month: string;
  day: string;
  at: string;
  allocations: PaymentAllocation[] | null;
  notes: string | null;
}
interface SimpleRow {
  user_id?: string;
  id: string;
  amount: string;
  month: string;
  day: string;
  at: string;
  name: string | null;
  description?: string | null;
  type?: string;
  recoverable?: boolean;
  ref_id?: string | null;
}

/**
 * Estado de cuenta de la caja del grupo para un año (`cash-statement.ts` explica qué entra). Los
 * meses y días salen de las fechas tal como las corta la tarjeta del Resumen (hora del servidor),
 * para que el saldo al cerrar cada mes sea el mismo "Capital disponible".
 */
@Injectable()
export class CashStatementService {
  constructor(private readonly db: DatabaseService) {}

  getMobileReport(groupId: string, year: number) {
    return this.readCycle(groupId, (db, read) =>
      mobileStatement(db, groupId, year, read),
    );
  }

  getWithReversals(groupId: string, year: number) {
    return this.readCycle(groupId, async (db, read) => {
      const { ledger } = await mobileLedger(db, groupId, year, read);
      const audit = await reversalHistory(db, groupId, null);
      return { ...ledger, reversals: audit.rows };
    });
  }

  private async readCycle<T>(
    groupId: string,
    load: (db: Queryable, read: () => Promise<CashEntryInput[]>) => Promise<T>,
  ) {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      const db = serialQueries(client);
      const result = await load(db, () =>
        this.loadEntries(
          groupId,
          {
            from: '1900-01-01',
            to: '2999-12-31',
            monthFrom: '1900-01',
            monthTo: '2999-12',
          },
          db,
        ),
      );
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** Liquidaciones de gestión (docs/pago-de-gestion.md), cortadas por fecha igual que la tarjeta. */
  private async adminFeePayouts(
    groupId: string,
    from: string,
    to: string,
    db: Queryable,
  ) {
    if (!(await adminFeePayoutsReady(db))) return [];
    const res = await db.query(
      `SELECT p.id, p.period, p.total, p.paid_total AS paid, (p.covered_savings + p.covered_fund) AS covered,
                ${fullNameSql('u')} AS name,
                to_char(p.created_at, 'YYYY-MM') AS month, to_char(p.created_at, 'YYYY-MM-DD') AS day, to_char(p.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at,
                to_char(p.reversed_at, 'YYYY-MM') AS r_month, to_char(p.reversed_at, 'YYYY-MM-DD') AS r_day, to_char(p.reversed_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS r_at
            FROM admin_fee_payouts p LEFT JOIN users u ON u.id = p.recipient_user_id
            WHERE p.group_id = $1 AND ((p.created_at >= $2 AND p.created_at <= $3) OR (p.reversed_at >= $2 AND p.reversed_at <= $3))`,
      [groupId, from, to],
    );
    return res.rows as Array<{
      id: string;
      period: string;
      total: string;
      paid: string;
      covered: string;
      name: string | null;
      month: string;
      day: string;
      at: string;
      r_month: string | null;
      r_day: string | null;
      r_at: string | null;
    }>;
  }

  async getYear(groupId: string, year: number) {
    if (!Number.isInteger(year) || year < 2000 || year > 2100)
      throw new BadRequestException('Año inválido');
    const entries = await this.loadEntries(groupId, {
      from: `${year}-01-01 00:00:00`,
      to: `${year}-12-31 23:59:59.999`,
      monthFrom: `${year}-01`,
      monthTo: `${year}-12`,
    });
    return buildCashStatement(entries, year);
  }

  /**
   * Toda la historia de la caja del grupo, en orden (la multa pegada a su pago). La usa el estado
   * de cuenta de la gestión personal, que suma la caja de los grupos vinculados a la del banco.
   */
  async allEntries(groupId: string): Promise<CashEntryInput[]> {
    return orderCashEntries(
      await this.loadEntries(groupId, {
        from: '1900-01-01 00:00:00',
        to: '2999-12-31 23:59:59.999',
        monthFrom: '1900-01',
        monthTo: '2999-12',
      }),
    );
  }

  /** Entradas de la caja entre dos momentos (y, los movimientos no oficiales, entre dos períodos). */
  private async loadEntries(
    groupId: string,
    range: { from: string; to: string; monthFrom: string; monthTo: string },
    db: Queryable = this.db,
  ): Promise<CashEntryInput[]> {
    const { from, to, monthFrom, monthTo } = range;

    const [payments, loans, movements, recoveries, payouts] = await Promise.all(
      [
        // Comprobantes: el monto del comprobante (igual que voucherTotal) y, de sus cargos, a
        // quién y qué se pagó. Los históricos sin group_id entran por sus cargos, como en el Resumen.
        db.query(
          `WITH per_voucher AS (
                    SELECT v.id, v.amount, v.date, v.notes FROM vouchers v
                    WHERE v.group_id = $1 AND v.date >= $2 AND v.date <= $3
                    UNION ALL
                    SELECT v.id, SUM(va.amount), v.date, v.notes FROM vouchers v
                    JOIN voucher_allocations va ON va.voucher_id = v.id JOIN charges c ON c.id = va.charge_id
                    WHERE v.group_id IS NULL AND c.group_id = $1 AND v.date >= $2 AND v.date <= $3
                    GROUP BY v.id)
                SELECT pv.id, pv.amount, to_char(pv.date, 'YYYY-MM') AS month, to_char(pv.date, 'YYYY-MM-DD') AS day,
                    to_char(pv.date, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at, pv.notes,
                    (SELECT json_agg(json_build_object(
                        'member', ${fullNameSql('u')}, 'period', LEFT(c.period, 7), 'type', c.type,
                        'amount', va.amount, 'fine', COALESCE(va.fine_amount, 0), 'charge', c.amount
                      ) ORDER BY c.user_id, c.period, c.type, va.id)
                      FROM voucher_allocations va JOIN charges c ON c.id = va.charge_id
                      LEFT JOIN users u ON u.id = c.user_id
                      WHERE va.voucher_id = pv.id AND c.group_id = $1) AS allocations
                FROM per_voucher pv`,
          [groupId, from, to],
        ),
        db.query(
          `SELECT l.id, l.user_id, l.amount, to_char(l.created_at, 'YYYY-MM') AS month, to_char(l.created_at, 'YYYY-MM-DD') AS day,
                    to_char(l.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at, ${fullNameSql('u')} AS name
                FROM loans l LEFT JOIN users u ON u.id = l.user_id
                WHERE l.group_id = $1 AND l.created_at >= $2 AND l.created_at <= $3`,
          [groupId, from, to],
        ),
        // Movimientos no oficiales: cuentan en el mes de su PERÍODO (como la tarjeta), con su fecha para el orden.
        db.query(
          `SELECT m.id, m.type, m.amount, m.period AS month, m.recoverable,
                    CASE WHEN to_char(m.date, 'YYYY-MM') = m.period THEN to_char(m.date, 'YYYY-MM-DD') ELSE m.period || '-01' END AS day,
                    to_char(m.date, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at, m.description, o.name, m.id AS ref_id
                FROM liquidity_movements m LEFT JOIN liquidity_owners o ON o.id=m.owner_id WHERE m.group_id = $1 AND m.period >= $2 AND m.period <= $3`,
          [groupId, monthFrom, monthTo],
        ),
        // Lo devuelto de una salida vuelve a la caja en el mes en que se devolvió.
        db.query(
          `SELECT p.id, p.amount, to_char(p.paid_at, 'YYYY-MM') AS month, to_char(p.paid_at, 'YYYY-MM-DD') AS day,
                    to_char(p.paid_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at, m.description, o.name, m.id AS ref_id
                FROM liquidity_movement_payments p JOIN liquidity_movements m ON m.id = p.movement_id LEFT JOIN liquidity_owners o ON o.id=m.owner_id
                WHERE m.group_id = $1 AND p.paid_at >= $2 AND p.paid_at <= $3
                  -- Pagado con el ahorro de un socio: no entra efectivo (se descuenta de su cierre).
                  AND p.savings_user_id IS NULL`,
          [groupId, from, to],
        ),
        db.query(
          `SELECT p.id, p.amount, p.paid_at, p.reversed_at, p.method, ${fullNameSql('u')} AS name,
                    to_char(p.paid_at, 'YYYY-MM') AS month, to_char(p.paid_at, 'YYYY-MM-DD') AS day, to_char(p.paid_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS at,
                    to_char(p.reversed_at, 'YYYY-MM') AS r_month, to_char(p.reversed_at, 'YYYY-MM-DD') AS r_day, to_char(p.reversed_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS r_at
                FROM annual_closeout_payouts p LEFT JOIN users u ON u.id = p.user_id
                WHERE p.group_id = $1 AND ((p.paid_at >= $2 AND p.paid_at <= $3) OR (p.reversed_at >= $2 AND p.reversed_at <= $3))`,
          [groupId, from, to],
        ),
      ],
    );

    const entries: CashEntryInput[] = [];
    for (const p of rowsOf<PaymentRow>(payments)) {
      const allocations = p.allocations ?? [];
      const members = [
        ...new Set(allocations.map((a) => a.member).filter(Boolean)),
      ].join(', ');
      const breakdown = paymentBreakdown(allocations, p.amount);
      const concepts = [...new Set(breakdown.map((line) => line.label))].join(
        ', ',
      );
      entries.push({
        id: `v:${p.id}`,
        kind: 'payment',
        month: p.month,
        day: p.day,
        at: p.at,
        amount: p.amount,
        title: members ? `Pago de ${displayName(members)}` : 'Pago sin asignar',
        detail: concepts || p.notes || null,
        breakdown,
      });
    }
    for (const l of rowsOf<SimpleRow>(loans)) {
      entries.push({
        id: `l:${l.id}`,
        kind: 'loan',
        memberId: l.user_id,
        month: l.month,
        day: l.day,
        at: l.at,
        amount: -Number(l.amount),
        title: l.name
          ? `Préstamo a ${displayName(l.name)}`
          : 'Préstamo entregado',
        detail: 'Salida para préstamo',
      });
    }
    for (const m of rowsOf<SimpleRow>(movements)) {
      const inflow = m.type === 'in';
      entries.push({
        id: `m:${m.id}`,
        kind: inflow ? 'movement_in' : 'movement_out',
        month: m.month,
        day: m.day,
        at: m.at,
        amount: inflow ? Number(m.amount) : -Number(m.amount),
        title: m.description?.trim() || (inflow ? 'Ingreso' : 'Salida'),
        detail: [
          m.name,
          inflow
            ? 'Ingreso manual'
            : m.recoverable === false
              ? 'Gasto definitivo'
              : 'Salida recuperable',
        ]
          .filter(Boolean)
          .join(' · '),
        refId: m.ref_id,
      });
    }
    for (const r of rowsOf<SimpleRow>(recoveries)) {
      entries.push({
        id: `p:${r.id}`,
        kind: 'movement_recovery',
        month: r.month,
        day: r.day,
        at: r.at,
        amount: r.amount,
        title: `Devolución: ${r.description?.trim() || 'salida'}`,
        detail: [r.name, 'Vuelve a la caja'].filter(Boolean).join(' · '),
        refId: r.ref_id,
      });
    }
    const inYear = (month: string | null) =>
      Boolean(month && month >= monthFrom && month <= monthTo);
    for (const p of rowsOf<
      SimpleRow & {
        r_month: string | null;
        r_day: string | null;
        r_at: string | null;
        method?: string;
      }
    >(payouts)) {
      // Un descuento del fondo del cierre (docs/fondo-del-cierre.md) no saca efectivo: sale del
      // cierre y vuelve a entrar como el pago de esos valores (la fila «Pago de…» del mismo día).
      const fund = p.method === 'fund';
      if (inYear(p.month))
        entries.push({
          id: `c:${p.id}`,
          kind: 'closeout_payout',
          month: p.month,
          day: p.day,
          at: p.at,
          amount: -Number(p.amount),
          title: fund
            ? p.name
              ? `Descontado del fondo del cierre de ${displayName(p.name)}`
              : 'Descontado del fondo del cierre'
            : p.name
              ? `Entrega del cierre a ${displayName(p.name)}`
              : 'Entrega del cierre',
          detail: fund
            ? 'Paga valores pendientes: vuelve a entrar como pago'
            : 'Cierre del ciclo',
        });
      if (p.r_month && inYear(p.r_month))
        entries.push({
          id: `r:${p.id}`,
          kind: 'closeout_reversal',
          month: p.r_month,
          day: p.r_day!,
          at: p.r_at!,
          amount: p.amount,
          title: p.name
            ? `Reversión de la entrega a ${displayName(p.name)}`
            : 'Reversión de una entrega',
          detail: 'Cierre del ciclo',
        });
    }
    for (const p of await this.adminFeePayouts(groupId, from, to, db)) {
      const label = `Gestión de ${periodLabel(p.period)} a ${p.name ? displayName(p.name) : 'la administración'}`;
      const detail =
        Number(p.covered) > 0
          ? `Pagada por los socios ${money(Number(p.paid))}; cubierta con ahorro o caja ${money(Number(p.covered))}`
          : 'Pagada por los socios';
      if (inYear(p.month))
        entries.push({
          id: `g:${p.id}`,
          kind: 'admin_fee_payout',
          month: p.month,
          day: p.day,
          at: p.at,
          amount: -Number(p.total),
          title: label,
          detail,
        });
      if (p.r_month && inYear(p.r_month))
        entries.push({
          id: `gr:${p.id}`,
          kind: 'admin_fee_reversal',
          month: p.r_month,
          day: p.r_day!,
          at: p.r_at!,
          amount: p.total,
          title: `Reversión: ${label}`,
          detail: 'Vuelve a la caja',
        });
    }
    // Multas al Fondo SOMA: la que vino en un pago sale pegada a ese pago (una por comprobante);
    // la que se pagó con el ahorro del socio, una por esa acción.
    const fines = new Map<
      string,
      { input: CashEntryInput; cents: number; names: Set<string> }
    >();
    for (const f of await listSomaFines(db, groupId, from, to)) {
      const key = `${f.via}:${f.refId}`;
      let item = fines.get(key);
      if (!item) {
        const parentId = f.via === 'payment' ? `v:${f.refId}` : null;
        item = {
          cents: 0,
          names: new Set(),
          input: {
            id: f.via === 'payment' ? `sf:v:${f.refId}` : `sf:a:${f.refId}`,
            kind: 'soma_fines',
            month: f.month,
            day: f.day,
            at: f.at,
            amount: 0,
            title: '',
            parentId,
          },
        };
        fines.set(key, item);
      }
      item.cents += toCents(f.amount);
      if (f.memberName) item.names.add(f.memberName);
      if (f.at > item.input.at) item.input.at = f.at;
    }
    for (const [key, item] of fines) {
      const names = [...item.names].join(', ');
      const fromPayment = key.startsWith('payment:');
      entries.push({
        ...item.input,
        amount: -fromCents(item.cents),
        title: fromPayment
          ? 'Multa al Fondo SOMA'
          : names
            ? `Multa de ${names} pagada con su ahorro`
            : 'Multa pagada con ahorro',
        detail: fromPayment
          ? names
            ? `Multa de ${names}`
            : null
          : 'Sale de la caja al Fondo SOMA',
      });
    }
    return entries;
  }
}
