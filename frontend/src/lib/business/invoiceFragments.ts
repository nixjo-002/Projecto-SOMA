// Copia de mobile/src/business/invoiceFragments.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
// Evidence from two OCR passes can help the user finish a missing line.
// Fragments are never part of the purchase until reviewed explicitly.
export type Fragment = { description: string; raw: string; total: string };
const words = (s: string): string[] => s.toUpperCase().match(/[A-ZÁÉÍÓÚÑ]{3,}/g) ?? [];
const unitOnly = /^(?:KG[S]?|KILOS?|KILOGRAMOS?|GRS?|GRAMOS?|G|LITROS?|LTS?|L|ML|UNIDADES|UND|U)$/i;
export function missingName(description: string) {
  return unitOnly.test(description.trim());
}

function terminal(s: string) {
  return s
    .trim()
    .match(/(?:^|\s)(\d{1,7}[.,]\d{2})\s*[|/]*$/)?.[1]
    ?.replace(",", ".");
}
export function invoiceFragments(
  page: string,
  layout: string,
  extra: string,
  existing: string[],
): Fragment[] {
  const grid = layout.split(/\r?\n/);
  const start = grid.findIndex((v) => /precio total|cantidad.*descripci|principal.*auxili/i.test(v));
  if (start < 0) return [];
  const candidates = grid
    .slice(start + 1)
    .join("\n")
    .split(/ubtotal|forma de pago|informaci.n adicional|valor total/i)[0]
    .split("\n");
  const already = new Set(existing.flatMap(words));
  // Index once per pass to keep review responsive on long receipts.
  function uniqueWords(lines: string[]) {
    const unique = new Map<string, string | null>();
    for (const line of lines) {
      if (
        line.length > 500 ||
        !/[0-9]/.test(line) ||
        /@|https?:|tel[eé]fono|cliente|identificaci[oó]n/i.test(line)
      )
        continue;
      for (const word of new Set(words(line))) unique.set(word, unique.has(word) ? null : line);
    }
    return unique;
  }
  const table = uniqueWords(candidates);
  const evidence = [page, extra].map((s) => uniqueWords(s.split(/\r?\n/)));
  const found: Fragment[] = [];
  for (const raw of candidates) {
    if (raw.length > 500 || !/^\W*\d/.test(raw) || !/[.,-]\d{2}/.test(raw)) continue;
    const tokens = words(raw);
    if (
      !tokens.length ||
      tokens.some(
        (t) =>
          already.has(t) ||
          missingName(t) ||
          /^(?:IVA|PRECIO|DESCUENTO|TOTAL|CODIGO|CANTIDAD|SUBSIDIO)$/.test(t),
      )
    )
      continue;
    const anchor = tokens.find((t) => t.length >= 5);
    if (!anchor || table.get(anchor) !== raw) continue;
    const matches = evidence.map((index) => index.get(anchor)).filter((line): line is string => !!line);
    if (!matches.length) continue;
    const common = tokens.filter((t) => matches.some((l) => words(l).includes(t)));
    const last = terminal(raw);
    const confirmed =
      last &&
      matches.some((l) => terminal(l) === last) &&
      !matches.some((l) => terminal(l) && terminal(l) !== last);
    const reliable = matches.find((l) => {
      const fields = l.trim().split(/\s+/);
      const end = terminal(l);
      return (
        !last &&
        end &&
        !matches.some((other) => terminal(other) && terminal(other) !== end) &&
        /^0[.,]00$/.test(fields.at(-2) ?? "") &&
        fields.at(-3)?.replace(",", ".") === end &&
        /^\s*[\w.:-]+[ |]+1[.,]0+\s/.test(l)
      );
    });
    found.push({
      description: common.join(" "),
      raw: [raw, ...matches].join("\n"),
      total: confirmed ? last : reliable ? (terminal(reliable) ?? "") : "",
    });
    if (found.length >= 12) break;
  }
  return found;
}
