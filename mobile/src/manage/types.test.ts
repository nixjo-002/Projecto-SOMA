import { describe, expect, it } from "vitest";
import { cashSearch, filterCash, initials, type CashMemberRow } from "./types";

const row = (id: string, name: string, state: CashMemberRow["state"]): CashMemberRow => ({
  id, name, state, status: "active", isSoma: false, isExtra: false, overdueTotal: 0, overdueFines: 0, overdueCount: 0,
  overdueSince: null, next: null, total: 0, loanLeft: 0,
});
const rows = [row("a", "Cedeño Mora - María José", "overdue"), row("b", "Alava - Beto", "clear"), row("c", "Bravo - Carla", "due")];

describe("Caja nativa", () => {
  it("busca sin acentos y por cualquier palabra del nombre", () => {
    expect(filterCash(rows, "cedeno jose", "all").map((r) => r.id)).toEqual(["a"]);
    expect(filterCash(rows, "", "overdue").map((r) => r.id)).toEqual(["a"]);
    expect(filterCash(rows, "", "clear").map((r) => r.id)).toEqual(["b"]);
  });
  it("busca en la lectura actual y mantiene las filas y prioridades de Caja", () => {
    const search = cashSearch(rows);
    expect(search("  ")).toBe(rows);
    expect(search("JOSE   cedeño")[0]).toBe(rows[0]);
    expect(search("carla jose")).toEqual([]);
    const updated = { ...rows[0], name: "Bravo - Leo", total: 45 };
    const latest = cashSearch([rows[2], updated]);
    expect(latest("jose")).toEqual([]);
    expect(latest("bravo")).toEqual([rows[2], updated]);
  });
  it("toma las iniciales de nombre y apellido", () => {
    expect(initials("Cedeño Mora - María José")).toBe("MC");
    expect(initials("SOMA")).toBe("S");
  });
});
