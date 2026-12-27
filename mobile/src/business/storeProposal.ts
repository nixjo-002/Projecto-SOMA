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
    intro: input.intro.trim()
      ? input.intro
      : theme === "estudio"
        ? "Explora el catálogo y consulta las opciones disponibles."
        : "Elige tus favoritos y envía tu solicitud de pedido.",
    draft: { ...input.draft, profile },
  };
}
