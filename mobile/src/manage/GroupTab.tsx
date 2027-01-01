import { Activity, startTransition, useCallback, createContext, memo, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFocusEffect } from "expo-router";
import type { Session } from "../api";
import type { createPanelIdle } from "../components/panelIdle";
import { currentRevision } from "../offline/freshness";
import { TabReads } from "./tabReadContext";
import { AppState, Keyboard, StyleSheet, View } from "react-native";

const ignoreRetention = (_allowed: boolean) => {};
const Visit = createContext({
  preparing: false,
  idle: undefined as ReturnType<typeof createPanelIdle> | undefined,
  number: 0,
  isVisible: (): boolean => true,
  pauseOnScroll: () => {},
  keep: ignoreRetention,
});

// Los lectores reciben cada visita. Las vistas memorizadas solo necesitan la
// función estable de retención y los datos que realmente presentan.
export function useGroupVisit() {
  return useContext(Visit);
}

// El primer turno construye el encabezado. Si el usuario entra antes del
// siguiente turno, las filas se muestran inmediatamente.
export function useGroupRows(previousReady = true) {
  const { preparing, idle } = useGroupVisit();
  const [ready, show] = useState(false);
  useFocusEffect(useCallback(() => {
    if (!previousReady || !preparing || !idle || ready) return;
    return idle.schedule(300, () => startTransition(() => show(true)));
  }, [previousReady, preparing, idle, ready]));
  return !preparing || ready;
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

type Target = "pagos" | "prestamos" | "reportes";
type Preparation = {
  idle: ReturnType<typeof createPanelIdle>;
  slug: string;
  session: Session;
  root: Target;
};

export function GroupTab({ children, preview, prepare, target, cash = false, warm = false }: {
  children: ReactNode;
  preview?: ReactNode;
  prepare?: Preparation;
  target?: Target;
  cash?: boolean;
  warm?: boolean;
}) {
  const active = !!children;
  const visible = useRef(active);
  useLayoutEffect(() => {
    if (visible.current && !active && (cash || warm)) Keyboard.dismiss();
    visible.current = active;
  }, [active, cash, warm]);
  const [keep, setKeep] = useState(false);
  const [last, setLast] = useState({ active, visited: active, number: 0 });
  if (last.active !== active) {
    setLast({ active, visited: last.visited || active, number: last.number + (!active && keep ? 1 : 0) });
  }
  // Tras abrir una pestaña, solo la retención explícita puede conservarla.
  // Nunca convertir un formulario abierto en una vista previa oculta.
  const { ready, onWarm } = useContext(TabReads);
  const { idle, slug, session, root } = prepare ?? {};
  const [prepared, mark] = useState<number>();
  const eligible = !active && !last.visited && !!preview;
  // Preparar aquí para que cada turno solo renderice su propia pestaña.
  useFocusEffect(useCallback(() => {
    if (!eligible || !idle || !target || !slug || !session || !root || root === target) return;
    const revision = currentRevision();
    if (prepared === revision) return;
    const draw = () => {
      if (AppState.currentState !== "active" || revision !== currentRevision() || !ready(target, slug, session)) return;
      startTransition(() => mark(revision));
    };
    // Una lectura lenta puede terminar después del turno de dibujo. Esperar
    // su resultado sin sondeos, sin repetir la consulta ni interrumpir un gesto.
    let unsubscribe: (() => void) | undefined;
    let cancel = idle.schedule(target === "reportes" ? 1450 : target === "pagos" ? 950 : 600, () => {
      if (revision !== currentRevision()) return;
      if (ready(target, slug, session)) return draw();
      unsubscribe = onWarm((tab, group, owner) => {
        if (tab !== target || group !== slug || owner !== session) return;
        unsubscribe?.();
        cancel = idle.schedule(0, draw);
      });
    });
    return () => { unsubscribe?.(); cancel(); };
  }, [eligible, idle, target, slug, session, root, ready, onWarm, prepared]));
  const preparing = eligible && !!prepare && !!target && prepared === currentRevision()
    && ready(target, prepare.slug, prepare.session);
  const [generation, reset] = useState(0);
  if (active && prepared !== undefined) {
    if (prepared !== currentRevision()) reset(generation + 1);
    mark(undefined);
  }
  const pauseOnScroll = useCallback(() => {
    if (visible.current) idle?.pause();
  }, [idle]);
  const visit = useMemo(() => ({
    pauseOnScroll,
    preparing,
    idle,
    number: last.number,
    isVisible: () => visible.current,
    keep: preparing ? ignoreRetention : setKeep,
  }), [last.number, preparing, idle, pauseOnScroll]);

  if (!active && !keep && !preparing) return null;
  const content = (
    <Content key={generation}>
      {(active || preparing) && (
        <Visit.Provider value={visit}>
          {active ? children : preview}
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
