import type { ComponentProps } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, control, radius, space, typography } from "../brand";
import Tap from "./Tap";

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: ComponentProps<typeof Ionicons>["name"] | null;
  trailing?: boolean;
  variant?: "filled" | "text";
  tone?: "forest" | "danger" | "muted";
};

export function ActionButton({
  label, onPress, disabled, busy, icon, trailing, variant = "filled", tone = "forest",
}: Props) {
  const filled = variant === "filled";
  const off = !!(disabled || busy);
  const ink = disabled && !busy ? brand.muted : filled ? brand.surface : brand[tone];
  return (
    <Tap accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: !!busy }} disabled={off} onPress={onPress}
      style={[s.base, filled ? s.filled : s.text, trailing && s.reverse,
        filled && { backgroundColor: disabled && !busy ? brand.inactive : brand[tone] }]}>
      {busy ? <ActivityIndicator color={ink} /> : (
        <>
          {icon && <Ionicons accessible={false} name={icon} size={filled ? 20 : 18}
            color={filled && !disabled && tone === "forest" ? brand.goldSoft : ink} />}
          <Text style={[s.label, filled ? typography.action : s.link, { color: ink }]}>{label}</Text>
        </>
      )}
    </Tap>
  );
}

const s = StyleSheet.create({
  base: {
    flexDirection: "row", justifyContent: "center", alignItems: "center",
    gap: space.small, borderRadius: radius.action, paddingVertical: space.small,
  },
  reverse: { flexDirection: "row-reverse" },
  filled: { minHeight: control.primary, paddingHorizontal: space.page },
  text: { minHeight: control.target, paddingHorizontal: space.small },
  label: { textAlign: "center", flexShrink: 1 },
  link: { fontSize: 16, fontWeight: "700" },
});
