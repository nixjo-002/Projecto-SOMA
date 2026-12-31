import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

// No guardar filas, selecciones de pago ni formularios. El propietario de la
// pantalla descarta este objeto al salir del módulo o cambiar de sesión.
export function createListMemory(scope: string) {
  return { scope, fields: new Map<string, string>(), offsets: new Map<string, number>() };
}

export const ListMemory = createContext<ReturnType<typeof createListMemory> | null>(null);

export function useListField<T extends string>(key: string, fallback: T) {
  const memory = useContext(ListMemory);
  const [value, setValue] = useState(() => (memory?.fields.get(key) as T | undefined) ?? fallback);
  const update = useCallback((next: T) => {
    memory?.fields.set(key, next);
    setValue(next);
  }, [memory, key]);
  return [value, update] as const;
}

export function useListPosition(key: string, local?: ReturnType<typeof createListMemory>) {
  const parent = useContext(ListMemory);
  const memory = local ?? parent;
  return useMemo(() => ({
    contentOffset: { x: 0, y: memory?.offsets.get(key) ?? 0 },
    scrollEventThrottle: 80,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      memory?.offsets.set(key, Math.max(0, event.nativeEvent.contentOffset.y));
    },
  }), [key, memory]);
}
