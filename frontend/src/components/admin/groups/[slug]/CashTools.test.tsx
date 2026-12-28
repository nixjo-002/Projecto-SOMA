// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AdminAccessProvider } from '@/context/AdminAccessContext';
import PagosTab from './PagosTab';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/admin/groups/sol',
  useSearchParams: () => new URLSearchParams('tab=pagos&view=tools'),
}));
vi.mock('./AportesAnnualModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => isOpen ? <div>Aportes del año</div> : null,
}));

function tools(mode: 'main' | 'group', capitalBooks: boolean) {
  const date = new Date('2026-06-01T12:00:00Z');
  return <AdminAccessProvider mode={mode}>
    <PagosTab fees={[]} members={[]} rosterMembers={[]} slug="sol" cycleYear={2026}
      currentTime={date} selectedMonthDate={date} navigateMonth={vi.fn()}
      getAvatarColor={() => ''} setFineExplanation={vi.fn()} onChargesCreated={vi.fn()}
      handleDeleteMonthlyCharges={vi.fn()} setShowUnifiedConfig={vi.fn()}
      groupConfig={{ fees: { enabled: true } }} capitalBooks={capitalBooks} />
  </AdminAccessProvider>;
}

it('muestra solo módulos habilitados y respeta el permiso de crear valores', () => {
  const { rerender } = render(tools('group', false));
  expect(screen.queryByText('Crear valores')).toBeNull();
  expect(screen.queryByText('Préstamos')).toBeNull();
  expect(screen.queryByText('Capital')).toBeNull();
  expect(screen.queryByLabelText('Buscar socio')).toBeNull();
  rerender(tools('main', true));
  expect(screen.getByText('Crear valores')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Capital'));
  expect(replace).toHaveBeenCalledWith('/admin/groups/sol?tab=capital');
  fireEvent.click(screen.getByText('Aportes'));
  expect(screen.getByText('Aportes del año')).toBeInTheDocument();
});
