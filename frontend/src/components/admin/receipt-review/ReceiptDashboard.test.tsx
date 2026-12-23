// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReceiptDashboard from './ReceiptDashboard';
import type { ReceiptDashboardData } from '@/lib/receiptDashboard';

afterEach(() => vi.unstubAllGlobals());

const zero = { auto: 0, manual: 0, dismissed: 0, pending: 0, unidentified: 0 };
const data: ReceiptDashboardData = {
    from: '2026-10-26', to: '2027-01-20', weeks: 12,
    totals: { ...zero, manual: 1, pending: 1, received: 2, autoShare: 0, autoAmount: 0, manualAmount: 40.5 },
    byWeek: [{ start: '2027-01-18', ...zero, manual: 1, pending: 1 }],
    reasons: [{ code: 'allocation_requires_review', label: 'El importe no tiene una asignación inequívoca', manual: 1, pending: 1 }],
    timing: { autoMinutes: null, manualMinutes: 240, oldestPendingHours: 30 },
    byGroup: [],
};

describe('tablero: motivos', () => {
    it('al tocar un motivo muestra sus comprobantes y el acceso a registrar el que espera', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => [
                { intakeId: '11111111-2222-4333-8444-555555555555', receivedAt: '2027-01-18T15:05:00Z', outcome: 'pending', amount: 41, memberName: 'Pérez Gómez - Ana Lucía', userId: 'u1', groupName: 'Grupo 2027', groupSlug: 'grupo-2027' },
                { intakeId: '66666666-2222-4333-8444-555555555555', receivedAt: '2027-01-17T15:05:00Z', outcome: 'manual', amount: 40.5, memberName: 'Ruiz Mora - Luis Alberto', userId: 'u2', groupName: 'Grupo 2027', groupSlug: 'grupo-2027' },
            ],
        });
        vi.stubGlobal('fetch', fetchMock);
        render(<ReceiptDashboard data={data} />);
        await userEvent.click(screen.getByRole('button', { name: /El importe no tiene una asignación inequívoca/ }));
        expect(await screen.findByText('Pérez Gómez - Ana Lucía')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith('/api/admin/receipt-review/dashboard/cases?code=allocation_requires_review&weeks=12', { cache: 'no-store' });
        expect(screen.getByRole('link', { name: /Registrar pago/ })).toHaveAttribute('href', '/admin/groups/grupo-2027?tab=pagos&pay=u1&intake=11111111-2222-4333-8444-555555555555');
        expect(screen.getAllByRole('link', { name: /Registrar pago/ })).toHaveLength(1);
        expect(within(screen.getByRole('dialog')).getByText('Registrado a mano')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
        expect(screen.queryByText('Pérez Gómez - Ana Lucía')).toBeNull();
    });
});
