import type { Session } from "../api";
import { loadWithCopy } from "../offline/store";
import type { MyFinance } from "./finance/types";

// Cada mes de finanzas personales tiene su propia copia local.
export const personalRequest = (month: string) => ({ path: `personal?month=${month}`, key: `personal-v2-${month}` });

// Una navegación rápida reutiliza el mes. El gesto de actualizar siempre consulta al servidor.
export async function loadPersonalMonth(
  session: Session,
  month: string,
  manual: boolean,
  active: () => boolean,
  display: (data: MyFinance, savedAt: number | null) => void,
) {
  const { path, key } = personalRequest(month);
  const result = await loadWithCopy<MyFinance>(path, session, key, (copy) => {
    if (active()) display(copy.data, null);
  }, !manual);
  if (active()) display(result.data, result.savedAt);
  return result;
}
