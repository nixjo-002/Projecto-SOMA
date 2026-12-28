import { todayEcuador } from "../member/finance/input";
import { overlaps, previewSlot, startsInPast, type Order } from "./orders";

type Calendar = {
  day: string;
  minutes: number;
  buffer: string;
  orders: Order[];
  closedDays?: string[];
  moving?: Order;
  pickup?: boolean;
};

// Son atajos para escribir la hora. La confirmación vuelve a validar la agenda.
export function deliveryChoices(
  { day, minutes, buffer, orders, closedDays, moving, pickup }: Calendar,
  now = Date.now(),
) {
  if (!previewSlot(day, "00:00", 0, "0")) return [];
  const today = todayEcuador(new Date(now));
  const first = day > today ? day : today;
  const start = Date.parse(first + "T00:00Z");
  const active = pickup
    ? []
    : orders.filter(
        (o) => o.quote !== moving?.quote && (o.status === "confirmed" || o.status === "preparing"),
      );
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(start + offset * 86400000).toISOString().slice(0, 10);
    if (closedDays?.includes(date)) continue;
    const times = [];
    for (const hour of ["10:00", "14:00", "18:00"]) {
      const slot = previewSlot(date, hour, pickup ? 0 : minutes, pickup ? "0" : buffer);
      if (!slot) return [];
      if (startsInPast(slot, now + 60000) || slot.delivery === moving?.delivery) continue;
      if (pickup && moving && slot.delivery < moving.finishes) continue;
      if (active.some((order) => overlaps(slot, order))) continue;
      times.push({ key: slot.delivery, label: hour });
    }
    if (times.length) return times;
  }
  return [];
}
