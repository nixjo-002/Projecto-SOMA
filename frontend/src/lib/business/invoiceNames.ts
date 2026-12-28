// Copia de mobile/src/business/invoiceNames.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
import type { Offer } from "./model";
import type { Alias, Line } from "./invoice";

// Keep brand, cereal, flavour, concentration and variant tokens. Do not match
// by substring (e.g. tortillas de harina are not flour).
const abbreviations: Record<string, string> = {
  HAR: "HARINA",
  HRNA: "HARINA",
  TRIG: "TRIGO",
  TRG: "TRIGO",
  INTEGR: "INTEGRAL",
  REPOST: "REPOSTERA",
  GALLET: "GALLETERA",
  MANTCA: "MANTECA",
  VEG: "VEGETAL",
  PREMEZ: "PREMEZCLA",
  LEVADUR: "LEVADURA",
  INTEG: "INTEGRAL",
  INTGR: "INTEGRAL",
  AZU: "AZUCAR",
  AZUC: "AZUCAR",
  AZCAR: "AZUCAR",
  BLCA: "BLANCA",
  BLCO: "BLANCO",
  MOREN: "MORENA",
  LECH: "LECHE",
  ENT: "ENTERA",
  DESCR: "DESCREMADA",
  DESLACT: "DESLACTOSADA",
  CHOC: "CHOCOLATE",
  CHOCOL: "CHOCOLATE",
  AMG: "AMARGO",
  MANTEQ: "MANTEQUILLA",
  MARG: "MARGARINA",
  LEVAD: "LEVADURA",
  INSTANT: "INSTANTANEA",
  POLV: "POLVO",
  HORN: "HORNEAR",
  ESENC: "ESENCIA",
  VAIN: "VAINILLA",
  VAINILL: "VAINILLA",
  ACEIT: "ACEITE",
  GIRAS: "GIRASOL",
};
function terms(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\d+(?:[.,]\d+)?\s*(?:KGS?|KILOS?|GRS?|GRAMOS?|G|ML|LTS?|LITROS?|L|UND|UNIDADES|U)\b/g, " ")
    .replace(
      /^(SACO|BLOQUE|CAJA)\s+(?:DE\s+)?(?=(?:HAR(?:INA)?|MARG(?:ARINA)?|MANTCA|MANTECA|LEVAD(?:URA)?)\b)/,
      "",
    )
    .replace(/^HAR(?=TRIG)/, "HAR ")
    .replace(/\b([SC])\s*\/\s*(?=[A-Z])/g, (_, prefix: string) => (prefix === "S" ? "SIN " : "CON "))
    .replace(/(\d)\s*%/g, "$1 PORCIENTO ")
    .replace(/(\d)[.,](\d)/g, "$1DECIMAL$2")
    .split(/[^A-Z0-9]+/)
    .filter((t) => t && t !== "DE")
    .map((t) => abbreviations[t] ?? t)
    .join(" ");
}
export function suggest(line: Line, ruc: string, aliases: Alias[], offers: Offer[]) {
  const name = terms(line.description);
  const size = Number(line.size);
  const scoped = aliases.filter(
    (a) => a.ruc === ruc && a.code === line.code.trim() && a.size === size && a.unit === line.unit,
  );
  const exact = scoped.filter((a) => a.description === line.description.trim().toUpperCase());
  // An approved abbreviation can survive a punctuation or spelling change.
  const equivalent = exact.length ? exact : scoped.filter((a) => name && terms(a.description) === name);
  const ids = new Set(equivalent.map((a) => a.offer));
  if (ids.size > 1) return null;
  const known = offers.find((o) => ids.has(o.id) && o.unit === line.unit);
  if (known) return { offer: known, known: true };
  if (!name || /\d\s*[xX×]\s*\d/.test(line.description)) return null;
  const candidates = offers.filter((o) => (!line.unit || o.unit === line.unit) && terms(o.name) === name);
  const sameSize = candidates.filter((o) => o.size === size);
  const pick = sameSize.length ? sameSize : candidates;
  return pick.length === 1 ? { offer: pick[0], known: false } : null;
}
