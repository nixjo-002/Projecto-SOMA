import { useEffect, useState, type ComponentProps } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SortableBar } from "./SortableBar";
import { brand } from "../brand";

type Icon = ComponentProps<typeof Ionicons>["name"];
export function ModuleBar<T extends string>({
  bar, items,
  active,
  select,
  bottom = 0,
  colors,
}: {
  bar: "main" | "member" | "business" | "admin" | "manage";
  items: readonly (readonly [T, string, Icon, Icon])[];
  active: string;
  select: (id: T) => void;
  bottom?: number;
  colors?: { color: string; wash: string };
}) {
  const [typing, setTyping] = useState(Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (typing) return null;
  return (
    <SortableBar bar={bar} items={items.map(([id, label, icon, filled]) => ({ id, label, icon, filled }))}
      active={active} select={item => select(item.id)} style={[styles.bar, { paddingBottom: bottom + 7 }]} tabStyle={styles.tab}>
      {({ label, icon, filled }, on) => (
        <>
          <View style={[styles.icon, on && { backgroundColor: colors?.wash ?? brand.goldWash }]}>
            <Ionicons name={on ? filled : icon} size={22} color={on ? (colors?.color ?? brand.forest) : brand.muted} />
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, on && { fontWeight: "800", color: colors?.color ?? brand.forest }]}>{label}</Text>
        </>
      )}
    </SortableBar>
  );
}
const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: "white",
    borderTopColor: brand.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  tab: { flex: 1, minWidth: 0, minHeight: 54, alignItems: "center", gap: 3 },
  icon: { width: 48, height: 30, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "700", textAlign: "center", color: brand.muted },
});
