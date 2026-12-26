// Copia de mobile/src/business/sales.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { paymentReceipt, saleRows, saleTotals } from "./sales";
import type { Order } from "./orders";
const first: Order = {
  quote: "a",
  cart: "c",
  sale: 200,
  discount: 10,
  estimated: 130,
  customer: "1",
  quantity: 2,
  product: "Pan",
  status: "confirmed",
  delivery: "",
  starts: "",
  finishes: "",
  notes: "",
  buffer: 0,
  entries: [{ sequence: 1, cents: 25, created: "", method: "cash" }],
};
const second: Order = {
  ...first,
  quote: "b",
  sale: 101,
  discount: 1,
  entries: [
    { ...first.entries[0], cents: 65 },
    { ...first.entries[0], sequence: 2, cents: -1 },
  ],
};
it("agrupa cada carrito sin fusionar los pedidos independientes", () => {
  expect(saleRows([first, { ...first, cart: null }, second, { ...second, cart: null }])).toHaveLength(3);
  expect(saleTotals([first, second])).toMatchObject({
    gross: 312,
    discount: 11,
    net: 301,
    received: 89,
    due: 212,
    cost: 260,
    profit: 41,
    closed: false,
  });
});
it("al cancelar no deja saldo por cobrar", () => {
  expect(saleTotals([{ ...first, status: "cancelled", entries: [] }])).toMatchObject({
    cancelled: true,
    due: 0,
  });
});

it("mantiene el saldo histórico del recibo sin mostrar información privada del cobro", () => {
  const entry = {
    cart: "abc",
    sequence: 1,
    cents: 90,
    created: "2026-12-25T15:00",
    method: "cash" as const,
    pictured: true,
    reference: "nota privada",
  };
  const receipt = paymentReceipt(
    "Casa",
    "Luz",
    [first, second],
    [entry, { ...entry, cents: -1, sequence: 2 }],
    entry,
  );
  expect(receipt).toContain("$2.11");
  expect(receipt).not.toContain(entry.reference);
});

it("un reembolso final reduce la venta sin reabrir el saldo ni alterar el recibo original", () => {
  const payment = {
    cart: "c",
    sequence: 1,
    cents: 200,
    created: "2026-12-26T11:00",
    method: "cash" as const,
    pictured: false,
    reference: "",
  };
  const refund = { ...payment, sequence: 2, cents: -50, commercial: true };
  const lines = [{ ...first, sale: 150, entries: [payment, refund] }];
  expect(saleTotals(lines)).toMatchObject({ received: 150, due: 0, profit: 20 });
  expect(paymentReceipt("Casa", "Luz", lines, [payment, refund], payment)).toContain(
    "Total de la venta · $2.00",
  );
  expect(paymentReceipt("Casa", "Luz", lines, [payment, refund], refund)).toContain(
    "Total de la venta · $1.50",
  );
});
