import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { brand } from "../brand";

export function InlineNotice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityRole={error ? "alert" : undefined}
      accessibilityLiveRegion={error ? "polite" : undefined}>
      <Ionicons accessible={false} importantForAccessibility="no"
        name={error ? "alert-circle-outline" : "information-circle-outline"}
        size={20} color={error ? styles.error.color : brand.forest} />
      <Text style={[styles.text, error && styles.error]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 3 },
  text: { flex: 1, color: brand.muted, fontSize: 14, lineHeight: 20 },
  error: { color: "#B42318", fontWeight: "600" },
});
