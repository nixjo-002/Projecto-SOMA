import type { MovementSelection } from "./cashMovements";
import { useMemo, useState } from "react";
import { showsNativeCash } from "../management";

import { createCashNameOrder, type CashFilter } from "./cashMonths";

export function useNativeCash(location: { path?: string; group?: string; tab: string; pay: string | null; review?: string | null } | null, sessionId?: string) {
  const visible = showsNativeCash(location);
  const [origin, setOrigin] = useState<{ scope: string; selection: MovementSelection }>();
  const { scope, nameOrder, draft } = useMemo(() => ({
    scope: JSON.stringify([sessionId, location?.group]),
    nameOrder: createCashNameOrder(),
    draft: createQueryDraft(),
  }), [sessionId, location?.group]);
  const [search, setSearch] = useState<{ scope: string; filter: CashFilter; period?: string }>();
  if (search && search.scope !== scope) setSearch(undefined);
  const current = search?.scope === scope ? search : undefined;
  if (origin && (origin.scope !== scope || (!visible && !location?.pay))) setOrigin(undefined);
  return {
    visible,
    search: {
      nameOrder,
      draft,
      period: current?.period,
      setPeriod: (period: string) => setSearch({ scope, period, filter: "all" }),
      filter: current?.filter ?? "all" as CashFilter,
      setFilter: (filter: CashFilter) => setSearch({ period: current?.period, scope, filter }),
    },
    returnTo: origin?.scope === scope ? origin.selection : undefined,
    remember: (selection?: MovementSelection) => setOrigin(selection ? { scope, selection } : undefined),
  };
}

// Cada sesión y grupo crea su propio borrador. Solo se consulta al montar Caja.
function createQueryDraft() {
  let query = "";
  return {
    read: () => query,
    write: (value: string) => { query = value; },
  };
}
