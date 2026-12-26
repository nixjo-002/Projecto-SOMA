import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text } from "react-native";
import { brand } from "../brand";
import Tap from "../components/Tap";

type Props = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  item: string;
  disabled?: boolean;
  onPress: () => void;
};

export function ItemAction({ icon, label, item, disabled, onPress }: Props) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={item ? label + " · " + item : label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.action, disabled && { opacity: 0.55 }]}
    >
      <Ionicons name={icon} size={18} color={brand.forest} />
      <Text style={styles.label}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },
  label: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: brand.forest },
});
