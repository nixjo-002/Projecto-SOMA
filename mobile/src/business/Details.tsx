import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import { Text } from "react-native";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { s } from "../member/ui";

export function Details({
  label,
  children,
  initiallyOpen = false,
}: {
  label: string;
  children: ReactNode | (() => ReactNode);
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={[s.row, { minHeight: 48 }]}
      >
        <Text style={[s.label, { flex: 1, color: brand.forest }]}>{label}</Text>
        <Ionicons
          accessible={false}
          name={open ? "chevron-up" : "chevron-down"}
          color={brand.forest}
          size={18}
        />
      </Tap>
      {open && (typeof children === "function" ? children() : children)}
    </>
  );
}
