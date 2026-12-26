import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { brand, space, typography } from "../brand";

export function InlineNotice({ children, error = false, announce = false }: { announce?: boolean; children: ReactNode; error?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityRole={error ? "alert" : undefined}
      accessibilityLiveRegion={error || announce ? "polite" : undefined}>
      <Ionicons accessible={false} importantForAccessibility="no"
        name={error ? "alert-circle-outline" : "information-circle-outline"}
        size={20} color={error ? styles.error.color : brand.forest} />
      <Text style={[styles.text, error && styles.error]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.small, paddingVertical: 3 },
  text: { flex: 1, ...typography.caption },
  error: { color: brand.danger, fontWeight: "600" },
});
