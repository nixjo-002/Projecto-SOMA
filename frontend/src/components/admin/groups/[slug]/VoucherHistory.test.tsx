// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import VoucherHistory from './VoucherHistory';

afterEach(() => vi.unstubAllGlobals());

it('permite reintentar y distinguir recepción en diciembre de aplicación en enero', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json([{ id: 'v', amount: 15, charge_count: 1, date: '2026-12-28',
      allocations: [{ id: 'a', member_name: 'Vera - Ana', amount: 15, charge_type: 'fee', period: '2027-01' }] }]));
  vi.stubGlobal('fetch', fetch);
  render(<VoucherHistory groupId="g" refreshTrigger={0} onVoucherDeleted={vi.fn()} />);
  fireEvent.click(await screen.findByText('Reintentar'));
  const date = await screen.findByText(/Recibido el 28 dic/);
  expect(screen.queryByText('Eliminar comprobante')).toBeNull();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'enero' } });
  fireEvent.click(date);
  expect(screen.getByText('enero 2027')).toBeInTheDocument();
  expect(screen.getByText('Eliminar comprobante')).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(2);
});
