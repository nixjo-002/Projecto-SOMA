// Copia de mobile/src/business/invoice.test.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { it, expect } from "vitest";
import { blankLine, invoiceBody, kilogramsToGrams, parseText, parseXml, suggest } from "./invoice";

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
  expect(doc.lines[0].packs).toBe("");
  doc.lines[0].packs = "2";
  doc.lines = doc.lines.map((l) => ({ ...l, name: l.description, offer: "new", approved: true }));
  expect(invoiceBody(doc, payment, 0)).toMatchObject({
    paid: 250,
    cents: 625,
    lines: [{ cents: 500 }, { cents: 125 }],
  });
  expect(() => invoiceBody({ ...doc, total: "6.24" }, payment, 0)).toThrow("no suman");
});

it("recupera código auxiliar, precio de seis decimales y unidades sin duplicar lecturas", () => {
  const page =
    "FACTURA 001-002-000000341\nFecha 15/12/2024\nMERCADO DEMO\nAMBIENTE: PRODUCCIÓN\n031 1.00 CAFE 2.39 0.00 2.39";
  const d = parseText(page, [
    "00031 58 1.00 CAFE BOTELLA 2.391304 0.00 0.00 0.00 2.39\n00069 150 1.00 AGUA 1LT 0.869565 0.00 0.00 0.00 0.87",
  ]);
  expect(d).toMatchObject({
    supplier: "MERCADO DEMO",
    issued: "2024-12-15",
    total: "",
    lines: [
      { code: "00031", packs: "1", description: "CAFE BOTELLA", total: "2.39" },
      { packs: "1", size: "1000", unit: "ml", total: "0.87" },
    ],
  });
});
it("descarta totales incompatibles y precios sin subsidio", () => {
  expect(parseText("VALOR TOTAL SIN SUBSIDIO 5.90").total).toBe("");
  expect(parseText("VALOR TOTAL 35.001").total).toBe("");
  expect(parseText("VALOR TOTAL 5.00", ["VALOR TOTAL 8.00"]).total).toBe("");
  expect(
    parseText("Valor total: 525\nSubtotal sin impuestos: 4,57\nIVA 15%: 0,68\nSISTEMA FINANCIERO 5.25").total,
  ).toBe("5.25");
  expect(parseText("Valor total: 525\nSubtotal sin impuestos: 4,57\nIVA 15%: 0,68").total).toBe("");
  expect(() => parseText("001-002-000000001 001-002-000000002")).toThrow("varias");
});
it("no convierte una cantidad fraccionaria en paquetes ni acepta importes nulos", () => {
  expect(parseText("003 2.083000 EXTRA 2.142857 0.00 4.46\n007 4 CAFE 3.50 0.00 0.00").lines).toEqual([]);
});
it("busca el nombre comercial antes del título cuando la autorización ocupa otra columna", () => {
  expect(
    parseText("R.U.C.: 1790000000001\nTIENDA DEMO\nFACTURA\nFECHA DE AUTORIZACIÓN\nAMBIENTE: PRODUCCIÓN")
      .supplier,
  ).toBe("TIENDA DEMO");
  expect(parseText("RUC 1790000000001\nNO TIENE LOGO\nFACTURA").supplier).toBe("");
});

it.each([
  ["HRNA TRG INTEG 1 KILO", "Harina de trigo integral", "g", 1000],
  ["AZUC. BLCA 500 GRAMOS", "Azúcar blanca", "g", 500],
  ["LECH. DESLACT. 1 LITRO", "Leche deslactosada", "ml", 1000],
  ["ESENC VAIN 60ML", "Esencia de vainilla", "ml", 60],
  ["CHOC AMG 70% 500G", "Chocolate amargo 70 %", "g", 500],
])("reconoce %s sin perder variantes", (text, name, unit, size) => {
  const line = blankLine(text);
  const target = { ...flour, name, unit, size };
  expect(line.size).toBe(String(size));
  expect(suggest(line, ruc, [], [target])?.offer).toEqual(target);
});
it("conserva cereal, marca, concentración y variantes de una asociación", () => {
  const alias = {
    ruc,
    code: "001",
    description: "HAR. TRIG S/P 1KG",
    size: 1000,
    unit: "g",
    offer: flour.id,
  };
  const match = (name: string) => suggest(blankLine(name, "001"), ruc, [alias], [flour]);
  expect(match("HAR TRIGO S/P 1000 G")?.known).toBe(true);
  for (const name of ["HAR TRIGO C/P 1kg", "TORTILLAS HAR TRIG 1KG", "HAR MAIZ 1KG", "HAR TRIG MARCA 1kg"])
    expect(match(name)).toBeNull();
  expect(
    suggest(blankLine("CHOC AMG 70% 1KG"), ruc, [], [{ ...flour, name: "Chocolate amargo 60%" }]),
  ).toBeNull();
});
it("recupera 60 ml solo si la otra lectura confirma el código, cantidad, importe y producto", () => {
  const plain = "003 1 ESENC VAIN GOML 1.05 0.00 1.05\n005 2 AZUCAR 500G 1.00 0.00 2.00";
  const other = "003 1 ESENC VAIN 60ML 1.05 0.00 1.05";
  expect(parseText(plain, [other]).lines[0]).toMatchObject({
    size: "60",
    description: "ESENC VAIN 60ML",
    approved: false,
  });
  for (const row of [
    other.replace("003", "004"),
    other.replace("VAIN", "FRESA"),
    other.replace("60ML", "80ML"),
    "",
  ])
    expect(parseText(plain, [row]).lines[0].size).toBe("");
});

it("distingue la clave repetida con ruido de dos documentos distintos", () => {
  const key = "2212202601179000000000120010020000003411234567814";
  const noise = key.slice(0, -2) + "54";
  const d = parseText(key + "\n" + noise);
  expect(d).toMatchObject({
    keyReview: true,
    number: "001-002-000000341",
    issued: "2026-12-22",
    ruc,
    accessKey: key,
  });
  expect(parseText(noise)).toMatchObject({ accessKey: "", keyReview: true, number: "" });
  expect(() => parseText(key + "\n" + key.replace("341", "342"))).toThrow("varias");
  expect(() => parseText(key + "\f" + noise)).toThrow("varias");
});
it("un código sobre la descripción no se usa como cantidad ni se pega al producto contiguo", () => {
  const d = parseText(
    "Cantidad Descripción Precio Total\n123456789 222001\n1.00 AGUA DEMO 1.2 L, 0.4261 0.00 0.00 0.00 0.43\n465",
  );
  expect(d.lines).toMatchObject([{ code: "", size: "1200", unit: "ml", packs: "1", total: "0.43" }]);
});
it("recupera una tabla con contraste sin duplicar ni inventar paquetes por peso", () => {
  const table =
    "Cantidad Descripción Precio Total\n123456 | FRUTA A 2.24 0.00 | 097.\n234567 0.140 FRUTA B 4.48 0.00 0.63";
  const retry = "123457 0.435 / FRUTA A 2.24 0.00 0.97\n234567 0.140 FRUTA B 448 0.00 0.63 /";
  const d = parseText("", [table], [retry]);
  expect(d.lines).toMatchObject([
    { fraction: "0.435", code: "", total: "0.97", packs: "" },
    { fraction: "0.140", total: "0.63", packs: "" },
  ]);
  expect(parseText("", [table], [retry.replace("FRUTA A", "FRUTA C")]).lines).toHaveLength(1);
  expect(parseText("", [table], [table]).lines).toHaveLength(1);
});
it.each([
  ["SACO HAR HARIMAX INTEGR 50 KG", "Harina Harimax integral", 50000],
  ["BLOQUE MARG AMYEL 15 KILOS", "Margarina Amyel", 15000],
  ["CAJA MANTCA VEG 27,5 KG", "Manteca vegetal", 27500],
  ["HAR DON PAN REPOST 25KG", "Harina Don Pan repostera", 25000],
])("identifica el insumo y el contenido de %s", (label, name, size) => {
  const line = blankLine(label);
  expect(line.size).toBe(String(size));
  const offer = { ...flour, name, size };
  expect(suggest(line, ruc, [], [offer])?.offer).toEqual(offer);
  expect(suggest(line, ruc, [], [{ ...offer, name: name + " especial" }])).toBeNull();
});
it("convierte kilos solo si los gramos son exactos", () => {
  expect(kilogramsToGrams("0,435")).toBe(435);
  expect(kilogramsToGrams("0.140000")).toBe(140);
  expect(kilogramsToGrams("27.50")).toBe(27500);
  expect(kilogramsToGrams("0.0005")).toBeUndefined();
  expect(kilogramsToGrams("0.140001")).toBeUndefined();
});
it("conserva el texto OCR original y evita usar la razón social del cliente", () => {
  const doc = parseText(
    "FACTURA\nRazón social / Nombres\nCLIENTE DEMO S.A.\n004 1 HAR REPOST 25kKG 29.00 0.00 29.00",
  );
  expect(doc.supplier).toBe("");
  expect(doc.lines[0].raw).toContain("25kKG");
  expect(doc.lines[0].size).toBe("25000");
});
