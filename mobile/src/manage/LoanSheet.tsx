import { createContext, useContext, useLayoutEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Animated, Platform, StyleSheet, View } from "react-native";
import { Sheet, SheetPanel } from "../member/finance/kit";
import { useManagementBack } from "./useManagementBack";

type Detail = Pick<ComponentProps<typeof Sheet>, "title" | "subtitle" | "busy" | "onClose" | "children">;
const Present = createContext<((detail: Detail | null) => void) | null>(null);

// Un único detalle por espacio de administración. Android puede dibujarlo sobre
// las barras del grupo sin abrir una segunda ventana para cada consulta.
export function LoanSheetHost({ children }: { children: ReactNode }) {
  const [detail, present] = useState<Detail | null>(null);
  if (Platform.OS !== "android") return children;
  return (
    <Present.Provider value={present}>
      <View style={styles.content} collapsable={false} pointerEvents={detail ? "none" : "auto"}
        importantForAccessibility={detail ? "no-hide-descendants" : "auto"}>
        {children}
      </View>
      {detail && <LoanOverlay {...detail} />}
    </Present.Provider>
  );
}

function LoanOverlay(props: Detail) {
  const [progress] = useState(() => new Animated.Value(0));
  useManagementBack(() => { if (!props.busy) props.onClose(); });
  useLayoutEffect(() => {
    const animation = Animated.timing(progress, { toValue: 1, duration: 145, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [progress]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, {
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
    }]}>
      <SheetPanel {...props} visible fullHeight />
    </Animated.View>
  );
}

export function LoanSheet(props: Detail) {
  const present = useContext(Present);
  useLayoutEffect(() => {
    if (!present) return;
    present(props);
    return () => present(null);
  }, [present, props]);
  return present ? null : <Sheet {...props} visible fullHeight />;
}

const styles = StyleSheet.create({ content: { flex: 1 } });
