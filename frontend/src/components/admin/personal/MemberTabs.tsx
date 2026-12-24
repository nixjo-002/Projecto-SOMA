"use client";

import { useState } from "react";
import { Building2, ChevronDown, ChevronRight, HandCoins, TrendingUp } from "lucide-react";
import { Segmented, Sheet } from "@/components/user/panel/ui";
import type { Tab } from "./types";

// Las secciones de «Mis finanzas» del socio como en la app (mobile/src/member/finance/FinanceNav.tsx):
// tres pestañas fijas (Resumen, Movimientos, Planificar) y «Más» con lo que se usa menos.
// Planificar reúne planes y metas, con un interruptor arriba.

const PRIMARY: { id: Tab; label: string }[] = [
  { id: "summary", label: "Resumen" },
  { id: "movements", label: "Movimientos" },
  { id: "planning", label: "Planificar" },
];

export function MemberTabs({ tab, onTab, showSomaFund }: { tab: Tab; onTab: (tab: Tab) => void; showSomaFund: boolean }) {
  const [more, setMore] = useState(false);
  const active: Tab = tab === "goals" ? "planning" : tab;
  const secondary = [
    { id: "receivables" as const, label: "Me deben", hint: "Préstamos, abonos y cobros", icon: HandCoins },
    { id: "interest" as const, label: "Interés", hint: "Rendimiento de tu cuenta", icon: TrendingUp },
    ...(showSomaFund ? [{ id: "somaFund" as const, label: "Fondos de SOMA", hint: "Detalle por grupo y concepto", icon: Building2 }] : []),
  ];
  const inMore = secondary.some((s) => s.id === active);
  const tabClass = (on: boolean) =>
    `flex min-h-12 items-center justify-center gap-0.5 border-b-[3px] px-1 text-sm transition ${on ? "border-[#1E4D2B] font-extrabold text-[#1E4D2B]" : "border-transparent font-semibold text-[#4B5A50]"}`;
  return (
    <>
      <nav aria-label="Secciones de Mis finanzas" className="sticky top-14 z-30 -mx-4 -mt-6 grid grid-cols-[1fr_1.45fr_1fr_0.72fr] border-b border-[#E4E1D6] bg-white px-2 sm:mx-0 sm:mt-0 sm:rounded-2xl lg:static">
        {PRIMARY.map(({ id, label }) => (
          <button key={id} type="button" aria-current={active === id ? "page" : undefined} onClick={() => onTab(id)} className={tabClass(active === id)}>{label}</button>
        ))}
        <button type="button" aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)} className={tabClass(inMore)}>
          {inMore ? secondary.find((s) => s.id === active)?.label ?? "Más" : "Más"}
          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
        </button>
      </nav>
      {more && (
        <Sheet title="Más secciones" onClose={() => setMore(false)}>
          <ul className="space-y-1">
            {secondary.map(({ id, label, hint, icon: Icon }) => (
              <li key={id}>
                <button type="button" onClick={() => { setMore(false); onTab(id); }} className="press flex min-h-[58px] w-full items-center gap-3.5 rounded-2xl px-2 text-left">
                  <Icon className="h-6 w-6 shrink-0 text-[#1E4D2B]" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-[#13251A]">{label}</span>
                    <span className="block text-sm text-[#4B5A50]">{hint}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-[#4B5A50]" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  );
}

/** Dentro de Planificar: los planes (gastos e ingresos por venir) o las metas de ahorro. */
export function PlanSwitch({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  return (
    <Segmented
      label="Planes o metas"
      value={tab === "goals" ? "goals" : "planning"}
      onChange={(next) => onTab(next)}
      options={[{ value: "planning", label: "Planes" }, { value: "goals", label: "Metas" }]}
    />
  );
}
