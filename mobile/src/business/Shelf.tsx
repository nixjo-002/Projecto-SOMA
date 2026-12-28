import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { Session } from "../api";
import { brand, control, radius, space } from "../brand";
import Tap from "../components/Tap";
import { s } from "../member/ui";
import { ItemIcon } from "./ItemIcon";
import { Photo } from "./Photo";
import { palette } from "./panelIdentity";
import type { Product, Recipe } from "./model";

export function ShelfImage({
  item,
  session,
  source,
  theme,
}: {
  item: Recipe | Product;
  session: Session;
  source: "recipes" | "products";
  theme?: string;
}) {
  const icon = <ItemIcon name={item.name} icon={"icon" in item ? item.icon : undefined} size={76} />;
  return (
    <View
      style={{
        width: 88,
        height: 88,
        borderRadius: radius.card,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: palette(theme).wash,
      }}
    >
      {item.pictured ? (
        <Photo session={session} id={item.id} source={source} size={88} fallback={icon} />
      ) : (
        icon
      )}
    </View>
  );
}

export function ShelfAction({
  label,
  icon,
  press,
  theme,
  primary = false,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  press: () => void;
  theme?: string;
  primary?: boolean;
}) {
  const colors = palette(theme);
  const color = primary ? brand.surface : colors.deep;
  return (
    <Tap
      accessibilityRole="button"
      onPress={press}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        flexGrow: 1,
        gap: space.small,
        minHeight: control.target,
        paddingHorizontal: space.medium,
        paddingVertical: space.small,
        borderRadius: radius.field,
        backgroundColor: primary ? colors.color : colors.wash,
      }}
    >
      <Ionicons name={icon} color={color} size={18} />
      <Text style={[s.label, { color, flexShrink: 1 }]}>{label}</Text>
    </Tap>
  );
}
