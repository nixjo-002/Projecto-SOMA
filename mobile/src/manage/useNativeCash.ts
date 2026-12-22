import type { MovementSelection } from "./cashMovements";
import { useEffect, useRef, useState } from "react";
import { showsNativeCash } from "../management";

/**
 * Cuándo se ve la Caja nativa en vez de la web, y cuándo pedirla de nuevo: al volver del panel
 * web de pago (la web quita `pay` de la dirección al cerrarlo) la lista se refresca, porque ese
 * pago acaba de cambiar lo que se debe.
 */
export function useNativeCash(location: { group?: string; tab: string; pay: string | null; review?: string | null } | null, sessionId?: string) {
  const visible = showsNativeCash(location);
  const paying = !!(location?.pay || location?.review);
  const [refreshKey, setRefreshKey] = useState(0);
  const wasPaying = useRef(false);
  useEffect(() => {
    if (paying) wasPaying.current = true;
    else if (visible && wasPaying.current) {
      wasPaying.current = false;
      setRefreshKey((key) => key + 1);
    }
  }, [paying, visible]);
  const [origin, setOrigin] = useState<{ scope: string; selection: MovementSelection }>();
  const scope = JSON.stringify([sessionId, location?.group]);
  if (origin && (origin.scope !== scope || (!visible && !location?.pay))) setOrigin(undefined);
  return {
    visible, refreshKey,
    returnTo: origin?.scope === scope ? origin.selection : undefined,
    remember: (selection?: MovementSelection) => setOrigin(selection ? { scope, selection } : undefined),
  };
}
