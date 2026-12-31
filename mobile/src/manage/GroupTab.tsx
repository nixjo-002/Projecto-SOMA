import { Activity, createContext, memo, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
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

// El bloqueo es inmediato. Las verificaciones rápidas no necesitan un destello
// sobre toda la pantalla ni montar un indicador que desaparezca en el mismo cuadro.
function Checking() {
  const [visible, show] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => show(true), 180);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityLabel="Actualizando datos">
      {visible && <ActivityIndicator style={styles.indicator} color={brand.forest} />}
    </View>
  );
}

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
            {checking && <Checking />}
          </Visit.Provider>
        )}
      </Content>
    </Activity>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  indicator: { alignSelf: "center", marginTop: 8, padding: 8, borderRadius: 20, backgroundColor: "white" },
});
