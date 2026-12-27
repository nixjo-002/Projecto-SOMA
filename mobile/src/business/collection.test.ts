import { it, expect } from "vitest";
import { collectionInput, collectionDetail, type CollectionNotice } from "./collection";
import type { Order } from "./orders";

it("muestra el saldo de un abono o del cobro completo sin redondear importes inválidos", () => {
  expect(collectionInput("10,25", 1800)).toEqual({ cents: 1025, remaining: 775 });
  expect(collectionInput("18", 1800)).toEqual({ cents: 1800, remaining: 0 });
  for (const input of ["", "0", "-1", "18.01", "1.005", "a"])
    expect(collectionInput(input, 1800).cents).toBeUndefined();
});

it("abre el pedido actualizado solo si contiene el cobro registrado", () => {
  const notice: CollectionNotice = { target: { quote: "q" }, sequence: 2, method: "cash", cents: 120 };
  const order = { quote: "q", entries: [{ sequence: 1, method: "cash", cents: 120 }] } as Order;
  expect(collectionDetail({ orders: [order] }, notice)).toBeUndefined();
  order.entries.push({ ...notice, created: "" });
  expect(collectionDetail({ orders: [order] }, notice)).toEqual({ kind: "detail", order });
  expect(collectionDetail({ orders: [order] }, { ...notice, method: "transfer" })).toBeUndefined();
});

it("abre la venta conjunta y no una de sus líneas", () => {
  const notice: CollectionNotice = { target: { cart: "cart" }, sequence: 1, method: "transfer", cents: 900 };
  const orders = [{ cart: "cart" } as Order];
  const payment = { ...notice, cart: "cart", reference: "", created: "", pictured: false };
  expect(collectionDetail({ orders, salePayments: [payment] }, notice)).toEqual({
    kind: "sale",
    cart: "cart",
  });
  expect(collectionDetail({ orders, salePayments: [{ ...payment, cart: "otro" }] }, notice)).toBeUndefined();
});
