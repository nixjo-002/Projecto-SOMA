import { themes, type Catalog, type editor } from "./catalog";
import { readText, writeText } from "../offline/files";

export type StoreDraft = {
  version: number;
  draft: ReturnType<typeof editor>;
  ids: string[];
  theme: Catalog["theme"];
  intro: string;
  slug: string;
  accent: string;
  logo?: string;
  categories: Record<string, string>;
  closed: string[];
  images: Record<string, string>;
};

const key = (shop: string) => "store-draft-" + shop;

export function storeDraft(user: string, shop: string, draft: StoreDraft | null) {
  return writeText(user, key(shop), draft ? JSON.stringify(draft) : null);
}

export async function loadStoreDraft(user: string, shop: string, catalog: Catalog | null) {
  const raw = await readText(user, key(shop), true);
  if (!raw) return {};
  const value: StoreDraft = JSON.parse(raw);
  if (value.version !== (catalog?.version ?? 0))
    return {
      warning:
        "La página cambió en otro dispositivo. Se abrió la última versión del catálogo. Editarla reemplazará el borrador anterior.",
    };
  if (
    !value.draft?.profile ||
    !value.draft.lines ||
    !Array.isArray(value.ids) ||
    !Array.isArray(value.closed) ||
    !themes.some((t) => t.id === value.theme) ||
    !value.categories ||
    !value.images ||
    typeof value.intro !== "string" ||
    typeof value.slug !== "string" ||
    typeof value.accent !== "string"
  )
    throw Error("Borrador inválido");
  return { restored: value };
}
