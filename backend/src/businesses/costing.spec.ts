import { priceReview } from './price-review';
import { shopping, shoppingFor } from './shopping';
import { batchCost, calculate, simulationTerms } from './costing';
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

describe('Subrecetas y merma', () => {
  const base = {
    ...recipe,
    id: 'base',
    family: 'crema',
    revision: 1,
    portions: 10,
    active: 5,
    waiting: 10,
    hourly: 0,
    extras: 0,
    ingredients: [{ ...recipe.ingredients[0], waste: 20 }],
  };
  const parent = {
    ...recipe,
    ingredients: [],
    active: 0,
    waiting: 0,
    extras: 0,
    components: [{ recipe: 'base', quantity: 4 }],
  };
  const unit = { portions: 1, packaging: 0 };
  it('compra 375 g para obtener 300 útiles y comparte una tanda entre dos ramas', () => {
    const other = { ...parent, id: 'other', family: 'child', revision: 1 };
    const both = {
      ...parent,
      components: [...parent.components, { recipe: 'other', quantity: 1 }],
    };
    const result = calculate(both, unit, order, [other, base]);
    expect(result).toMatchObject({ cost: 300, minutes: 15 });
    expect(result.preparations[0]).toMatchObject({
      batches: 1,
      required: 8,
      spare: 2,
    });
  });
  it('acumula el consumo de todas las tandas del producto antes de redondear', () => {
    expect(
      calculate(parent, unit, { ...order, quantity: 13 }, [base]),
    ).toMatchObject({ cost: 300, minutes: 15, batches: 2 });
    expect(
      calculate(parent, unit, { ...order, quantity: 25 }, [base]),
    ).toMatchObject({ cost: 600, minutes: 30, batches: 3 });
  });
  it('rechaza dependencias circulares o ausentes', () => {
    expect(() => calculate(parent, unit, order)).toThrow('Subreceta');
    expect(() =>
      calculate(parent, unit, order, [
        { ...base, components: parent.components },
      ]),
    ).toThrow('sí misma');
  });
});

describe('Insumos para comprar', () => {
  it('suma la misma oferta con mermas diferentes antes de redondear a paquetes', () => {
    const other = {
      ...recipe,
      ingredients: [{ ...recipe.ingredients[0], quantity: 320, waste: 20 }],
    };
    const plan = {
      recipe,
      batches: 2,
      preparations: [{ recipe: other, batches: 1 }],
    };
    expect(shopping(plan)).toMatchObject({
      total: 800,
      items: [{ gross: 1000, packs: 1 }],
    });
    expect(shopping({ ...plan, batches: 3 })).toMatchObject({
      total: 1600,
      items: [{ gross: 1300, packs: 2 }],
    });
  });
  it('distingue presentaciones de distintos proveedores aunque tengan el mismo nombre', () => {
    const other = {
      ...recipe,
      ingredients: [
        { ...recipe.ingredients[0], id: 'z', supplier: 'Otro', cents: 500 },
      ],
    };
    expect(
      shopping({
        recipe,
        batches: 1,
        preparations: [{ recipe: other, batches: 1 }],
      }).total,
    ).toBe(1300);
  });
});

it('consolida el mismo insumo entre pedidos antes de comprar paquetes', () => {
  const plan = { recipe, batches: 1 };
  expect(shoppingFor([plan, plan, plan])).toMatchObject({
    total: 800,
    items: [{ gross: 900, packs: 1 }],
  });
  expect(shoppingFor([plan, plan, plan, plan])).toMatchObject({
    total: 1600,
    items: [{ gross: 1200, packs: 2 }],
  });
});

it('la agenda cubre los retiros enteros de cada pedido con merma', () => {
  const plan = {
    recipe: {
      ...recipe,
      ingredients: [
        {
          ...recipe.ingredients[0],
          quantity: 1,
          unit: 'u',
          waste: 10,
          size: 3,
        },
      ],
    },
    batches: 1,
  };
  expect(shoppingFor([plan, plan]).items[0]).toMatchObject({
    gross: 4,
    packs: 2,
  });
});

describe('Revisión de precios', () => {
  it('actualiza subrecetas por presentación sin tocar el histórico y excluye versiones anteriores', () => {
    const item = recipe.ingredients[0];
    const sub = { ...recipe, id: 's', family: 's', revision: 1 };
    const parent = {
      ...recipe,
      id: 'r',
      family: 'r',
      revision: 1,
      ingredients: [],
      components: [{ recipe: 's', quantity: 12 }],
    };
    const p = {
      ...product,
      id: 'p',
      family: 'p',
      revision: 2,
      price: 150,
      recipe: 'r',
    };
    const offer = { ...item, created_at: new Date(2), cents: 1800 };
    expect(
      priceReview(
        [
          p,
          { ...p, id: 'old', revision: 1 },
          { ...p, family: 'x', recipe: null },
        ],
        [parent, sub],
        [
          offer,
          { ...offer, cents: 10, created_at: new Date(1) },
          { ...offer, size: 500, cents: 1 },
          { ...offer, supplier: 'Otro', cents: 2 },
        ],
      ),
    ).toEqual([{ id: 'p', quantity: 12, original: 2000, cost: 2300 }]);
    expect(item.cents).toBe(800);
  });
});

it('reconcilia una tanda con merma y dos tandas de una subreceta', () => {
  const child = {
    ...recipe,
    id: 'child',
    family: 'base',
    revision: 1,
    ingredients: [{ ...recipe.ingredients[0], quantity: 270, waste: 10 }],
  };
  const root = {
    ...recipe,
    ingredients: [],
    components: [{ recipe: child.id, quantity: 13 }],
  };
  expect(batchCost(root, [child])).toEqual({
    cost: 2760,
    materials: 480,
    labor: 900,
    extras: 1380,
    active: 90,
    waiting: 120,
  });
});
it('reconcilia fracciones de centavo con el total de la cotización', () => {
  const amount = batchCost({
    ...recipe,
    active: 1,
    hourly: 30,
    extras: 0,
    ingredients: [{ ...recipe.ingredients[0], quantity: 1 }],
  });
  expect(amount).toMatchObject({ cost: 1, labor: 1, materials: 0 });
});

it('comparte la preparación de una subreceta entre dos tandas parciales', () => {
  const child = { ...recipe, id: 'child', family: 'base', revision: 1 };
  const root = {
    ...recipe,
    ingredients: [],
    components: [{ recipe: child.id, quantity: 5 }],
  };
  const result = batchCost(root, [child], 13);
  expect(result).toEqual({
    cost: 2520,
    materials: 240,
    labor: 900,
    extras: 1380,
    active: 90,
    waiting: 120,
  });
  expect(result).toEqual(batchCost(root, [child], 24));
  expect(result.cost).toBe(
    calculate(root, { portions: 1, packaging: 0 }, { ...order, quantity: 13 }, [
      child,
    ]).cost,
  );
});
it('redondea al terminar de sumar las tandas y valida la cantidad vendida', () => {
  const tiny = { ...recipe, hourly: 1, extras: 0, ingredients: [] };
  expect(batchCost(tiny, [], 13).cost).toBe(1);
  for (const value of [0, -1, 1.5, 10001])
    expect(() => batchCost(recipe, [], value)).toThrow(/porciones/);
});

describe('Cotización desde una simulación', () => {
  const source = { ...recipe, id: 'r' };
  const pack = { portions: 6 };
  const simulation = { recipe: 'r', list: 105, discount: 10 };
  const quote = { simulation, offers: ['a'], quantity: 2, price: 570 };
  it('conserva el redondeo por porción sin descontar dos veces', () => {
    expect(simulationTerms(quote, pack, source)).toEqual(simulation);
    expect(
      simulationTerms({ ...quote, simulation: undefined }, pack, source),
    ).toBeUndefined();
  });
  it('rechaza otra receta, ofertas alteradas, exceso de porciones y precios distintos', () => {
    for (const patch of [
      { simulation: { ...simulation, recipe: 'x' } },
      { offers: ['otro'] },
      { quantity: 1667 },
      { price: 567 },
    ]) {
      expect(() =>
        simulationTerms({ ...quote, ...patch }, pack, source),
      ).toThrow(/simulación/);
    }
  });
});

describe('Consumo previsto de ingredientes con merma', () => {
  const egg = {
    ...recipe.ingredients[0],
    name: 'Huevo',
    unit: 'u',
    quantity: 1,
    waste: 10,
    cents: 100,
    size: 1,
  };
  const base = {
    ...recipe,
    ingredients: [egg],
    active: 0,
    extras: 0,
    portions: 1,
  };
  const box = { portions: 1, packaging: 0 };
  const sale = { quantity: 1, price: 150, goal: 20 };
  it('cotiza lo que se retirará y redondea una sola vez por preparación', () => {
    expect(calculate(base, box, sale)).toMatchObject({
      cost: 200,
      suggested: 250,
      profit: -50,
    });
    expect(calculate(base, box, { ...sale, quantity: 9 })).toMatchObject({
      cost: 1000,
    });
    expect(
      batchCost({ ...base, ingredients: [{ ...egg, waste: 0 }] }).cost,
    ).toBe(100);
  });
  it('suma los retiros de cada etapa antes de comprar paquetes', () => {
    const child = { ...base, id: 'sub', family: 'f', revision: 1 };
    const root = { ...base, components: [{ recipe: child.id, quantity: 1 }] };
    const result = calculate(root, box, sale, [child]);
    const plan = { recipe: root, ...result };
    expect(result.cost).toBe(400);
    expect(shopping(plan)).toMatchObject({
      items: [{ gross: 4, packs: 4 }],
      total: 400,
    });
    expect(shopping(plan)).toEqual(shoppingFor([plan]));
  });
  it('cobra solo el consumo del paquete y conserva centésimas de gramos y mililitros', () => {
    for (const unit of ['g', 'ml']) {
      const r = {
        ...base,
        ingredients: [{ ...egg, unit, size: 10, cents: 1000 }],
      };
      expect(batchCost(r).cost).toBe(112);
      expect(shopping({ recipe: r, batches: 1 })).toMatchObject({
        items: [{ gross: 1.12, packs: 1 }],
        total: 1000,
      });
    }
  });
});
