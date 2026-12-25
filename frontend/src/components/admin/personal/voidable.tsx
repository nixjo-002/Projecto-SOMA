"use client";

import { createContext, useContext } from "react";
import type { Transaction } from "./types";

// Lo anotado a mano se puede eliminar (POST transactions/:id/void), como en la app
// (mobile/src/member/finance/Movement.tsx `ManualEntry`). El servidor marca cuáles con `can_void`;
// las filas solo buscan su id aquí, sin que cada panel tenga que pasar la acción.
export const Voidable = createContext<{ manual: Map<string, Transaction>; onVoid: (transaction: Transaction) => void } | null>(null);

/** Si el movimiento con ese id se anotó a mano, la acción para eliminarlo; si no, null. */
export function useVoid(id: string): (() => void) | null {
  const context = useContext(Voidable);
  const transaction = context?.manual.get(id);
  return context && transaction ? () => context.onVoid(transaction) : null;
}
