import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Platform, ToastAndroid } from "react-native";
import { useSession } from "../sessionContext";
import { readPreference, writeText } from "../offline/files";
import { parseOrders, rememberOrder, type Bar, type Orders } from "../tabOrder";

const filename = "nav-order";
const Preferences = createContext<{ orders: Orders; save: (bar: Bar, ids: string[]) => void }>({
  orders: {}, save: () => {},
});

export function readTabOrders(user: string) {
  return parseOrders(readPreference(user, filename));
}

export function TabPreferences({ children }: { children: ReactNode }) {
  const user = useSession().session?.user.id;
  const initial = useMemo(() => user ? readTabOrders(user) : {}, [user]);
  const [current, set] = useState({ user, orders: initial });
  if (current.user !== user) set({ user, orders: initial });
  const orders = current.user === user ? current.orders : initial;
  const save = useCallback((bar: Bar, ids: string[]) => {
    if (!user) return;
    const next = { ...orders, [bar]: rememberOrder(orders[bar] ?? [], ids) };
    set({ user, orders: next });
    void writeText(user, filename, JSON.stringify(next)).catch(() => {
      if (Platform.OS === "android") ToastAndroid.show("No se pudo guardar el orden en el teléfono.", ToastAndroid.SHORT);
    });
  }, [user, orders]);
  return <Preferences.Provider value={{ orders, save }}>{children}</Preferences.Provider>;
}

export const useTabPreferences = () => useContext(Preferences);
