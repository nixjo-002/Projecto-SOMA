// @vitest-environment jsdom
import { fineDetail } from '@/lib/fineDetail';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoanSummaryView, { loanHasPayments } from './LoanSummaryView';
import type { Fee } from '@/app/admin/groups/[slug]/types';

const LOAN_ID = '11111111-2222-3333-4444-555555555555';
const loan = { id: LOAN_ID, user_id: 'm1', status: 'active', amount: '505.50', original_amount: '505.50', interest_rate: '5', term_months: 1, created_at: '2026-11-16' };
const member = { id: 'm1', first_name: 'Jonathan', last_name: 'Andrade' };
const installment = (type: string, paid = '0', extra: Partial<Fee> = {}): Fee => ({
    id: `${type}-1`, user_id: 'm1', amount: type === 'loan_capital' ? '505.50' : '25.28', paid_amount: paid,
    type, status: Number(paid) > 0 ? 'partial' : 'pending', period: '2026-12', due_date: '2026-12-16T04:59:59Z',
    notes: `Capital 1/1 - Préstamo ${LOAN_ID}`, loan_id: LOAN_ID, vouchers: [], ...extra,
});

const renderView = (fees: Fee[], onDelete = vi.fn()) => {
    render(<LoanSummaryView loans={[loan]} fees={fees} members={[member]} currentTime={new Date('2026-11-16T15:00:00Z')}
        onSelectMember={vi.fn()} onRestructure={vi.fn()} onDelete={onDelete} />);
    return onDelete;
};

describe('borrar un préstamo desde el resumen de préstamos', () => {
    it('un préstamo recién creado, sin pagos, muestra el botón y lo envía a confirmar', async () => {
        const onDelete = renderView([installment('loan_capital'), installment('loan_interest')]);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Eliminar préstamo' }));
        expect(onDelete).toHaveBeenCalledWith({ id: LOAN_ID, memberName: expect.any(String), amount: 505.5 });
    });

    it('con cualquier pago no hay botón de borrar (se usa Reestructurar)', () => {
        renderView([installment('loan_capital'), installment('loan_interest', '5.00')]);
        expect(screen.queryByRole('button', { name: 'Eliminar préstamo' })).toBeNull();
        expect(screen.getByTitle('Reestructurar préstamo')).toBeTruthy();
    });

    it('loanHasPayments cuenta el dinero cobrado y los comprobantes, solo del préstamo indicado', () => {
        expect(loanHasPayments(LOAN_ID, [installment('loan_capital')])).toBe(false);
        expect(loanHasPayments(LOAN_ID, [installment('loan_capital', '0.01')])).toBe(true);
        expect(loanHasPayments(LOAN_ID, [installment('loan_capital', '0', { vouchers: [{ id: 'v1', amount: 0 }] })])).toBe(true);
        expect(loanHasPayments(LOAN_ID, [installment('loan_capital', '50', { loan_id: 'otro', notes: 'Capital 1/1 - Préstamo otro' })])).toBe(false);
    });
});

it('mantiene bloqueado el borrado y solo suma al mes los comprobantes con fecha válida', () => {
    renderView([installment('loan_capital', '0', { vouchers: [
        { id: 'sin-fecha', amount: 20 },
        { id: 'invalido', date: 'error', amount: 40 },
        { id: 'noviembre', date: '2026-11-16T15:00:00Z', amount: 13, fine_amount: 1 },
    ] })]);
    expect(screen.queryByRole('button', { name: 'Eliminar préstamo' })).toBeNull();
    expect(screen.getByText('$12.00')).toBeTruthy();
});

it('conserva los intereses del ciclo al cambiar de mes y no mezcla liquidez con cobros', async () => {
    const fetcher = vi.fn(async () => Response.json({ year: 2026, loans: { interest: 31.21, expected: 8.79 } }));
    vi.stubGlobal('fetch', fetcher);
    try {
        const props = { groupId: 'g', available: 90, loans: [], members: [], fees: [], currentTime: new Date('2026-11-16T15:00:00Z'), onSelectMember: vi.fn(), onRestructure: vi.fn() };
        const { rerender } = render(<LoanSummaryView {...props}/>);
        expect(await screen.findByText('$31.21')).toBeVisible();
        expect(screen.getByText('$8.79 de interés por cobrar')).toBeVisible();
        expect(screen.getByText('$90.00')).toBeVisible();
        rerender(<LoanSummaryView {...props} reportDate={new Date('2026-12-16T15:00:00Z')}/>);
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(screen.getByText('$31.21')).toBeVisible();
    } finally {
        vi.unstubAllGlobals();
    }
});

it('cuenta abonos del mes de caja aunque correspondan a diciembre, sin repetir el comprobante', () => {
    renderView([
        installment('loan_capital', '50', {
            loan_collections: { '2026-11': 35.1, '2026-12': 14.9 },
            vouchers: [{ id: 'v', date: '2026-11-07T12:00:00Z', amount: 35.1 }],
        }),
        installment('loan_interest', '5.2', { loan_collections: { '2026-11': 5.2 } }),
    ]);
    expect(screen.getByText('$40.30')).toBeVisible();
});

it('suma el capital y el interés de cada cuota sin contar como pagado un mes incompleto', async () => {
    const { historyAmounts } = await import('./LoanHistoryModal');
    const base = installment('loan_capital', '505.50', { status: 'paid' });
    const interest = installment('loan_interest');
    expect(historyAmounts(loan, [base, interest])).toEqual({ total: 530.78, paidCount: 0 });
    expect(historyAmounts(loan, [base, { ...interest, status: 'paid' }])).toEqual({ total: 530.78, paidCount: 1 });
    expect(historyAmounts(loan, [])).toEqual({ total: 530.78, paidCount: 0 });
});

it('explica un atraso de octubre aunque en noviembre no se haya programado otra cuota', () => {
    const october = { period: '2026-10', due_date: '2026-11-01T04:59:59Z' };
    renderView([
        installment('loan_capital', '125', { ...october, amount: 250 }),
        installment('loan_interest', '8', { ...october, amount: 10, fine_amount: '1' }),
    ]);
    expect(screen.getByText('Vencido · $128.00')).toBeVisible();
    expect(screen.getByText(/Venció el 31 oct/)).toBeVisible();
    expect(screen.queryByText('Sin cuota')).toBeNull();
    expect(screen.queryByText('Cuota de noviembre')).toBeNull();
});

it('separa lo vencido a hoy de la cuota elegida y excluye cargos saldados y condonados', () => {
    const older = (month: string) => ({ period: '2026-' + month, due_date: '2026-' + month + '-15T20:00:00Z' });
    renderView([
        installment('loan_capital', '20', { ...older('09'), amount: 30 }),
        installment('loan_interest', '0', { ...older('09'), interest_waived: true }),
        installment('loan_capital', '0', { ...older('10'), status: 'paid' }),
        installment('loan_interest', '0', { ...older('10'), amount: 5 }),
        installment('loan_capital', '0', { period: '2026-11', due_date: '2026-11-30T20:00:00Z' }),
    ]);
    expect(screen.getByText('2 cuotas vencidas · $15.00')).toBeVisible();
    expect(screen.getByText(/Desde el 15 sep/)).toBeVisible();
    expect(screen.getByText('Cuota de noviembre')).toBeVisible();
});

it('abre el vencido con el saldo de cada concepto y suma solo la multa pendiente', async () => {
    const now = new Date('2026-11-16T15:00:00Z');
    const due = { period: '2026-10', due_date: '2026-10-31T18:00:00Z' };
    const capital = installment('loan_capital', '25', { ...due, amount: 100 });
    const interest = installment('loan_interest', '6', { ...due, amount: 20, fine_amount: '1' });
    const penalty = fineDetail(interest, { loans: { fineType: 'percentage_fixed', finePercentage: 10 } }, now)!;
    const collect = vi.fn();
    render(<LoanSummaryView loans={[loan]} members={[member]} currentTime={now}
        fees={[capital, interest, installment('loan_payment', '0', { amount: 300 })]}
        fines={new Map([[loan.id, [penalty]]])} onSelectMember={collect} onRestructure={vi.fn()} />);
    const user = userEvent.setup();
    const toggle = screen.getByText('Vencido · $91.50');
    const panel = toggle.closest('details')!;
    expect(panel.open).toBe(false);
    expect(screen.getByText('Incluye $1.50 de multa')).toBeVisible();
    await user.click(toggle);
    expect(panel.open).toBe(true);
    const detail = within(panel);
    for (const text of ['Capital', 'Abonó $25.00 de $100.00', '$75.00', 'Interés', '$15.00',
        'Multa pendiente', '$1.50', 'Multa ya pagada · $1.00', '$91.50']) {
        expect(detail.getByText(text)).toBeVisible();
    }
    expect(detail.getByText(/\$15.00 × 10%/)).toBeVisible();
    expect(detail.queryByText('$300.00')).toBeNull();
    await user.click(toggle);
    expect(panel.open).toBe(false);
    expect(collect).not.toHaveBeenCalled();
});

it('incluye una multa independiente vencida una sola vez y deja fuera la futura', () => {
    const now = new Date('2026-11-16T15:00:00Z');
    const fines = ['10', '12'].map(month => fineDetail(installment('fine', '3', {
        id: month, amount: 8, period: '2026-' + month, due_date: '2026-' + month + '-31T12:00:00Z',
    }), {}, now)!);
    render(<LoanSummaryView loans={[loan]} members={[member]} currentTime={now} fees={[]}
        fines={new Map([[loan.id, fines]])} onSelectMember={vi.fn()} onRestructure={vi.fn()} />);
    expect(screen.getByText('Vencido · $5.00')).toBeVisible();
    expect(screen.getByText('Multa registrada')).toBeInTheDocument();
});

describe('mora de noviembre al 29 de diciembre', () => {
    const now = new Date('2026-12-29T16:00:00Z');
    const due = { period: '2026-11', due_date: '2026-12-01T04:59:59Z' };
    const config = { loans: { fineType: 'step_cumulative', fineInitialPercentage: '50', fineDailyPercentageStep: '2.5' } };
    const show = (fees: Fee[]) => {
        const fines = fees.flatMap(fee => fineDetail(fee, config, now) ?? []);
        render(<LoanSummaryView loans={[loan]} members={[member]} fees={fees} fines={new Map([[loan.id, fines]])}
            currentTime={now} onSelectMember={vi.fn()} onRestructure={vi.fn()} />);
    };

    it('explica por qué los $125 de capital no generan multa aunque la regla esté activa', async () => {
        show([installment('loan_capital', '125', { ...due, amount: 250 }),
            installment('loan_interest', '25', { ...due, amount: 25, status: 'paid' })]);
        await userEvent.setup().click(screen.getByText('Vencido · $125.00'));
        expect(screen.getByText(/Interés pagado .*25.00.*El capital pendiente no genera multa/)).toBeVisible();
    });

    it('respeta la regla guardada aunque el grupo tenga multas activas', async () => {
        show([installment('loan_interest', '0', { ...due, amount: 5, rules_config: { loans: { fineType: 'none' } } })]);
        await userEvent.setup().click(screen.getByText('Vencido · $5.00'));
        expect(screen.getByText('Sin multa pendiente.')).toBeVisible();
        expect(screen.queryByText(/multas desactivadas/)).toBeNull();
    });

    it('incluye la multa acumulada por 29 días solo sobre el interés impago', () => {
        show([installment('loan_capital', '0', { ...due, amount: 100 }),
            installment('loan_interest', '0', { ...due, amount: 5 })]);
        expect(screen.getByText('Vencido · $111.00')).toBeVisible();
        expect(screen.getByText('Incluye $6.00 de multa')).toBeVisible();
        expect(screen.queryByText(/Sin multa pendiente/)).toBeNull();
    });
});
