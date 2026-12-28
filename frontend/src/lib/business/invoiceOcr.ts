// Copia de mobile/src/business/invoiceOcr.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import { invoiceFragments, missingName, type Fragment } from "./invoiceFragments";
// Preserve original rows for review. A second pass reads isolated cells in page order.
const decimal = /^\d{1,9}[.,]\d{2,6}$/;
const code = /^[\w.-]{1,25}$/;
const quantity = /^\d{1,6}(?:[.,]0{1,6})?$/;
function rows(page: string, tableOnly = false) {
  const hasTable = tableOnly || /precio total|cantidad.*descripci|principal.*auxili/i.test(page);
  const result = [];
  for (const raw of page.split(/\r?\n/)) {
    if (raw.length > 1000) continue;
    const fields = raw
      .replace(/[|“”]/g, " ")
      .replace(/^(\d+):\s/, "$1 ")
      .trim()
      .replace(/(\d[.,]\d+)\s+[lI]\s+(?=\d+[.,])/g, "$1 ")
      .split(/\s+/);
    const last = fields.at(-1) ?? "";
    // A wrapped barcode may sit above the description. Leave that code blank
    // rather than using a fragment from the previous row as a supplier ID.
    const wrapped = hasTable && /^\d+[.,]0{2,6}$/.test(fields[0]) && /^[a-záéíóúñ]/i.test(fields[1] ?? "");
    if (wrapped) fields.unshift("");
    if ((!wrapped && !code.test(fields[0])) || !/^\d{1,9}[.,]\d{2}$/.test(last)) continue;
    // Many RIDE tables print both a principal and an auxiliary SKU.
    const aux =
      code.test(fields[1] ?? "") &&
      quantity.test(fields[2] ?? "") &&
      (!quantity.test(fields[1]) || /[.,]/.test(fields[2]) || /auxiliar/i.test(page.slice(0, 2500)));
    const index = aux ? 2 : 1;
    const fractional =
      hasTable && /^\d+[.,]\d{1,6}$/.test(fields[index] ?? "") && !quantity.test(fields[index]);
    if (!fractional && !quantity.test(fields[index] ?? "")) continue;
    let price = fields.length - 2;
    while (price > index + 1 && /^[\d.,%]+$/.test(fields[price - 1])) price--;
    // Keep a legible final amount even if the unit price lost its decimal.
    // Such lines must be completed by hand, never treated as verified packs.
    const damagedPrice = hasTable && /^\d{2,6}$/.test(fields[price]) && price < fields.length - 2;
    if ((!decimal.test(fields[price]) && !damagedPrice) || Number(last.replace(",", ".")) <= 0) continue;
    const description = fields
      .slice(index + 1, price)
      .join(" ")
      .replace(/(\d)\s*KKG\b/gi, "$1 KG")
      .replace(/^[-—–!¡/\[\] _]+|[\[\] _,]+$/g, "");
    if (!/[a-záéíóúñ]/i.test(description) || /^(?:sub)?total\b/i.test(description)) continue;
    if (missingName(description)) continue;
    const packs = fields[index].replace(/[.,]0+$/, "");
    const total = last.replace(",", ".");
    const unit = Number(fields[price].replace(",", "."));
    // Missing decimal separators in the quantity can turn 1.00 into 100.
    const discrepancy = Math.abs(Math.round(unit * Number(packs) * 100) - Math.round(Number(total) * 100));
    const suspect =
      discrepancy > 1 && fields.slice(price + 1, -1).every((v) => /^0+(?:[.,]0+)?[.,]?$/.test(v));
    if (
      fractional &&
      Math.abs(
        Math.round(unit * Number(fields[index].replace(",", ".")) * 100) - Math.round(Number(total) * 100),
      ) > 1
    )
      continue;
    result.push({
      description,
      code: fields[0],
      packs: damagedPrice || suspect || fractional || !Number(packs) ? "" : packs,
      total,
      raw,
      fraction: fractional ? fields[index] : undefined,
    });
  }
  return result;
}
function readTotal(source: string) {
  const found = source.match(/\b(?:valor\s+total|total\s+a\s+pagar)\s*[:$ “"]*(\d{1,9}[.,]\d{2})(?!\d)/i);
  if (found) return found[1].replace(",", ".");
  // Never insert a decimal in a damaged total based on digit count alone.
  const subtotal = source.match(/subtotal sin impuestos\s*[:$ ]*[A-Z.]?\s*(\d+[.,]\d{2})\b/i);
  const vat = source.match(/\bIVA\s*\d{1,2}%[: ]*[^\d\n]{0,5}(\d+[.,]\d{2})\b/i);
  if (!subtotal || !vat) return "";
  const sum = [subtotal, vat].reduce((n, m) => n + Number(m[1].replace(/[.,]/, "")), 0);
  const expected = (sum / 100).toFixed(2);
  const payment = source.match(
    /(?:sistema(?: financiero)?|tarjeta de (?:cr[eé]dito|d[eé]bito))\s+(\d+[.,]\d{2})\b/i,
  )?.[1];
  return payment?.replace(",", ".") === expected ? expected : "";
}
function business(s: string) {
  const named = s.match(/(?:proveedor|emisor|nombre comercial)[ \t]*:[ \t]*([^\n]+)/i)?.[1]?.trim();
  if (named) return named;
  const header = s
    .slice(0, 1800)
    .split(/raz[oó]n social\s*\/|identificaci[oó]n|comprador|cliente\s*:/i)[0]
    .split(/\r?\n/)
    .map((v) => v.trim());
  const corporate = header
    .filter(Boolean)
    .slice(0, 15)
    .map((l) => l.split(/\s+(?:AMBIENTE|FECHA Y HORA)\b/i)[0])
    .find((v) => /^[A-ZÁÉÍÓÚÑ .&()'-]{4,80} S\.A[.,]?$/.test(v));
  if (corporate) return corporate.replace(/,$/, ".");
  const pos = header.findIndex((v) => /^AMBIENTE\s*:/i.test(v));
  const title = header.findIndex((v) => /^FACTURA$/i.test(v));
  return (
    [header[pos - 1], title > 1 ? header[title - 1] : ""].find(
      (label) =>
        label &&
        /^[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ .&'-]{4,89}$/.test(label) &&
        !/AUTORIZA|FACTURA|LOGO|EMISI[ÓO]N|FECHA|DIRECCI|IDENTIFICACI|CLAVE|MATRIZ|CONTRIBUYENTE|CONTABILIDAD/i.test(
          label,
        ),
    ) ?? ""
  );
}
// A second reading can clarify a damaged package suffix, e.g. GOML vs 60ML.
// Require a unique matching row and a real numeric reading. Never substitute
// letters for digits based solely on their appearance.
type Row = ReturnType<typeof rows>[number];
function recoverSize(row: Row, other: Row[]): Row {
  const match = row.description.match(/^(.+\s)([0-9OGISB]+)(ML|KG|GR|G|LT|L)$/i);
  if (!match || !row.packs || /^\d+$/.test(match[2])) return row;
  const candidates = other.filter(
    (r) => r.code === row.code && r.packs === row.packs && r.total === row.total,
  );
  if (candidates.length !== 1) return row;
  const alt = candidates[0].description.match(/^(.+\s)(\d+)(ML|KG|GR|G|LT|L)$/i);
  if (!alt || match[1] !== alt[1] || match[3] !== alt[3]) return row;
  const similar: Record<string, string> = { O: "0", G: "6", I: "1", S: "5", B: "8" };
  if (match[2].toUpperCase().replace(/[OGISB]/g, (c) => similar[c]) !== alt[2]) return row;
  return {
    ...row,
    description: candidates[0].description,
    raw: row.raw + "\nSegunda lectura · " + candidates[0].description,
  };
}

// SRI access key, weights 2..7 from right to left. Only select an observed
// value, never fabricate a missing digit or replace a conflicting invoice.
function validKey(key: string) {
  let sum = 0;
  for (let i = 0; i < 48; i++) sum += Number(key[47 - i]) * (2 + (i % 6));
  const check = 11 - (sum % 11);
  return (
    (check === 11 ? 0 : check === 10 ? 1 : check) === Number(key[48]) &&
    key.slice(8, 10) === "01" &&
    key[23] === "2"
  );
}
export function readFields(text: string, layouts: string[], alternates: string[] = []) {
  const pages = text.split("\f");
  const fragments: Fragment[] = [];
  const selected = pages.map((page, i) => {
    const plain = rows(page),
      table = rows(layouts[i] ?? "");
    const score = (list: typeof plain) => list.reduce((n, r) => n + (r.packs ? 2 : 1), 0);
    const preferTable = table.length && score(table) >= score(plain);
    const selected = preferTable ? table : plain;
    const other = rows(alternates[i] ?? "", true);
    const best = score(other) > score(selected) ? other : selected;
    const recovered = best.map((row) =>
      recoverSize(row, best === other ? selected : preferTable ? plain : table),
    );
    // Recover an omitted weighted row only when the same description and
    // price are visible in both scans. A conflicting barcode remains blank.
    if (other.length && table.length && selected === table) {
      const second = best === other ? table : other;
      const source = best === other ? alternates[i] : layouts[i];
      const originals = source.split(/\r?\n/);
      for (const row of second) {
        if (
          !row.fraction ||
          row.description.length < 4 ||
          second.filter((r) => r.description === row.description).length !== 1 ||
          recovered.some(
            (r) => r.code === row.code || r.description === row.description || r.total === row.total,
          )
        )
          continue;
        const unit = row.raw.split(row.description)[1]?.trim().split(/\s+/)[0];
        const evidence = originals.filter(
          (l) => l.includes(row.description) && unit && decimal.test(unit) && l.split(/\s+/).includes(unit),
        );
        if (evidence.length !== 1) continue;
        const original = evidence[0];
        const index = recovered.findIndex((r) => originals.indexOf(r.raw) > originals.indexOf(original));
        recovered.splice(index < 0 ? recovered.length : index, 0, {
          ...row,
          code: original.trim().startsWith(row.code + " ") ? row.code : "",
          raw: original + "\nSegunda lectura · " + row.raw,
        });
      }
    }
    if (recovered.length <= 80)
      fragments.push(
        ...invoiceFragments(
          page,
          layouts[i] ?? "",
          alternates[i] ?? "",
          recovered.map((l) => l.description),
        ),
      );
    return recovered;
  });
  const lines = selected.flat();
  if (lines.length > 80) throw Error("Se admiten hasta 80 líneas.");
  const aligned = layouts.join("\n");
  const all = text + "\n" + aligned;
  const keys = Array.from(new Set(all.match(/\b\d{49}\b/g) ?? []));
  const numbers = Array.from(new Set(all.match(/\b\d{3}-\d{3}-\d{9}\b/g) ?? []));
  const verified = keys.filter(validKey);
  const accessKey = verified.length === 1 ? verified[0] : "";
  const repeated =
    keys.length > 1 &&
    accessKey &&
    pages.length === 1 &&
    keys.every(
      (k) =>
        k.slice(0, 10) === accessKey.slice(0, 10) &&
        k.slice(23, 39) === accessKey.slice(23, 39) &&
        [...k].filter((v, i) => v !== accessKey[i]).length <= 2,
    );
  if ((keys.length > 1 && !repeated) || numbers.length > 1)
    throw Error("Se leyeron varias claves o números. Usa una sola factura y comprueba que se vea completa.");
  const serial = accessKey.slice(24, 39).replace(/^(\d{3})(\d{3})(\d{9})$/, "$1-$2-$3");
  const issued = all.match(/\bfecha(?: de)?(?: emisi[oó]n)?\s*:?\s*(\d{2}[/-]\d{2}[/-]\d{4})/i)?.[1] ?? "";
  const ruc = all.match(/\bR\.?U\.?C\.?\s*:?\s*(\d{13})\b/i)?.[1] ?? accessKey.slice(10, 23);
  const plainTotal = readTotal(text),
    layoutTotal = readTotal(aligned);
  const total = plainTotal && layoutTotal && plainTotal !== layoutTotal ? "" : plainTotal || layoutTotal;
  return {
    lines,
    fragments,
    accessKey,
    issued: issued || (accessKey ? accessKey.slice(0, 8).replace(/^(\d{2})(\d{2})(\d{4})$/, "$1/$2/$3") : ""),
    ruc,
    number: numbers[0] ?? serial,
    keyReview: keys.length > 1 || (keys.length === 1 && !accessKey),
    supplier: business(aligned) || business(text),
    total,
  };
}
