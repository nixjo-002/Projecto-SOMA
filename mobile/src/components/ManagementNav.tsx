import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import { brand, control, display, space } from "../brand";
import Tap from "./Tap";

export function ManagementHeader({ title, section, back, members, menu, top = 0 }: {
  title: string;
  section: string;
  back?: { label: string; onPress: () => void };
  members?: () => void;
  menu?: () => void;
  top?: number;
}) {
  return (
    <View style={[styles.header, { paddingTop: top + 6 }]}>
      {back ? (
        <Tap accessibilityRole="button" accessibilityLabel={back.label} onPress={back.onPress} style={styles.control}>
          <Ionicons name="arrow-back" size={24} color={brand.surface} />
        </Tap>
      ) : (
        <View style={styles.control}>
          <Ionicons name="shield-checkmark-outline" size={24} color={brand.goldSoft} />
        </View>
      )}
      <View accessible accessibilityRole="header" accessibilityLabel={title + ", " + section} style={styles.copy}>
        <Text style={styles.section}>{section}</Text>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
      </View>
      {members && (
        <Tap accessibilityRole="button" accessibilityLabel="Miembros del grupo" onPress={members} style={styles.control}>
          <Ionicons name="people-outline" size={23} color={brand.surface} />
        </Tap>
      )}
      {menu && (
        <Tap accessibilityRole="button" accessibilityLabel="Abrir menú de gestión" onPress={menu} style={styles.control}>
          <Ionicons name="menu-outline" size={26} color={brand.surface} />
        </Tap>
      )}
    </View>
  );
}

type Tab = { id: string; label: string; icon: ComponentProps<typeof Ionicons>["name"]; path: string };

export function ManagementNav({ tabs, active, open, bottom = 0 }: {
  tabs: readonly Tab[];
  active?: string;
  open: (path: string) => void;
  bottom?: number;
}) {
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: bottom + 7 }]}>
      {tabs.map(item => {
        const selected = item.id === active;
        return (
          <Tap key={item.id} accessibilityRole="tab" android_ripple={{ color: "#204B2820" }} accessibilityLabel={item.label}
            accessibilityState={{ selected }} onPress={() => open(item.path)} style={styles.tab}>
            <View style={[styles.icon, selected && styles.selected]}>
              <Ionicons name={item.icon} size={22} color={selected ? brand.forest : brand.muted} />
            </View>
            <Text style={[styles.label, selected && styles.active]}>{item.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: brand.forest, paddingHorizontal: space.small, paddingBottom: 6 },
  control: { width: control.target, minHeight: control.target, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 2 },
  section: { color: brand.goldSoft, fontSize: 12, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase" },
  title: { color: brand.surface, fontSize: 19, fontFamily: display },
  bar: { flexDirection: "row", backgroundColor: brand.surface, paddingTop: 5, borderTopWidth: 1, borderTopColor: brand.line },
  tab: { flex: 1, minWidth: 0, minHeight: 55, alignItems: "center", gap: 2 },
  icon: { width: 48, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 18 },
  selected: { backgroundColor: brand.goldWash },
  label: { color: brand.muted, fontSize: 12, fontWeight: "700", textAlign: "center" },
  active: { color: brand.forest, fontWeight: "800" },
});
