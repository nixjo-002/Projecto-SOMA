import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { s } from "../member/ui";

export function Row({
  title,
  detail,
  value,
  open,
}: {
  title: string;
  detail?: string;
  value?: string;
  open?: () => void;
}) {
  const row = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: open ? 10 : 4 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.label}>{title}</Text>
        {detail && <Text style={s.small}>{detail}</Text>}
      </View>
      {value && <Text style={s.label}>{value}</Text>}
      {open && <Ionicons name="chevron-forward" color={brand.muted} size={18} />}
    </View>
  );
  return open ? (
    <Tap accessibilityRole="button" onPress={open}>
      {row}
    </Tap>
  ) : (
    row
  );
}
