import { expect, it } from "vitest";
import { financeRetention } from "./retention";
import type { MyFinance } from "./types";

const account = { obligations: [], linked_groups: [], plans: null } as unknown as MyFinance;
const rows = (length: number) => Array.from({ length }, () => ({}));

it("permite reutilizar las vistas de una cuenta pequeña", () => {
  expect(financeRetention(account)).toEqual({ summary: true });
});

it("libera el resumen cuando hay muchos pendientes", () => {
  const data = { ...account, plans: rows(11), obligations: rows(10), linked_groups: rows(12) } as MyFinance;
  expect(financeRetention(data)).toEqual({ summary: false });
});
