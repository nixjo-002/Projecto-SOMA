// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { groupAdminTarget } from '@/lib/mobileTargets';
import LoansTab from './LoansTab';

vi.mock('@/components/admin/MobileAdminShell', () => ({ useMobileAdminShell: () => true }));

afterEach(() => vi.unstubAllGlobals());

it('abre cartera dentro del ciclo, conserva el mes y no registra movimientos al consultar', async () => {
    const request = vi.fn(async (url: string) => Response.json(url.includes('view=results')
        ? { year: 2027, loans: { interest: 0, expected: 1.2 } } : []));
    vi.stubGlobal('fetch', request);
    const postMessage = vi.fn();
    vi.stubGlobal('ReactNativeWebView', { postMessage });
    const panel = (year: number) => <LoansTab key={year} groupId="g" cycleYear={year} members={[]} loans={[]} fees={[]} groupConfig={{}}
        currentTime={new Date('2026-12-29T15:00:00Z')} liquidity={{ totalPaid: 80, totalApproved: 0, availableLiquidity: 80 }}
        getAvatarColor={() => ''} onSelectMember={vi.fn()} handleLoanRequest={vi.fn()} handleRestructureSuccess={vi.fn()}
        loanToDelete={null} setLoanToDelete={vi.fn()} handleDeleteLoan={vi.fn()} loanRequests={[]}
        handleApproveLoanRequest={vi.fn()} handleRejectLoanRequest={vi.fn()}/>;
    const { rerender } = render(panel(2027));
    expect(await screen.findByText('$1.20 de interés por cobrar')).toBeVisible();
    expect(screen.getByText('Enero 2027')).toBeVisible();
    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    fireEvent.click(screen.getByRole('button', { name: 'Cuotas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cartera' }));
    expect(screen.getByText('Febrero 2027')).toBeVisible();
    expect(await screen.findByText('$1.20 de interés por cobrar')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Historial' }));
    expect(screen.getByText('Historial de Préstamos')).toBeVisible();
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'soma.cashTool', open: true, nested: true }));
    fireEvent(window, new Event('soma.cashBack'));
    expect(screen.queryByText('Historial de Préstamos')).toBeNull();
    expect(screen.getByText('Febrero 2027')).toBeVisible();
    expect(screen.getByText('Nuevo préstamo')).toBeVisible();
    rerender(panel(2026));
    expect(screen.getByText(/Ya no quedan meses/)).toBeVisible();
    expect(screen.queryByText('Nuevo préstamo')).toBeNull();
    expect(request.mock.calls.every(([url]) => url.includes('view=results') || url.includes('/loans/changes/'))).toBe(true);
});

it('permite la pestaña al administrador del grupo sin ampliar los parámetros de acceso', () => {
    expect(groupAdminTarget('/admin/groups/sol?tab=prestamos')).toBe('sol');
    expect(groupAdminTarget('/admin/groups/sol?tab=prestamos&pay=otro')).toBeNull();
});

it('muestra solo los socios con cuotas del mes, incluso si ya pagaron', () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
    const members = ['Ana', 'Luis', 'Sol', 'Paz'].map(name => ({
        id: name, user_id: name, first_name: name, last_name: 'Vera', status: 'active',
        charges: {}, document_number: '', cedula: '', email: '', pendingAmount: 0, created_at: '2026-01-01',
    }));
    const charge = (user: string, type: string, month: string, paid: number) => ({
        id: user, user_id: user, type, amount: 20, paid_amount: paid, period: '2026-' + month,
        status: paid === 20 ? 'paid' : paid ? 'partial' : 'pending', due_date: '2026-' + month + '-26T04:59:59Z',
    });
    render(<LoansTab initialView="calendar" groupId="g" cycleYear={2026} members={members} loans={[]}
        fees={[charge('Ana', 'loan_capital', '01', 20), charge('Luis', 'loan_interest', '01', 5),
            charge('Sol', 'loan_payment', '02', 0), charge('Paz', 'fee', '01', 0),
            { ...charge('Sol', 'loan_capital', '01', 0), id: 'overdue', due_date: '2026-01-02T04:59:59Z' }]}
        groupConfig={{}} currentTime={new Date('2026-01-10T15:00:00Z')}
        liquidity={{ totalPaid: 80, totalApproved: 0, availableLiquidity: 80 }}
        getAvatarColor={() => ''} onSelectMember={vi.fn()} handleLoanRequest={vi.fn()} handleRestructureSuccess={vi.fn()}
        loanToDelete={null} setLoanToDelete={vi.fn()} handleDeleteLoan={vi.fn()} loanRequests={[]}
        handleApproveLoanRequest={vi.fn()} handleRejectLoanRequest={vi.fn()}/>);
    const list = () => screen.getAllByRole('listitem').map(row => row.textContent);
    expect(list()).toEqual([expect.stringMatching(/ana/i), expect.stringMatching(/luis/i), expect.stringMatching(/sol.*vencido/i)]);
    fireEvent.click(screen.getByRole('button', { name: /Vera.*Luis.*Falta/i }));
    expect(screen.getByRole('button', { name: 'Registrar pago' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar detalle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enero 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Febrero' }));
    expect(list()).toEqual([expect.stringMatching(/sol/i)]);
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.getByText('No hay cargos para este mes.')).toBeVisible();
});
