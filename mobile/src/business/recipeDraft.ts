import { numberField, type Recipe, type Stage } from "./model";

export type Ingredient = { offer: string; quantity: number; waste: number };
export type Part = { recipe: string; quantity: number };
export type Line = Ingredient | Part;
export function draftFor(r?: Recipe) {
  return {
    name: r?.name ?? "",
    portions: String(r?.portions ?? 1),
    active: r ? String(r.active) : "",
    waiting: String(r?.waiting ?? 0),
    hourly: r ? (r.hourly / 100).toFixed(2) : "",
    extras: ((r?.extras ?? 0) / 100).toFixed(2),
    stages: (r?.stages ?? []).map((item) => ({ ...item, minutes: String(item.minutes) })),
    steps: r?.steps ?? "",
    lines: [
      ...(r?.ingredients.map((i) => ({ offer: i.id, quantity: i.quantity, waste: i.waste ?? 0 })) ?? []),
      ...(r?.components ?? []),
    ] as Line[],
  };
}
export type Draft = ReturnType<typeof draftFor>;
export function basics(d: Draft) {
  const name = d.name.trim();
  if (!name || name.length > 90) throw new Error("Escribe un nombre de hasta 90 caracteres.");
  return { name, portions: numberField(d.portions, "Porciones", false, 1, 10000) };
}
export function ingredients(lines: Line[]) {
  if (!lines.length) throw new Error("Agrega un ingrediente o una subreceta.");
  const ingredients = lines.filter((i): i is Ingredient => "offer" in i);
  const components = lines.filter((i): i is Part => "recipe" in i);
  if (components.length > 20 || ingredients.length > 80)
    throw new Error("Se admiten hasta 80 ingredientes y 20 subrecetas.");
  if (new Set(components.map((p) => p.recipe)).size !== components.length)
    throw new Error("Esa subreceta ya está incluida. Suma las porciones en una sola línea.");
  return { ingredients, components };
}
export function readLine(part: boolean, id: string, quantity: string, waste: string): Line {
  if (!id) throw new Error(part ? "Elige una receta." : "Elige un insumo y su proveedor.");
  return part
    ? { recipe: id, quantity: numberField(quantity, "Porciones", false, 1, 10000) }
    : {
        offer: id,
        quantity: numberField(quantity, "Cantidad útil"),
        waste: numberField(waste, "Merma", false, 0, 99),
      };
}
export function stageTotals(stages: Stage[]) {
  const total = { active: 0, waiting: 0 };
  for (const stage of stages) total[stage.kind] += stage.minutes;
  return total;
}
export function times(d: Draft) {
  if (d.stages.length > 30) throw new Error("Usa hasta 30 etapas.");
  const stages = d.stages.map((stage, index) => {
    const instruction = stage.instruction.trim();
    if (!instruction || instruction.length > 400)
      throw new Error("Revisa la instrucción de la etapa " + (index + 1) + ".");
    return {
      ...stage,
      instruction,
      minutes: numberField(stage.minutes, "Minutos de la etapa " + (index + 1), false, 0, 10080),
    };
  });
  const totals = stages.length
    ? stageTotals(stages)
    : {
        active: numberField(d.active, "Trabajo activo", false, 0, 10080),
        waiting: numberField(d.waiting, "Espera", false, 0, 10080),
      };
  if (totals.active > 10080 || totals.waiting > 10080)
    throw new Error("El trabajo y la espera admiten hasta 10 080 minutos cada uno.");
  return {
    ...totals,
    ...(stages.length ? { stages } : {}),
    hourly: numberField(d.hourly, "Valor de tu hora", true, 0),
    extras: numberField(d.extras, "Otros costos", true, 0),
    steps: d.steps,
  };
}
export function recipeBody(d: Draft, previous?: string) {
  return { previous, ...basics(d), ...ingredients(d.lines), ...times(d) };
}

export function simulateBatch(cost: number, portions: number, price: string) {
  if (!/^\d+([.,]\d{1,2})?$/.test(price)) return null;
  const cents = Math.round(Number(price.replace(",", ".")) * 100);
  if (cents < 1 || cents > 10000000) return null;
  const sale = cents * portions;
  return { sale, net: sale - cost, margin: (100 * (sale - cost)) / sale };
}
