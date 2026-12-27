// Preserve original rows for review. A second pass reads isolated cells in page order.
const decimal = /^\d{1,9}[.,]\d{2,6}$/;
const code = /^[\w.-]{1,25}$/;
const quantity = /^\d{1,6}(?:[.,]0{1,6})?$/;
function rows(page: string) {
  const result = [];
  for (const raw of page.split(/\r?\n/)) {
    if (raw.length > 1000) continue;
    const fields = raw
      .trim()
      .replace(/[|“”]/g, " ")
      .replace(/(\d[.,]\d+)\s+[lI]\s+(?=\d+[.,])/g, "$1 ")
      .split(/\s+/);
    const last = fields.at(-1) ?? "";
    if (!code.test(fields[0]) || !/^\d{1,9}[.,]\d{2}$/.test(last)) continue;
    // Many RIDE tables print both a principal and an auxiliary SKU.
    const aux =
      code.test(fields[1] ?? "") &&
      quantity.test(fields[2] ?? "") &&
      (!quantity.test(fields[1]) || /[.,]/.test(fields[2]) || /auxiliar/i.test(page.slice(0, 2500)));
    const index = aux ? 2 : 1;
    if (!quantity.test(fields[index] ?? "")) continue;
    let price = fields.length - 2;
    while (price > index + 1 && /^[\d.,%]+$/.test(fields[price - 1])) price--;
    if (!decimal.test(fields[price]) || Number(last.replace(",", ".")) <= 0) continue;
    const description = fields
      .slice(index + 1, price)
      .join(" ")
      .replace(/^[-—–]+\s*/, "");
    if (!/[a-záéíóúñ]/i.test(description) || /^(?:sub)?total\b/i.test(description)) continue;
    const packs = fields[index].replace(/[.,]0+$/, "");
    const total = last.replace(",", ".");
    const unit = Number(fields[price].replace(",", "."));
    // Missing decimal separators in the quantity can turn 1.00 into 100.
    const discrepancy = Math.abs(Math.round(unit * Number(packs) * 100) - Math.round(Number(total) * 100));
    const suspect =
      discrepancy > 1 && fields.slice(price + 1, -1).every((v) => /^0+(?:[.,]0+)?[.,]?$/.test(v));
    result.push({ description, code: fields[0], packs: suspect ? "" : packs, total, raw });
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
    .slice(0, 1300)
    .split(/\r?\n/)
    .map((v) => v.trim());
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

export function readFields(text: string, layouts: string[]) {
  const pages = text.split("\f");
  const selected = pages.map((page, i) => {
    const plain = rows(page),
      table = rows(layouts[i] ?? "");
    const score = (list: typeof plain) => list.reduce((n, r) => n + (r.packs ? 2 : 1), 0);
    const preferTable = table.length && score(table) >= score(plain);
    const selected = preferTable ? table : plain;
    return selected.map((row) => recoverSize(row, preferTable ? plain : table));
  });
  const lines = selected.flat();
  if (lines.length > 80) throw Error("Se admiten hasta 80 líneas.");
  const aligned = layouts.join("\n");
  const all = text + "\n" + aligned;
  const keys = Array.from(new Set(all.match(/\b\d{49}\b/g) ?? []));
  const numbers = Array.from(new Set(all.match(/\b\d{3}-\d{3}-\d{9}\b/g) ?? []));
  if (keys.length > 1 || numbers.length > 1)
    throw Error("Se leyeron varias claves o números. Usa una sola factura y comprueba que se vea completa.");
  const accessKey = keys[0] ?? "";
  const issued = all.match(/\bfecha(?: de)?(?: emisi[oó]n)?\s*:?\s*(\d{2}[/-]\d{2}[/-]\d{4})/i)?.[1] ?? "";
  const ruc = all.match(/\bR\.?U\.?C\.?\s*:?\s*(\d{13})\b/i)?.[1] ?? accessKey.slice(10, 23);
  const plainTotal = readTotal(text),
    layoutTotal = readTotal(aligned);
  const total = plainTotal && layoutTotal && plainTotal !== layoutTotal ? "" : plainTotal || layoutTotal;
  return {
    lines,
    accessKey,
    issued,
    ruc,
    number: numbers[0] ?? "",
    supplier: business(aligned) || business(text),
    total,
  };
}
