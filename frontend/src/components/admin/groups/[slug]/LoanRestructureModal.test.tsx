// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LoanRestructureModal } from './LoanRestructureModal';

function open(created_at: string, cycleYear?: number) {
  render(<LoanRestructureModal isOpen onClose={vi.fn()} onSuccess={vi.fn()}
    paidCharges={[]} cycleYear={cycleYear} loan={{
      status: 'approved', id: 'loan', amount: 100, original_amount: 100, term_months: 2,
      interest_rate: 2, user_id: 'member', created_at,
    }} />);
}

it('usa el mes ecuatoriano, conserva febrero y limita el plazo a diciembre', () => {
  open('2026-02-01T02:00:00Z', 2026);
  const slider = screen.getByRole('slider');
  expect(slider).toHaveAttribute('max', '11');
  expect(screen.getByText(/Cuota 1 · feb/i)).toBeInTheDocument();
  fireEvent.change(slider, { target: { value: '10' } });
  fireEvent.click(screen.getByLabelText('Aumentar plazo'));
  expect(slider).toHaveValue('11');
  expect(screen.getByLabelText('Aumentar plazo')).toBeDisabled();
  expect(screen.getByText(/Cuota 11 · dic/i)).toBeInTheDocument();
});

it.each([undefined, 2026])('bloquea si no hay ciclo o el próximo vencimiento cae fuera de él (%s)', cycle => {
  open('2026-12-02T12:00:00Z', cycle);
  expect(screen.getByRole('slider')).toBeDisabled();
  expect(screen.getByText('CONFIRMAR CAMBIOS')).toBeDisabled();
});
