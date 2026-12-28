// Copia de mobile/src/business/deliveryClock.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { afterEach, expect, it, vi } from "vitest";
import { deliveryClock, deliveryDay, watchDelivery } from "./deliveryClock";

afterEach(() => {
  vi.useRealTimers();
});

it("conserva el minuto de entrega y cambia una sola vez al vencer", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T20:00:59.999Z"));
  const delivery = "2026-12-26T15:00";
  const updates: boolean[] = [];
  const stop = watchDelivery(delivery, (now) => updates.push(deliveryClock(delivery, now).late));
  expect(updates).toEqual([false]);
  vi.advanceTimersByTime(1);
  expect(updates).toEqual([false, true]);
  vi.advanceTimersByTime(3600000);
  expect(updates).toHaveLength(2);
  expect(vi.getTimerCount()).toBe(1);
  stop();
  expect(vi.getTimerCount()).toBe(0);
});

it("actualiza el día y el atraso juntos cuando la entrega es a las 23:59", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-01T04:59:59.999Z"));
  const delivery = "2026-12-31T23:59";
  const updates: string[] = [];
  const stop = watchDelivery(delivery, (now) => {
    const { today, late } = deliveryClock(delivery, now);
    updates.push(deliveryDay("2026-12-31", today) + " " + late);
  });
  vi.advanceTimersByTime(1);
  expect(updates).toEqual(["Hoy false", "Ayer true"]);
  expect(vi.getTimerCount()).toBe(1);
  stop();
});

it("al volver del fondo retoma el día actual y respeta una reprogramación", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T18:00Z"));
  const update = vi.fn();
  watchDelivery("2026-12-26T15:00", update)();
  vi.advanceTimersByTime(48 * 3600000);
  expect(update).toHaveBeenCalledTimes(1);
  const stop = watchDelivery("2026-12-29T15:00", update);
  const { today, late } = deliveryClock("2026-12-29T15:00", update.mock.lastCall![0]);
  expect(today).toBe("2026-12-28");
  expect(deliveryDay("2026-12-29", today)).toBe("Mañana");
  expect(late).toBe(false);
  stop();
});

it("sin entregas mantiene la fecha continental hasta las 05:00 UTC", () => {
  expect(deliveryClock(undefined, Date.parse("2027-01-01T03:00Z"))).toEqual({
    today: "2026-12-31",
    late: false,
    nextChange: Date.parse("2027-01-01T05:00Z"),
  });
  expect(deliveryDay("2027-01-04", "2026-12-31")).toBe("4 de enero de 2027");
});
