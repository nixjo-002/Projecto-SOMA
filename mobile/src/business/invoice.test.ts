import { it, expect } from "vitest";
import { blankLine, invoiceBody, parseText, parseXml, suggest } from "./invoice";

const ruc = "1790000000001";
const flour = {
  name: "Harina de trigo",
  id: "flour",
  unit: "g",
  supplier: "Molino",
  size: 1000,
  cents: 250,
  created_at: "",
};
const xml = `<factura><infoTributaria><ambiente>2</ambiente><codDoc>01</codDoc><ruc>${ruc}</ruc><razonSocial>Molino</razonSocial><estab>001</estab><ptoEmi>002</ptoEmi><secuencial>000000341</secuencial></infoTributaria><infoFactura><fechaEmision>22/12/2026</fechaEmision><importeTotal>5.75</importeTotal></infoFactura><detalles><detalle><codigoPrincipal>001</codigoPrincipal><descripcion>HAR. TRIG 1 KG</descripcion><cantidad>2.000000</cantidad><precioUnitario>3.00</precioUnitario><descuento>1.00</descuento><precioTotalSinImpuesto>5.00</precioTotalSinImpuesto><impuestos><impuesto><valor>0.75</valor></impuesto></impuestos></detalle></detalles></factura>`;
it("lee el neto con impuestos una vez y conserva códigos en XML y CDATA", () => {
  const doc = parseXml(xml);
  expect(
    parseXml(
      `<autorizacion><estado>AUTORIZADO</estado><comprobante><![CDATA[${xml}]]></comprobante></autorizacion>`,
    ),
  ).toEqual(doc);
  expect(doc).toMatchObject({
    supplier: "Molino",
    issued: "2026-12-22",
    number: "001-002-000000341",
    lines: [{ code: "001", size: "1000", unit: "g", packs: "2", total: "5.75", approved: false }],
  });
  expect(() => parseXml("<!DOCTYPE factura>" + xml)).toThrow();
  expect(() => parseXml(xml.replace("2</ambiente", "1</ambiente"))).toThrow();
});
it("evita asignar variantes y candidatos ambiguos", () => {
  const line = parseXml(xml).lines[0];
  expect(suggest(line, ruc, [], [flour])?.offer).toEqual(flour);
  expect(suggest(line, ruc, [], [flour, { ...flour, id: "other" }])).toBeNull();
  for (const name of ["HAR TRIGO C/P 1kg", "HAR TRIG S/P 1KG", "HAR TRIGO INTEGRAL 1kg", "HAR MAIZ"])
    expect(suggest(blankLine(name), ruc, [], [flour])).toBeNull();
  expect(blankLine("Harina 2 x 500g").size).toBe("");
});
it("limita lo aprendido a proveedor, código, texto y presentación", () => {
  const line = blankLine("H T 1kg", "001");
  const alias = { ruc, code: "001", description: "H T 1KG", size: 1000, unit: "g", offer: "flour" };
  expect(suggest(line, ruc, [alias], [flour])?.known).toBe(true);
  for (const change of [
    { size: 900 },
    { ruc: "1790000000002" },
    { unit: "ml" },
    { code: "1" },
    { description: "H T C/P" },
  ])
    expect(suggest(line, ruc, [{ ...alias, ...change }], [flour])).toBeNull();
});
it("reconoce filas de factura y exige conciliación y revisión manual", () => {
  const doc = parseText(`FACTURA 001-002-000000341
RUC ${ruc}
Fecha de emisión 22/12/2026
Proveedor: Molino
001 2 HARTRIGO1KG 2.550 0.00 5.00
002 1 AZUCAR 500 G      1.25 0.00 1.25
VALOR TOTAL 6,25`);
  expect(doc.lines).toHaveLength(2);
  expect(suggest(doc.lines[0], ruc, [], [flour])?.offer).toEqual(flour);
  const payment = { mode: "partial" as const, amount: "2.50", due: "2027-01-01" };
  expect(() => invoiceBody(doc, payment, 0)).toThrow("Revisa cada");
  doc.lines = doc.lines.map((l) => ({ ...l, name: l.description, offer: "new", approved: true }));
  expect(invoiceBody(doc, payment, 0)).toMatchObject({
    paid: 250,
    cents: 625,
    lines: [{ cents: 500 }, { cents: 125 }],
  });
  expect(() => invoiceBody({ ...doc, total: "6.24" }, payment, 0)).toThrow("no suman");
});
