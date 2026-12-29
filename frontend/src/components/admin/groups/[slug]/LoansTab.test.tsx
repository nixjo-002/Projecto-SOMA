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
