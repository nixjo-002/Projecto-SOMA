// Copia de mobile/src/business/workshopSchedule.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import type { Order } from "./orders";
import { nextWorkChange, productionDays, visibleDays, workStatus } from "./workshopSchedule";

const order: Order = {
  quote: "one",
  customer: "client",
  cart: "cart",
  status: "confirmed",
  starts: "2026-12-31T23:10",
  finishes: "2027-01-01T00:20",
  delivery: "2027-01-01T00:40",
  buffer: 20,
  notes: "",
  quantity: 2,
  product: "Pan",
  sale: 200,
  entries: [],
};
const time = (local: string) => Date.parse(local + ":00-05:00");

it("separa las preparaciones de una venta y cuenta el tiempo en el día de inicio", () => {
  const early = { ...order, quote: "two", starts: "2026-12-31T23:00", finishes: order.starts };
  const tomorrow = { ...order, quote: "three", starts: order.finishes, finishes: order.delivery };
  const input = [tomorrow, order, early];
  expect(productionDays(input)).toEqual([
    { day: "2026-12-31", minutes: 80, lines: [early, order] },
    { day: "2027-01-01", minutes: 20, lines: [tomorrow] },
  ]);
  expect(input[0]).toBe(tomorrow);
});
it("excluye listos, entregados y cancelados del trabajo pendiente", () => {
  const active = { ...order, status: "preparing" as const };
  expect(
    productionDays([
      active,
      { ...order, status: "ready" },
      { ...order, status: "delivered" },
      { ...order, status: "cancelled" },
    ])[0].lines,
  ).toEqual([active]);
  expect(productionDays([])).toEqual([]);
});
it("cambia las prioridades al minuto sin iniciar ni entregar el pedido", () => {
  const start = time(order.starts);
  expect(workStatus(order, start - 1).label).toBe("Programado");
  expect(workStatus(order, start).label).toBe("Empezar ahora");
  expect(workStatus(order, start + 60000)).toEqual({ label: "Inicio pendiente", urgent: true });
  const active = { ...order, status: "preparing" as const };
  expect(workStatus(active, time(order.finishes)).label).toBe("En preparación");
  expect(workStatus(active, time(order.finishes) + 60000).label).toBe("Revisar preparación");
  expect(workStatus(active, time(order.delivery) + 60000).label).toBe("Entrega atrasada");
  expect(order.status).toBe("confirmed");
});
it("programa solo el próximo cambio visible o medianoche en Ecuador", () => {
  const start = time(order.starts);
  expect(nextWorkChange([order], start - 1000)).toBe(start);
  expect(nextWorkChange([order], start)).toBe(start + 60000);
  expect(nextWorkChange([order], start + 60000)).toBe(time("2027-01-01T00:00"));
  expect(nextWorkChange([], start)).toBe(time("2027-01-01T00:00"));
  expect(nextWorkChange([{ ...order, status: "preparing" }], time("2027-01-01T00:10"))).toBe(
    time(order.finishes) + 60000,
  );
});

it("amplía la cronología sin duplicar filas ni recalcular el total de un día parcial", () => {
  const jobs = Array.from({ length: 10 }, (_, i) => ({
    ...order,
    quote: String(i),
    starts: "2027-01-01T0" + i + ":00",
    finishes: "2027-01-01T0" + i + ":30",
  }));
  const days = productionDays([order, ...jobs]);
  const first = visibleDays(days, 8);
  expect(first[1].visible).toHaveLength(7);
  expect(first[1].minutes).toBe(300);
  expect(first[1].lines).toHaveLength(10);
  expect(visibleDays(days, 16).flatMap((d) => d.visible)).toEqual([order, ...jobs]);
});
