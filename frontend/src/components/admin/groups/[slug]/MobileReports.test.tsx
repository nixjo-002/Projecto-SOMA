// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MobileReports from './MobileReports';
import { groupByDescription } from './LiquidityDetailModal';

vi.mock('@/components/admin/MobileAdminShell', () => ({ useMobileAdminShell: () => true }));
afterEach(() => vi.unstubAllGlobals());

it('separa ingresos, gastos y devoluciones aunque coincida el concepto', () => {
  const row = { id: '1', type: 'out' as const, date: '2027-01-01', period: '2027-01', description: 'Rifa', amount: '20', paid_amount: '0' };
  const groups = groupByDescription([
    { ...row, type: 'in' }, { ...row, recoverable: false }, { ...row, paid_amount: '20' },
    { ...row, paid_amount: '19.99' },
  ]);
  expect(groups.map(g => g.totalPending)).toEqual([0, 0, 0.01]);
  expect(groupByDescription([{ ...row, paid_amount: '20' }])[0].totalPending).toBe(0);
});

it('muestra la apertura sin repetir el anticipo y conserva mes y búsqueda al volver', async () => {
  const year = 2099;
  const request = vi.fn(async () => Response.json({
    year, at: '2098-12-26T17:00:00Z', books: false, physical: 92, capital: 80, after: 0,
    chargeCoverage: [{ type: 'fee', period: '2099-01', billed: '100', paid: '81' }],
    months: Array.from({ length: 12 }, (_, i) => ({
      month: '2099-' + String(i + 1).padStart(2, '0'), opening: 92, closing: 92, income: 0, outflow: 0,
    })), entries: [{ id: 'm', day: '2099-02-05', month: '2099-02', kind: 'movement_in', amount: 1, balanceAfter: 93, title: 'Rifa' }], transfers: [],
  }));
  vi.stubGlobal('fetch', request);
  render(<MobileReports groupId="g" year={year} loans={false} annualAction={<button>Cierre</button>}/>);
  expect(await screen.findByText('$19.00')).toBeVisible();
  expect(screen.getByText('Saldo al iniciar el año: $92.00')).toBeVisible();
  expect(screen.getByText('Sin entradas ni salidas en enero')).toBeVisible();
  fireEvent.click(screen.getByText('Enero 2099'));
  fireEvent.click(screen.getByRole('button', { name: 'Diciembre' }));
  expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled();
  fireEvent.click(screen.getByText('Diciembre 2099'));
  fireEvent.click(screen.getByRole('button', { name: 'Enero' }));
  fireEvent.click(screen.getByRole('button', {name:'Mes siguiente'}));
  fireEvent.click(screen.getByText('Ver movimientos'));
  fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
  expect(screen.queryByLabelText('Buscar en el estado de cuenta')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
  const search = screen.getByLabelText('Buscar en el estado de cuenta');
  fireEvent.change(search, {target: {value: 'Rifa'}});
  fireEvent.click(screen.getByText('Año'));
  expect(screen.getByRole('button', {name:'Cierre'})).toBeVisible();
  fireEvent.click(screen.getByText('Movimientos'));
  expect(screen.getByDisplayValue('Rifa')).toBeVisible();
  expect(screen.getByText('Febrero 2099')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  request.mockRejectedValueOnce(new Error('offline'));
  fireEvent.click(screen.getByLabelText('Actualizar movimientos'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Ves la última consulta');
  expect(screen.getByDisplayValue('Rifa')).toBeVisible();
  fireEvent.click(screen.getByText('Reintentar'));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(request).toHaveBeenCalledTimes(3);
  expect(screen.getByDisplayValue('Rifa')).toBeVisible();
});
