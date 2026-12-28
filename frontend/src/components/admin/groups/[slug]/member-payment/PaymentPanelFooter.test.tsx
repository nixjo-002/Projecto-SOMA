// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { PaymentPanelFooter } from './PaymentPanelFooter';

vi.mock('@/components/ui/SomaDialog', () => ({ somaConfirm: vi.fn() }));
vi.mock('@/context/TimeContext', () => ({ useNow: () => () => new Date('2026-12-10T12:00:00Z') }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function setup(paymentBudget: number, editing = false, amount = '10') {
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', send);
  render(<PaymentPanelFooter
    groupId="grupo" selectedMemberId="ana" memberName="Vera - Ana" currentPeriod="2026-12"
    intakeId="segundo" receiptData={null} groupConfig={{}} paymentBudget={paymentBudget}
    allocations={{ a: { feeId: 'a', amount: 10, maxAmount: 10 } }}
    fees={[{ id: 'a', type: 'adminFee', amount, user_id: 'ana', status: 'pending',
      paid_amount: '0', period: '2026-12', due_date: '2026-12-10' }]}
    totalAllocated={10} editing={editing} isSubmitting={false} setIsSubmitting={vi.fn()}
    handleClose={vi.fn()} getFineBaseAmount={() => 0} onPaymentComplete={vi.fn()}
    loadPendingReceipts={async () => []} />);
  fireEvent.click(screen.getByRole('button', { name: /Revisar/ }));
  return send;
}

it.each([40, 9.99, 10.001, 0])('impide registrar $10 cuando se recibieron %s', budget => {
  expect(setup(budget)).not.toHaveBeenCalled();
  expect(somaConfirm).not.toHaveBeenCalled();
});

it('exige terminar la edición', () => {
  expect(setup(10, true)).not.toHaveBeenCalled();
  expect(somaConfirm).not.toHaveBeenCalled();
});

it('permite volver sin registrar', async () => {
  vi.mocked(somaConfirm).mockResolvedValue(false);
  const send = setup(10);
  await waitFor(() => expect(somaConfirm).toHaveBeenCalledOnce());
  expect(send).not.toHaveBeenCalled();
});

it('detiene el envío si al recalcular el cargo ya admite menos', async () => {
  vi.mocked(somaConfirm).mockResolvedValue(true);
  const send = setup(10, false, '9');
  await waitFor(() => expect(somaConfirm).toHaveBeenCalledOnce());
  expect(send).not.toHaveBeenCalled();
});

it('envía la referencia elegida solo al confirmar el importe exacto', async () => {
  vi.mocked(somaConfirm).mockResolvedValue(true);
  const send = setup(10);
  await waitFor(() => expect(send).toHaveBeenCalledOnce());
  expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({
    intakeId: 'segundo', charges: [{ id: 'a', amount: 10 }],
  });
});
