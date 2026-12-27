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
