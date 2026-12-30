import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import { brand, control, display, space } from "../brand";
import Tap from "./Tap";

export function ModuleHeader({ title, section, back, icon, actions, color = brand.forest, top = 0 }: {
  title: string;
  section: string;
  back?: { label: string; onPress: () => void };
  icon?: ComponentProps<typeof Ionicons>["name"];
  actions?: React.ReactNode;
  color?: string;
  top?: number;
}) {
  return (
    <View style={[styles.header, { paddingTop: top + 6, backgroundColor: color }]}>
      {back ? (
        <Tap accessibilityRole="button" accessibilityLabel={back.label} onPress={back.onPress} style={styles.control}>
          <Ionicons name="arrow-back" size={24} color={brand.surface} />
        </Tap>
      ) : (
        <View style={styles.control}>
          <Ionicons name={icon ?? "home-outline"} size={24} color={brand.goldSoft} />
        </View>
      )}
      <View accessible accessibilityRole="header" accessibilityLabel={title + ", " + section} style={styles.copy}>
        <Text style={styles.section}>{section}</Text>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
      </View>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: space.small, paddingBottom: 6 },
  control: { width: control.target, minHeight: control.target, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 2 },
  section: { color: brand.goldSoft, fontSize: 12, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase" },
  title: { color: brand.surface, fontSize: 19, fontFamily: display },
});
