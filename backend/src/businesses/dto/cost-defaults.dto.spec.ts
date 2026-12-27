import { validateDefaults } from './cost-defaults.dto';

it('normaliza la entrada y admite tanto sueldo como tarifa', () => {
  expect(
    validateDefaults({
      goal: '600',
      hours: '5',
      days: '20',
      bill: '18',
      kwh: '150',
      watts: '1500',
      minutes: '40',
      rate: '',
    }),
  ).toMatchObject({ goal: '600', minutes: '40' });
  expect(validateDefaults({ rate: ' 4,5 ', other: '' })).toEqual({
    rate: '4.5',
  });
});
it('descarta ajustes incompletos, incompatibles o fuera de rango', () => {
  for (const values of [
    { rate: '0' },
    { water: '6' },
    { water: '5', waterBatches: '0' },
    { goal: '500', days: '32', hours: '3' },
    { rate: '6', goal: '500', days: '20', hours: '4' },
    { refill: '4.567', batches: '5' },
    { owner: 'other' },
    { other: 123 },
    {
      bill: '12',
      kwh: '1',
      watts: '500',
      minutes: '30',
      monthlyLight: '20',
      monthlyBatches: '10',
    },
  ]) {
    expect(() => validateDefaults(values)).toThrow();
  }
});
