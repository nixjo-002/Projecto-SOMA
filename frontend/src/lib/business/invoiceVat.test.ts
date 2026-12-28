// Copia de mobile/src/business/invoiceVat.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { parseText, invoiceBody } from "./invoice";
import { allocateVat, canDistribute, applyVat, undoVat, readVat } from "./invoiceVat";

const sample = `FACTURA 001-002-000000341
RUC 1790000000001
Fecha de emisión 22/12/2026
Proveedor: Molino Demo
00031 58 1.00 CAFE BOTELLA 250ML 2.391304 0.00 0.00 0.00 2.39
00032 59 1.00 CAFE CARTON 250ML 1.086957 0.00 0.00 0.00 1.09
00304 204 1.00 GALLETA MINI 125G 0.652174 0.00 0.00 0.00 0.65
00069 150 1.00 AGUA 1LT 0.869565 0.00 0.00 0.00 0.87
\fSUBTOTAL 15% 5.00
SUBTOTAL 0% 0.00
SUBTOTAL SIN IMPUESTOS 5.00
IVA 15% 0.75
VALOR TOTAL 5.75`;
it("reparte el resumen una sola vez y envía el costo final con un solo abono", () => {
  const original = parseText(sample, [sample]);
  const rates = [15, 15, 15, 15];
  const result = applyVat(original, rates);
  expect(result.lines.map((l) => l.share?.tax)).toEqual([36, 16, 10, 13]);
  expect(result.lines.map((l) => l.total)).toEqual(["2.75", "1.25", "0.75", "1.00"]);
  expect(applyVat(result, rates)).toBe(result);
  expect(undoVat(result)).toEqual(original);
  const payment = { mode: "partial" as const, amount: "2.50", due: "2027-01-01" };
  expect(() => invoiceBody(result, payment, 1)).toThrow("Revisa cada");
  result.lines = result.lines.map((l) => ({ ...l, name: l.description, approved: true, offer: "new" }));
  expect(invoiceBody(result, payment, 1)).toMatchObject({
    cents: 575,
    paid: 250,
    lines: [{ cents: 275 }, { cents: 125 }, { cents: 75 }, { cents: 100 }],
  });
});
it("exige identificar las líneas de tarifa cero y concilia cada base por separado", () => {
  const doc = parseText(
    sample
      .replace("15% 5.00", "15% 2.61")
      .replace("0% 0.00", "0% 2.39")
      .replace("15% 0.75", "15% 0,39")
      .replace("5.75", "5,39"),
  );
  expect(canDistribute(doc)).toBe(true);
  expect(allocateVat(doc, [15, 15, 15, 15])).toBeUndefined();
  expect(allocateVat(doc, [undefined, 15, 15, 15])).toBeUndefined();
  const shares = allocateVat(doc, [0, 15, 15, 15]);
  expect(shares?.[0].tax).toBe(0);
  expect(shares?.reduce((n, s) => n + s.tax, 0)).toBe(39);
});
it("no trata diferencias, importes ya gravados o lecturas incompatibles como IVA", () => {
  expect(canDistribute(parseText(sample.replace("5.75", "5.76")))).toBe(false);
  expect(canDistribute(parseText(sample.replace("5.75", "5.00")))).toBe(false);
  expect(readVat([sample, "IVA 15% 0.70"])).toBeUndefined();
  expect(readVat(["SUBTOTAL SIN IMPUESTOS 5.00\nIVA 15% 0.75"])).toEqual([{ rate: 15, base: 500, tax: 75 }]);
  expect(readVat(["SUBTOTAL 15% 5.00\nIVA 15% 0.73"])).toBeUndefined();
  expect(readVat(["SUBTOTAL 15% 5.00\nPROPINA 0.75"])).toBeUndefined();
});
it("desempata centavos en el orden de la factura", () => {
  const d = parseText(
    "01 1 A 0.05 0.05\n02 1 B 0.05 0.05\nSUBTOTAL 10% 0.10\nIVA 10% 0.01\nVALOR TOTAL 0.11",
  );
  expect(allocateVat(d, [10, 10])?.map((s) => s.tax)).toEqual([1, 0]);
});
