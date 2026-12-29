// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { StatementRow } from './CashStatement';

it('despliega el mes cubierto y los importes sin modificar el saldo', () => {
  render(<StatementRow fmt={n => '$' + n.toFixed(2)} entry={{
    id: 'v:1', day: '2026-12-28', month: '2026-12', at: '', title: 'Pago de Vera - Ana',
    amount: 8, balanceAfter: 40, kind: 'payment', breakdown: [
      { period: '2027-01', label: 'Cuota', amount: 7, partial: true },
      { period: '2027-01', label: 'Multa', amount: 1 },
    ],
  }} />);
  const row = screen.getByRole('button');
  expect(row).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(row);
  expect(screen.getByText('Enero 2027')).toBeInTheDocument();
  expect(screen.getByText(/Abono/)).toBeInTheDocument();
  expect(screen.getByText('Multa')).toBeInTheDocument();
  expect(screen.getByText('$1.00')).toBeInTheDocument();
  expect(screen.getByText('Saldo $40.00')).toBeInTheDocument();
  fireEvent.click(row);
  expect(screen.queryByRole('list')).toBeNull();
});
