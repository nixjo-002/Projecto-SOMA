// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
