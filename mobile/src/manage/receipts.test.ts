import { expect, it } from "vitest";
import { filterReceipts, nextPending, pendingLists, type MobileReceipt } from "./receipts";

const row: MobileReceipt = {
  id: "a", amount: 20.5, open: true, paidDay: null, bank: "Banco Uno",
  caption: null, transactionId: "REF-0012", phoneEnd: null, receivedAt: "",
  group: { id: "g", slug: "sol", name: "El Sol" }, member: { id: "m", name: "Pérez - María" },
  outcome: { label: "En revisión", tone: "amber" }, cause: "", summary: null, action: null,
  hasImage: true, canRetry: false, canDismiss: true, canPay: true,
};
const other = { ...row, id: "b", transactionId: "REF-0013" };
const third = { ...row, id: "c", amount: null, member: null, group: null };

it("combina nombre, grupo, banco, monto decimal y referencia sin mezclar transferencias", () => {
  const rows = [row, other, third];
  expect(filterReceipts(rows, "maria PEREZ sol uno $20,50 0013")).toEqual([other]);
  expect(filterReceipts(rows, "20.5")).toEqual([row, other]);
  expect(filterReceipts(rows, "revisión")).toEqual(rows);
  expect(filterReceipts(rows, " ")).toEqual(rows);
});

it("continúa según el orden anterior solo entre pendientes aún visibles", () => {
  const previous = ["a", "b", "c"];
  expect(nextPending([row, third], previous, "b")).toBe(third);
  expect(nextPending([row, other], previous, "c")).toBe(row);
  expect(nextPending([{ ...other, open: false }, row], previous, "a")).toBeUndefined();
  expect(nextPending([third], ["a"], "a")).toBe(third);
});

it("separa los envíos con datos completos de los que requieren revisión sin alterar permisos", () => {
  const rows = [
    row, third, { ...other, canRetry: true }, { ...other, canPay: false },
    { ...other, amount: null }, { ...other, hasImage: false }, { ...other, member: null },
    { ...other, group: null }, { ...other, amount: 0 }, other,
  ];
  const lists = pendingLists(rows);
  expect(lists.all).toEqual(rows);
  expect(lists.assign).toEqual([row, other]);
  expect(lists.review).toEqual(rows.slice(1, -1));
  expect(lists.review[2].canPay).toBe(false);
});

it("encuentra por mensaje y avanza sin salir del filtro", () => {
  const rows = [row, { ...third, caption: "CUOTA de Andrés" }, { ...other, caption: "Cuota de Andres" }];
  const lists = pendingLists(filterReceipts(rows, "andrés cuota"));
  expect(lists.all.map(r => r.id)).toEqual(["c", "b"]);
  expect(nextPending(lists.assign, ["b"], "b")).toBeUndefined();
  expect(nextPending(lists.all, ["c", "b"], "c")?.id).toBe("b");
});
