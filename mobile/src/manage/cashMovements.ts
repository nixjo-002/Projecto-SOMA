export type Entry = {
  id: string; kind: string; day: string; title: string; amount: number; balanceAfter: number; memberId?: string; detail?: string;
};
type Reversal = {
  id: string; day: string; time: string; reason: string; actor: string; total: number | null;
  people: { memberId?: string; name: string; amount: number | null }[];
};
export type Statement = { year: number; balance: number; entries: Entry[]; reversals: Reversal[] };
export type Movement = { id: string; day: string; title: string; search: string } &
  ({ entry: Entry; audit?: never } | { audit: Reversal; entry?: never });
export const categories = ["Todos", "Ingresos", "Salidas", "Préstamos", "Anulaciones"] as const;
export type Category = typeof categories[number];
const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function movementRows(data: Statement): Movement[] {
  // Mantener el orden contable inverso dentro de cada día, incluidos los pases al Fondo SOMA.
  const rows: Movement[] = data.entries.slice().reverse().map(entry => ({
    entry, id: entry.id, day: entry.day, title: entry.title,
    search: normalize(entry.title + " " + (entry.detail ?? "")),
  }));
  for (const audit of data.reversals) {
    const people = audit.people.map(person => ({
      ...person, name: person.name.toLowerCase().replace(/\p{L}+/gu, word => word[0].toUpperCase() + word.slice(1)),
    }));
    const title = people.map(p => p.name).join(", ");
    rows.push({ audit: { ...audit, people }, id: "audit:" + audit.id, day: audit.day, title, search: normalize(title) });
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day));
}

export function filterMovements(rows: Movement[], category: Category, text: string, from: string, to: string) {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  let income = 0;
  let outflow = 0;
  const visible = rows.filter(row => {
    if ((from && row.day < from) || (to && row.day > to) || !words.every(word => row.search.includes(word))) return false;
    if (!row.entry) return category === "Todos" || category === "Anulaciones";
    const { amount, kind } = row.entry;
    if (category === "Anulaciones" || (category === "Ingresos" && amount <= 0) ||
        (category === "Salidas" && amount >= 0) || (category === "Préstamos" && kind !== "loan")) return false;
    if (amount > 0) income += Math.round(amount * 100);
    else outflow += Math.round(-amount * 100);
    return true;
  });
  return { visible, income: income / 100, outflow: outflow / 100 };
}

// Solo posición y filtros. Al regresar se consulta otra vez el libro del grupo.
export type MovementSelection = {
  category: Category;
  query: string;
  range: { from: string; to: string };
  selected: string;
};

export function movementPosition(visible: Movement[], selected: string) {
  const index = selected ? visible.findIndex(row => row.id === selected) : -1;
  return { index, missing: !!selected && index === -1 };
}
