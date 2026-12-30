import { Activity, createContext, memo, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { brand } from "../brand";

const Visit = createContext({
  number: 0,
  keep: (_allowed: boolean) => {},
  finish: () => {},
});

// Solo la lista principal puede sobrevivir al cambio de pestaña.
export function useGroupTab(allowed: boolean) {
  const visit = useContext(Visit);
  useLayoutEffect(() => visit.keep(allowed), [visit, allowed]);
  return visit;
}

// No pasar al árbol oculto los parámetros de otra ruta.
const Content = memo(function Content({ children }: { children: ReactNode }) {
  return <View style={styles.body}>{children}</View>;
}, (_, next) => !next.children);

export function GroupTab({ children, cash = false }: { children: ReactNode; cash?: boolean }) {
  const active = !!children;
  const [keep, setKeep] = useState(false);
  const [last, setLast] = useState({ active, number: 0 });
  const [confirmed, confirm] = useState(0);
  if (last.active !== active) {
    setLast({ active, number: last.number + (!active && keep ? 1 : 0) });
  }
  const visit = useMemo(() => ({
    number: last.number,
    keep: setKeep,
    finish: () => confirm(last.number),
  }), [last.number]);

  if (!active && !keep) return null;
  // Caja ya identifica su copia y bloquea los cobros hasta verificarla.
  const checking = !cash && confirmed !== visit.number;
  return (
    <Activity mode={active ? "visible" : "hidden"}>
      <Content>
        {active && (
          <Visit.Provider value={visit}>
            <View style={styles.body} pointerEvents={checking ? "none" : "auto"}
              accessibilityElementsHidden={checking} importantForAccessibility={checking ? "no-hide-descendants" : "auto"}>
              {children}
            </View>
            {checking && (
              <View style={styles.cover} accessible accessibilityLabel="Actualizando datos">
                <ActivityIndicator color={brand.forest} />
              </View>
            )}
          </Visit.Provider>
        )}
      </Content>
    </Activity>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: "#ffffff66", alignItems: "center", justifyContent: "center" },
});
