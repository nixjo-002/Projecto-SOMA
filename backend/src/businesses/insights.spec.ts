import { summarize } from './insights';

const month = {
  undated: 1,
  collected: 200,
  refunds: 10,
  purchases: 500,
  losses: 75,
  cancelledCost: 40,
  prices: null,
  waste: null,
};
it('excluye del margen las ventas sin costo y distingue productos homónimos y revisiones', () => {
  const row = { family: 'a', name: 'Pan', quantity: 1, sale: 100, cost: 70 };
  expect(
    summarize({
      ...month,
      delivered: [
        row,
        { ...row, name: 'Pan anterior' },
        { ...row, family: 'b', cost: 150 },
        { ...row, cost: null },
      ],
    }),
  ).toMatchObject({
    sales: 400,
    measured: 300,
    count: 4,
    missing: 1,
    cost: 290,
    profit: 10,
    products: [
      { name: 'Pan', quantity: 2, profit: 60 },
      { quantity: 1, profit: -50 },
    ],
  });
});
it('no duplica el costo del descarte y mantiene las porciones por versión', () => {
  const item = { recipe: 'r', name: 'Masa', keep: 2, discarded: 1 };
  expect(
    summarize({
      ...month,
      delivered: null,
      waste: [item, item, { ...item, recipe: 's' }],
    }),
  ).toMatchObject({
    sales: 0,
    profit: 0,
    waste: [
      { keep: 4, discarded: 2 },
      { keep: 2, discarded: 1 },
    ],
  });
});
