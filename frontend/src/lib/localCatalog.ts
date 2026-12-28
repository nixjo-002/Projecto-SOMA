export const catalogId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function localCatalog(code: string) {
  return process.env.SOMA_LOCAL_CATALOG === "1" && catalogId.test(code);
}

export const catalogThemes = [
  "miel",
  "bosque",
  "ebano",
  "lino",
  "brasa",
  "estudio",
  "costa",
  "tinta",
] as const;
export type Theme = (typeof catalogThemes)[number];

export function previewTheme(value: string | string[] | undefined) {
  return catalogThemes.find((theme) => theme === value);
}
