import { normalized } from "./cycle";
export const labels = {
  first_name: "Primer nombre",
  middle_name: "Segundo nombre",
  last_name: "Primer apellido",
  second_last_name: "Segundo apellido",
  cedula: "Cédula",
  telefono: "Teléfono",
  email: "Correo",
  fecha_nacimiento: "Fecha de nacimiento (AAAA-MM-DD)",
};
export type Profile = Record<keyof typeof labels, string>;
export type Person = {
  id: string;
  name: string;
  status: string;
  avatar?: string;
  soma: boolean;
  extra: boolean;
  short?: string;
  head: string | null;
  headName: string | null;
  mode: string;
  manager: boolean;
  reason: string | null;
  profile?: Profile;
};
export type Candidate = { id: string; name: string; suffix?: string };
export type Template = { version: string; rows: { key: string; label: string; period: string; amount: number }[] };
export type Directory = { people: Person[]; year: number };
export const modes = { own: "Solo el socio", head_only: "Solo el responsable", both: "Ambos" };
export const statusName = (p: Person) =>
  p.status === "suspended" ? "Suspendido" : p.status === "settled" ? "Liquidado" : "Activo";
export const match = (text: string, q: string) => {
  const full = normalized(text);
  return normalized(q)
    .split(/\s+/)
    .every((w) => full.includes(w));
};
export function filterPeople(rows: Person[], filter: string, q: string) {
  return rows.filter(
    (p) =>
      (filter === "all" || filter === p.status || (filter === "manager" && p.manager)) &&
      match([p.name, p.short, p.headName, p.profile?.cedula, p.profile?.telefono].filter(Boolean).join(" "), q),
  );
}
export function heads(people: Person[], id: string) {
  const parent = new Map(people.map((p) => [p.id, p.head]));
  return people.filter((p) => {
    if (p.soma || p.extra) return false;
    const seen = new Set([id]);
    let cursor: string | null = p.id;
    while (cursor) {
      if (seen.has(cursor)) return false;
      seen.add(cursor);
      cursor = parent.get(cursor) ?? null;
    }
    return true;
  });
}
export const selectedTotal = (rows: Template["rows"], keys: string[]) =>
  rows.reduce((s, r) => s + (keys.includes(r.key) ? Math.round(r.amount * 100) : 0), 0) / 100;
export const toggle = (keys: string[], id: string) =>
  keys.includes(id) ? keys.filter((x) => x !== id) : [...keys, id];
