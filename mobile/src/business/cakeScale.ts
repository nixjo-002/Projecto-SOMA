import { ingredients, type Line } from "./recipeDraft";

export type Basis = { quantity: number; people: number; fixed: boolean };
export type CakeScale = { people: number; basis: ReadonlyMap<Line, Basis> };

export function initialScale(people: number): CakeScale {
  return { people, basis: new Map() };
}

// Cada fila conserva la proporción exacta anterior al redondeo. Al editarla
// manualmente se crea una fila nueva y se toma como referencia el tamaño actual.
export function scaleCake(lines: Line[], scale: CakeScale, people: number, toggled: ReadonlySet<Line>) {
  if (!Number.isInteger(people) || people < 1 || people > 10000 || !scale.people)
    throw new Error("Revisa la cantidad de personas.");
  const basis = new Map<Line, Basis>();
  const rows = lines.map((line) => {
    const source = scale.basis.get(line) ?? {
      quantity: line.quantity,
      people: scale.people,
      fixed: false,
    };
    const fixed = source.fixed !== toggled.has(line);
    const numerator = source.quantity * people;
    const quantity = fixed ? line.quantity : Math.ceil(numerator / source.people);
    const next = { ...line, quantity };
    basis.set(next, { ...source, fixed });
    return {
      line,
      next,
      fixed,
      rounded: !fixed && numerator % source.people !== 0,
    };
  });
  const next = rows.map((row) => row.next);
  let error = "";
  try {
    if (next.some((line) => "offer" in line && line.quantity > 10000000))
      throw new Error("Un insumo supera el máximo de 10 000 000 unidades.");
    ingredients(next);
  } catch (e) {
    error = e instanceof Error ? e.message : "Revisa las cantidades.";
  }
  return { rows, lines: next, scale: { people, basis }, error };
}

// Usos directos de la misma versión, por ejemplo relleno y cobertura.
// El cálculo final de la API incluye además las preparaciones anidadas.
export function batchChanges(
  before: Line[],
  after: Line[],
  recipes: Pick<import("./model").Recipe, "id" | "name" | "portions">[],
) {
  function requirements(lines: Line[]) {
    const totals = new Map<string, number>();
    for (const item of lines) {
      if ("recipe" in item) totals.set(item.recipe, (totals.get(item.recipe) ?? 0) + item.quantity);
    }
    return totals;
  }
  const current = requirements(before);
  const proposed = requirements(after);
  return recipes.flatMap(({ id, name, portions }) => {
    const required = proposed.get(id);
    if (!required || !portions) return [];
    const from = Math.ceil((current.get(id) ?? 0) / portions);
    const to = Math.ceil(required / portions);
    return from === to ? [] : [{ id, name, from, to, required, spare: to * portions - required }];
  });
}
