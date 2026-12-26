// Copia de mobile/src/business/catalog.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import {
  suggestAddress,
  validAddress,
  logoSource,
  moveEntry,
  sectionImages,
  completeSection,
  checkAccent,
  editor,
  webSettings,
  groupRequests,
  inquiryLabel,
  choices,
  toggleProduct,
} from "./catalog";
const p = {
  id: "a",
  family: "pan",
  revision: 1,
  name: "Pan",
  recipe: "masa",
  portions: 1,
  price: 100,
  packaging: 0,
  pictured: false,
};
const other = { ...p, id: "b", family: "otra" };
const newer = { ...p, id: "c", revision: 2, price: 150 };
const products = [p, other, newer, { ...p, id: "d", family: "sin", recipe: null }];
it("conserva la revisión visible aunque haya un precio nuevo y omite productos sin receta", () => {
  expect(choices(products, ["a"]).map((x) => x.id)).toEqual(["c", "b", "a"]);
  expect(choices(products, []).map((x) => x.id)).toEqual(["c", "b"]);
});
it("reemplaza una versión en su posición sin duplicar la familia", () => {
  expect(toggleProduct(products, ["a", "b"], newer)).toEqual(["c", "b"]);
  expect(toggleProduct(products, ["a", "b"], p)).toEqual(["b"]);
  expect(toggleProduct(products, ["b"], newer)).toEqual(["b", "c"]);
});
it("agrupa solo las líneas del mismo carrito y suma las pendientes en centavos", () => {
  const first = {
    id: "a",
    cart: "web",
    name: "Sol",
    phone: "0990000000",
    product: "pan",
    quantity: 2,
    price: 150,
    quote: null,
    notes: "",
    delivery: "2090-01-01T10:00",
  };
  const second = { ...first, id: "b", quantity: 3, price: 110, product: "cacao" };
  const older = { ...first, id: "c", cart: null };
  expect(groupRequests([first, older, second])).toEqual([
    { id: "web", items: [first, second], total: 630 },
    { id: "c", items: [older], total: 300 },
  ]);
});
it("solo publica fichas elegidas y permite volver al precio interno", () => {
  const draft = editor(null);
  draft.lines.a = {
    price: "4,56",
    description: "Pan de masa madre",
    hiddenPhoto: true,
    image: "anterior",
    gallery: ["oculta"],
  };
  draft.lines.b = { gallery: ["corte", "caja"], price: "", description: "", hiddenPhoto: false };
  draft.lines.c = { price: "-1", description: "Privado", hiddenPhoto: false };
  const { listings } = webSettings(draft, ["b", "a"], products);
  expect(listings.map((x) => x.price)).toEqual([undefined, 456]);
  expect(listings[0].gallery).toEqual(["corte", "caja"]);
  expect(listings[1].gallery).toBeUndefined();
  expect(listings[1].image).toBeUndefined();
  expect(() => webSettings(draft, ["c"], products)).toThrow(/Precio web/);
});
it("valida contacto e inicia con la composición de la plantilla", () => {
  const draft = editor(null);
  expect(draft.profile.mobile).toBe("auto");
  draft.profile.whatsapp = "099";
  expect(() => webSettings(draft, [], products)).toThrow(/WhatsApp/);
});
it("preserva transparencia y distingue quitar el logo de conservarlo", () => {
  expect(logoSource("iVBORw0KGgoXYZ")).toBe("data:image/png;base64,iVBORw0KGgoXYZ");
  expect(logoSource(undefined, "previo")).toBe("data:image/webp;base64,previo");
  expect(logoSource("", "previo")).toBe("");
  expect(logoSource("/9j/ABC")).toBe("data:image/jpeg;base64,/9j/ABC");
});
it("valida el código de marca también antes de la vista previa", () => {
  expect(checkAccent("#fFaA45")).toBe("#fFaA45");
  expect(() => checkAccent("#44")).toThrow(/color/);
});

it("ordena secciones sin modificar el original y protege solo las imágenes", () => {
  const draft = editor(null);
  draft.profile.sections = [
    { kind: "carousel", title: "", text: "", refs: ["x", "y"] },
    { kind: "featured", title: "", text: "", refs: ["a"] },
  ];
  expect(sectionImages(draft.profile)).toEqual(["x", "y"]);
  expect(moveEntry(draft.profile.sections, 1, -1)[0].kind).toBe("featured");
  expect(draft.profile.sections[0].kind).toBe("carousel");
  expect(() => webSettings(draft, ["b"], products)).toThrow(/sección 2/);
  expect(completeSection({ ...draft.profile.sections[0], refs: ["x"] }, [])).toBe(false);
  expect(completeSection({ ...draft.profile.sections[0], refs: ["x", "x"] }, [])).toBe(false);
});

it("sugiere direcciones y evita rutas reservadas", () => {
  expect(suggestAddress("  Café & Piña • Loja ")).toBe("cafe-pina-loja");
  expect(suggestAddress("a".repeat(31) + " b")).toBe("a".repeat(31));
  for (const value of ["borrador", "vista", "a--b", "xy", "x/abc", "-pan", "pan-", "a".repeat(33)])
    expect(validAddress(value)).toBe(false);
});

it("publica solo variantes elegidas y exige nombres distintos en la misma ficha", () => {
  const draft = editor(null);
  const line = { price: "", description: "", hiddenPhoto: false, variantGroup: "  Pan   artesanal " };
  draft.lines.a = line;
  draft.lines.b = { ...line, variantGroup: "PAN ARTESANAL" };
  expect(() => webSettings(draft, ["a", "b"], products)).toThrow("nombre distinto");
  expect(webSettings(draft, ["a"], products).listings[0].variantGroup).toBe("Pan artesanal");
  const named = [p, { ...other, name: "Pan de semillas" }];
  expect(webSettings(draft, ["a", "b"], named).listings).toHaveLength(2);
});

it("usa el grupo de la solicitud y admite pedidos antiguos", () => {
  const products = [{ id: "1", name: "Grande" }];
  expect(inquiryLabel({ product: "1", variantGroup: "Torta" }, products)).toBe("Torta · Grande");
  expect(inquiryLabel({ product: "1" }, products)).toBe("Grande");
});
