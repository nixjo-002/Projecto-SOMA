// Copia de mobile/src/business/draftShop.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { editor } from "./catalog";
import { previewShop, previewScript, type PreviewInput } from "./draftShop";

function sample(): PreviewInput {
  const product = {
    id: "a",
    name: "Pan",
    family: "pan",
    revision: 1,
    recipe: "receta privada",
    portions: 2,
    packaging: 42,
    price: 320,
    pictured: true,
  };
  return {
    name: "Casa Miel",
    draft: editor(null),
    ids: ["b", "a"],
    products: [product, { ...product, id: "b", name: "Tarta" }, { ...product, id: "c", name: "Pendiente" }],
    theme: "miel",
    accent: "",
    intro: "",
    categories: { a: " Panadería " },
    logo: "datos de imagen",
    focus: "",
  };
}

it("proyecta solo las fichas seleccionadas con el orden y los precios del borrador", () => {
  const input = sample();
  input.draft.profile.name = "Casa Sol";
  input.draft.lines.b = {
    description: "Crema",
    hiddenPhoto: false,
    image: "portada",
    gallery: ["otra"],
    price: "4,50",
  };
  input.draft.lines.a = {
    description: "",
    hiddenPhoto: true,
    image: "foto anterior",
    gallery: ["privada"],
    price: "",
  };
  const shop = previewShop(input);
  expect(shop.name).toBe("Casa Sol");
  expect(shop.items).toEqual([
    {
      id: "b",
      name: "Tarta",
      price: 450,
      description: "Crema",
      category: "",
      pictured: true,
      image: "portada",
      gallery: ["otra"],
    },
    {
      id: "a",
      name: "Pan",
      price: 320,
      description: "",
      category: "Panadería",
      pictured: false,
      image: undefined,
    },
  ]);
  expect(JSON.stringify(shop)).not.toMatch(/privada|packaging|Pendiente|datos de imagen|foto anterior/);
});
it("permite diseñar sin productos y avisa si el precio todavía está incompleto", () => {
  const input = sample();
  expect(previewShop({ ...input, ids: [] }).items).toEqual([]);
  input.draft.lines.b = { description: "", hiddenPhoto: false, price: "4," };
  expect(() => previewShop(input)).toThrow(/Precio web de Tarta/);
});
it("limita la entrega a la página de borrador y conserva los caracteres del negocio", () => {
  const url = "http://localhost:3037/catalogo/borrador";
  const message = { title: 'El "pan" de María\n</script>' };
  const script = previewScript(url, message);
  expect(script).toContain("location.origin+location.pathname===" + JSON.stringify(url));
  expect(script).toContain("window.somaDraft(" + JSON.stringify(message) + ")");
});

it("simula campañas sin compartir el código ni el margen y exige combos completos", () => {
  const input = sample();
  input.draft.profile.campaign = {
    kind: "coupon",
    start: "2026-01-01",
    end: "2026-12-31",
    percent: 20,
    margin: 25,
    products: ["b"],
    code: "CASA20",
  };
  const shop = previewShop(input);
  expect(shop.offer?.percent).toBe(20);
  expect(JSON.stringify(shop)).not.toMatch(/CASA20|margin/);
  input.draft.profile.campaign.kind = "combo";
  input.draft.profile.campaign.code = "";
  expect(() => previewShop(input)).toThrow(/combo/);
});
