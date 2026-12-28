import { expect, it } from "vitest";
import { reservedAmount, reversalEffect } from "./amountLabels";

it("no presenta una reserva vacía como una deducción", () => {
  expect(reservedAmount(0)).toBe("$0.00");
  expect(reservedAmount(1200.5)).toBe("− $1,200.50");
});

it("explica el efecto de anular un ingreso o un gasto en la cuenta correspondiente", () => {
  expect(reversalEffect({ kind: "income", amount: "250" })).toBe("Tu saldo en el banco bajará $250.00.");
  expect(reversalEffect({ kind: "expense", account: "cash", amount: "12.5" })).toBe("Tu saldo en efectivo subirá $12.50.");
});
