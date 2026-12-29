// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GeneralSummaryTab from './GeneralSummaryTab';

vi.mock('./LiquidityDetailModal', () => ({ default: () => null }));
vi.mock('./InterestAdjustmentsModal', () => ({ default: () => null }));

const mobile = vi.hoisted(() => ({ enabled: false }));
vi.mock('@/components/admin/MobileAdminShell', () => ({ useMobileAdminShell: () => mobile.enabled }));
afterEach(() => { mobile.enabled = false; vi.unstubAllGlobals(); });

function metrics(collected: { type: string; total: string; total_fines: string }[] = []) {
  return { collected: collected.map(row => ({ ...row, total_collected: row.total })), settled: [], projected: [], yearlyBreakdown: collected, yearlySettled: [], yearlyBilled: [], global: { monthlyDisbursed: 0, remainingBalance: 0, monthlyLiquidityNet: 0 } };
}

describe('summary of newly configured groups', () => {
  it('shows configured modules and hides empty disabled ones', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => metrics() }));
    render(<GeneralSummaryTab groupId="new-group" cycleYear={2027} groupConfig={{ fees: { enabled: true } }} />);
    expect(await screen.findByText('Previsto este mes: $0,00')).toBeInTheDocument();
    expect(screen.queryByText('Capital Préstamos')).not.toBeInTheDocument();
    expect(screen.queryByText('Agasajos')).not.toBeInTheDocument();
    expect(screen.queryByText('Gastos Admin')).not.toBeInTheDocument();
  });
  it('keeps historical charges visible after disabling their module', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => metrics([{ type: 'loan_interest', total: '19.50', total_fines: '0' }]) }));
    render(<GeneralSummaryTab groupId="existing-group" cycleYear={2027} groupConfig={{ loans: { enabled: false } }} />);
    expect(await screen.findByText('Interés Préstamos')).toBeInTheDocument();
    expect(screen.getByText('Intereses')).toBeInTheDocument();
  });
});

const statement = {
  year: 2020, entries: [], balance: 123.45,
  months: [
    { month: '2020-11', opening: 20, closing: 120, income: 100, outflow: 0 },
    { month: '2020-12', opening: 120, closing: 123.45, income: 5, outflow: 1.55 },
  ],
};

it('abre diciembre con dos consultas, comparte los saldos y no descarga los once meses anteriores', async () => {
  mobile.enabled = true;
  const request = vi.fn(async (url: string) => Response.json(url.includes('cash-statement') ? statement : metrics()));
  vi.stubGlobal('fetch', request);
  render(<GeneralSummaryTab groupId="g" cycleYear={2020} annualAction={<button>Cierre del ciclo</button>} />);
  expect(await screen.findByText('$123.45')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls.map(([url]) => url)).toContain('/api/admin/charges/group/g/metrics/2020-12');
  fireEvent.click(screen.getByRole('button', {name: 'Movimientos'}));
  expect(screen.getByLabelText('Estado de cuenta de la caja')).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: 'Año'}));
  expect(screen.getByText('Cierre del ciclo')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', {name: 'Resumen'}));
  fireEvent.click(screen.getByRole('button', {name: 'Mes anterior'}));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(screen.getByText('$120.00')).toBeVisible();
  expect(request.mock.calls[2][0]).toContain('metrics/2020-11');
});

it('permite reintentar sin inventar un saldo cuando falla la consulta de caja', async () => {
  mobile.enabled = true;
  let fail = true;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!url.includes('cash-statement')) return Response.json(metrics());
    if (fail) throw new Error();
    return Response.json(statement);
  }));
  render(<GeneralSummaryTab groupId="g" cycleYear={2020} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo consultar el saldo');
  expect(screen.getByRole('button', {name: 'Detalle y ajustes de caja'})).toBeDisabled();
  fail = false;
  fireEvent.click(screen.getByText('Reintentar'));
  expect(await screen.findByText('$123.45')).toBeVisible();
});

it('recorre el estado de cuenta sin pedir métricas hasta regresar al resumen', async () => {
  mobile.enabled = true;
  const request = vi.fn(async (url: string) => Response.json(url.includes('cash-statement') ? statement : metrics()));
  vi.stubGlobal('fetch', request);
  render(<GeneralSummaryTab groupId="g" cycleYear={2020} />);
  await screen.findByText('$123.45');
  fireEvent.click(screen.getByRole('button', {name: 'Movimientos'}));
  fireEvent.click(screen.getByRole('button', {name: 'Mes anterior'}));
  expect(screen.getByText('Noviembre 2020')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', {name: 'Resumen'}));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(request.mock.calls[2][0]).toContain('metrics/2020-11');
});

it('muestra anticipos y abonos por cargo, actualiza y distingue los movimientos del mes', async () => {
  mobile.enabled = true;
  let applied = '40.25';
  const request = vi.fn(async (url: string) => Response.json(url.includes('cash-statement') ? statement : {
    ...metrics(), chargeCoverage: [
      { period: '2020-12', type: 'fee', billed: '80', paid: applied },
      { period: '2020-12', type: 'adminFee', billed: '1', paid: '1' },
      { period: '2020-01', type: 'adminFee', billed: '11', paid: '11' },
    ],
  }));
  vi.stubGlobal('fetch', request);
  render(<GeneralSummaryTab groupId="g" cycleYear={2020} />);
  expect(await screen.findByText('Faltan $39.75')).toBeVisible();
  expect(screen.getByText('$5.00')).toBeVisible();
  applied = '80';
  fireEvent.click(screen.getByRole('button', {name: 'Actualizar reportes'}));
  expect(await screen.findByText('Todo cubierto')).toBeVisible();
  expect(screen.getByText('$81.00')).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: 'Año'}));
  expect(screen.getByText('$92.00')).toBeVisible();
  expect(request).toHaveBeenCalledTimes(4);
});
