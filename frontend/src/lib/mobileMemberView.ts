import { isAdvanceFee } from './advanceFee';
// Vista del socio para la app nativa de Android (docs/app-nativa.md).
//
// La app dibuja pantallas nativas, pero NO calcula dinero: todo lo que muestra sale de aquí,
// del servidor, con las mismas funciones puras que usa el panel web (memberFinance,
// memberPanel, memberCloseout). Así una APK instalada nunca se queda con una fórmula vieja de
// multas o de ahorro, y la web y la app no pueden contradecirse.
import { fineSteps, type FineStep } from './fineSteps';
import { roundMoney } from '@/utils/money';
import { buildLoanViews, computeKpis, CONCEPTS, enrichAll, type EnrichedCharge, type LoanView, type RawCharge } from './memberFinance';
import {
    buildDueSummary, buildGroupRules, dueComposition, type CompositionPart, buildPaidHistory, buildYearMonths, ecuadorDay, fineGrowthPerDay,
    savingsGoal, summarizeLoan, type GroupRule, type MonthState, type PaidGroup,
} from './memberPanel';
import { capitalReceipt, receiptBars } from './closeoutCapital';
import { BUCKET_STYLE } from './capitalBooks';
import { agasajoNote, closeoutLines, deliveredShare, type CloseoutLine, type MemberCloseout } from './memberCloseout';

export interface MobileGroupInfo { id: string; name: string; slug: string; cycleYear: number; memberCount: number }

export interface MobileChargeLine {
    id: string;
    concept: string;
    label: string;
    color: string;
    period: string;
    dueDay: string;
    amount: number;       // lo que hay que pagar hoy (base pendiente + multa viva)
    original: number;
    applied: number;
    pendingBase: number;
    fine: number;
    daysOverdue: number;
    breakdown: FineStep[];
    growth: number;
    partial: boolean;
    status: string;
}

export interface MobileDueGroup {
    key: string;
    overdue: boolean;
    dueDay: string | null;
    total: number;
    /** Por concepto y las multas al final; suma exactamente `total` (la barra de «Tienes atrasado»). */
    composition: CompositionPart[];
    lines: MobileChargeLine[];
}

export interface MobileMonth {
    index: number;
    period: string;
    state: MonthState;
    total: number;
    paid: number;
    pending: number;
    lines: Array<{ id: string; label: string; color: string; amount: number; paid: number; finePaid: number; finePending: number; pending: number; status: string }>;
}

export interface MobileLoan {
    id: string;
    original: number;
    rate: number;
    term: number;
    status: string;
    capitalTotal: number;
    capitalPaid: number;
    interestTotal: number;
    interestPaid: number;
    remaining: number;
    progress: number;
    capitalLeft: number;
    interestLeft: number;
    installmentsLeft: number;
    overdueInstallments: number;
    installments: Array<{ period: string; label: string; dueDay: string; capital: number; interest: number; total: number; applied?: number; finePaid?: number; pending: number; fine: number; daysOverdue: number; growth: number; breakdown: FineStep[]; status: string }>;
}

function receiptDetail(member: NonNullable<MemberCloseout['member']>, thresholdPercent: number) {
    const capital = member.capital;
    if (!capital) return null;
    const { steps, total } = capitalReceipt({ ...member, capital }, { thresholdPercent });
    if (!steps.length) return null;
    const bars = receiptBars(steps);
    return {
        total,
        steps: steps.map(({ key, label, color, delta, note }, i) => ({
            key, label, color, delta, note, left: bars[i].left, width: bars[i].width,
        })),
        buckets: (['fee', 'agasajo', 'extra'] as const).map(key => ({
            key, label: BUCKET_STYLE[key].short, color: BUCKET_STYLE[key].color,
            contributed: capital.buckets[key].contributed, earned: capital.buckets[key].earned,
        })),
    };
}

export interface MobileCloseout {
    receipt: ReturnType<typeof receiptDetail>;
    note: string | null;
    year: number;
    entitlement: number;
    paid: number;
    remaining: number;
    deliveredPct: number;
    lines: CloseoutLine[];
    interestLines: string[];
    payouts: Array<{ amount: number; paidAt: string; method: string }>;
}

export interface MobileMemberGroupView {
    group: MobileGroupInfo;
    destination?: { account: string; name: string };
    january?: { total: number; pending: number; period: string };
    asOf: string;
    today: string;
    savings: { saved: number; target: number; pct: number; fee: number; agasajo: number };
    due: {
        total: number;
        overdueTotal: number;
        overdueFines: number;
        overdueCount: number;
        overdueSince: string | null;
        finePerDay: number;
        next: { dueDay: string; total: number; count: number } | null;
        groups: MobileDueGroup[];
    };
    paid: MemberPayment[];
    year: number;
    months: MobileMonth[];
    loans: MobileLoan[];
    rules: GroupRule[];
    roster: Array<{ id: string; avatar?: string | null; name: string; status: string }>;
    closeout: MobileCloseout | null;
}

type MemberPayment = PaidGroup & { source: 'voucher' | 'transfer' | 'summary' };

// Only replace a charge's accumulated balance when every cent has supporting entries.
function paymentHistory(charges: EnrichedCharge[]): MemberPayment[] {
    const cents = (value: number) => Math.round(value * 100);
    const payments = new Map<string, MemberPayment>();
    const fallback: EnrichedCharge[] = [];
    for (const charge of charges) {
        const entries = charge.payment_entries;
        const paid = cents(charge.paidNum);
        const fine = cents(Number(charge.fine_amount) || 0);
        if (!paid && !fine) continue;
        if (!entries?.length || entries.some(e => !e.id || !Number.isFinite(Date.parse(e.at)) ||
            e.amount <= 0 || e.fine < 0 || e.fine > e.amount) ||
            entries.reduce((sum, e) => sum + cents(e.amount), 0) !== paid + fine ||
            entries.reduce((sum, e) => sum + cents(e.fine), 0) !== fine) {
            fallback.push(charge);
            continue;
        }
        const meta = CONCEPTS[charge.conceptKey];
        for (const entry of entries) {
            const key = entry.kind + ':' + entry.id;
            const payment: MemberPayment = payments.get(key) ?? {
                key, source: entry.kind, day: ecuadorDay(entry.at), period: charge.period, total: 0, lines: [],
            };
            payment.lines.push({
                id: charge.id + ':' + payment.lines.length, concept: charge.conceptKey,
                label: charge.shownLabel ?? meta.label, color: meta.color, period: charge.period,
                amount: roundMoney(entry.amount - entry.fine), fine: entry.fine,
                partial: entries.length > 1 || charge.liveStatus !== 'paid',
            });
            payment.total = roundMoney(payment.total + entry.amount);
            payments.set(key, payment);
        }
    }
    const summaries = buildPaidHistory(fallback).map(group => ({ ...group, source: 'summary' as const }));
    return [...payments.values(), ...summaries].sort((a, b) =>
        (b.day ?? b.period).localeCompare(a.day ?? a.period) || a.key.localeCompare(b.key));
}

function chargeLine(c: EnrichedCharge, config: unknown, tomorrow: EnrichedCharge[], now: Date): MobileChargeLine {
    const meta = CONCEPTS[c.conceptKey];
    return {
        id: c.id, concept: c.conceptKey, label: c.shownLabel ?? meta.label, color: meta.color, period: c.period,
        dueDay: ecuadorDay(c.shownDue ?? c.due_date), amount: c.totalPending, original: c.amountNum, applied: c.paidNum, pendingBase: c.pendingBase, fine: c.fine,
        breakdown: fineSteps([c], config), growth: fineGrowthPerDay([c], () => tomorrow, now),
        daysOverdue: c.daysOverdue, partial: c.paidNum > 0 && c.liveStatus !== 'paid', status: c.liveStatus,
    };
}

function loanView(loan: LoanView, charges: EnrichedCharge[], tomorrow: EnrichedCharge[], now: Date, config: unknown): MobileLoan {
    const mine = charges.filter(c => c.loan_id === loan.id);
    const summary = summarizeLoan(loan);
    return {
        id: loan.id, original: loan.original, rate: loan.rate, term: loan.term, status: loan.status,
        capitalTotal: loan.capitalTotal, capitalPaid: loan.capitalPaid, interestTotal: loan.interestTotal,
        interestPaid: loan.interestPaid, remaining: loan.remaining, progress: loan.progress,
        capitalLeft: summary.capitalLeft, interestLeft: summary.interestLeft,
        installmentsLeft: summary.installmentsLeft, overdueInstallments: summary.overdueInstallments,
        installments: loan.installments.map((i) => {
            const parts = mine.filter(c => c.period === i.period);
            return {
                applied: roundMoney(parts.reduce((sum, c) => sum + c.paidNum, 0)),
                finePaid: roundMoney(parts.reduce((sum, c) => sum + Number(c.fine_amount || 0), 0)),
                breakdown: fineSteps(parts, config),
                fine: roundMoney(parts.reduce((sum, c) => sum + c.fine, 0)),
                daysOverdue: Math.max(0, ...parts.map(c => c.daysOverdue)),
                growth: fineGrowthPerDay(parts, () => tomorrow, now),
                period: i.period, label: i.label, dueDay: ecuadorDay(i.due_date), capital: i.capitalAmt,
                interest: i.interestAmt, total: i.totalAmt, pending: i.totalPending, status: i.status,
            };
        }),
    };
}

/** Solo un cierre aprobado llega al socio (mientras es borrador, los montos cambian). */
function closeoutView(closeout: MemberCloseout | null | undefined): MobileCloseout | null {
    const member = closeout?.member;
    if (!closeout || closeout.status !== 'frozen' || !member) return null;
    return {
        year: closeout.year,
        entitlement: member.entitlement,
        paid: member.paid,
        remaining: member.remaining,
        deliveredPct: deliveredShare(member),
        receipt: receiptDetail(member, closeout.thresholdPercent ?? 65),
        note: agasajoNote(member),
        lines: closeoutLines(member),
        interestLines: closeout.interestLines ?? [],
        payouts: (closeout.payouts ?? []).map((p) => ({ amount: p.amount, paidAt: p.paidAt, method: p.method })),
    };
}

/** Los préstamos tal como los ve la app (con multa por cuota y su cálculo), para la web. */
export function memberLoans(input: { config: Record<string, unknown>; raw: RawCharge[]; loans: unknown[]; now: Date }): MobileLoan[] {
    const { config, raw, now } = input;
    const loans = input.loans as never[];
    const charges = enrichAll(raw, config, now, loans);
    const tomorrow = charges.some(c => c.liveStatus === 'overdue')
        ? enrichAll(raw, config, new Date(now.getTime() + 86400000), loans) : [];
    return buildLoanViews(loans, charges).map(loan => loanView(loan, charges, tomorrow, now, config));
}

export function buildMemberGroupView(input: {
    group: MobileGroupInfo;
    config: Record<string, unknown>;
    failedMonthsLimit?: number;
    raw: RawCharge[];
    loans: unknown[];
    now: Date;
    roster: Array<{ id: string; avatar?: string | null; name: string; status: string }>;
    closeout?: MemberCloseout | null;
}): MobileMemberGroupView {
    const { config, raw, now } = input;
    const loans = input.loans as never[];
    const charges = enrichAll(raw, config, now, loans);
    const tomorrow = charges.some(c => c.liveStatus === 'overdue')
        ? enrichAll(raw, config, new Date(now.getTime() + 86400000), loans) : [];
    const kpis = computeKpis(charges, now);
    const due = buildDueSummary(charges);
    const goal = savingsGoal(charges);
    const year = input.group.cycleYear || Number(ecuadorDay(now).slice(0, 4));
    const months = buildYearMonths(charges, year);
    const january = months[0];
    const advance = january?.charges.some(isAdvanceFee);
    const bank = config.receipts as { destinationName?: string; destinationAccount?: string } | undefined;
    return {
        group: input.group,
        destination: bank?.destinationAccount ? { account: bank.destinationAccount, name: bank.destinationName || '' } : undefined,
        january: advance ? { period: january.period, pending: january.pending, total: january.total } : undefined,
        asOf: now.toISOString(),
        today: ecuadorDay(now),
        savings: { saved: goal.saved, target: goal.target, pct: goal.pct, fee: roundMoney(kpis.ahorroCuotas), agasajo: roundMoney(kpis.ahorroAgasajo) },
        due: {
            total: due.total,
            overdueTotal: due.overdueTotal,
            overdueFines: roundMoney(due.overdueFines + due.groups.filter(g => g.overdue)
                .flatMap(g => g.lines).filter(l => l.concept === 'fine').reduce((n, l) => n + l.pendingBase, 0)),
            overdueCount: due.overdueCount,
            overdueSince: due.overdueSince,
            finePerDay: fineGrowthPerDay(charges, () => tomorrow, now),
            next: due.next,
            groups: due.groups.map((g) => ({ key: g.key, overdue: g.overdue, dueDay: g.dueDay, total: g.total, composition: dueComposition(g.lines), lines: g.lines.map((l) => chargeLine(l.charge, config, tomorrow, now)) })),
        },
        paid: paymentHistory(charges),
        year,
        months: months.map((m) => ({
            index: m.index, period: m.period, state: m.state, total: m.total, paid: m.paid, pending: m.pending,
            lines: m.charges.map((c) => {
                const meta = CONCEPTS[c.conceptKey];
                return { id: c.id, label: c.shownLabel ?? meta.label, color: meta.color, amount: c.amountNum, paid: c.paidNum, finePaid: Number(c.fine_amount || 0), finePending: c.fine, pending: c.liveStatus === 'paid' ? 0 : c.totalPending, status: c.liveStatus };
            }),
        })),
        loans: buildLoanViews(loans, charges).map(loan => loanView(loan, charges, tomorrow, now, config)),
        rules: buildGroupRules(config, input.failedMonthsLimit ?? 0),
        roster: input.roster,
        closeout: closeoutView(input.closeout),
    };
}
