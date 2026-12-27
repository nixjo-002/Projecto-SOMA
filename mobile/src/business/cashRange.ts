import { cashPeriod, type Book } from "./cash";

export const periods = { day: "Día", week: "Semana", month: "Mes", year: "Año" };
export type Period = keyof typeof periods;
export type Selection = { period: Period; anchor: string };
const months = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const iso = (date: Date) => date.toISOString().slice(0, 10);
const utc = (day: string) => new Date(day + "T00:00:00Z");
const short = (day: string) =>
  Number(day.slice(-2)) + " " + months[Number(day.slice(5, 7)) - 1].slice(0, 3).toLowerCase();

export function cashRange({ period, anchor }: Selection, today: string) {
  const date = utc(anchor);
  if (period === "week") date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (period === "month") date.setUTCDate(1);
  if (period === "year") date.setUTCMonth(0, 1);
  const start = iso(date);
  function shift(n: number) {
    const d = utc(start);
    if (period === "year") d.setUTCFullYear(d.getUTCFullYear() + n);
    else if (period === "month") d.setUTCMonth(d.getUTCMonth() + n);
    else d.setUTCDate(d.getUTCDate() + n * (period === "week" ? 7 : 1));
    return iso(d);
  }
  const next = shift(1);
  const end = next > today ? today : iso(new Date(utc(next).getTime() - 86400000));
  const year = start.slice(0, 4);
  const label =
    period === "year"
      ? year
      : period === "month"
        ? months[date.getUTCMonth()] + " " + year
        : period === "week"
          ? short(start) +
            (year !== end.slice(0, 4) ? " " + year : "") +
            " – " +
            short(end) +
            " " +
            end.slice(0, 4)
          : (start === today ? "Hoy · " : "") + short(start) + " " + year;
  return {
    start,
    end,
    label,
    previous: start > "2000-01-01" ? (shift(-1) < "2000-01-01" ? "2000-01-01" : shift(-1)) : undefined,
    next: next <= today ? next : undefined,
  };
}

export function cashFlow(book: Book, selection: Selection) {
  const range = cashRange(selection, book.today);
  const totals = cashPeriod(book, range.start, range.end);
  const byMonth = selection.period === "year";
  const rows = new Map<string, { anchor: string; label: string; incoming: number; outgoing: number }>();
  for (const day of book.days) {
    if (day.day < range.start || day.day > range.end || (!day.incoming && !day.outgoing)) continue;
    const anchor = byMonth ? day.day.slice(0, 7) + "-01" : day.day;
    const row = rows.get(anchor) ?? {
      anchor,
      label: byMonth ? months[utc(anchor).getUTCMonth()] : short(anchor),
      incoming: 0,
      outgoing: 0,
    };
    row.incoming += day.incoming;
    row.outgoing += day.outgoing;
    rows.set(anchor, row);
  }
  const entries = book.entries
    .filter((e) => e.kind !== "close" && e.day >= range.start && e.day <= range.end)
    .reverse();
  return {
    range,
    totals,
    entries,
    rows: [...rows.values()].sort((a, b) => b.anchor.localeCompare(a.anchor)),
  };
}
