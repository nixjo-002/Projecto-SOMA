// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TimeProvider } from '@/context/TimeContext';
import TimeConfigModal from './TimeConfigModal';
import UserTable from './UserTable';
import PersonalManagementPage from '@/app/admin/personal/page';
import { TransferDoneModal } from './groups/[slug]/annual-closeout/TransferDoneModal';
import type { CloseoutMember } from './groups/[slug]/annual-closeout/closeoutShared';

vi.mock('@/components/admin/Sidebar', () => ({ default: () => null }));
vi.mock('@/components/ui/PremiumDatePicker', () => ({ default: () => null }));
vi.mock('@/components/ui/PremiumTimeInput', () => ({ default: () => null }));
vi.mock('@/components/ui/SomaSelect', () => ({
  default: ({ onChange }: { onChange: (id: string) => void }) =>
    <button type="button" onClick={() => onChange('ana')}>Elegir a Ana</button>,
}));

afterEach(() => vi.unstubAllGlobals());

it('limita las acciones masivas a la búsqueda y conserva la selección al cancelar', () => {
  const remove = vi.fn();
  const users = ['Ana', 'Bea', 'Cris'].map(id => ({
    id, first_name: id, last_name: 'Test', cedula: '123', email: '', telefono: '',
    whatsapp_verified: true, is_active: true, created_at: '2026-01-01',
  }));
  function Table() {
    const [ids, setIds] = useState(new Set<string>());
    return <UserTable users={users} selectedIds={ids} setSelected={setIds}
      onApprove={vi.fn()} onSuspend={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()}
      onBulkDelete={remove} mode="active" loading={false} />;
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ isSimulated: false, offset: 0 })));
  render(<TimeProvider><Table /></TimeProvider>);
  const search = screen.getByPlaceholderText(/Buscar por nombre/);
  fireEvent.change(search, { target: { value: 'Bea' } });
  fireEvent.click(screen.getByText('Seleccionar todos'));
  const bar = screen.getByText(/1 seleccionad/).parentElement!;
  fireEvent.click(within(bar).getByText('Eliminar'));
  expect(remove).toHaveBeenCalledWith(['Bea']);
  expect(screen.getByText('Deseleccionar')).toBeInTheDocument();
  fireEvent.change(search, { target: { value: 'Ana' } });
  expect(screen.getByText('Seleccionar todos')).toBeInTheDocument();
});

it('mantiene el reloj simulado si restaurar devuelve un error HTTP', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ isSimulated: true, offset: 1000 }))
    .mockResolvedValueOnce(Response.json({}, { status: 500 })));
  render(<TimeProvider><TimeConfigModal isOpen onClose={vi.fn()} /></TimeProvider>);
  fireEvent.click(await screen.findByText('Restaurar Tiempo Real'));
  expect(await screen.findByText(/No se pudo confirmar/)).toBeInTheDocument();
  expect(screen.getByText('Restaurar Tiempo Real')).toBeEnabled();
  expect(screen.queryByText(/Tiempo restaurado/)).toBeNull();
});

it('bloquea la cancelación y el fondo hasta terminar la transferencia', async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
  const close = vi.fn();
  const done = vi.fn();
  render(<TransferDoneModal baseUrl="/local" member={{ remaining: 10, userId: 'ana' } as CloseoutMember}
    onClose={close} onDone={done} />);
  fireEvent.click(screen.getByText('Confirmar y enviar mensaje'));
  expect(screen.getByText('Cancelar')).toBeDisabled();
  fireEvent.click(screen.getByRole('dialog').firstElementChild!);
  expect(close).not.toHaveBeenCalled();
  finish(Response.json({}));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(done).toHaveBeenCalledTimes(1);
});

it('comprueba el alta tras una desconexión sin repetir el envío', async () => {
  const person = { id: 'ana', first_name: 'Ana', last_name: 'Test', balance: 20 };
  const request = vi.fn().mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([person]))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json([person]))
    .mockResolvedValueOnce(Response.json([person]))
    .mockResolvedValueOnce(Response.json([person]));
  vi.stubGlobal('fetch', request);
  render(<PersonalManagementPage />);
  await waitFor(() => expect(screen.getByText('Habilitar gestión')).toBeEnabled());
  fireEvent.click(screen.getByText('Habilitar gestión'));
  fireEvent.click(screen.getByText('Elegir a Ana'));
  fireEvent.change(screen.getByLabelText('Saldo inicial'), { target: { value: '20' } });
  fireEvent.click(screen.getByText('Habilitar'));
  fireEvent.click(await screen.findByText('Comprobar estado'));
  expect(await screen.findByText(/ya está habilitado/)).toBeInTheDocument();
  expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
});
