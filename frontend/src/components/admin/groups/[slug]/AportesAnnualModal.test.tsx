// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps, ReactNode } from 'react';
import AportesAnnualModal from './AportesAnnualModal';
import { CashMonthContext } from './annual/AnnualMatrix';

vi.mock('./annual/ConceptModalShell', () => ({ default: ({ children, actions }: { children: ReactNode; actions: ReactNode }) => <>{actions}{children}</> }));
vi.mock('@/components/admin/DeleteFeesModal', () => ({ default: () => null }));

const props = (over: Partial<ComponentProps<typeof AportesAnnualModal>> = {}): ComponentProps<typeof AportesAnnualModal> => ({
  isOpen: true, onClose: vi.fn(), members: [], fees: [],
  groupConfig: { fees: { enabled: true } }, groupName: 'Nuevo grupo',
  currentTime: new Date('2027-01-01'), cycleYear: 2027, getAvatarColor: () => '',
  onSelectMember: vi.fn(), handleDeleteMonthlyCharges: vi.fn(),
  setShowUnifiedConfig: vi.fn(), newDueDate: '', setNewDueDate: vi.fn(),
  selectedDueDateTypes: [], setSelectedDueDateTypes: vi.fn(), updatingDueDate: false,
  handleUpdateDueDate: vi.fn(), showEditDueDateModal: false, setShowEditDueDateModal: vi.fn(),
  ...over,
});

describe('Aportes: crear valores', () => {
  it('abre «Crear cargos», el panel único de cuota, gestión y agasajo', async () => {
    const onCreateValues = vi.fn();
    render(<AportesAnnualModal {...props({ onCreateValues })} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Crear cargos' }));
    expect(onCreateValues).toHaveBeenCalledOnce();
  });

  it('sin panel disponible no muestra el botón', () => {
    render(<AportesAnnualModal {...props()} />);
    expect(screen.queryByRole('button', { name: 'Crear cargos' })).toBeNull();
  });
});

it('respeta el mes de Caja y usa enero al abrir un ciclo futuro sin selección', () => {
  const modal = <AportesAnnualModal {...props({ currentTime: new Date('2026-12-28T12:00:00Z') })} />;
  const { rerender } = render(modal);
  expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Ene');
  rerender(<CashMonthContext.Provider value={2}>{modal}</CashMonthContext.Provider>);
  expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Mar');
});

it('abre el calendario del mes consultado y envía ese período aunque la nueva fecha sea de otro mes', async () => {
  const user = userEvent.setup();
  const data = props({ currentTime: new Date('2026-12-28T12:00:00Z'), selectedDueDateTypes: ['fee'] });
  const view = (show: boolean, date = '') => <CashMonthContext.Provider value={0}>
    <AportesAnnualModal {...data} showEditDueDateModal={show} newDueDate={date} />
  </CashMonthContext.Provider>;
  const { rerender } = render(view(false));
  await user.click(screen.getByRole('tab', { name: 'Feb' }));
  rerender(view(true));
  expect(screen.getByText(/Cargos de febrero.*2027/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  await user.click(screen.getByText('Seleccionar fecha'));
  expect(screen.getByText('febrero 2027')).toBeVisible();
  rerender(view(true, '2027-03-01'));
  await user.click(screen.getByRole('button', { name: 'Guardar' }));
  expect(data.handleUpdateDueDate).toHaveBeenCalledWith('2027-02');
});
