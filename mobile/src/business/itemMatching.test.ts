import { expect, it } from "vitest";
import { categoryOrder, findIcons, iconFor, itemIcon, labels } from "./itemMatching";
import { priceComparison, unitPrice } from "./model";

it.each([
  ["Brownies de chocolate", "brownie"],
  ["Chocolate 70%", "chocolate"],
  ["Caja de seis brownies", "box"],
  ["Torta de fresas", "wholecake"],
  ["Tres leches", "wholecake"],
  ["Pan de queso", "bread"],
  ["Queso para pan", "cheese"],
  ["Azúcar impalpable", "sugar"],
  ["Harina de TRIGO", "flour"],
  ["Frutillas", "berry"],
  ["Café molido", "coffee"],
  ["Leche de coco", "milk"],
  ["Croissants", "croissant"],
  ["Limones", "lemon"],
  ["Helado de vainilla", "icecream"],
  ["Dona de chocolate", "donut"],
])("elige el icono de %s", (name, key) => expect(iconFor(name, "product")).toBe(key));
it("no infiere un artículo por fragmentos del nombre", () => {
  for (const name of ["", "Pantalla", "Panadería", "Merchandising", "SKU123"]) {
    expect(iconFor(name, "supply")).toBe("supply");
    expect(iconFor(name, "product")).toBe("product");
  }
});
it.each([
  ["g", 500, 450, "$9.00 por kg"],
  ["ml", 250, 120, "$4.80 por L"],
  ["u", 12, 300, "$0.25 por unidad"],
] as const)("normaliza la presentación en %s", (unit, size, cents, expected) =>
  expect(unitPrice({ unit, size, cents })).toBe(expected),
);

it("no duplica el mínimo al cotizar sin margen objetivo", () => {
  const { bars, netPerUnit } = priceComparison({
    quantity: 2,
    price: 900,
    cost: 1240,
    suggested: 620,
    goal: 0,
  });
  expect(bars.map((b) => b.value)).toEqual([620, 900]);
  expect(netPerUnit).toBe(280);
});
it("redondea el precio mínimo hacia arriba sin distorsionar el resultado medio", () => {
  const { bars, netPerUnit } = priceComparison({
    quantity: 3,
    price: 100,
    cost: 301,
    suggested: 144,
    goal: 30,
  });
  expect(bars.map((b) => b.value)).toEqual([101, 100, 144]);
  expect(bars[2].width).toBe(100);
  expect(netPerUnit).toBeCloseTo(-1 / 3);
});

it.each([
  ["Guineos", "banana"],
  ["Fréjoles rojos", "beans"],
  ["Sánduche de pollo", "sandwich"],
  ["Camarones", "shrimp"],
  ["Papas", "potato"],
  ["Papas fritas", "fries"],
  ["Crema de leche", "milk"],
  ["Crema facial", "skincare"],
  ["Crema corporal", "skincare"],
  ["Caja de cartón", "carton"],
  ["Hot dog", "hotdog"],
  ["Camisetas de algodón", "shirt"],
  ["Lápices de colores", "pencils"],
  ["Velas de vainilla", "candle"],
  ["Ramo de rosas", "bouquet"],
  ["Jabón de coco", "soap"],
  ["Cajas de galletas", "box"],
])("reconoce %s en el catálogo ampliado", (name, key) => expect(iconFor(name, "product")).toBe(key));

it("prioriza el artículo y su categoría sin ocultar otras opciones", () => {
  const results = findIcons("", "Todos", "dress");
  expect(categoryOrder("dress")[0]).toBe("Moda");
  expect(results.slice(0, 3)).toEqual(["dress", "shirt", "jeans"]);
  expect(results).toHaveLength(103);
  expect(findIcons("cacao", "Todos", "dress")).toEqual(["chocolate"]);
  expect(findIcons("vestido", "Comidas", "dress")).toEqual([]);
});
it("todos los identificadores se pueden guardar y encontrar por su etiqueta", () => {
  for (const [key, label] of Object.entries(labels)) {
    expect(key).toMatch(/^[a-z]{1,32}$/);
    expect(findIcons(label, "Todos")).toContain(key);
  }
});

it.each([
  ["Torta de vainilla con chocolate · entera", "wholecake"],
  ["Torta de vainilla con chocolate · porción", "cakeslice"],
  ["Torta de 12 porciones", "wholecake"],
  ["Tres leches · individual", "cakeslice"],
  ["Porción de cheesecake", "cakeslice"],
  ["Pastel completo", "wholecake"],
  ["Tajada de torta", "cakeslice"],
])("distingue la presentación de %s en productos nuevos e históricos", (name, expected) => {
  expect(itemIcon(name, "product")).toBe(expected);
  expect(itemIcon(name, "product", "cake")).toBe(expected);
});

it("respeta las elecciones manuales y ofrece ambas ilustraciones", () => {
  expect(itemIcon("Torta entera", "product", "cakeslice")).toBe("cakeslice");
  expect(itemIcon("Porción de pastel", "product", "wholecake")).toBe("wholecake");
  expect(findIcons("torta", "Todos")).toEqual(expect.arrayContaining(["wholecake", "cakeslice"]));
  expect(iconFor("Rebanada de pan", "product")).toBe("bread");
  expect(iconFor("Porción de brownie", "product")).toBe("brownie");
});
