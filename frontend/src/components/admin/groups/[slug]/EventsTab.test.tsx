// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import EventsTab from './EventsTab';

const month = (index: number) => (
  <EventsTab groupId="test" selectedMonthDate={new Date(2026, index, 1)} navigateMonth={vi.fn()} />
);
const events = (title: string) => Response.json([{ id: '1', type: 'admin_alert', title }]);

afterEach(() => vi.unstubAllGlobals());

it('descarta la respuesta anterior al cambiar de mes', async () => {
  let finish!: (response: Response) => void;
  const request = vi.fn()
    .mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(events('Febrero'));
  vi.stubGlobal('fetch', request);
  const { rerender } = render(month(0));
  rerender(month(1));
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  await screen.findByText('Febrero');
  await act(async () => { finish(events('Enero')); });
  expect(screen.queryByText('Enero')).toBeNull();
  expect(screen.getByText('Febrero')).toBeTruthy();
});

it('permite reintentar una consulta fallida y distingue un mes vacío', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json([])));
  render(month(2));
  await screen.findByRole('alert');
  expect(screen.queryByText('Sin movimientos en estas fechas')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByText('Sin movimientos en estas fechas');
  expect(screen.queryByRole('alert')).toBeNull();
});
