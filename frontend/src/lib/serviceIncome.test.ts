import { it, expect } from 'vitest';
import { serviceIncome } from './serviceIncome';
const e = {
  id: '1',
  target: 'user',
  service: 'business',
  plan: 'web',
  action: 'payment' as const,
  recordedOn: '2026-12-25',
  ends: '2027-01-02',
  cents: 750,
  units: 1,
};
const p = { groupId: 'group', day: '2026-12-12', period: '2026-11', cents: 150, savings: 50, fund: 50 };
it('suma por fecha de ingreso y separa anticipos abiertos de todos los periodos', () => {
  const report = serviceIncome(
    '2026-12-26',
    '2026-12',
    [e, { ...e, id: '2', action: 'pause' }, { ...e, id: '3', service: 'group' }],
    [p, { ...p, day: '2026-11-01' }],
  );
  expect(report).toMatchObject({
    total: 900,
    groups: 150,
    individual: 750,
    savings: 100,
    fund: 100,
    paused: 1,
    active: 0,
    soon: [],
  });
  expect(report.months).toEqual(['2026-12', '2026-11']);
});
it('distingue renovaciones anticipadas, cambios de plan y vencimientos sin sumar reactivaciones', () => {
  const report = serviceIncome(
    '2026-12-26',
    '2026-12',
    [
      { ...e, id: '10', action: 'resume' },
      { ...e, id: '9', action: 'pause' },
      e,
      { ...e, id: '2', service: 'personal', plan: 'personal', cents: 250, ends: '2026-12-26' },
      { ...e, id: '3', target: 'other', ends: '2027-01-03' },
    ],
    [],
  );
  expect(report).toMatchObject({
    total: 1750,
    active: 2,
    paused: 0,
    soon: [{ id: '10' }],
    expired: [{ id: '2' }],
  });
  expect(report.amounts.get('web')).toBe(1500);
});

it('distingue gracia, suspensión y corte en el primer día sin acceso', () => {
  const report = serviceIncome(
    '2027-01-03',
    '2027-01',
    [
      { ...e, accessUntil: '2027-01-04' },
      { ...e, target: 'b', accessUntil: '2027-01-03' },
      { ...e, target: 'c', action: 'pause', accessUntil: '2027-01-04' },
    ],
    [],
  );
  expect(report).toMatchObject({
    active: 0,
    paused: 1,
    grace: [{ target: 'user' }],
    expired: [{ target: 'b' }],
    total: 0,
  });
});
it('mantiene activa la cortesía automática sin marcarla como cobro próximo', () => {
  const free = { ...e, action: 'courtesy' as const, autoRenew: true, cents: 0 };
  expect(serviceIncome('2027-01-01', '2027-01', [free], [])).toMatchObject({
    total: 0, active: 1, soon: [],
  });
});
