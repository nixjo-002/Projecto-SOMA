import { useEffect, useState, type ComponentProps } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "./Tap";
import { brand } from "../brand";

type Icon = ComponentProps<typeof Ionicons>["name"];
export function ModuleBar<T extends string>({
  items,
  active,
  select,
  bottom = 0,
  colors,
}: {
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
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: bottom + 7 }]}>
      {items.map(([id, title, icon, filled]) => {
        const on = id === active;
        return (
          <Tap
            key={id}
            accessibilityRole="tab"
            android_ripple={{ color: "#204B2820" }}
            accessibilityLabel={title}
            accessibilityState={{ selected: on }}
            onPress={() => select(id)}
            style={styles.tab}
          >
            <View style={[styles.icon, on && { backgroundColor: colors?.wash ?? brand.goldWash }]}>
              <Ionicons
                name={on ? filled : icon}
                size={22}
                color={on ? (colors?.color ?? brand.forest) : brand.muted}
              />
            </View>
            <Text style={[styles.label, on && { color: colors?.color ?? brand.forest }]}>{title}</Text>
          </Tap>
        );
      })}
    </View>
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
  tab: { flex: 1, minHeight: 54, alignItems: "center", gap: 3 },
  icon: { width: 48, height: 30, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "700", textAlign: "center", color: brand.muted },
});
