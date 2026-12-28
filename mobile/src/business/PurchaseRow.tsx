import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import { brand, control, space, typography } from "../brand";
import Tap from "../components/Tap";
import { s } from "../member/ui";

type Props = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  hint: string;
  onPress: () => void;
  approved?: boolean;
};
export function PurchaseRow({ icon, title, hint, onPress, approved }: Props) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={[title, hint, approved ? "Revisado. Editar" : approved === false ? "Revisar" : ""]
        .filter(Boolean)
        .join(". ")}
      onPress={onPress}
      style={[s.row, { minHeight: control.target, paddingVertical: space.small }]}
    >
      <Ionicons
        accessible={false}
        name={icon}
        size={22}
        color={approved === false ? brand.muted : brand.forest}
      />
      <View style={{ flex: 1, gap: space.tight }}>
        <Text style={s.label}>{title}</Text>
        <Text style={typography.caption}>{hint}</Text>
      </View>
      <Ionicons accessible={false} name="chevron-forward" size={18} color={brand.muted} />
    </Tap>
  );
}
