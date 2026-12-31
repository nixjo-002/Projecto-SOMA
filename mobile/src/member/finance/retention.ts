import type { MyFinance } from "./types";

// Solo conservar paneles pequeños entre visitas. El límite afecta a las vistas
// ocultas, nunca al número de filas que se pueden consultar.
export function financeRetention(data: MyFinance) {
  const plans = (data.plans?.length ?? 0) + data.obligations.length + (data.goals?.goals.length ?? 0);
  return {
    summary: plans + data.linked_groups.length + (data.overview_view?.attention.length ?? 0) <= 30,
    plans: plans <= 20,
  };
}
