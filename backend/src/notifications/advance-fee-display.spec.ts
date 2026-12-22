import { advanceFeeDisplay } from './notification-automation.service';

// Cuota de diciembre adelantada (part 1): en enero se pide con la fecha de enero, sin anunciar
// que vence en febrero (decisión 2026-12-19); en febrero ya muestra la suya.
describe('cuota de diciembre en el recordatorio', () => {
  const dec = { type: 'fee', part: 1, period: '2027-01', due_date: new Date('2027-02-13T04:59:59.999Z') };

  it('en enero va como «Cuota de diciembre» con la fecha límite de enero', () => {
    const shown = advanceFeeDisplay(dec, '2027-01', 12)!;
    expect(shown.concept).toBe('Cuota de diciembre');
    expect((shown.dueDate as Date).toISOString()).toBe('2027-01-13T04:59:59.999Z');
  });

  it('en febrero muestra su propio vencimiento', () => {
    expect(advanceFeeDisplay(dec, '2027-02', 12)).toEqual({ concept: 'Cuota de diciembre', dueDate: dec.due_date });
  });

  it('no toca las demás cuotas', () => {
    expect(advanceFeeDisplay({ ...dec, part: 0 }, '2027-01', 12)).toBeNull();
    expect(advanceFeeDisplay({ ...dec, type: 'adminFee' }, '2027-01', 12)).toBeNull();
    expect(advanceFeeDisplay({ ...dec, part: undefined }, '2027-01', 12)).toBeNull();
  });
});
