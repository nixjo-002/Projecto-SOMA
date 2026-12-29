// Only suggestions for a manual upload. Never use this to approve a payment.
const other = /\b(?:saldo|disponible|comision|costo|tarifa|iva|impuesto|debitado|debitar|debito|cargo|referencia|cuenta|fecha|documento|comprobante|operacion|transaccion|telefono|identificacion|descuento|subtotal|interes)\b/;
const principal = /\b(?:efectivo|monto|valor|importe|transferido|enviado|recibido|depositado|acreditado|transferencia|deposito)\b/;
const money = /(?:^|[\s:$=])((?:\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d+[.,]\d{2}))(?=$|\s|USD\b)/gi;

export function parseManualAmount(input: string): number | undefined {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) return undefined;
  const amount = Number(value.replace(',', '.'));
  return amount > 0 && amount < 1e12 ? amount : undefined;
}

export function suggestReceiptAmount(text: string): number | undefined {
  const candidates = new Set<number>();
  let previous = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!line) continue;
    const label = previous;
    previous = /\d/.test(line) ? '' : line;
    if (other.test(line) || /\d\s+\d{3}[.,]\d{2}\b/.test(line) || /[-−]\s*\$?\s*\d/.test(line)) continue;
    const explicit = principal.test(line);
    if (!explicit && other.test(label)) continue;
    if (!explicit && !principal.test(label) && !/\$|\busd\b/.test(line)) continue;
    for (const match of line.matchAll(money)) {
      const token = match[1];
      const amount = parseManualAmount(token.slice(0, -3).replace(/[.,]/g, '') + token.slice(-3));
      if (amount) candidates.add(amount);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : undefined;
}
