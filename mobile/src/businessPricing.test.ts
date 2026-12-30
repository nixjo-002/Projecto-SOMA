import { expect, it } from "vitest";
import { webExtra } from "./businessPricing";
const management = { months: 1, cents: 375 };
const web = { months: 1, cents: 750 };
it("muestra Gestión y Web sin duplicar el cobro de Gestión", () => {
  expect(webExtra(management, web)).toBe(375);
  expect(webExtra({ months: 1, cents: 340 }, { months: 1, cents: 715 })).toBe(375);
  expect(webExtra(management, management)).toBe(0);
});
it("evita fabricar un adicional si los plazos difieren, falta una tarifa o hay una oferta inferior", () => {
  expect(webExtra(management, { months: 3, cents: 2250 })).toBeNull();
  expect(webExtra(undefined, web)).toBeNull();
  expect(webExtra(management)).toBeNull();
  expect(webExtra(management, { months: 1, cents: 325 })).toBeNull();
});
