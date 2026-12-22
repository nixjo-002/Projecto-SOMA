// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PaymentPanelHeader } from './PaymentPanelHeader';

const noop = () => undefined;
const base = {
  activeFamilyBreakdown: undefined, activeIntakeId: 'i1', activeReceiptColor: null, applyReceipt: noop,
  clearActiveReceipt: noop, handleClose: noop, intakeId: 'i1', isLoadingPendingReceipt: false, manualAmount: '',
  pendingReceipts: [], receiptData: null, receiptDateWarning: null, receiptImage: null, selectedMemberId: 'ana',
  setAllocations: noop, setDismissTargetIntakeId: noop, setEditingFeeId: noop, setManualAmount: noop,
  setPendingReceipts: noop, setSelectedMemberId: noop, setShowImageLightbox: noop, setShowReceiptModal: noop,
};

describe('formas de repartir un pago de familia', () => {
  it('muestra cada forma con sus personas y elige una con un toque', () => {
    const choose = vi.fn();
    render(<PaymentPanelHeader {...base}
      readings={[
        [{ name: 'Pérez - Ana', amount: 40.5 }, { name: 'Pérez - Sofía', amount: 0.5 }],
        [{ name: 'Pérez - Ana', amount: 20.5 }, { name: 'Pérez - Sofía', amount: 20.5 }],
      ]}
      chosenReading={null}
      onChooseReading={choose}
    />);
    expect(screen.getByText('Este pago se puede repartir de 2 formas')).toBeTruthy();
    const second = screen.getByRole('button', { name: /Forma 2/ });
    expect(second.textContent).toContain('$20.50');
    fireEvent.click(second);
    expect(choose).toHaveBeenCalledWith(1);
  });

  it('con una sola forma no se muestra', () => {
    render(<PaymentPanelHeader {...base} readings={[[{ name: 'Pérez - Ana', amount: 41 }]]} onChooseReading={noop} />);
    expect(screen.queryByText(/se puede repartir/)).toBeNull();
  });
});
