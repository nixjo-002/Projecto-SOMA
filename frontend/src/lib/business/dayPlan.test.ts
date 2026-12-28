// Copia de mobile/src/business/dayPlan.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { dayPlan, dayWork, planTask } from "./dayPlan";
import { shoppingList } from "./inventory";
import type { Order } from "./orders";
import { nextWorkChange } from "./workshopSchedule";

const order: Order = {
  quote: "q",
  product: "Pan",
  customer: "c",
  status: "confirmed",
  quantity: 2,
  starts: "2026-12-31T23:10",
  finishes: "2027-01-01T00:20",
  delivery: "2027-01-01T00:40",
  sale: 800,
  buffer: 20,
  notes: "",
  entries: [],
};
const time = (at: string) => Date.parse(at + ":00-05:00");
const now = time("2026-12-31T23:00");

it("prioriza una preparación de hoy aunque otro pedido se entregue antes", () => {
  const early: Order = { ...order, quote: "early", status: "ready", delivery: "2026-12-31T23:50" };
  const plan = dayPlan([early, order], now);
  expect(plan.first?.order).toBe(order);
  expect(plan.todayRows.map((row) => row.kind)).toEqual(["work", "delivery"]);
  expect(plan.tomorrowRows.map((row) => row.balance)).toEqual([800]);
  expect(plan.tomorrow).toBe("2027-01-01");
});

it("abre cada línea para producir y reúne el saldo y los anticipos para entregar", () => {
  const a = {
    ...order,
    cart: "abc",
    entries: [{ method: "cash" as const, cents: 300, sequence: 1, created: "" }],
  };
  const b = { ...order, quote: "b", cart: "abc", sale: 200 };
  const plan = dayPlan([a, b], now);
  expect(plan.todayRows).toHaveLength(2);
  expect(planTask(plan.todayRows[1])).toEqual({ kind: "detail", order: b });
  expect(plan.tomorrowRows).toHaveLength(1);
  expect(plan.tomorrowRows[0]).toMatchObject({ lines: 2, balance: 700 });
  expect(planTask(plan.tomorrowRows[0])).toEqual({ kind: "sale", cart: "abc" });
});

it("conserva la tarea anterior al cruzar la medianoche y evita duplicar entregas atrasadas", () => {
  const last = time(order.delivery) + 59999;
  expect(dayPlan([order], last).todayRows[0]).toMatchObject({ label: "Inicio pendiente", urgent: true });
  expect(dayPlan([order], last + 1).todayRows).toMatchObject([{ kind: "delivery", urgent: true }]);
  expect(order.status).toBe("confirmed");
});

it("usa el fin previsto al preparar y omite las tareas cerradas", () => {
  const plan = dayPlan(
    [
      { ...order, status: "preparing" },
      { ...order, status: "cancelled" },
      { ...order, status: "delivered" },
    ],
    now,
  );
  expect(plan.todayRows).toEqual([]);
  expect(plan.tomorrowRows.map((row) => row.at)).toEqual([order.finishes, order.delivery]);
  expect(dayPlan([], now).first).toBeUndefined();
});

it("no programa avisos de inicio para un pedido listo y encuentra la próxima acción futura", () => {
  const ready: Order = { ...order, status: "ready" };
  expect(nextWorkChange([ready], now)).toBe(time("2027-01-01T00:00"));
  const later = dayPlan([ready, order], time("2026-12-25T12:00"));
  expect(later.first?.at).toBe(order.starts);
  expect(later.todayRows).toEqual([]);
  expect(later.tomorrowRows).toEqual([]);
});

it("copia solo faltantes por proveedor sin costos ni datos de la venta", () => {
  const flour = {
    id: "a",
    supplier: "Molino",
    name: "Harina",
    packs: 2,
    size: 500,
    unit: "g",
    gross: 750,
    cost: 421,
  };
  expect(
    shoppingList({
      count: 2,
      total: 999,
      items: [
        flour,
        { ...flour, supplier: "Finca", name: "Huevos", size: 12, unit: "u", packs: 1 },
        { ...flour, name: "Sal", packs: 0 },
        { ...flour, name: "Avena", packs: 1 },
      ],
    }),
  ).toBe("Molino\n• Harina · 2 × 500 g\n• Avena · 1 × 500 g\n\nFinca\n• Huevos · 1 × 12 u");
});

it("cuenta solo las preparaciones pendientes de una entrega conjunta atrasada", () => {
  const orders: Order[] = [
    { ...order, cart: "abc", status: "ready" },
    { ...order, cart: "abc", quote: "b" },
    { ...order, cart: "abc", quote: "c", status: "preparing" },
  ];
  for (const offset of [0, 60000]) {
    const { todayRows } = dayPlan(orders, time(order.delivery) + offset);
    expect(dayWork(todayRows)).toBe(2);
    expect(todayRows.filter((r) => r.kind === "delivery")).toMatchObject([{ unfinished: 2, balance: 2400 }]);
  }
});
