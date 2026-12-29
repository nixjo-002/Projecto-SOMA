// @vitest-environment jsdom
import { CashStep } from '@/components/ui/CashStep';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AdminAccessProvider } from '@/context/AdminAccessContext';
import PagosTab from './PagosTab';

import { Wallet } from 'lucide-react';
import { CashTools } from './CashTools';
import CreateActivityModal from './CreateActivityModal';

let selectedTool = '';
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/admin/groups/sol',
  useSearchParams: () => new URLSearchParams('tab=pagos&view=tools&period=2026-01' + selectedTool),
}));
vi.mock('./AportesAnnualModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => isOpen ? <div>Aportes del año</div> : null,
}));

function tools(mode: 'main' | 'group', capitalBooks: boolean, groupId?: string) {
  const date = new Date('2026-06-01T12:00:00Z');
  return <AdminAccessProvider mode={mode}>
    <PagosTab groupId={groupId} fees={[]} members={[]} rosterMembers={[]} slug="sol" cycleYear={2026}
      currentTime={date} selectedMonthDate={date} navigateMonth={vi.fn()}
      getAvatarColor={() => ''} onChargesCreated={vi.fn()}
      handleDeleteMonthlyCharges={vi.fn()} setShowUnifiedConfig={vi.fn()}
      groupConfig={{ fees: { enabled: true } }} capitalBooks={capitalBooks} />
  </AdminAccessProvider>;
}

it('muestra solo módulos habilitados y respeta el permiso de crear valores', () => {
  const { rerender } = render(tools('group', false));
  expect(screen.queryByText('Crear cargos del ciclo')).toBeNull();
  expect(screen.queryByText('Préstamos y solicitudes')).toBeNull();
  expect(screen.queryByText('Consultar capital')).toBeNull();
  expect(screen.queryByLabelText('Buscar socio')).toBeNull();
  rerender(tools('main', true));
  expect(screen.getByText('Crear cargos del ciclo')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Consultar capital'));
  expect(screen.getByText(/enero.*2026/i)).toBeInTheDocument();
  expect(replace).toHaveBeenCalledWith('/admin/groups/sol?tab=capital&period=2026-01');
  fireEvent.click(screen.getByText('Revisar aportes'));
  expect(screen.getByText('Aportes del año')).toBeInTheDocument();
});

it('oculta secciones sin permisos y lleva directamente a las solicitudes', () => {
  const onClick = vi.fn();
  render(<CashTools tools={[
    { section: 'Cobros del grupo', title: 'Revisar aportes', label: 'Aportes', icon: Wallet, on: false, onClick },
    { section: 'Financiamiento', title: 'Préstamos y solicitudes', label: 'Préstamos', icon: Wallet, on: true, badge: 2, onClick },
  ]} />);
  expect(screen.queryByText('Cobros del grupo')).toBeNull();
  expect(screen.queryByText('Revisar aportes')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Préstamos y solicitudes.*2.*solicitudes pendientes/ }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('identifica los importes por socio y los oculta al quitar la selección', () => {
  const onCreate = vi.fn();
  const members = [{ id: 'a', first_name: 'Ana', last_name: 'Vera' }] as React.ComponentProps<typeof CreateActivityModal>['members'];
  render(<CreateActivityModal members={members} currentTime={new Date(2026, 1, 1)} capitalDisponible={200}
    getAvatarColor={() => ''} onClose={vi.fn()} onCreate={onCreate} saving={false} />);
  const toggle = screen.getByRole('button', { name: /Vera.*Ana/i });
  fireEvent.click(toggle);
  const price = screen.getByRole('spinbutton', { name: /Precio por unidad de Vera.*Ana/i });
  expect(price.getAttribute('inputmode')).toBe('decimal');
  fireEvent.change(price, { target: { value: '12.50' } });
  expect((price as HTMLInputElement).valueAsNumber).toBe(12.5);
  fireEvent.click(toggle);
  expect(screen.queryByRole('spinbutton', { name: /Precio por unidad de Vera/i })).toBeNull();
  expect(onCreate).not.toHaveBeenCalled();
});

it('selecciona solo socios visibles y evita gastar con capital cero', () => {
  const members = [{ id: 'a', first_name: 'Ana', last_name: 'Vera' }, { id: 'b', first_name: 'Luis', last_name: 'Luna' }] as React.ComponentProps<typeof CreateActivityModal>['members'];
  render(<CreateActivityModal members={members} currentTime={new Date(2026, 1, 1)} capitalDisponible={0}
    getAvatarColor={() => ''} onClose={vi.fn()} onCreate={vi.fn()} saving={false} />);
  const search = screen.getByLabelText('Buscar socio por nombre');
  fireEvent.change(search, { target: { value: 'Ana' } });
  fireEvent.click(screen.getByLabelText('Seleccionar socios visibles'));
  fireEvent.change(search, { target: { value: '' } });
  expect(screen.getByLabelText(/Vera.*Ana/i, { selector: 'button' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText(/Luna.*Luis/i, { selector: 'button' })).toHaveAttribute('aria-pressed', 'false');
  const cost = screen.getByLabelText('Inversión en dólares');
  fireEvent.change(cost, { target: { value: '12' } });
  expect(cost).toHaveAttribute('aria-invalid', 'true');
});

it('usa un solo regreso nativo en el creador y conserva el mes al volver', () => {
  const postMessage = vi.fn();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  try {
    render(tools('main', true));
    fireEvent.click(screen.getByText('Crear cargos del ciclo'));
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'soma.cashTool', open: true }));
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
    fireEvent(window, new Event('soma.cashReady'));
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Volver' })).toBeNull();
    fireEvent(window, new Event('soma.cashBack'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/enero.*2026/i)).toBeVisible();
    expect(postMessage).toHaveBeenLastCalledWith(JSON.stringify({ type: 'soma.cashTool', open: false }));
  } finally {
    vi.unstubAllGlobals();
  }
});

vi.mock('./EventsTab', () => ({ default: () => <div>Lista de alertas</div> }));
vi.mock('./VoucherHistory', () => ({ default: () => <div>Lista de comprobantes</div> }));

it('mantiene una sola pantalla al pasar de eventos a anticipos y volver', () => {
  const postMessage = vi.fn();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  try {
    render(tools('group', false, 'sol'));
    fireEvent.click(screen.getByRole('button', { name: 'Eventos y alertas' }));
    fireEvent(window, new Event('soma.cashReady'));
    expect(screen.getByRole('dialog')).toHaveClass('fixed', 'inset-0', 'bg-white');
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
    fireEvent.click(screen.getByText(/Ver pagos de otras fechas/));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Historial de pagos');
    expect(screen.getByRole('dialog')).toHaveClass('fixed', 'inset-0', 'bg-white');
    expect(screen.queryByText('Lista de alertas')).toBeNull();
    fireEvent(window, new Event('soma.cashBack'));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Eventos y alertas');
    fireEvent(window, new Event('soma.cashBack'));
    expect(screen.getByRole('button', { name: 'Historial de pagos' })).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('Atrás atiende solo el último paso, respeta el guardado y recupera la herramienta', () => {
  const postMessage = vi.fn();
  vi.stubGlobal('ReactNativeWebView', { postMessage });
  try {
    render(tools('main', true));
    fireEvent.click(screen.getByText('Crear cargos del ciclo'));
    fireEvent(window, new Event('soma.cashReady'));
    const drawer = vi.fn();
    const form = vi.fn();
    const parent = render(<CashStep onBack={drawer} />);
    const child = render(<CashStep onBack={form} busy />);
    expect(postMessage).toHaveBeenLastCalledWith(JSON.stringify({ type: 'soma.cashTool', open: true, nested: true }));
    fireEvent(window, new Event('soma.cashBack'));
    expect(form).not.toHaveBeenCalled();
    child.rerender(<CashStep onBack={form} />);
    fireEvent(window, new Event('soma.cashBack'));
    expect(form).toHaveBeenCalledTimes(1);
    expect(drawer).not.toHaveBeenCalled();
    child.unmount();
    fireEvent(window, new Event('soma.cashBack'));
    expect(drawer).toHaveBeenCalledTimes(1);
    parent.unmount();
    expect(screen.getByRole('dialog')).toBeVisible();
    fireEvent(window, new Event('soma.cashBack'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-cash-native');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('abre el aporte elegido desde la app sin un segundo menú', () => {
  selectedTool = '&tool=fees';
  try {
    render(tools('group', false, 'id'));
    expect(screen.getByText('Aportes del año')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revisar aportes' })).toBeNull();
  } finally {
    selectedTool = '';
  }
});
