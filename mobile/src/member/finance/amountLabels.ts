import { money } from "../format";
import type { Transaction } from "./types";

export function reservedAmount(value: number) {
  return (value > 0 ? "− " : "") + money(value);
}

export function reversalEffect(t: Pick<Transaction, "kind" | "account" | "amount" | "is_fund_income" | "soma_fund_group_id">) {
  if (t.is_fund_income || t.soma_fund_group_id) return `Se descontarán ${money(Number(t.amount))} de tu banco y volverán a Fondos de SOMA.`;
  const account = t.account === "cash" ? "efectivo" : "el banco";
  const change = t.kind === "income" ? "bajará" : "subirá";
  return `Tu saldo en ${account} ${change} ${money(Number(t.amount))}.`;
}

export function groupVisibility(canManage: boolean | undefined, linked: number, fund: number) {
  return {
    showSelector: linked > 0 || canManage === true,
    showBreakdown: linked > 0 || fund > 0,
  };
}
