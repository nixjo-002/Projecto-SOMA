import { money, monthLong } from "../member/format";
export type Values = Record<string, string | number | boolean | null>;
export type Summary = { year: number; capital: boolean; limit: number; modules: Record<string, Values> };
export type Detail = {
  version: string;
  locked: boolean;
  values: Values;
  info: {
    preview?: string;
    previews?: Record<string, string>;
    linkCode?: string;
    collected?: number;
    count?: number;
    adminPhoneConfigured?: boolean;
    linked?: boolean;
    receipts?: number;
  };
};
export type History = {
  id: string;
  label: string;
  actor: string;
  at: string;
  changes: { label: string; before: string; after: string }[];
};
export const titles: Record<string, string> = {
  fees: "Ahorro mensual",
  adminFee: "Cuota de gestión",
  agasajo: "Agasajo anual",
  loans: "Préstamos",
  extraActivity: "Actividades",
  capital: "Bolsas de capital",
  annual: "Reparto anual",
  limit: "Meses con atraso",
  fines: "Destino de las multas",
  chat: "Grupo de WhatsApp",
  receipts: "Comprobantes",
  messages: "Mensajes al grupo",
  suggestions: "Sugerencias de préstamo",
  birthday: "Cumpleaños",
  history: "Historial de cambios",
  payouts: "Pago al administrador",
  family: "Familias y avales",
  welcome: "Bienvenida y documento",
  notifications: "Recordatorios de pago",
};
export const fines: Record<string, string> = {
  none: "Sin multa",
  fixed: "Monto fijo",
  percentage_fixed: "Porcentaje fijo",
  daily_simple: "Por día",
  step_cumulative: "Inicial y diaria",
};
export const fields: Record<string, string> = {
  amount: "Monto por socio ($)",
  paymentDayOfMonth: "Día de vencimiento (1 a 31)",
  interestRate: "Interés mensual (%)",
  maxAmount: "Máximo por préstamo ($) · 0 sin límite",
  fineAmount: "Multa ($)",
  finePercentage: "Multa (%)",
  fineDailyPercentage: "Por día (%)",
  fineInitialPercentage: "Primer día (%)",
  fineDailyPercentageStep: "Por cada día adicional (%)",
  thresholdPercent: "Cumplimiento sobre el interés atribuido (%)",
  bonusPercent: "Bonificación sobre el promedio del fondo (%)",
  suspensionRetentionPercent: "Retención del interés de suspendidos (%)",
  rewardPercent: "Interés destinado a premios (0 a 50 %)",
  limit: "Meses con atraso · 0 desactiva el control",
  destinationName: "Nombre del titular",
  destinationAccount: "Número de cuenta",
  dailyCap: "Máximo de comprobantes al día (1 a 500)",
  enabled: "Activado",
  skipDecember: "Omitir diciembre",
  fineType: "Multa",
  months: "Mes de vencimiento",
  test: "Modo de prueba",
  linked: "Vinculado",
};
const penalty: Record<string, string[]> = {
  fixed: ["fineAmount"],
  percentage_fixed: ["finePercentage"],
  daily_simple: ["fineDailyPercentage"],
  step_cumulative: ["fineInitialPercentage", "fineDailyPercentageStep"],
};
export const modules = ["fees", "adminFee", "agasajo", "loans", "extraActivity"];
export function inputs(k: string, d: Values) {
  if (k === "annual") return Object.keys(d);
  if (k === "limit") return ["limit"];
  if (k === "receipts") return ["destinationName", "destinationAccount", "dailyCap", "maxAmount"];
  if (!modules.includes(k) || !d.enabled) return [];
  return [
    ...(k === "loans" ? ["interestRate", "maxAmount"] : k === "extraActivity" ? [] : ["amount"]),
    ...(k === "extraActivity" ? [] : ["paymentDayOfMonth"]),
    ...(k === "adminFee" ? [] : (penalty[String(d.fineType)] ?? [])),
  ];
}
export function valid(k: string, d: Values) {
  return inputs(k, d).every((f) => {
    const v = String(d[f] ?? "");
    if (f === "destinationName") return v.length <= 160;
    if (f === "destinationAccount") return !v || /^\d{4,30}$/.test(v);
    if (k === "receipts" && f === "maxAmount" && !v) return true;
    if (!/^\d+(\.\d{1,2})?$/.test(v)) return false;
    const n = Number(v);
    if (f === "paymentDayOfMonth" || f === "dailyCap" || f === "limit")
      return (
        Number.isInteger(n) &&
        n >= (f === "limit" ? 0 : 1) &&
        n <= (f === "limit" ? 12 : f === "dailyCap" ? 500 : 31)
      );
    if (k === "annual") return n <= (f === "rewardPercent" ? 50 : 100);
    if (k === "receipts") return n >= 1 && n <= 100000;
    return f !== "amount" || n > 0;
  });
}
export function hint(k: string, d: Values) {
  if (!d.enabled) return "Desactivado";
  const day = "día " + (d.paymentDayOfMonth || 15);
  if (k === "loans")
    return (
      (d.interestRate || 0) +
      " % mensual · " +
      (Number(d.maxAmount) ? "hasta " + money(Number(d.maxAmount)) : "sin límite")
    );
  if (k === "extraActivity") return fines[String(d.fineType)] || "Sin multa";
  return (
    money(Number(d.amount)) +
    " · " +
    (k === "agasajo" ? monthLong(Number(d.months || 1) - 1) : day) +
    (k === "fees" && (d.skipDecember === true || d.skipDecember === "true") ? " · sin diciembre" : "")
  );
}
export function changes(k: string, values: Values, d: Values) {
  const keys = [...inputs(k, d), ...["enabled", "test", "linked"].filter((f) => f in d)];
  if (modules.includes(k) && d.enabled) {
    if (k === "fees") keys.push("skipDecember");
    if (k === "agasajo") keys.push("months");
    if (k !== "adminFee") keys.push("fineType");
  }
  const display = (f: string, v: Values[string]) =>
    v == null || v === ""
      ? "Sin definir"
      : typeof v === "boolean"
        ? v
          ? "Sí"
          : "No"
        : f === "fineType"
          ? fines[String(v)]
          : f === "months"
            ? monthLong(Number(v) - 1)
            : String(v);
  return keys
    .filter((f) => String(values[f] ?? "") !== String(d[f] ?? ""))
    .map((f) => ({
      label: k === "receipts" && f === "maxAmount" ? "Tope por pago" : fields[f],
      value: display(f, values[f]) + " → " + display(f, d[f]),
    }));
}
