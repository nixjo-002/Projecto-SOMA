// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import FineDisclosure from './FineDisclosure';

it('abre el desglose sin seleccionar el cargo y oculta filas sin multa', () => {
  const select = vi.fn();
  const { container, rerender } = render(<FineDisclosure items={[]} />);
  expect(container.firstChild).toBeNull();
  rerender(<div onClick={select}><FineDisclosure items={[{
    id: 'a', period: '2026-11', due: '2026-11-30', label: 'Interés', days: 2,
    paid: 1, pending: 0.50, registered: false,
    steps: [{ label: 'Multa diaria', formula: '$10.00 × 2.5% × 2', amount: 0.50 }],
  }]} /></div>);
  fireEvent.click(screen.getByText(/Multa pendiente/));
  expect(container.querySelector('details')?.open).toBe(true);
  expect(screen.getByText('$10.00 × 2.5% × 2')).toBeVisible();
  expect(select).not.toHaveBeenCalled();
});
