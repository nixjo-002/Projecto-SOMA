import type { Renewal } from "./renewals";

const day = 86400000;
const morning = (date: string) => Date.parse(date + "T09:00:00-05:00");

// Dates describe the first day without access, including when grace is zero.
export function subscriptionAlarms(plans: Renewal[], now: number) {
  const dates = new Set<number>();
  for (const p of plans) {
    if (p.previous === "0" || !p.ends || p.paused || p.pending) continue;
    if (p.autoRenew) continue;
    const end = morning(p.ends);
    dates.add(end - (p.reminder ?? 7) * day);
    dates.add(morning(p.accessUntil ?? p.ends) - day);
    if (p.webUntil) dates.add(morning(p.webUntil) - day);
  }
  return [...dates]
    .filter((t) => Number.isFinite(t) && t > now)
    .sort((a, b) => a - b)
    .map(String);
}

export function nextServiceCheck(now: number, pending: boolean) {
  // Mainland Ecuador is UTC−05:00 all year. Avoid polling ordinary active accounts.
  const midnight = day - ((now - 5 * 3600000) % day) + 1000;
  return pending ? Math.min(30000, midnight) : midnight;
}
