import { describe, expect, it } from 'vitest';
import { depositOptions, receiptDeposit, savingsActions } from './mobilePaymentOptions';

describe('opciones de ahorro en Caja', () => {
  const group = { cycle_year: 2026, modules_config: { extraSavings: { enabled: true, minDeposit: 10.25, lastDepositMonth: 8 } } };
  it('omite los depósitos si el grupo los pausa o desactiva', () => {
    expect(depositOptions({ cycle_year: 2026 })).toBeUndefined();
    expect(depositOptions({ ...group, modules_config: { extraSavings: { enabled: true, depositsPaused: true } } })).toBeUndefined();
  });
  it('respeta el mínimo y el mes del grupo si el OCR no leyó el importe', () => {
    const deposit = (cents: number, day: string) => receiptDeposit(group, 'a',
      [{ intakeId: 'b', parsed: { amount: null } }], { cents, day, intakeId: 'b', kind: 'extra' });
    expect(deposit(1024, '2026-08-31')).toBeNull();
    expect(deposit(1025, '2026-08-31')).toMatchObject({ amount: 10.25 });
    expect(deposit(1025, '2026-09-01')).toBeNull();
  });
  it('resume los pagos de ahorro sin exponer el registro interno', () => {
    const action = { id: 'a', performed_at: '2026-01-01', undone_at: '2026-02-03' };
    const chargeChanges = [{ paidAmountBefore: 1.01, paidAmountAfter: 1.10 }, { paidAmountBefore: 0, paidAmountAfter: 2 }];
    expect(savingsActions(group, [action, { ...action, snapshot: { kind: 'pay_with_savings', chargeChanges } }]))
      .toEqual([{ id: 'a', name: 'Ahorro del socio', date: '2026-01-01', undone: true, cents: 209 }]);
  });
});
