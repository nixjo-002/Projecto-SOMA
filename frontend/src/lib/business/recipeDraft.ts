// Copia de mobile/src/business/recipeDraft.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones y los literales 1n → BigInt(1): la web compila para ES2017).
import { FieldIssue } from "./editorFields";
import { numberField, type CakeRole, type Component, type Recipe, type Stage } from "./model";

export type Ingredient = { offer: string; quantity: number; waste: number };
export type Part = { recipe: string; quantity: number; role?: CakeRole };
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
      ...(r?.components ?? []).flatMap<Part>((part) =>
        part.uses?.length ? part.uses.map((use) => ({ recipe: part.recipe, ...use })) : [part],
      ),
    ] as Line[],
  };
}
export type Draft = ReturnType<typeof draftFor>;
function recipeNumber(key: string, ...args: Parameters<typeof numberField>) {
  if (!args[0].trim()) throw new FieldIssue(key, "Completa este campo.");
  try {
    return numberField(...args);
  } catch (error) {
    if (error instanceof Error) throw new FieldIssue(key, error.message);
    throw error;
  }
}

export function basics(d: Draft) {
  const name = d.name.trim();
  if (!name || name.length > 90) throw new FieldIssue("name", "Escribe un nombre de hasta 90 caracteres.");
  return { name, portions: recipeNumber("portions", d.portions, "Porciones", false, 1, 10000) };
}
export function ingredients(lines: Line[]) {
  if (!lines.length) throw new Error("Agrega un ingrediente o una subreceta.");
  const ingredients = lines.filter((i): i is Ingredient => "offer" in i);
  const grouped = new Map<string, Component>();
  for (const line of lines) {
    if (!("recipe" in line)) continue;
    const previous = grouped.get(line.recipe);
    if (previous && (!line.role || !previous.uses || previous.uses.some((u) => u.role === line.role)))
      throw new Error("Esa subreceta ya está incluida. Suma las porciones en una sola línea.");
    const quantity = (previous?.quantity ?? 0) + line.quantity;
    if (quantity > 10000) throw new Error("Una preparación admite hasta 10 000 porciones en total.");
    grouped.set(line.recipe, {
      recipe: line.recipe,
      quantity,
      ...(line.role && { uses: [...(previous?.uses ?? []), { role: line.role, quantity: line.quantity }] }),
    });
  }
  const components = [...grouped.values()];
  if (components.length > 20 || ingredients.length > 80)
    throw new Error("Se admiten hasta 80 ingredientes y 20 subrecetas.");
  return { ingredients, components };
}
export function readLine(part: boolean, id: string, quantity: string, waste: string): Line {
  if (!id) throw new Error(part ? "Elige una receta." : "Elige un insumo y su proveedor.");
  return part
    ? { recipe: id, quantity: recipeNumber("quantity", quantity, "Porciones", false, 1, 10000) }
    : {
        offer: id,
        quantity: recipeNumber("quantity", quantity, "Cantidad útil"),
        waste: recipeNumber("waste", waste, "Merma", false, 0, 99),
      };
}
export function stageTotals(stages: Stage[]) {
  const total = { active: 0, waiting: 0 };
  for (const stage of stages) total[stage.kind] += stage.minutes;
  return total;
}
export function preparation(d: Draft) {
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
        active: recipeNumber("active", d.active, "Trabajo activo", false, 0, 10080),
        waiting: recipeNumber("waiting", d.waiting, "Espera", false, 0, 10080),
      };
  if (totals.active > 10080 || totals.waiting > 10080)
    throw new Error("El trabajo y la espera admiten hasta 10 080 minutos cada uno.");
  return {
    ...totals,
    ...(stages.length ? { stages } : {}),
  };
}
export function times(d: Draft) {
  return {
    ...preparation(d),
    hourly: recipeNumber("hourly", d.hourly, "Valor de tu hora", true, 0),
    extras: recipeNumber("extras", d.extras, "Otros costos", true, 0),
    steps: d.steps,
  };
}
export function recipeBody(d: Draft, previous?: string) {
  return { previous, ...basics(d), ...ingredients(d.lines), ...times(d) };
}

// Misma precisión que el retiro de inventario. Redondear después de sumar las tandas.
export function grossAmount(quantity: number, unit: string, waste = 0, batches = 1) {
  const scale = unit === "u" ? BigInt(1) : BigInt(100);
  const usable = BigInt(100 - waste);
  const need = BigInt(quantity) * BigInt(batches) * BigInt(100) * scale;
  return Number((need + usable - BigInt(1)) / usable) / Number(scale);
}

// Solo una tanda directa. El servidor agrupa las subrecetas compartidas antes de calcularlas.
export function draftCost(
  lines: Line[],
  supplies: ReadonlyMap<string, Pick<Recipe["ingredients"][number], "unit" | "size" | "cents">>,
  work: { active: number; hourly: number; extras: number },
) {
  let numerator = BigInt(work.active * work.hourly + 60 * work.extras);
  let denominator = BigInt(60);
  for (const line of lines) {
    if ("recipe" in line) return null;
    const item = supplies.get(line.offer);
    if (!item || item.size < 1) return null;
    const hundredths = BigInt(Math.round(grossAmount(line.quantity, item.unit, line.waste) * 100));
    const pack = BigInt(item.size) * BigInt(100);
    numerator = numerator * pack + hundredths * BigInt(item.cents) * denominator;
    denominator *= pack;
  }
  const cents = Number((BigInt(2) * numerator + denominator) / (BigInt(2) * denominator));
  if (!Number.isSafeInteger(cents) || cents > 100000000000) return null;
  const labor = Math.round((work.active * work.hourly) / 60);
  return { cents, labor, materials: cents - labor - work.extras };
}

// Solo se ofrecen fracciones que se pueden guardar en porciones enteras.
export function partSizes(yieldCount: number) {
  return [
    { key: String(yieldCount), label: "Tanda completa" },
    ...(yieldCount % 2 === 0 ? [{ key: String(yieldCount / 2), label: "La mitad" }] : []),
    ...(yieldCount % 4 === 0 ? [{ key: String(yieldCount / 4), label: "Un cuarto" }] : []),
  ];
}
