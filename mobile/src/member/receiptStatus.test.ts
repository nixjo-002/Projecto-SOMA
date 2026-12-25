import { expect, it } from "vitest";
import { confirmedPayment, matchingGroups, matchingReceipt, receiptChanges, receiptStatus, type Receipt } from "./receiptStatus";

const receipt: Receipt = { id: "one", received_at: "2027-02-15T15:00:00Z", status: "processing" };

it("actualiza el saldo aunque el primer cambio sea una revisión", () => {
  const two = { ...receipt, id: "two" };
  const changes = receiptChanges(
    [receipt, two],
    [
      { ...receipt, status: "review" },
      { ...two, status: "applied", personal: 20 },
    ],
  );
  expect(changes.refresh).toBe(true);
  expect(changes.notice?.id).toBe("two");
});

it("distingue registro, monto detectado y abono propio", () => {
  const paid: Receipt = { ...receipt, status: "applied", detected: 42, personal: 0 };
  expect(receiptStatus(paid)[0]).toBe("Comprobante registrado");
  expect(receiptStatus({ ...paid, personal: 25 })[0]).toBe("Pago aplicado");
  expect(receiptChanges([paid], [paid]).refresh).toBe(false);
  expect(receiptChanges([paid], [{ ...paid, personal: 25 }]).refresh).toBe(true);
  expect(receiptChanges([paid], [receipt]).refresh).toBe(true);
});

it("no presenta una lectura o duplicado como pago", () => {
  const duplicate: Receipt = { ...receipt, status: "dismissed", reason: "duplicate", detected: 50 };
  expect(receiptStatus(duplicate)[0]).toContain("duplicado");
  expect(receiptChanges([receipt], [duplicate]).refresh).toBe(false);
  expect(receiptStatus({ ...receipt, status: "review", detected: 50 })[0]).toBe("En revisión");
});
it("permite diferenciar grupos con el mismo nombre y distintos ciclos", () => {
  const groups = [
    { name: "Crédito Sur", cycleYear: 2026 },
    { name: "Crédito Sur", cycleYear: 2027 },
  ];
  expect(matchingGroups(groups, "2027 credito")).toEqual([groups[1]]);
  expect(matchingGroups(groups, "")).toEqual(groups);
  expect(matchingGroups(groups, "otro")).toEqual([]);
});

it("no infiere dinero sin asignar restando el abono propio a una transferencia familiar", () => {
  const family: Receipt = { ...receipt, status: "applied", detected: 50, personal: 25 };
  const pending = { ...family, unassigned: 25 };
  expect(receiptStatus(family)[0]).toBe("Pago aplicado");
  expect(receiptStatus(pending)[0]).toBe("Pendiente de asignación");
  expect(receiptChanges([pending], [family]).refresh).toBe(true);
});

it("selecciona únicamente el envío pedido aunque haya otro más nuevo o del mismo importe", () => {
  const older = { ...receipt, id: "two", detected: 10 };
  const history = [{ ...receipt, detected: 10 }, older];
  expect(matchingReceipt(history, older.id)).toEqual([older]);
  expect(matchingReceipt(history, "missing")).toEqual([]);
  expect(matchingReceipt(history)).toEqual(history);
  expect(receiptStatus(receipt)[0]).toBe("Recibido");
  expect(receiptStatus({ ...older, status: "applied" })[0]).toBe("Comprobante registrado");
});

it("solo celebra un abono personal confirmado y completamente asignado", () => {
  const paid = { ...receipt, status: "applied" as const, personal: 20 };
  expect(confirmedPayment(paid)).toBe(true);
  expect(confirmedPayment({ ...paid, unassigned: 2 })).toBe(false);
  expect(confirmedPayment({ ...paid, personal: 0 })).toBe(false);
  for (const status of ["processing", "review", "dismissed"] as const) {
    expect(confirmedPayment({ ...paid, status })).toBe(false);
  }
});
