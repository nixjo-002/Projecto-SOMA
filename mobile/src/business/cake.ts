import { portions, type CakeRole, type Quote, type Recipe } from "./model";

export const cakeRoles: Record<CakeRole, string> = {
  base: "Bizcocho y sabor",
  filling: "Relleno",
  finish: "Cobertura y decoración",
  extra: "Adicional",
};

export function isCake(recipe?: Recipe) {
  return !!recipe?.components?.some((part) => part.uses?.length);
}

export function cakeDetails(q?: Quote) {
  const lines: string[] = [];
  if (!q?.recipe?.components) return lines;
  for (const part of q.recipe.components) {
    const recipe = q.preparations?.find((p) => p.recipe.id === part.recipe)?.recipe;
    for (const use of part.uses ?? []) {
      lines.push(
        cakeRoles[use.role] + " · " + (recipe?.name ?? "Preparación") + " · " + portions(use.quantity),
      );
    }
  }
  return lines;
}

export function orderNotes(notes: string, color: string, inscription: string) {
  return [
    color.trim() && "Decoración · " + color.trim(),
    inscription.trim() && "Mensaje en la torta · " + inscription.trim(),
    notes.trim(),
  ]
    .filter(Boolean)
    .join("\n");
}

// Los pedidos anteriores guardan estas dos líneas al comienzo de las notas.
// El resto se mantiene junto, incluso si contiene otra dedicatoria o una dirección.
export function orderInstructions(notes: string) {
  const lines = notes.split(/\r?\n/);
  const fields: { label: string; value: string }[] = [];
  for (const label of ["Decoración", "Mensaje en la torta"]) {
    const prefix = label + " · ";
    const value = lines[0]?.startsWith(prefix) ? lines[0].slice(prefix.length) : "";
    if (value.trim()) {
      fields.push({ label, value });
      lines.shift();
    }
  }
  const rest = lines.join("\n").trim();
  if (rest) fields.push({ label: "Indicaciones", value: rest });
  return fields;
}

export function finishingDetails(notes: string, quote?: Quote) {
  const fields = orderInstructions(notes);
  if (quote?.extra) fields.push({ label: "Adicional", value: quote.quantity + " × " + quote.extra.name });
  return fields;
}
