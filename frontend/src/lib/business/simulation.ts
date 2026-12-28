// Copia de mobile/src/business/simulation.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
export type Scenario = { quantity: string; price: string; discount: string; goal: string };
export function defaultScenario(portions: number): Scenario {
  return { quantity: String(portions), price: "", discount: "0", goal: "30" };
}

export function production(quantity: string, portions: number) {
  const count = Number(quantity);
  if (!/^\d+$/.test(quantity) || count < 1 || count > 10000) return null;
  const batches = Math.ceil(count / portions);
  return { count, batches, spare: batches * portions - count };
}

// Mínimo de lista cuyo precio final, redondeado al centavo por porción, alcanza la meta.
// Los límites de costo (10^11) y porcentaje mantienen las operaciones en enteros seguros.
export function listPrice(cost: number, count: number, discount: number, goal: number) {
  const target = Math.max(1, Math.ceil((cost * 100) / (count * (100 - goal))));
  return Math.ceil((target * 100 - 50) / (100 - discount));
}

export function discountedUnit(list: number, discount: number) {
  return Math.floor((list * (100 - discount) + 50) / 100);
}

export function simulate(cost: number, count: number, fields: Omit<Scenario, "quantity">) {
  const { price, goal, discount } = fields;
  if (!/^\d{1,2}$/.test(discount) || !/^\d{1,2}$/.test(goal)) return null;
  const off = Number(discount);
  const minimum = listPrice(cost, count, off, 0);
  const suggested = listPrice(cost, count, off, Number(goal));
  const cents = Math.round(Number(price.replace(",", ".")) * 100);
  const valid = /^\d+([.,]\d{1,2})?$/.test(price) && cents >= 1 && cents <= 10000000;
  const unit = valid ? discountedUnit(cents, off) : 0;
  if (!unit) return { minimum, suggested, result: null };
  const sale = unit * count;
  const net = sale - cost;
  return {
    minimum,
    suggested,
    result: {
      list: cents,
      unit,
      sale,
      net,
      margin: (100 * net) / sale,
      meets: net * 100 >= sale * Number(goal),
      lost: (cents - unit) * count,
    },
  };
}

// Evita mostrar «30.0 %» junto a «Por debajo de la meta» para un margen de 29.99 %.
export function marginLabel(margin: number, goal: number) {
  const rounded = margin.toFixed(1);
  return margin < goal && Number(rounded) === goal ? "menos del " + goal + " %" : rounded + " %";
}

export function presentation(yieldCount: number, portions: string) {
  const plan = production(portions, yieldCount);
  if (!plan) return null;
  const available = yieldCount * plan.batches;
  return { batches: plan.batches, units: Math.floor(available / plan.count), spare: available % plan.count };
}
