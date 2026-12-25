"use client";

import { ArrowDown, ArrowLeftRight, ArrowUp, Banknote, Briefcase, Building2, Gift, Plus, Trash2, Undo2 } from "lucide-react";
import type { MobileMovementItem } from "@/lib/mobilePersonalView";
import { monthLabel } from "./format";
import type { GroupCashKind } from "./types";
import { useVoid } from "./voidable";

// Piezas de «Mis finanzas» del socio en el celular, como la app (mobile/src/member/finance):
// formato de montos, íconos por tipo de movimiento y la fila de un movimiento.

export const COLOR = { income: "#2E7D4F", expense: "#C2412D", payable: "#B7791F", receivable: "#7C5CBF", interest: "#0F766E" };
/** Como `money` de la app: «$1,896.45», «-$35.00». */
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (value: number | string | null | undefined) => currency.format(Number(value ?? 0) || 0);
export const signed = (value: number) => `${value >= 0 ? "+" : "−"}${money(Math.abs(value))}`;
/** «Diciembre 2026», como en la app. */
export const monthTitle = (month: string) => { const label = monthLabel(month).replace(" de ", " "); return label.charAt(0).toLocaleUpperCase("es-EC") + label.slice(1); };
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const link = "min-h-11 text-sm font-bold text-[#1E4D2B] hover:underline";

const KIND: Record<GroupCashKind, { icon: typeof ArrowDown; color: string }> = {
  payment: { icon: ArrowDown, color: COLOR.income },
  loan: { icon: Banknote, color: "#2F5FA8" },
  movement_in: { icon: Plus, color: "#0F766E" },
  movement_out: { icon: ArrowUp, color: COLOR.expense },
  movement_recovery: { icon: Undo2, color: COLOR.income },
  closeout_payout: { icon: Gift, color: "#8A6A1F" },
  closeout_reversal: { icon: Undo2, color: "#8A6A1F" },
  admin_fee_payout: { icon: Briefcase, color: "#0F8FA6" },
  admin_fee_reversal: { icon: Undo2, color: "#0F8FA6" },
  soma_fines: { icon: ArrowLeftRight, color: "#1E4D2B" },
};

export function Icon({ icon: Glyph, color }: { icon: typeof ArrowDown; color: string }) {
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1A`, color }}><Glyph className="h-[18px] w-[18px]" aria-hidden /></span>;
}

export function Amount({ value, color, balance }: { value: string; color: string; balance: number | null }) {
  return (
    <div className="max-w-[50%] shrink-0 text-right">
      <p className="font-bold tabular-nums" style={{ color }}>{value}</p>
      {balance !== null && <p className="text-sm tabular-nums text-[#4B5A50]">Saldo {money(balance)}</p>}
    </div>
  );
}

/** «Eliminar» junto a un movimiento anotado a mano, como en la app. Nada si no se puede. */
export function RemoveButton({ id, label }: { id: string; label: string }) {
  const remove = useVoid(id);
  if (!remove) return null;
  return (
    <button type="button" onClick={remove} aria-label={`Eliminar ${label}`} className="press -my-1 flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-xs font-bold text-[#C2412D]">
      <Trash2 className="h-[18px] w-[18px]" aria-hidden />
      Eliminar
    </button>
  );
}

/** Una línea como MovementLine de la app: lo propio, o lo de la caja de un grupo con su multa debajo. */
export function MovementLine({ item }: { item: MobileMovementItem }) {
  if (item.type === "personal") {
    const income = item.kind === "income";
    const color = item.transfer ? "#4B5A50" : income ? COLOR.income : COLOR.expense;
    const where = item.account === "cash" ? "efectivo" : "banco";
    const subtitle = item.transfer ? `${income ? "Entró al" : "Salió del"} ${where}` : `${item.category ?? (income ? "Ingreso" : "Gasto")}${item.account === "cash" ? " · Efectivo" : ""}`;
    return (
      <li className="flex items-start gap-3 py-2.5">
        <Icon icon={item.transfer ? ArrowLeftRight : income ? ArrowDown : ArrowUp} color={color} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{item.description}</p>
          <p className="text-sm text-[#4B5A50]">{subtitle}</p>
        </div>
        <Amount value={`${income ? "+" : "−"}${money(item.amount)}`} color={color} balance={item.balanceAfter} />
        <RemoveButton id={item.id} label={`${item.description}, ${money(item.amount)}`} />
      </li>
    );
  }
  const kind = KIND[item.kind] ?? KIND.payment;
  return (
    <li className="py-2.5">
      <div className="flex items-start gap-3">
        <Icon icon={kind.icon} color={kind.color} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{item.title}</p>
          <span className="mt-1 inline-block rounded-full bg-[#C9A24A]/15 px-2 py-0.5 text-xs font-bold text-[#7A5E1F]">{item.group}</span>
          {item.transfer ? <p className="text-sm text-[#4B5A50]">Traspaso de la caja al Fondo SOMA</p> : item.detail ? <p className="line-clamp-2 text-sm text-[#4B5A50]">{item.detail}</p> : null}
        </div>
        <Amount value={item.transfer ? money(Math.abs(item.amount)) : signed(item.amount)} color={item.transfer ? "#1E4D2B" : item.amount >= 0 ? COLOR.income : COLOR.expense} balance={item.balanceAfter} />
      </div>
      {item.fines.map((fine) => (
        <div key={fine.id} className="ml-[17px] mt-1.5 flex items-start gap-2 border-l-2 border-[#C9A24A]/60 py-1 pl-6">
          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E4D2B]" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#1E4D2B]">De este pago, {money(fine.amount)} de multa → Fondos de SOMA</p>
            {fine.detail && <p className="text-sm text-[#4B5A50]">{fine.detail}</p>}
          </div>
        </div>
      ))}
    </li>
  );
}
