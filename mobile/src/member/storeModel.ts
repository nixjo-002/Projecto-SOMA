import type { Renewal } from "./renewals";

export const features = [
  { label: "Ingresos y gastos personales", plans: ["personal"] },
  { label: "Recetas y costos", plans: ["business", "web"] },
  { label: "Pedidos e inventario", plans: ["business", "web"] },
  { label: "Compras y proveedores", plans: ["business", "web"] },
  { label: "Página y catálogo público", plans: ["web"] },
];

export const planName = (code: string) =>
  code === "personal" ? "Finanzas" : code === "business" ? "Negocio" : "Con web";

export function storePlans(offers: Renewal[]) {
  return ["personal", "business", "web"].flatMap((code) =>
    offers.filter((p) => p.plan === code && !p.pending && p.previous === "0"),
  );
}

export function orderExample(quantity: number) {
  const sale = quantity * 250;
  const cost = quantity * 145 + 100;
  return { sale, cost, profit: sale - cost };
}

export function budgetExample(grocery: number) {
  const income = 65000;
  const spent = 32000 + grocery;
  return { income, spent, balance: income - spent };
}

export function firstSteps(p: Renewal) {
  if (!p.enrolled || p.pending || p.paused || p.days <= 0) return null;
  if (p.plan === "personal")
    return {
      route: "/socio/finanzas",
      label: "Abrir mis finanzas",
      hint: "Revisa tu saldo y registra el primer ingreso o gasto del mes.",
    } as const;
  return {
    route: "/socio/negocio",
    label: "Abrir mi negocio",
    hint:
      p.plan === "web"
        ? "Añade un producto con foto y elige una plantilla para tu catálogo."
        : "Registra un producto y sus costos para calcular tu primer precio.",
  } as const;
}
