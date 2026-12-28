// Copia de mobile/src/business/invoiceFragments.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { expect, it } from "vitest";
import { parseText } from "./invoice";

const header = "Código Cantidad Descripción Precio Total\n";
it("no toma el peso como cantidad de paquetes cuando se perdió el nombre", () => {
  for (const unit of ["KILOS", "kg", "G", "ML", "LITROS", "UND"])
    expect(parseText("MARCA 15 " + unit + " 35.00 1.00 34.00").lines).toEqual([]);
});
it("mantiene los fragmentos fuera de la compra y no inserta un decimal ausente", () => {
  const d = parseText("003 1 TARTA 2.29\n004 1 MANZANA 125", [
    header + "003 1-009 TARTA 229 0.00 2.29\n| 1.000. MANZANA GALA 125 00m 125",
  ]);
  expect(d.lines).toHaveLength(0);
  expect(d.fragments).toMatchObject([
    { description: "TARTA", total: "2.29" },
    { description: "MANZANA", total: "" },
  ]);
});
it("usa el precio unitario de otra lectura si hay una unidad, sin descuento y coincide el importe", () => {
  const layout =
    header + "001 1 HARINA 2.00 0.00 2.00\n002 1 SAL 1.00 0.00 1.00\n003 [1.000 BEBIDA 0.8 00 09";
  const extra = "301 1.000 BEBIDA 0.98 0.00 0.98";
  const direct = parseText("", [header + "003 [1.000 BEBIDA 0.8 00 09"], [extra]);
  expect(direct.lines).toMatchObject([{ description: "BEBIDA", total: "0.98", approved: false }]);
  expect(direct.fragments).toEqual([]);
  expect(parseText("", [layout], [extra]).fragments).toMatchObject([
    { description: "BEBIDA", total: "0.98" },
  ]);
  for (const line of [
    extra.replace("1.000", "2.000"),
    extra.replace("0.00", "0.10"),
    extra.replace("0.98", "0.89"),
  ]) {
    expect(parseText("", [layout], [line]).fragments?.[0].total).toBe("");
  }
  expect(parseText("003 1 BEBIDA 0.99", [layout], [extra]).fragments?.[0].total).toBe("");
});
it("no repite artículos ni usa palabras de clientes o totales como evidencia", () => {
  const normal = "003 1 AZUCAR 1KG 2.00 0.00 2.00";
  const damaged = "003 1-009 AZUCAR 200 0.00 2.00";
  for (const [a, b] of [
    [normal, normal],
    [normal, damaged + "\n" + normal],
    [normal, damaged + "\n" + damaged],
    ["Cliente AZUCAR 200", damaged],
    [normal, "SUBTOTAL\n" + damaged],
  ]) {
    expect(parseText(a, [header + b]).fragments).toEqual([]);
  }
});
