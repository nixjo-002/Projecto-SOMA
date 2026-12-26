import { calculate } from './costing';
const recipe = {
  name: 'Brownie',
  steps: '',
  active: 30,
  waiting: 40,
  hourly: 600,
  extras: 460,
  portions: 12,
  ingredients: [
    {
      name: 'Chocolate',
      supplier: 'Sierra',
      id: 'a',
      unit: 'g',
      quantity: 300,
      size: 1000,
      cents: 800,
    },
  ],
};
const product = { packaging: 20, portions: 1 };
const order = { quantity: 12, price: 150, goal: 30 };
describe('Cotización por tandas', () => {
  it('incluye trabajo activo y empaque solo de las unidades vendidas', () => {
    expect(calculate(recipe, product, order)).toMatchObject({
      cost: 1240,
      suggested: 148,
      minutes: 70,
      profit: 560,
    });
    expect(
      calculate(recipe, product, { ...order, quantity: 13 }),
    ).toMatchObject({
      cost: 2260,
      spare: 11,
      minutes: 140,
      profit: -310,
      suggested: 249,
    });
  });
  it('consume seis porciones por caja', () => {
    expect(
      calculate(recipe, { ...product, portions: 6 }, { ...order, quantity: 2 }),
    ).toMatchObject({ batches: 1, cost: 1040 });
  });
  it('conserva las fracciones hasta el total', () => {
    expect(
      calculate(
        {
          ...recipe,
          active: 0,
          extras: 0,
          portions: 1,
          ingredients: [
            { ...recipe.ingredients[0], size: 3, quantity: 1, cents: 1 },
          ],
        },
        { ...product, packaging: 0 },
        { ...order, quantity: 3 },
      ),
    ).toMatchObject({ cost: 1 });
  });
});
