import { expect, it } from "vitest";
import { correctionBalance, cashPayments, paymentLabel } from "./paymentHistory";
import type { Order } from "./orders";

const day = "2026-12-27";
const customers = [{ id: "a", name: "Ana", phone: "" }];
const payment = { sequence: 1, method: "cash" as const, created: day + "T09:00", cents: 1000 };
const order = {
  quote: "q",
  customer: "a",
  quantity: 1,
  product: "Torta",
  delivery: "2027-01-01T13:00",
  entries: [payment],
} as Order;

it("separa abonos por fecha de cobro, método y signo incluso en pedidos cancelados", () => {
  const entries: Order["entries"] = [
    payment,
    { ...payment, sequence: 2, created: "2026-12-28T12:00", method: "transfer", cents: 1800 },
    { ...payment, sequence: 3, created: "2026-12-28T14:00", cents: -1000 },
  ];
  const data = { customers, orders: [{ ...order, entries, status: "cancelled" as const }] };
  expect(cashPayments(data, day, day, false)).toMatchObject({ cash: 1000, transfer: 0 });
  const week = cashPayments(data, day, "2027-01-02", false);
  expect(week.rows.map((r) => r.entry.sequence)).toEqual([2, 1]);
  expect(week).toMatchObject({ cash: 1000, transfer: 1800 });
  expect(cashPayments(data, day, "2027-01-02", true)).toMatchObject({ cash: -1000, transfer: 0 });
});

it("presenta un solo recibo por venta y conserva los importes si faltan recibos", () => {
  const cart = "cart";
  const orders = [
    { ...order, cart },
    { ...order, cart, quote: "b", product: "Pan" },
  ];
  const salePayments = [{ ...payment, cart, reference: "", pictured: false, cents: 2000 }];
  const result = cashPayments({ orders, customers, salePayments }, day, day, false);
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({ customer: "Ana", products: "1 × Torta · 1 × Pan" });
  expect(result.cash).toBe(2000);
  expect(cashPayments({ orders, customers }, day, day, false).cash).toBe(2000);
});

it("distingue una corrección de método de un reembolso y de salidas antiguas", () => {
  const refund = { ...payment, sequence: 2, cents: -2000 };
  const entries: Order["entries"] = [
    { ...payment, cents: 2000 },
    { ...refund, correction: true },
    { ...payment, sequence: 3, cents: 2000, method: "transfer" },
  ];
  const data = { customers, orders: [{ ...order, entries }] };
  const gross = cashPayments(data, day, day, false);
  const out = cashPayments(data, day, day, true);
  expect(gross.cash + out.cash).toBe(0);
  expect(gross.transfer + out.transfer).toBe(2000);
  expect(paymentLabel(out.rows[0].entry)).toBe("Corrección");
  expect(paymentLabel({ ...refund, commercial: true })).toBe("Reembolso definitivo");
  expect(paymentLabel({ ...refund, correction: false })).toBe("Devolución");
  expect(paymentLabel(refund)).toBe("Salida sin motivo registrado");
});

it("corrige solo el saldo del medio original sin volver a usar importes ajustados", () => {
  const entries = [{ method: "transfer", cents: 3000 }];
  expect(correctionBalance(entries, "cash")).toEqual({ method: "transfer", mixed: false, limit: 3000 });
  entries.push({ method: "cash", cents: 500 }, { method: "transfer", cents: -2500 });
  expect(correctionBalance(entries, "transfer")).toEqual({ method: "transfer", mixed: true, limit: 500 });
  entries.push({ method: "transfer", cents: -500 });
  expect(correctionBalance(entries, "transfer")).toEqual({ method: "cash", mixed: false, limit: 500 });
  entries.push({ method: "transfer", cents: -100 });
  expect(correctionBalance(entries, "cash").limit).toBe(400);
});
