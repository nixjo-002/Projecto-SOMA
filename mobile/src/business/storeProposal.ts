import type { Catalog } from "./catalog";
import type { PreviewInput, LogoPalette } from "./draftShop";
type Theme = Catalog["theme"];
const styles: Record<Theme, { words: RegExp; font: "serif" | "sans"; label: string }> = {
  miel: {
    words:
      /pan|panes|panaderia|pasteleria|reposteria|tortas?|pasteles?|brownies?|galletas?|postres?|cupcakes?|croissants?/,
    font: "serif",
    label: "panadería y repostería",
  },
  bosque: {
    words: /flores|ramos?|plantas?|miel|organicos?|floristeria/,
    font: "serif",
    label: "productos naturales",
  },
  ebano: { words: /joyeria|anillos?|pulseras?|collares?|aretes?/, font: "serif", label: "joyería" },
  lino: { words: /ropa|vestidos?|camisetas?|blusas?|pantalones|moda|bolsos?/, font: "serif", label: "moda" },
  brasa: {
    words: /comida|restaurante|hamburguesas?|pizzas?|almuerzos?|asados?|ceviches?|pollo/,
    font: "sans",
    label: "comida preparada",
  },
  estudio: {
    words: /servicios?|consultas?|asesorias?|sesiones|sesion|fotografia|diseno/,
    font: "sans",
    label: "servicios",
  },
  costa: { words: /spa|masajes?|bienestar|velas?|decoracion/, font: "sans", label: "bienestar y decoración" },
  tinta: {
    words: /arte|ilustraciones|ilustracion|stickers?|papeleria|cuadernos?|agendas?/,
    font: "sans",
    label: "arte y papelería",
  },
};
export function suggestStyle(input: PreviewInput) {
  const names = [
    ...input.products.filter((p) => input.ids.includes(p.id)).map((p) => p.name),
    input.draft.profile.name || input.name,
  ];
  const words = names
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/);
  const ranked = (Object.keys(styles) as Theme[])
    .map((theme) => {
      const pattern = new RegExp("^(" + styles[theme].words.source + ")$");
      return { theme, score: words.filter((w) => pattern.test(w)).length };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const theme = best.score ? best.theme : input.theme;
  return {
    theme,
    label: best.score ? styles[theme].label : "",
    options: [...new Set([theme, input.theme, "lino", "estudio", "miel"] as Theme[])].slice(0, 3),
  };
}
export function proposal(
  input: PreviewInput,
  theme: Theme,
  palette?: LogoPalette,
  color?: string,
): PreviewInput {
  const profile = { ...input.draft.profile, titleFont: styles[theme].font };
  if (input.logo && palette) profile.logoBackground = palette.background;
  return {
    ...input,
    theme,
    accent: color ?? palette?.colors[0] ?? input.accent,
    draft: { ...input.draft, profile },
  };
}

type Composition = {
  scores: Record<string, number>;
  preserveOrder: boolean;
  first?: string;
  featured: boolean;
  intro?: string;
  tagline?: string;
};
export function composeStore(input: PreviewInput, settings: Composition) {
  const { lines } = input.draft;
  const profile = { ...input.draft.profile };
  const byId = new Map(input.products.map((p) => [p.id, p]));
  const photo = (id: string) => lines[id]?.image ?? id;
  const visible = input.ids.filter(
    (id) => !lines[id]?.hiddenPhoto && (lines[id]?.image || byId.get(id)?.pictured),
  );
  const ranked = [...visible].sort(
    (a, b) => (settings.scores[photo(b)] ?? 0) - (settings.scores[photo(a)] ?? 0),
  );
  const custom = !!(profile.cover || profile.mobileCover);
  const first = custom
    ? undefined
    : settings.first && visible.includes(settings.first)
      ? settings.first
      : settings.preserveOrder
        ? undefined
        : ranked[0];
  const ids = first ? [first, ...input.ids.filter((id) => id !== first)] : input.ids;
  const hero = custom ? undefined : (first ?? visible[0]);
  const groups = new Set<string>();
  const distinct = ids.filter((id) => {
    const key = lines[id]?.variantGroup?.trim().replace(/\s+/g, " ").toLowerCase();
    if (!key) return true;
    if (groups.has(key)) return false;
    groups.add(key);
    return true;
  });
  const refs = ranked.filter((id) => id !== hero && distinct.includes(id)).slice(0, 3);
  const canFeature = !profile.sections?.length && distinct.length >= 3 && refs.length >= 2;
  if (canFeature && settings.featured)
    profile.sections = [{ kind: "featured", title: "Nuestra selección", text: "", refs }];
  const style = suggestStyle(input);
  const label = style.label;
  const names = [...new Set(distinct
    .map((id) => byId.get(id)?.name.split("·")[0].trim())
    .filter((n): n is string => !!n && n.length <= 45))]
    .slice(0, 2);
  const invitation =
    style.theme === "estudio"
      ? "Consulta las opciones y envía tu solicitud."
      : "Elige tus favoritos y solicita tu pedido.";
  const intro = input.intro.trim()
    ? input.intro
    : names.length
      ? "Descubre " + names.join(" y ") + ". " + invitation
      : invitation;
  const tagline = profile.tagline.trim()
    ? profile.tagline
    : label
      ? label[0].toUpperCase() + label.slice(1)
      : "Nuestro catálogo";
  profile.tagline = settings.tagline ?? tagline;
  return {
    hero,
    custom,
    visible,
    canFeature,
    refs,
    ranking: ranked,
    next: { ...input, ids, intro: settings.intro ?? intro, draft: { ...input.draft, profile } },
  };
}
