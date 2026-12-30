export type ClockConfig = { realTime: string; systemTime: string; isSimulated: boolean; offset: number };
export type Reading = ClockConfig & { received: number };
const hour = 3600000;
export function ecuadorParts(instant: number) {
  const iso = new Date(instant - 5 * hour).toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) };
}
export function clockTarget(day: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const instant = Date.parse(day + "T" + time + ":00-05:00");
  if (!Number.isFinite(instant) || ecuadorParts(instant).day !== day) return null;
  return new Date(instant).toISOString();
}
export function clockReading(c: Reading, now: number) {
  const elapsed = Math.max(0, now - c.received);
  return {
    real: ecuadorParts(Date.parse(c.realTime) + elapsed),
    system: ecuadorParts(Date.parse(c.systemTime) + elapsed),
  };
}
export const clockPath = "/admin?mobileAction=clock";
