// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AdminAccessProvider } from '@/context/AdminAccessContext';
import UnifiedConfigModal from './UnifiedConfigModal';

function openConfig(readOnly: boolean) {
  const onSave = vi.fn();
  const dialog = <UnifiedConfigModal groupConfig={{ fees: { enabled: true } }}
    saving={false} onSave={onSave} onClose={vi.fn()} />;
  render(readOnly ? <AdminAccessProvider mode="group">{dialog}</AdminAccessProvider> : dialog);
  fireEvent.click(screen.getByRole('button', { name: /Préstamos Desactivado/ }));
  return onSave;
}

it('al pasar a un módulo sin configurar muestra el interruptor apagado y conserva el borrador', () => {
  const onSave = openConfig(false);
  const toggle = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Activar Préstamos' });
  expect(toggle.checked).toBe(false);
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('button', { name: /Cuotas y Aportes Activado/ }));
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/ }));
  expect(onSave).toHaveBeenCalledWith({ fees: { enabled: true }, loans: { enabled: true } });
});

it('en solo lectura muestra el estado sin ofrecer activación ni guardado', () => {
  openConfig(true);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /Guardar Cambios/ })).toBeNull();
  expect(screen.getByText('Préstamos', { selector: 'span.font-bold' }).nextElementSibling?.textContent).toBe('Desactivado');
});
