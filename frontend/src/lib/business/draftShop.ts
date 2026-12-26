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
