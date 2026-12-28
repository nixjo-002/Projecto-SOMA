// Copia de mobile/src/business/simulation.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { presentation, marginLabel, defaultScenario, listPrice, production, simulate } from "./simulation";
const base = defaultScenario(12);

it("incluye el costo de las porciones sin vender", () => {
  expect(production("13", 12)).toEqual({ count: 13, batches: 2, spare: 11 });
  expect(production("12", 12)?.spare).toBe(0);
  expect(production("10000", 1)?.batches).toBe(10000);
  for (const q of ["", "0", "-1", "10001", "0.5"]) expect(production(q, 12)).toBeNull();
  expect(simulate(2022, 13, { ...base, price: "1.50" })?.result?.net).toBe(-72);
});
it("calcula sobre la venta real y conserva el costo exacto de producción", () => {
  const view = simulate(1011, 12, { ...base, price: "1,50" });
  expect(view).toMatchObject({
    minimum: 85,
    suggested: 121,
    result: { sale: 1800, net: 789, margin: 78900 / 1800, meets: true },
  });
  expect(simulate(1011, 12, { ...base, price: "0.84" })?.result?.net).toBe(-3);
  expect(simulate(1011, 12, { ...base, price: "0.85" })?.result?.net).toBe(9);
  expect(simulate(1011, 12, { ...base, price: "1.50", discount: "10" })).toMatchObject({
    minimum: 94,
    suggested: 134,
    result: { unit: 135, net: 609, sale: 1620, lost: 180 },
  });
});
it("redondea el precio cobrado por unidad y no el porcentaje de margen para decidir la meta", () => {
  expect(simulate(7001, 1, { ...base, price: "100" })?.result?.meets).toBe(false);
  expect(simulate(0, 3, { ...base, price: "0.05", discount: "50" })?.result).toMatchObject({
    unit: 3,
    sale: 9,
    margin: 100,
  });
  expect(simulate(0, 1, { ...base, price: "0.01", discount: "99" })?.result).toBeNull();
});
it("recomienda el menor precio de lista que cumple ambas condiciones", () => {
  for (const cost of [0, 1, 1011, 100000000000])
    for (const count of [1, 12, 10000])
      for (const goal of [0, 30, 99])
        for (const off of [0, 10, 50, 99]) {
          const list = listPrice(cost, count, off, goal);
          const meets = (cents: number) => {
            const unit = Math.floor((cents * (100 - off) + 50) / 100);
            return unit > 0 && unit * count * (100 - goal) >= cost * 100;
          };
          expect(meets(list)).toBe(true);
          expect(meets(list - 1)).toBe(false);
        }
});
it("rechaza porcentajes y precios inválidos sin devolver un resultado obsoleto", () => {
  for (const price of ["", "0", "0.0001", "-5", "3,2.1", "100000.01"])
    expect(simulate(1011, 12, { ...base, price })?.result).toBeNull();
  for (const percent of ["", "-1", "1.5", "100"]) {
    expect(simulate(1011, 12, { ...base, goal: percent })).toBeNull();
    expect(simulate(1011, 12, { ...base, discount: percent })).toBeNull();
  }
});

it("no anuncia un margen redondeado como si ya alcanzara la meta", () => {
  expect(marginLabel(29.99, 30)).toBe("menos del 30 %");
  expect(marginLabel(30, 30)).toBe("30.0 %");
});
it("reproduce una venta parcial de brownies con descuento y precio sugerido", () => {
  const example = { ...base, quantity: "13", price: "1.50", discount: "10" };
  expect(simulate(2022, 13, example)).toMatchObject({
    minimum: 173,
    suggested: 248,
    result: { list: 150, net: -267, meets: false },
  });
  expect(simulate(2022, 13, { ...example, price: "2.48" })?.result).toMatchObject({
    net: 877,
    sale: 2899,
    meets: true,
  });
});

it("separa cajas completas, porciones sobrantes y tandas necesarias", () => {
  expect(presentation(12, "4")).toEqual({ units: 3, spare: 0, batches: 1 });
  expect(presentation(12, "5")).toEqual({ units: 2, spare: 2, batches: 1 });
  expect(presentation(12, "13")).toEqual({ units: 1, spare: 11, batches: 2 });
  expect(presentation(12, "0")).toBeNull();
});
