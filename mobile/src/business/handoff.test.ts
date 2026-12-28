import { expect, it } from "vitest";
import { deliveryAction, deliveryBalance } from "./handoff";
import { money } from "./model";

it("diferencia una entrega pagada de una entrega con saldo y fecha acordada", () => {
  expect(deliveryAction(0)).toBe("Registrar entrega");
  expect(deliveryBalance(0, "2027-01-02")).toBe("Pagado en su totalidad.");
  expect(deliveryAction(1250)).toContain("saldo pendiente");
  const text = deliveryBalance(1250, "2027-01-02");
  expect(text).toContain(money(1250));
  expect(text).toContain("02/01/2027");
  expect(text).toContain("no registra un cobro");
});
it("la entrega conjunta avisa incluso si falta un centavo", () => {
  expect(deliveryAction(1, true)).toContain("saldo pendiente");
  expect(deliveryAction(0, true)).toContain("conjunta");
  expect(deliveryBalance(1)).not.toContain("acordado");
});
