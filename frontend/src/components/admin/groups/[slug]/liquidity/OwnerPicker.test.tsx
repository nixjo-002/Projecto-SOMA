// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OwnerBatch } from './OwnerBatch';
import LiquidityDetailModal, { groupByDescription } from '../LiquidityDetailModal';

afterEach(() => vi.unstubAllGlobals());
const row = { id: '1', type: 'out' as const, date: '2026-01-01', period: '2026-01', description: 'Pasajes', amount: '30', paid_amount: '0', owner_id: 'a', owner_name: 'Vera - Ana' };
const other = { ...row, id: '2', description: 'Compra', date: '2026-02-01', amount: '50', paid_amount: '10' };

it('agrupa por identidad entre meses y separa homónimos, gastos e históricos', () => {
  const groups = groupByDescription([row, other, { ...row, owner_id: 'b' }, { ...row, recoverable: false },
    { ...row, owner_id: null, owner_name: null }]);
  expect(groups.map(g => g.totalPending)).toEqual([70, 30, 0, 30]);
});

it('busca por apellido y asigna sin enviar cambios de importe', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([{ id: 'a', name: 'Vera - Ana', external: false }]))
    .mockResolvedValueOnce(Response.json({ assigned: true }));
  vi.stubGlobal('fetch', fetch);
  const onSaved = vi.fn();
  render(<OwnerBatch groupId="g" rows={[row]} initial="1" onCancel={vi.fn()} onRefresh={onSaved}/>);
  fireEvent.click(screen.getByText('Elegir persona'));
  fireEvent.change(screen.getByLabelText('Buscar persona'), { target: { value: 'ana vera' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Vera - Ana' }));
  fireEvent.click(screen.getByText('Guardar responsable'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(fetch.mock.calls[1][0]).toBe('/api/admin/groups/g/liquidity/movements/assign-owner');
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ memberId: 'a', items: [{ id:'1', ownerId:'a', paidCents:0 }] });
});

it('envía solo las salidas pendientes de la persona elegida', async () => {
  const data = [row, other, { ...row, id: '3', paid_amount: '30' }, { ...row, id: '4', recoverable: false }];
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(data)).mockResolvedValueOnce(Response.json({ applied: 45 }))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetch);
  render(<LiquidityDetailModal isOpen onClose={vi.fn()} groupId="g" period="2026-02" officialCapital={120} monthLabel="Febrero"/>);
  fireEvent.click(await screen.findByText('Vera - Ana'));
  fireEvent.click(screen.getByText('Registrar devolución'));
  fireEvent.change(screen.getByLabelText('Monto que paga Vera - Ana'), { target: { value: '45' } });
  fireEvent.click(screen.getByText('Pagar $45.00'));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ expectedOwnerId: 'a', movementIds: ['2','1'], amount: 45 });
});

it('selecciona por concepto, conserva los abonos y bloquea reintentos con datos antiguos', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([{ id:'e', name:'Externa', external:true }]))
    .mockResolvedValueOnce(Response.json({ message: 'Cambió una salida' }, {status:409}));
  vi.stubGlobal('fetch', fetch);
  const refresh = vi.fn();
  render(<OwnerBatch groupId="g" rows={[row, other, {...other, id:'3', description:' PASAJES ', owner_id:null, owner_name:null}]}
    onCancel={vi.fn()} onRefresh={refresh}/>);
  fireEvent.click(screen.getByRole('button', {name:'Seleccionar Pasajes'}));
  expect(screen.getAllByRole('checkbox', {checked:true})).toHaveLength(2);
  fireEvent.click(screen.getByText('Continuar'));
  expect(screen.getByText(/2 salidas/)).toHaveTextContent('80.00');
  expect(screen.getByText(/Por devolver/)).toHaveTextContent('70.00');
  fireEvent.click(screen.getByText('Elegir persona'));
  fireEvent.click(await screen.findByText('Externa'));
  fireEvent.click(screen.getByText('Guardar responsable'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Cambió una salida');
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ externalId:'e', items:[
    {id:'1',ownerId:'a',paidCents:0}, {id:'3',ownerId:null,paidCents:1000},
  ]});
  expect(screen.queryByText('Guardar responsable')).toBeNull();
  fireEvent.click(screen.getByText('Actualizar salidas'));
  expect(refresh).toHaveBeenCalledOnce();
});
