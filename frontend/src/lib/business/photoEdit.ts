// Copia de mobile/src/business/photoEdit.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez.
export const originalPhoto = {
  auto: false,
  fit: false,
  zoom: 100,
  x: 0,
  y: 0,
  light: 0,
  warmth: 0,
  color: 0,
  detail: 0,
};
export type PhotoEdit = typeof originalPhoto;
export const looks = [
  { label: "Natural", auto: true, light: 0, warmth: 0, color: 0, detail: 0 },
  { label: "Luminoso", auto: true, light: 14, warmth: 1, color: 4, detail: 4 },
  { label: "Cálido", auto: true, light: 4, warmth: 22, color: 10, detail: 8 },
  { label: "Editorial", auto: true, light: -6, warmth: -9, color: -24, detail: 16 },
] as const;
export function photoQuery(edit: PhotoEdit) {
  return (Object.keys(originalPhoto) as (keyof PhotoEdit)[])
    .filter((key) => edit[key] !== originalPhoto[key])
    .map((key) => "&" + key + "=" + Number(edit[key]))
    .join("");
}
