import { planStockBatch } from './stock-batch';
import { planRun, withdraw, closeRun, type Lot } from './production';
const base = {
  id: 'base',
  family: 'base',
  revision: 1,
  name: 'Masa',
  portions: 4,
  hourly: 600,
  active: 10,
  waiting: 5,
  extras: 0,
  steps: '',
  ingredients: [
    {
      id: 'o',
      name: 'Chocolate',
      supplier: 'Casa',
      quantity: 300,
      size: 1000,
      unit: 'g',
      waste: 20,
      cents: 800,
    },
  ],
};
const final = {
  ...base,
  id: 'r',
  name: 'Pastel',
  ingredients: [],
  portions: 1,
  active: 1,
  components: [{ recipe: 'base', quantity: 1 }],
};
const q = {
  recipe: final,
  quantity: 3,
  sale: 1200,
  cost: 460,
  product: { packaging: 10, portions: 1 },
  preparations: [{ recipe: base }],
};
const lot: Lot = {
  id: 'a',
  amount: 100000,
  remaining: 100000,
  cents: 800,
  offer: 'o',
  recipe: null,
  source: null,
  created: '',
};
const dto = {
  quote: 'q',
  version: 0,
  confirm: true,
  packaging: 30,
  yields: [
    { recipe: 'base', active: 10, produced: 4, keep: 1, extras: 0 },
    { recipe: 'r', active: 3, produced: 3, keep: 0, extras: 0 },
  ],
};

it('concilia todos los centavos de un lote dividido entre pedidos', () => {
  const l = { ...lot, remaining: 3, amount: 3, cents: 100 };
  expect([
    withdraw(l, 1).cents,
    withdraw(l, 1).cents,
    withdraw(l, 1).cents,
  ]).toEqual([33, 34, 33]);
  expect(() => withdraw(l, 1)).toThrow('cantidad');
});
it('consume por antigüedad y aplica merma antes del retiro', () => {
  const run = planRun(
    q,
    [
      { ...lot, remaining: 10000 },
      { ...lot, id: 'b', cents: 1000 },
    ],
    [],
  );
  expect(run.steps[0].supplies[0]).toMatchObject({
    amount: 37500,
    cents: 355,
    draws: [
      { lot: 'a', amount: 10000 },
      { lot: 'b', amount: 27500 },
    ],
  });
});
it('la porción guardada traslada su costo al siguiente pedido sin duplicarlo', () => {
  const first = closeRun(planRun(q, [{ ...lot }], []), dto);
  expect(first).toMatchObject({
    total: 360,
    profit: 840,
    retained: 100,
    materials: 300,
    labor: 130,
  });
  const spare = {
    ...lot,
    recipe: 'base',
    offer: null,
    amount: 1,
    remaining: 1,
    cents: first.retained,
  };
  const run = planRun({ ...q, quantity: 1 }, [spare], ['a'], []);
  expect(run.steps[0]).toMatchObject({ batches: 0, fresh: 0, reusedCost: 100 });
  expect(
    closeRun(run, {
      ...dto,
      packaging: 10,
      yields: [
        { recipe: 'base', produced: 0, keep: 0, active: 0, extras: 0 },
        { recipe: 'r', produced: 1, keep: 0, active: 1, extras: 0 },
      ],
    }).total,
  ).toBe(120);
});
it('no acepta otra revisión como sustituto ni guarda más que el rendimiento', () => {
  const run = planRun(
    q,
    [{ ...lot }, { ...lot, id: 'x', recipe: 'otra', offer: null }],
    [],
  );
  expect(run.steps[0].fresh).toBe(3);
  expect(() =>
    planRun(q, [{ ...lot, id: 'x', recipe: 'otra', offer: null }], ['x']),
  ).toThrow('versión');
  expect(() =>
    closeRun(run, {
      ...dto,
      yields: [{ ...dto.yields[0], keep: 2 }, dto.yields[1]],
    }),
  ).toThrow('porciones');
  expect(() => planRun(q, [], [], [])).toThrow();
  expect(() =>
    planRun(
      q,
      [{ ...lot }],
      [],
      [{ recipe: 'base', offer: 'otra', amount: 1 }],
    ),
  ).toThrow('consumo');
});

it('separa el costo de la masa sobrante y agrupa el chocolate de las dos etapas', () => {
  const cake = { ...final, family: 'cake', ingredients: base.ingredients };
  const plan = planStockBatch([base, cake], [{ ...lot }], {
    version: 1,
    recipe: 'r',
    batches: 1,
    produced: 1,
    confirm: false,
  });
  expect(plan.review).toMatchObject({
    materials: 600,
    labor: 110,
    total: 710,
    supplies: [{ amount: 75000, missing: 0 }],
    output: [
      { recipe: 'base', amount: 3, cents: 300 },
      { recipe: 'r', amount: 1, cents: 410 },
    ],
  });
});

it('carga el adorno por unidad vendida, sin repartirlo entre los sobrantes', () => {
  const custom = planRun(
    {
      ...q,
      sale: 2700,
      cost: 1360,
      extra: { name: 'Rosas', cost: 300, charge: 500 },
    },
    [{ ...lot }],
    [],
  );
  expect(closeRun(custom, dto)).toMatchObject({
    extraCost: 900,
    total: 1260,
    profit: 1440,
    variance: -100,
  });
  expect(closeRun(custom, { ...dto, extraCost: 600 })).toMatchObject({
    total: 960,
    extraCost: 600,
  });
  expect(() =>
    closeRun(planRun(q, [{ ...lot }], []), { ...dto, extraCost: 1 }),
  ).toThrow('adicional');
});
