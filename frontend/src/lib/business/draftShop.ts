// Copia de mobile/src/business/draftShop.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { completeSection, checkAccent, type Catalog, type editor, webSettings } from "./catalog";
import type { Product } from "./model";

export type PreviewInput = {
  name: string;
  draft: ReturnType<typeof editor>;
  ids: string[];
  products: Product[];
  theme: Catalog["theme"];
  accent: string;
  intro: string;
  categories: Record<string, string>;
  logo: string;
  focus: string;
};

export function previewShop(input: PreviewInput) {
  const { name, draft, ids, products, theme, accent, intro, categories, logo } = input;
  const { profile: settings, listings } = webSettings(
    {
      ...draft,
      profile: {
        ...draft.profile,
        sections: draft.profile.sections?.filter((block) => completeSection(block, ids)),
      },
    },
    ids,
    products,
  );
  const { campaign, ...profile } = settings;
  const items = listings.map(({ product, description, hiddenPhoto, image, price, gallery, variantGroup }) => {
    const p = products.find((item) => item.id === product);
    if (!p) throw new Error("Revisa la selección de productos.");
    return {
      id: p.id,
      name: p.name,
      description,
      price: price ?? p.price,
      category: categories[p.id]?.trim() ?? "",
      pictured: !hiddenPhoto && !!(image || p.pictured),
      image,
      gallery,
      variantGroup,
    };
  });
  return {
    offer: campaign
      ? { kind: campaign.kind, percent: campaign.percent, products: campaign.products, end: campaign.end }
      : undefined,
    name: profile.name.trim() || name,
    theme,
    accent: checkAccent(accent),
    intro,
    profile,
    items,
    logo: logo ? "logo" : "",
    version: 0,
    closed: [],
  };
}
export function previewScript(url: string, message: unknown) {
  return (
    "if(location.origin+location.pathname===" +
    JSON.stringify(url) +
    "&&window.somaDraft){window.somaDraft(" +
    JSON.stringify(message) +
    ");}true;"
  );
}

export type DraftTarget =
  | { target: "cover"; device?: "mobile" | "desktop" }
  | { target: "logo" | "text" }
  | { target: "product"; id: string };

function validMessage(source: string, url: string, message: string) {
  const originOnly = source.replace(/\/$/, "") + "/catalogo/borrador" === url;
  return (originOnly || source.split("#")[0] === url) && message.length <= 256;
}
export function draftTarget(
  source: string,
  url: string,
  message: string,
  ids: string[],
): DraftTarget | undefined {
  // Android WebMessageListener supplies the origin, legacy bridges supply the full URL.
  if (!validMessage(source, url, message)) return;
  try {
    const data: unknown = JSON.parse(message);
    if (!data || typeof data !== "object" || !("target" in data)) return;
    const { target } = data;
    if (target === "cover" || target === "logo" || target === "text") return { target };
    if (target === "product" && "id" in data && typeof data.id === "string" && ids.includes(data.id))
      return { target, id: data.id };
  } catch {
    return;
  }
}

export type LogoPalette = { colors: string[]; background: "light" | "dark" };
export function readPalette(
  source: string,
  url: string,
  message: string,
  revision: number,
): LogoPalette | undefined {
  if (!validMessage(source, url, message)) return;
  try {
    const data = JSON.parse(message);
    if (
      data?.kind !== "palette" ||
      data.revision !== revision ||
      !Array.isArray(data.colors) ||
      data.colors.length > 3 ||
      !data.colors.every((c: unknown) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) ||
      !["light", "dark"].includes(data.background)
    )
      return;
    return { colors: data.colors, background: data.background };
  } catch {
    return;
  }
}

export function readPhotoScore(source: string, url: string, message: string, input: PreviewInput) {
  if (!validMessage(source, url, message)) return;
  try {
    const data = JSON.parse(message);
    if (
      data?.kind !== "score" ||
      typeof data.id !== "string" ||
      !Number.isInteger(data.score) ||
      data.score < 0 ||
      data.score > 100
    )
      return;
    const known = input.ids.some((id) => {
      const line = input.draft.lines[id];
      return !line?.hiddenPhoto && (line?.image ?? id) === data.id;
    });
    if (known) return { id: data.id as string, score: data.score as number };
  } catch {
    return;
  }
}
