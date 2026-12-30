import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, AppState, Platform, StyleSheet, Vibration, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from "react-native";
import { brand } from "../brand";
import { barOrder, dragSlot, moved, ordered, type Bar } from "../tabOrder";
import { useTabPreferences } from "./TabPreferences";

type Item = { id: string; label: string };
type Gesture = {
  from: number; to: number; x: number; y: number; width: number;
  held: boolean; timer: ReturnType<typeof setTimeout>;
};

export function SortableBar<T extends Item>({ bar, items, active, select, style, tabStyle, children }: {
  bar: Bar;
  items: readonly T[];
  active: string;
  select: (item: T) => void;
  style: StyleProp<ViewStyle>;
  tabStyle: StyleProp<ViewStyle>;
  children: (item: T, selected: boolean) => ReactNode;
}) {
  const { orders, save } = useTabPreferences();
  const ids = ordered(items.map(item => item.id), barOrder(bar, orders));
  const [width, measure] = useState(0);
  const [press, mark] = useState<number>();
  const [drag, preview] = useState<{ from: number; to: number }>();
  const [offset] = useState(() => new Animated.Value(0));
  const touch = useRef<Gesture | null>(null);

  const reset = useCallback(() => {
    if (touch.current) clearTimeout(touch.current.timer);
    touch.current = null;
    mark(undefined);
    preview(undefined);
    offset.setValue(0);
  }, [offset]);

  const signature = JSON.stringify([bar, ids, width]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => { if (state !== "active") reset(); });
    const blur = Platform.OS === "android" ? AppState.addEventListener("blur", reset) : undefined;
    return () => {
      sub.remove();
      blur?.remove();
      reset();
    };
  }, [reset, signature]);

  function finish(commit = false) {
    const g = touch.current;
    if (!g) return;
    reset();
    if (!commit) return;
    if (!g.held) select(items.find(item => item.id === ids[g.from])!);
    else if (g.from !== g.to) save(bar, moved(ids, g.from, g.to));
  }

  function begin(from: number, e: GestureResponderEvent) {
    finish();
    const { pageX: x, pageY: y } = e.nativeEvent;
    mark(from);
    const g: Gesture = {
      from, to: from, x, y, width, held: false,
      timer: setTimeout(() => {
        if (touch.current !== g || !width || ids.length < 2) return;
        g.held = true;
        // Algunos lanzadores interrumpen el gesto sin entregar el evento final.
        g.timer = setTimeout(reset, 4000);
        preview({ from, to: from });
        if (Platform.OS === "android") Vibration.vibrate(18);
      }, 350),
    };
    touch.current = g;
  }

  function move(e: GestureResponderEvent) {
    const g = touch.current;
    if (!g) return;
    const dx = e.nativeEvent.pageX - g.x;
    const dy = e.nativeEvent.pageY - g.y;
    if (g.width !== width || e.nativeEvent.touches.length > 1 || Math.abs(dy) > 95) return finish();
    if (!g.held) {
      if (Math.abs(dx) > 12 || Math.abs(dy) > 12) finish();
      return;
    }
    const cell = width / ids.length;
    offset.setValue(Math.max(-g.from * cell, Math.min(dx, (ids.length - 1 - g.from) * cell)));
    const to = dragSlot(g.from, dx, width, ids.length);
    if (g.to !== to) {
      clearTimeout(g.timer);
      g.timer = setTimeout(reset, 4000);
      g.to = to;
      preview({ from: g.from, to });
    }
  }

  return (
    <View style={style} accessibilityRole="tablist" onLayout={event => measure(event.nativeEvent.layout.width)}>
      {ids.map((id, index) => {
        const item = items.find(entry => entry.id === id)!;
        const held = drag?.from === index;
        const shift = drag && index !== drag.from
          ? moved(ids, drag.from, drag.to).indexOf(id) - index : 0;
        return (
          <Animated.View key={id} accessible accessibilityRole="tab" accessibilityLabel={item.label}
            accessibilityState={{ selected: active === id }}
            accessibilityHint="Mantén pulsado y arrastra. La primera pestaña se abre al entrar."
            accessibilityActions={[
              { name: "activate" },
              ...(index ? [{ name: "left", label: "Mover a la izquierda" }] : []),
              ...(index < ids.length - 1 ? [{ name: "right", label: "Mover a la derecha" }] : []),
            ]}
            onAccessibilityAction={({ nativeEvent: { actionName } }) => {
              if (actionName === "activate") return select(item);
              const to = index + (actionName === "left" ? -1 : 1);
              if (to >= 0 && to < ids.length) {
                save(bar, moved(ids, index, to));
                AccessibilityInfo.announceForAccessibility(item.label + ", posición " + (to + 1));
              }
            }}
            onStartShouldSetResponder={() => true}
            onResponderGrant={event => begin(index, event)}
            onResponderMove={move}
            onResponderRelease={() => finish(true)}
            onResponderTerminationRequest={() => !touch.current?.held}
            onTouchCancel={reset}
            onResponderTerminate={reset}
            style={[tabStyle, { opacity: press === index && !held ? 0.62 : 1,
              transform: [{ translateX: held ? offset : shift * width / ids.length }, { translateY: held ? -7 : 0 }] },
              held && styles.held]}>
            <View pointerEvents="none" style={styles.content}>{children(item, active === id)}</View>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: 2, width: "100%" },
  held: { zIndex: 5, elevation: 5, backgroundColor: brand.surface, borderRadius: 15, shadowColor: brand.forest },
});
