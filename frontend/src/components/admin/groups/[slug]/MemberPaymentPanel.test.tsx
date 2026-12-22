// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import MemberPaymentPanel from './MemberPaymentPanel';

vi.mock('./member-payment/PaymentPanelHeader', () => ({
  PaymentPanelHeader: ({ intakeId }: { intakeId: string }) => <div>Elegido {intakeId}</div>,
}));
vi.mock('./member-payment/PaymentPanelBody', () => ({ PaymentPanelBody: () => null }));
vi.mock('./SavingsPaymentsList', () => ({ default: () => null }));

afterEach(() => vi.unstubAllGlobals());

function openPanel(ids: string[], requested?: string, status = 200) {
  const close = vi.fn();
  const receipts = ids.map(intakeId => ({ intakeId, parsed: { amount: 11 }, allocation: { allocations: [] } }));
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('pending-for-member')
    ? Response.json(receipts, { status }) : Response.json({ allowed: false })));
  render(<MemberPaymentPanel isOpen initialMemberId="ana" initialIntakeId={requested}
    groupId="sol" members={[]} fees={[]} currentTime={new Date('2026-12-22T12:00:00Z')}
    currentPeriod="2026-12" groupConfig={{}} onClose={close} />);
  return close;
}

it('abre el comprobante seleccionado aunque otro de igual importe llegue primero', async () => {
  openPanel(['uno', 'dos'], 'dos');
  expect(await screen.findByText('Elegido dos')).toBeTruthy();
});

it('si se resolvió en otra sesión no propone el dinero de otra transferencia', async () => {
  const close = openPanel(['uno'], 'dos');
  expect(await screen.findByText(/ya no está pendiente/)).toBeTruthy();
  expect(screen.queryByText('Elegido uno')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
  expect(close).toHaveBeenCalledOnce();
});

it('un error de consulta impide preparar el pago de ese comprobante', async () => {
  openPanel([], 'dos', 403);
  expect(await screen.findByText(/No se pudo verificar/)).toBeTruthy();
});

it('abrir desde la web sin comprobante elegido conserva la selección habitual', async () => {
  openPanel(['uno', 'dos']);
  expect(await screen.findByText('Elegido uno')).toBeTruthy();
});
