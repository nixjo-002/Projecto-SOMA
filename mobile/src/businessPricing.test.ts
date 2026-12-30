import { expect, it } from "vitest";
import { webExtra, webRequest, type WebQuote } from "./businessPricing";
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

const quote: WebQuote = {
  today: "2026-12-30",
  ends: "2027-01-01",
  kind: "upgrade",
  days: 2,
  plan: "web",
  months: 1,
  revision: 1,
  renewal: 750,
  cents: 24,
};
it("separa el pago parcial de la próxima renovación y mantiene el identificador exacto", () => {
  expect(webRequest(quote, "9007199254740993", " 123 ", "id")).toMatchObject({
    target: "id",
    webAmount: 24,
    cents: 750,
    previous: "9007199254740993",
    reference: "123",
  });
});
it("una baja no envía referencia ni selecciona otra cuenta", () => {
  const body = webRequest(
    { ...quote, kind: "cancel", plan: "business", renewal: 375, cents: 0 },
    "12",
    "123",
  );
  expect(body.reference).toBe("");
  expect(body).not.toHaveProperty("target");
});
