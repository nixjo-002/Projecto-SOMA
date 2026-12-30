import type { MovementSelection } from "./cashMovements";
import { useMemo, useState } from "react";
import { showsNativeCash } from "../management";

import { createCashNameOrder, type CashFilter } from "./cashMonths";

export function useNativeCash(location: { path?: string; group?: string; tab: string; pay: string | null; review?: string | null } | null, sessionId?: string) {
  const visible = showsNativeCash(location);
  const [origin, setOrigin] = useState<{ scope: string; selection: MovementSelection }>();
  const { scope, nameOrder } = useMemo(() => ({
    scope: JSON.stringify([sessionId, location?.group]),
    nameOrder: createCashNameOrder(),
  }), [sessionId, location?.group]);
  const [search, setSearch] = useState<{ scope: string; query: string; filter: CashFilter; period?: string }>();
  if (search && search.scope !== scope) setSearch(undefined);
  const current = search?.scope === scope ? search : undefined;
  if (origin && (origin.scope !== scope || (!visible && !location?.pay))) setOrigin(undefined);
  return {
    visible,
    search: {
      nameOrder,
      period: current?.period,
      setPeriod: (period: string) => setSearch({ scope, period, query: current?.query ?? "", filter: "all" }),
      query: current?.query ?? "",
      filter: current?.filter ?? "all" as CashFilter,
      setQuery: (query: string) => setSearch({ period: current?.period, scope, query, filter: current?.filter ?? "all" }),
      setFilter: (filter: CashFilter) => setSearch({ period: current?.period, scope, query: current?.query ?? "", filter }),
    },
    returnTo: origin?.scope === scope ? origin.selection : undefined,
    remember: (selection?: MovementSelection) => setOrigin(selection ? { scope, selection } : undefined),
  };
}
