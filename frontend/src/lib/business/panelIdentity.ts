// Copia de mobile/src/business/panelIdentity.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { brand } from "./brand";

export const palettes = [
  { id: "forest", name: "Bosque", color: brand.forest, deep: brand.forestDeep, wash: brand.goldWash },
  { id: "cocoa", name: "Cacao", color: "#633C2B", deep: "#40251A", wash: "#F6E5D6" },
  { id: "berry", name: "Frambuesa", color: "#842F4C", deep: "#5C1B33", wash: "#FBE2EB" },
  { id: "ocean", name: "Océano", color: "#185470", deep: "#0E354B", wash: "#D9EDF6" },
  { id: "plum", name: "Ciruela", color: "#573868", deep: "#392344", wash: "#F0E2F5" },
] as const;
export type PanelIdentity = { revision: number; name: string; theme: string; logo: string | null };
export function palette(theme?: string) {
  return palettes.find((p) => p.id === theme) ?? palettes[0];
}
export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return (
    [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])]
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase() || "•"
  );
}
export type MarkChoice = "keep" | "remove" | "catalog" | "upload";
export function identityPayload(
  previous: PanelIdentity | null | undefined,
  name: string,
  theme: string,
  action: MarkChoice,
  upload?: string,
  catalogVersion?: number,
) {
  if (!name.trim()) throw new Error("Escribe el nombre que quieres ver en SOMA.");
  if (action === "catalog" && !catalogVersion)
    throw new Error("Actualiza el catálogo antes de usar su logo.");
  if (action === "upload" && !upload) throw new Error("Elige un logo de tu galería.");
  return {
    revision: previous?.revision ?? 0,
    name: name.trim(),
    theme,
    action,
    ...(action === "upload" ? { logo: upload } : action === "catalog" ? { catalogVersion } : {}),
  };
}
