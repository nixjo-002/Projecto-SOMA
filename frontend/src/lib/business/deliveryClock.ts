// Copia de mobile/src/business/deliveryClock.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { todayEcuador } from "./format";
import { longDay } from "./format";

const dayMs = 86_400_000;
const midnight = (day: string) => Date.parse(day + "T00:00:00-05:00");

export function deliveryDay(day: string, today: string) {
  const days = (midnight(day) - midnight(today)) / dayMs;
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  if (days === -1) return "Ayer";
  return longDay(day, today);
}

export function deliveryClock(delivery: string | undefined, now: number) {
  const today = todayEcuador(new Date(now));
  // La hora de entrega incluye todo el minuto prometido en Ecuador continental.
  const expires = delivery ? Date.parse(delivery + ":00-05:00") + 60_000 : Infinity;
  const late = now >= expires;
  const tomorrow = midnight(today) + dayMs;
  return { today, late, nextChange: expires > now ? Math.min(tomorrow, expires) : tomorrow };
}

// Un solo temporizador. Al reanudar se recalcula desde la hora real, sin reproducir los días omitidos.
export function watchDelivery(delivery: string | undefined, update: (now: number) => void) {
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    const now = Date.now();
    const { nextChange } = deliveryClock(delivery, now);
    update(now);
    timer = setTimeout(refresh, nextChange - now);
  }
  refresh();
  return () => clearTimeout(timer);
}
