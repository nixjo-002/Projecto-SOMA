import { Activity, createContext, memo, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

const Visit = createContext({
  number: 0,
  isVisible: (): boolean => true,
  keep: (_allowed: boolean) => {},
});

// Los lectores reciben cada visita. Las vistas memorizadas solo necesitan la
// función estable de retención y los datos que realmente presentan.
export function useGroupVisit() {
  return useContext(Visit);
}

export function useGroupRetention(keep: (allowed: boolean) => void, allowed: boolean) {
  useLayoutEffect(() => keep(allowed), [keep, allowed]);
}

// Solo la lista principal puede sobrevivir al cambio de pestaña.
export function useGroupTab(allowed: boolean) {
  const visit = useGroupVisit();
  useGroupRetention(visit.keep, allowed);
  return visit;
}

// No pasar al árbol oculto los parámetros de otra ruta.
const Content = memo(function Content({ children }: { children: ReactNode }) {
  return <View style={styles.body}>{children}</View>;
}, (_, next) => !next.children);

export function GroupTab({ children, cash = false, warm = false }: { children: ReactNode; cash?: boolean; warm?: boolean }) {
  const active = !!children;
  const visible = useRef(active);
  useLayoutEffect(() => {
    if (visible.current && !active && (cash || warm)) Keyboard.dismiss();
    visible.current = active;
  }, [active, cash, warm]);
  const [keep, setKeep] = useState(false);
  const [last, setLast] = useState({ active, number: 0 });
  if (last.active !== active) {
    setLast({ active, number: last.number + (!active && keep ? 1 : 0) });
  }
  const visit = useMemo(() => ({
    number: last.number,
    isVisible: () => visible.current,
    keep: setKeep,
  }), [last.number]);

  if (!active && !keep) return null;
  const content = (
    <Content>
      {active && (
        <Visit.Provider value={visit}>
          {children}
        </Visit.Provider>
      )}
    </Content>
  );
  if (!cash && !warm) return <Activity mode={active ? "visible" : "hidden"}>{content}</Activity>;
  return (
    <View collapsable={false} style={active ? StyleSheet.absoluteFill : styles.hidden}
      pointerEvents={active ? "auto" : "none"} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  hidden: { ...StyleSheet.absoluteFill, opacity: 0 },
});
