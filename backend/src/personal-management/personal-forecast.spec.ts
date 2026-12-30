import { forecast } from './personal-forecast';

const balances = { bank: 100, cash: 20, managed: 300, saved: 15 };
describe('Proyección mensual personal', () => {
  it('separa banco administrado, efectivo y metas, mantiene centavos y arrastra saldos', () => {
    const result = forecast(
      '2026-12-22',
      balances,
      [
        {
          description: 'Retiro',
          planned_on: '2026-12-21',
          amount: '30.05',
          status: 'planned',
          kind: 'expense',
        },
        {
          description: 'Cobrado',
          planned_on: '2026-12-22',
          amount: '50',
          status: 'completed',
          kind: 'income',
        },
      ],
      [
        {
          kind: 'income',
          frequency: 'monthly',
          day_of_month: 31,
          amount: '10.11',
          description: 'Sueldo',
          due_on: '2026-12-31',
        },
      ],
      [
        {
          name: 'Meta',
          plan: { late: false, remaining: 9.01, perMonth: 4.51 },
        },
      ],
      ['10.11', '20.22'].map((amount, i) => ({
        amount,
        id: 'g',
        name: 'Grupo',
        concept: String(i),
        month: '2027-01',
      })),
    );
    expect(result.bank).toBe(400);
    expect(result.months).toHaveLength(12);
    const [dec, jan, feb] = result.months;
    expect(dec).toMatchObject({
      income: 10.11,
      expense: 30.05,
      free: 80.55,
      ownBank: 80.06,
      bank: 380.06,
    });
    expect(jan).toMatchObject({
      opening: 80.06,
      reserved: 24.01,
      free: 86.16,
      bank: 420.5,
      groups: [{ amount: 30.33 }],
    });
    expect(jan.groups[0].details).toHaveLength(2);
    expect(feb.movements[0].date).toBe('2027-02-28');
    expect(feb.savings).toHaveLength(0);
    expect(feb.bank).toBe(430.61);
  });
  it('mantiene visible un faltante aunque haya fondos ajenos', () => {
    const { months } = forecast(
      '2026-12-22',
      balances,
      [],
      [
        {
          description: 'Arriendo',
          amount: '200',
          kind: 'expense',
          due_on: '2026-12-23',
          frequency: 'one_time',
        },
      ],
      [],
      [],
    );
    expect(months[0].free).toBe(-95);
    expect(months[1].expense).toBe(0);
  });
});

it('reserva la deuda futura una sola vez y conserva la siguiente cuota mensual', () => {
  const result = forecast('2026-12-22', balances, [
    { kind: 'expense', amount: '22.01', status: 'planned', planned_on: '2027-01-10', description: 'Pago' },
    { kind: 'expense', amount: '20', status: 'cancelled', planned_on: '2027-01-11', description: 'Cancelado' },
    { kind: 'income', amount: '50', status: 'planned', planned_on: '2027-02-10', description: 'Ingreso' },
  ], [{ kind: 'expense', amount: '5.25', frequency: 'monthly', due_on: '2027-02-02', description: 'Plan' }], [], []);
  expect(result.months[0]).toMatchObject({ ownBank: 100, reservedDebt: 27.26, free: 77.74 });
  expect(result.months[1]).toMatchObject({ ownBank: 77.99, reservedDebt: 5.25, free: 77.74 });
  expect(result.months[2]).toMatchObject({ ownBank: 122.74, reservedDebt: 5.25, free: 122.49 });
});

it('proyecta solo el resto abonado y recupera el importe de las siguientes cuotas', () => {
  const { months } = forecast('2026-12-22', balances, [], [{
    description: 'Cuota', amount: '7.32', partial_paid: '5.00', due_on: '2027-01-01',
    kind: 'expense', frequency: 'monthly', day_of_month: 1,
  }], [], []);
  expect(months[0]).toMatchObject({ expense: 0, reservedDebt: 7.32 });
  expect(months[1]).toMatchObject({ expense: 7.32, reservedDebt: 12.32 });
  expect(months[2]).toMatchObject({ expense: 12.32, reservedDebt: 12.32 });
});

it('identifica repeticiones futuras sin duplicar la cuota activa y conserva la meta de cada aporte', () => {
  const { months } = forecast('2026-12-22', balances, [], [{
    id: 'weekly', description: 'Curso', amount: '9.50', partial_paid: '0.50',
    due_on: '2026-12-23', frequency: 'weekly', kind: 'expense',
  }], [{ id: 'g', name: 'Curso', plan: { remaining: 12, perMonth: 6, late: false } }], []);
  expect(months[0].movements).toHaveLength(2);
  expect(months[0].movements[0].futureSeries).toBeUndefined();
  expect(months[0].movements[1]).toMatchObject({ date: '2026-12-30', amount: -10, futureSeries: true, obligationId: 'weekly' });
  expect(months[1].savings).toEqual([{ goalId: 'g', name: 'Curso', amount: 6 }]);
  expect(months[1].movements.every(m => m.futureSeries)).toBe(true);
});
