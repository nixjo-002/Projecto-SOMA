import { expect, it } from "vitest";
import { groupVisibility, reservedAmount, reversalEffect } from "./amountLabels";

it("no presenta una reserva vacía como una deducción", () => {
  expect(reservedAmount(0)).toBe("$0.00");
  expect(reservedAmount(1200.5)).toBe("− $1,200.50");
});

it("explica el efecto de anular un ingreso o un gasto en la cuenta correspondiente", () => {
  expect(reversalEffect({ kind: "income", amount: "250" })).toBe("Tu saldo en el banco bajará $250.00.");
  expect(reversalEffect({ kind: "expense", account: "cash", amount: "12.5" })).toBe("Tu saldo en efectivo subirá $12.50.");
});

it("distingue vincular grupos de desglosar dinero ya administrado", () => {
  expect(groupVisibility(false, 0, 0)).toEqual({ showSelector: false, showBreakdown: false });
  expect(groupVisibility(true, 0, 0)).toEqual({ showSelector: true, showBreakdown: false });
  expect(groupVisibility(undefined, 1, 0)).toEqual({ showSelector: true, showBreakdown: true });
  expect(groupVisibility(false, 0, 10)).toEqual({ showSelector: false, showBreakdown: true });
});

it("al anular un ingreso del fondo explica que el dinero vuelve a su origen", () => {
  expect(reversalEffect({ kind: "income", account: "bank", amount: "1.23", soma_fund_group_id: "g1" }))
    .toBe("Se descontarán $1.23 de tu banco y volverán a Fondos de SOMA.");
});
