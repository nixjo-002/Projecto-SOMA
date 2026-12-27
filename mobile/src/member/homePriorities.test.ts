import { expect, it } from "vitest";
import { deliveryHint, financeHint, homePriority } from "./homePriorities";
const today = "2026-12-31";
it("presenta las fechas locales incluso al pasar de año", () => {
  expect(deliveryHint({ open: 1, next: "2026-12-31T10:00" }, today)).toBe(
    "1 pedido en curso\nEntrega hoy a las 10:00",
  );
  expect(deliveryHint({ open: 2, next: "2027-01-01T08:30" }, today)).toBe(
    "2 pedidos en curso\nEntrega mañana a las 08:30",
  );
  expect(deliveryHint({ open: 2, next: "2026-12-29T14:20" }, today)).toContain(
    "Pendiente del 29 de diciembre",
  );
});
it("distingue datos ausentes de una agenda sin pendientes", () => {
  expect(deliveryHint(null, today)).not.toContain("Sin");
  expect(deliveryHint({ open: 0, next: null }, today)).toBe("Sin entregas pendientes");
  expect(financeHint(null)).not.toContain("Sin");
  expect(financeHint(0)).toBe("Sin recordatorios para hoy");
  expect(financeHint(1)).toBe("1 pendiente en tu agenda");
});
it("pone primero las entregas de hoy o atrasadas y luego los pendientes personales", () => {
  const data = { reminders: 2, deliveries: { open: 1, next: "2027-01-01T09:00" } };
  expect(homePriority(data, today)).toBe("personal");
  expect(homePriority(data, "2027-01-01")).toBe("business");
  expect(homePriority(data, "2027-01-02")).toBe("business");
});
