// Copia de mobile/src/business/invoiceVat.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import type { Invoice } from "./invoice";
import { numberField } from "./model";

export type VatGroup = { rate: number; base: number; tax: number };
export type VatShare = { net: number; tax: number; rate: number };

function amount(value: string) {
  return numberField(value, "Importe", true, 0, 100000000);
}

// Look only at explicitly labeled invoice amounts. Never infer a rate from a
// product name or treat an unexplained difference as VAT.
export function readVat(sources: string[]): VatGroup[] | undefined {
  const bases = new Map<number, number>(),
    taxes = new Map<number, number>();
  let net: number | undefined;
  for (const text of sources) {
    for (const row of text.split(/[\n\r\f]/)) {
      const m = row.match(
        /\b(SUBTOTAL\s+SIN\s+IMPUESTOS|SUBTOTAL|IVA)\s*(?:(\d{1,2})(?:[.,]0{1,2})?\s*%)?\s*[:$ ]*(\d{1,7}[.,]\d{2})(?!\d)/i,
      );
      if (!m) continue;
      const value = Number(m[3].replace(/[.,]/, ""));
      if (/SIN/i.test(m[1])) {
        if (net !== undefined && net !== value) return;
        net = value;
        continue;
      }
      if (!m[2]) continue;
      const rate = Number(m[2]);
      const map = /^IVA$/i.test(m[1]) ? taxes : bases;
      if (map.has(rate) && map.get(rate) !== value) return;
      map.set(rate, value);
    }
  }
  if (!taxes.size) return;
  if (![...bases.values()].some(Boolean) && taxes.size === 1 && net && !bases.has([...taxes.keys()][0]))
    bases.set([...taxes.keys()][0], net);
  const result: VatGroup[] = [];
  for (const [rate, base] of bases) {
    const tax = taxes.get(rate) ?? 0;
    if (!base && !tax) continue;
    if (!base || Math.round((base * rate) / 100) !== tax) return;
    result.push({ rate, base, tax });
  }
  if ([...taxes].some(([rate, tax]) => tax && !bases.has(rate))) return;
  if (net !== undefined && result.reduce((n, g) => n + g.base, 0) !== net) return;
  if (!result.some((g) => g.tax)) return;
  return result.sort((a, b) => a.rate - b.rate);
}
export function canDistribute(d: Invoice) {
  if (!d.vat?.length || !d.lines.length || d.lines.some((l) => l.share)) return false;
  try {
    const net = d.lines.reduce((n, l) => n + amount(l.total), 0);
    return (
      net === d.vat.reduce((n, g) => n + g.base, 0) &&
      net + d.vat.reduce((n, g) => n + g.tax, 0) === amount(d.total)
    );
  } catch {
    return false;
  }
}
export function allocateVat(d: Invoice, rates: (number | undefined)[]): VatShare[] | undefined {
  if (!canDistribute(d) || !d.vat || rates.length !== d.lines.length) return;
  const amounts = d.lines.map((l) => amount(l.total));
  const shares: VatShare[] = amounts.map((net, i) => ({ net, tax: 0, rate: rates[i] ?? -1 }));
  if (shares.some((s) => !s.net || !d.vat?.some((g) => g.rate === s.rate))) return;
  for (const { base, tax, rate } of d.vat) {
    const group = shares.filter((s) => s.rate === rate);
    if (group.reduce((n, s) => n + s.net, 0) !== base) return;
    // Largest remainders with stable invoice order on ties. Use integer products
    // even at the maximum permitted invoice amount.
    let remaining = tax;
    const parts = group
      .map((s) => {
        const product = BigInt(s.net) * BigInt(tax);
        s.tax = Number(product / BigInt(base));
        remaining -= s.tax;
        return { s, remainder: Number(product % BigInt(base)) };
      })
      .sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < remaining; i++) parts[i].s.tax++;
  }
  return shares;
}
export function applyVat(d: Invoice, rates: (number | undefined)[]) {
  const shares = allocateVat(d, rates);
  if (!shares) return d;
  return {
    ...d,
    lines: d.lines.map((line, i) => ({
      ...line,
      approved: false,
      share: shares[i],
      total: ((shares[i].net + shares[i].tax) / 100).toFixed(2),
    })),
  };
}
export function undoVat(d: Invoice) {
  return {
    ...d,
    lines: d.lines.map((l) =>
      l.share ? { ...l, approved: false, total: (l.share.net / 100).toFixed(2), share: undefined } : l,
    ),
  };
}
