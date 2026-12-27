import { DOMParser } from "@xmldom/xmldom";
import { numberField, type Offer } from "./model";
import { splitPurchase, type PurchasePayment } from "./supplyOrders";

export type Alias = {
  ruc: string;
  code: string;
  description: string;
  size: number;
  unit: string;
  offer: string;
};
export type Line = {
  raw: string;
  code: string;
  description: string;
  name: string;
  unit: string;
  size: string;
  packs: string;
  total: string;
  offer: string;
  remember: boolean;
  expiry: string;
  approved: boolean;
};
export type Invoice = {
  ruc: string;
  supplier: string;
  number: string;
  issued: string;
  purchased: string;
  accessKey: string;
  total: string;
  lines: Line[];
  text?: string;
};
const normalize = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
function date(s: string) {
  const iso = s.trim().split(/[/-]/).reverse().join("-");
  return /^20\d\d-\d\d-\d\d$/.test(iso) &&
    Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString().slice(0, 10) === iso
    ? iso
    : "";
}
function contents(desc: string) {
  const match = Array.from(
    desc.toUpperCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(KGS?|KILOS?|GRS?|G|ML|LTS?|L|UND|UNIDADES|U)\b/g),
  );
  if (match.length !== 1 || /\d\s*[xX×]\s*\d/.test(desc)) return { size: "", unit: "" };
  const [, n, u] = match[0];
  if (/[.,]\d{3}$/.test(n)) return { size: "", unit: "" };
  const unit = u[0] === "U" ? "u" : /^[LM]/.test(u) ? "ml" : "g";
  const amount = Number(n.replace(",", ".")) * (/^[KL]/.test(u) ? 1000 : 1);
  return { unit, size: Number.isInteger(amount) ? String(amount) : "" };
}
export function blankLine(description = "", code = "", packs = "", total = "", raw = description): Line {
  return {
    raw,
    code,
    description,
    name: "",
    ...contents(description),
    packs,
    total,
    offer: "",
    expiry: "",
    remember: false,
    approved: false,
  };
}
export function suggest(line: Line, ruc: string, aliases: Alias[], offers: Offer[]) {
  const match = aliases.find(
    (a) =>
      a.ruc === ruc &&
      a.code === line.code.trim() &&
      a.description === line.description.trim().toUpperCase() &&
      a.size === Number(line.size) &&
      a.unit === line.unit,
  );
  const known = offers.find((o) => o.id === match?.offer && o.unit === line.unit);
  if (known) return { offer: known, known: true };
  const terms = normalize(
    line.description.replace(/\d+(?:[.,]\d+)?\s*(?:KGS?|GRS?|G|ML|LTS?|L|UND|U)\b/gi, " "),
  )
    .replace(/^HAR(?: |(?=TRIG))/, "HARINA ")
    .replace(/^AZUC? /, "AZUCAR ")
    .replace(/\bTRIG\b/, "TRIGO");
  const words = (s: string) =>
    s
      .split(" ")
      .filter((w) => w && w !== "DE")
      .join(" ");
  const candidates = offers.filter(
    (o) => (!line.unit || o.unit === line.unit) && words(normalize(o.name)) === words(terms),
  );
  const exact = candidates.filter((o) => o.size === Number(line.size));
  const pick = exact.length ? exact : candidates;
  return pick.length === 1 ? { offer: pick[0], known: false } : null;
}
function parseRoot(source: string) {
  if (source.length > 1500000 || /<!DOCTYPE|<!ENTITY/i.test(source)) throw Error("XML no admitido.");
  let invalid = false;
  const root = new DOMParser({
    errorHandler: () => {
      invalid = true;
    },
  }).parseFromString(source.trim(), "application/xml")?.documentElement;
  if (invalid || !root) throw Error("El XML está incompleto o mal formado.");
  return root;
}
function value(e: Element, tag: string) {
  return e.getElementsByTagName(tag)[0]?.textContent?.trim() ?? "";
}
function cents(value: string) {
  if (!/^\d{1,9}(?:\.\d{1,6})?$/.test(value)) throw Error("Revisa los importes del XML.");
  const [n, dec = ""] = value.split(".");
  return Number(n) * 100 + Number(dec.padEnd(2, "0").slice(0, 2)) + Number(+(dec[2] ?? 0) >= 5);
}
export function parseXml(source: string): Invoice {
  let root = parseRoot(source);
  if (root.nodeName === "autorizacion") {
    if (value(root, "estado") !== "AUTORIZADO") throw Error("Este comprobante no figura como autorizado.");
    root = parseRoot(value(root, "comprobante"));
  }
  if (root.nodeName !== "factura" || value(root, "codDoc") !== "01" || value(root, "ambiente") !== "2")
    throw Error("Selecciona una factura de producción del SRI.");
  const issued = date(value(root, "fechaEmision"));
  const nodes = root.getElementsByTagName("detalles")[0]?.getElementsByTagName("detalle");
  if (!nodes?.length || nodes.length > 80) throw Error("Elige una factura de 1 a 80 líneas.");
  const lines = Array.from(nodes, (item) => {
    const desc = value(item, "descripcion");
    const quantity = value(item, "cantidad");
    const taxes = Array.from(item.getElementsByTagName("impuesto"), (t) => cents(value(t, "valor"))).reduce(
      (s, n) => s + n,
      0,
    );
    const net = value(item, "precioTotalSinImpuesto");
    const line = blankLine(
      desc,
      value(item, "codigoPrincipal"),
      quantity.replace(/\.0+$/, ""),
      ((cents(net) + taxes) / 100).toFixed(2),
      desc +
        " · " +
        quantity +
        " × $" +
        value(item, "precioUnitario") +
        " · Descuento $" +
        (value(item, "descuento") || "0") +
        " · Impuestos $" +
        (taxes / 100).toFixed(2),
    );
    return line;
  });
  return {
    ruc: value(root, "ruc"),
    supplier: value(root, "nombreComercial") || value(root, "razonSocial"),
    issued,
    purchased: issued,
    accessKey: value(root, "claveAcceso"),
    number: ["estab", "ptoEmi", "secuencial"].map((tag) => value(root, tag)).join("-"),
    total: value(root, "importeTotal"),
    lines,
  };
}
export function parseText(text: string): Invoice {
  const accessKey = text.match(/\b\d{49}\b/)?.[0] ?? "";
  const issued = date(text.match(/(?:emisi[oó]n|fecha)\D{0,20}(\d{2}[/-]\d{2}[/-]\d{4})/i)?.[1] ?? "");
  const lines: Line[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (raw.length > 1000) continue;
    const m = raw
      .trim()
      .match(
        /^([\w.-]{1,25})\s+(\d+(?:[.,]0+)?)\s+(.+?)\s+\d+[.,]\d{2,6}(?:\s+[\d.,%]+)*\s+([\d]+[.,]\d{2})$/,
      );
    if (m && /[a-z]/i.test(m[3]))
      lines.push(blankLine(m[3], m[1], m[2].replace(/[.,]0+$/, ""), m[4].replace(",", "."), raw));
  }
  if (lines.length > 80) throw Error("Se admiten hasta 80 líneas.");
  return {
    text,
    accessKey,
    ruc: text.match(/R\.?U\.?C\.?\s*:?\s*(\d{13})\b/i)?.[1] ?? accessKey.slice(10, 23),
    supplier: text.match(/(?:proveedor|emisor|nombre comercial)\s*:\s*([^\n]+)/i)?.[1]?.trim() ?? "",
    issued,
    purchased: issued,
    number: text.match(/\b\d{3}-\d{3}-\d{9}\b/)?.[0] ?? "",
    total:
      text.match(/(?:valor\s+total|total\s+a\s+pagar)\s*[:$ ]*([\d]+[.,]\d{2})\b/i)?.[1]?.replace(",", ".") ??
      "",
    lines,
  };
}
export function invoiceLine(l: Line) {
  if (l.name.trim().length > 90 || l.description.trim().length > 300 || l.code.trim().length > 25)
    throw Error("Usa hasta 90 caracteres en el nombre, 300 en la descripción y 25 en el código.");
  if (!l.name.trim() || !l.description.trim() || !["g", "ml", "u"].includes(l.unit) || !l.offer)
    throw Error("Elige un ingrediente y completa su presentación.");
  return {
    name: l.name.trim(),
    description: l.description.trim(),
    code: l.code.trim(),
    unit: l.unit,
    size: numberField(l.size, "Contenido"),
    packs: numberField(l.packs, "Paquetes", false, 1, 100000),
    cents: numberField(l.total, "Total de línea", true, 1, 100000000),
    offer: l.offer === "new" ? undefined : l.offer,
    expiry: l.expiry || undefined,
    remember: l.remember,
  };
}
export function checkHeader(d: Invoice) {
  if (
    !/^\d{13}$/.test(d.ruc) ||
    !d.supplier.trim() ||
    d.supplier.trim().length > 90 ||
    !/^\d{3}-\d{3}-\d{9}$/.test(d.number)
  )
    throw Error("Revisa el proveedor, los 13 dígitos del RUC y el número 001-002-000000001.");
  if (!d.issued || !d.purchased) throw Error("Completa las fechas de emisión y compra.");
  if (d.accessKey && !/^\d{49}$/.test(d.accessKey)) throw Error("La clave debe tener 49 dígitos.");
  for (const v of [d.issued, d.purchased])
    if (
      !/^20\d\d-\d\d-\d\d$/.test(v) ||
      !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString().slice(0, 10) !== v
    )
      throw Error("Corrige las fechas de la factura.");
  if (
    d.accessKey &&
    !d.accessKey.startsWith(
      d.issued.split("-").reverse().join("") + "01" + d.ruc + "2" + d.number.replaceAll("-", ""),
    )
  )
    throw Error("La clave no coincide con la emisión, RUC o número de factura.");
  return numberField(d.total, "Total", true, 1, 100000000);
}
export function invoiceBody(d: Invoice, payment: PurchasePayment, version: number) {
  const total = checkHeader(d);
  if (!d.lines.length || d.lines.some((l) => !l.approved))
    throw Error("Revisa cada ingrediente antes de continuar.");
  const lines = d.lines.map(invoiceLine);

  if (lines.reduce((sum, l) => sum + l.cents, 0) !== total)
    throw Error("Los ingredientes no suman el total. Revisa descuentos, impuestos y líneas pendientes.");
  const { paid, due } = splitPurchase(total, payment);
  return {
    version,
    supplier: d.supplier.trim(),
    ruc: d.ruc,
    number: d.number,
    accessKey: d.accessKey || undefined,
    issued: d.issued,
    purchased: d.purchased,
    cents: total,
    paid,
    due,
    lines,
  };
}
