import { it, expect } from 'vitest';
import { buildMemberGroupView } from './mobileMemberView';
import type { RawCharge } from './memberFinance';

const input = {
    group: { id: 'g', slug: 'g', name: 'Caja', memberCount: 1, cycleYear: 2027 },
    now: new Date('2026-12-19T15:00:00Z'), config: {}, roster: [], loans: [],
};
const fee = (part: number): RawCharge => ({
    id: String(part), part, type: 'fee', period: '2027-01', amount: 20, status: 'pending',
    paid_amount: 0, fine_amount: 0, due_date: `2027-0${part+1}-13T04:59:59.999Z`,
});
it('incluye diciembre en enero y respeta la exención de gestión', () => {
    const raw = [fee(0), fee(1)];
    const member = buildMemberGroupView({ ...input, raw });
    expect(member.january?.pending).toBe(40);
    expect(member.due.next).toMatchObject({ total: 40, dueDay: '2027-01-12' });
    expect(member.due.groups[0].lines).toContainEqual(expect.objectContaining({ label: 'Cuota de diciembre', dueDay: '2027-01-12' }));
    const withFee = [...raw, { ...fee(0), type: 'adminFee', amount: 0.5, id: 'admin' }];
    const managed = buildMemberGroupView({ ...input, raw: withFee });
    expect(managed.january?.pending).toBe(40.5);
    expect(managed.due.next?.total).toBe(40.5);
    expect(buildMemberGroupView({ ...input, raw: [fee(0)] }).january).toBeUndefined();
});

it('tras el 12 de enero presenta el saldo de diciembre en febrero sin adelantar la multa', () => {
    const raw = [{ ...fee(0), status: 'paid', paid_amount: 20 }, { ...fee(1), part: '1', status: 'partial', paid_amount: 9.5 }];
    const view = buildMemberGroupView({ ...input, raw, now: new Date('2027-01-20T17:00:00Z') });
    expect(view.january?.pending).toBe(10.5);
    expect(view.due.overdueTotal).toBe(0);
    expect(view.due.next).toMatchObject({ total: 10.5, dueDay: '2027-02-12' });
    expect(view.due.groups[0].lines[0]).toMatchObject({ label: 'Cuota de diciembre', fine: 0, dueDay: '2027-02-12' });
});

it('incluye el recibo por bolsas y el historial únicamente con el cierre aprobado', () => {
    const bucket = { contributed: 100, earned: 10, rewardContribution: 0, lost: 0, covered: 0 };
    const closeout = {
        groupId: 'g', year: 2027, status: 'frozen' as const, thresholdPercent: 65,
        member: {
            feeRefund: 100, interestRefund: 20, agasajoRefund: 100, agasajoEligible: 100,
            extraRefund: 110, rewardAmount: 0, recoveryAmount: 0, suspensionWithheld: 0,
            entitlement: 330, paid: 120, remaining: 210, paymentStatus: 'partial' as const,
            capital: { buckets: { fee: bucket, agasajo: bucket, extra: bucket }, interestPaid: 20, rewardContribution: 0, rewardReason: null },
        },
        payouts: [{ amount: 120, paidAt: '2027-12-20T14:00:00Z', method: 'transfer' as const }],
    };
    const view = buildMemberGroupView({ ...input, raw: [], closeout });
    expect(view.closeout?.receipt?.total).toBe(330);
    expect(view.closeout?.receipt?.buckets).toHaveLength(3);
    expect(view.closeout?.payouts).toEqual(closeout.payouts);
    expect(buildMemberGroupView({ ...input, raw: [], closeout: { ...closeout, status: 'pending' } }).closeout).toBeNull();
});

it('la cuota vencida incluye una sola multa sobre interés y el aumento de mañana', () => {
    const raw = ['loan_capital', 'loan_interest'].map((type, i) => ({
        ...fee(0), id: String(i), loan_id: 'l', type, amount: i ? 20 : 100,
        period: '2027-09', due_date: '2027-09-16T04:59:59.999Z',
    }));
    const view = buildMemberGroupView({
        ...input, raw, loans: [{ id: 'l', amount: 400, interest_rate: 5 }],
        config: { loans: { fineType: 'step_cumulative', fineInitialPercentage: 50, fineDailyPercentageStep: 5 } },
        now: new Date('2027-10-15T15:00:00Z'),
    });
    expect(view.loans[0].installments[0]).toMatchObject({
        breakdown: [
            { label: 'Primer día', formula: '$20.00 × 50%', amount: 10 },
            { label: 'Días 2 a 30', formula: '$20.00 × 5% × 29', amount: 29 },
        ],
        daysOverdue: 30, fine: 39, growth: 1, pending: 159, total: 120, status: 'overdue',
    });
    expect(view.due.overdueTotal).toBe(159);
});

it.each([
    [{ fineType: 'fixed', fineAmount: 3 }, 3, 'Un solo cargo por atraso'],
    [{ fineType: 'percentage_fixed', finePercentage: 10 }, 1.5, '$15.00 × 10%'],
    [{ fineType: 'daily_simple', fineDailyPercentage: 1 }, 4.5, '$15.00 × 1% × 30'],
] as const)('usa la regla del cargo y el interés aún pendiente (%o)', (rule, fine, formula) => {
    const charge = { ...fee(0), type: 'loan_interest', amount: 20, paid_amount: 5, status: 'partial',
        period: '2027-09', due_date: '2027-09-16T04:59:59.999Z', loan_id: 'l', rules_config: { loans: rule } };
    const view = buildMemberGroupView({ ...input, raw: [charge], loans: [{ id: 'l' }],
        config: { loans: { fineType: 'none' } }, now: new Date('2027-10-15T15:00:00Z') });
    expect(view.loans[0].installments[0]).toMatchObject({ fine, breakdown: [{ formula, amount: fine }] });
});

it('separa multas de cuota, interés y multa congelada sin sumarlas dos veces', () => {
    const raw = ['fee', 'loan_interest', 'fine'].map((type, i) => ({
        ...fee(0), id: String(i), type, amount: [20, 10, 3][i], period: '2027-09',
        due_date: '2027-09-16T04:59:59.999Z',
    }));
    const view = buildMemberGroupView({ ...input, raw, now: new Date('2027-09-16T15:00:00Z'),
        config: { fees: { fineType: 'percentage_fixed', finePercentage: 10 },
            loans: { fineType: 'fixed', fineAmount: 5 } } });
    expect(view.due).toMatchObject({ overdueTotal: 40, overdueFines: 10 });
    const lines = view.due.groups[0].lines;
    expect(lines.find(l => l.concept === 'fee')).toMatchObject({ amount: 22, breakdown: [{ amount: 2 }] });
    expect(lines.find(l => l.concept === 'interest')).toMatchObject({ amount: 15, breakdown: [{ amount: 5 }] });
    expect(lines.find(l => l.concept === 'fine')).toMatchObject({ amount: 3, fine: 0, breakdown: [] });
});
