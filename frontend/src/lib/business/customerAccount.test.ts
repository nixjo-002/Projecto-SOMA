// Copia de mobile/src/business/customerAccount.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez.
import { expect, it } from "vitest";
import { customerAccount } from "./customerAccount";
import type { Order } from "./orders";

const today = "2026-12-26";
const line = {
  status: "delivered",
  sale: 1000,
  entries: [{ cents: 300 }],
  delivery: "2026-12-22T15:00",
  paymentDue: "2026-12-30",
} as Order;
it("agrupa ventas, suma saldos por vencimiento y conserva anticipos", () => {
  const account = customerAccount(
    [
      { ...line, cart: "a", sale: 300 },
      { ...line, cart: "a" },
      { ...line, status: "ready" },
      { ...line, paymentDue: today },
      { ...line, paymentDue: "2026-12-25" },
      { ...line, status: "cancelled" },
      { ...line, paymentDue: "2027-01-04" },
    ],
    today,
  );
  expect(account).toMatchObject({
    purchased: 4300,
    received: 1800,
    outstanding: 3500,
    overdue: 700,
    todayDue: 700,
    next: { day: "2026-12-30", amount: 1400 },
  });
  expect(account.pending).toHaveLength(5);
  expect(account.pending[0].paymentDue).toBe("2026-12-25");
  expect(account.history).toHaveLength(6);
});
it("no considera vencida una entrega sin acuerdo y descuenta devoluciones", () => {
  const order = {
    ...line,
    paymentDue: null,
    entries: [...line.entries, { ...line.entries[0], cents: -100 }],
  };
  expect(customerAccount([order], today)).toMatchObject({
    overdue: 0,
    todayDue: 0,
    next: null,
    received: 200,
    outstanding: 800,
  });
  expect(customerAccount([], today)).toMatchObject({ outstanding: 0, history: [], pending: [] });
});
