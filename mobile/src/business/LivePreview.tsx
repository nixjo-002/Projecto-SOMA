import { useEffect, useState } from "react";
import { Keyboard, Text, View, useWindowDimensions } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { brand, space, typography } from "../brand";
import { CatalogPreview, type PreviewProps, type LiveArea } from "./CatalogPreview";

type Props = Omit<PreviewProps, "editing" | "edit" | "live"> & {
  live: LiveArea;
  expand?: () => void;
  sampling: boolean;
};

export function LivePreview({ expand, sampling, ...props }: Props) {
  const { height } = useWindowDimensions();
  const [collapsed, collapse] = useState(false);
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const available = height - keyboard;
  const small = keyboard > 0 && available < 460;
  const previewHeight = Math.round(Math.max(78, Math.min(220, (available - 335) * 0.42)));
  const device = (value: PreviewProps["device"]) => {
    const selected = value === props.device;
    return (
      <Tap
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={value === "mobile" ? "Móvil" : "Computadora"}
        onPress={() => {
          if (small) Keyboard.dismiss();
          props.setDevice(value);
          collapse(false);
        }}
        style={{ width: 48, height: 48, justifyContent: "center", alignItems: "center" }}
      >
        <View
          style={{
            width: 36,
            height: 32,
            borderRadius: 10,
            backgroundColor: selected ? brand.forest : brand.paper,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Ionicons
            name={value === "mobile" ? "phone-portrait-outline" : "desktop-outline"}
            size={19}
            color={selected ? brand.surface : brand.muted}
          />
        </View>
      </Tap>
    );
  };
  return (
    <View style={{ paddingHorizontal: space.sheet, paddingBottom: collapsed || small ? 0 : space.small }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Tap
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed && !small }}
          onPress={() => {
            if (small) Keyboard.dismiss();
            collapse(small ? false : !collapsed);
          }}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4, minHeight: 48 }}
        >
          <Ionicons
            name={collapsed || small ? "chevron-down" : "chevron-up"}
            size={16}
            color={brand.forest}
          />
          <Text style={[typography.label, { flexShrink: 1, color: brand.forest }]}>
            {sampling ? "Ejemplo" : "Vista en vivo"}
          </Text>
        </Tap>
        {device("mobile")}
        {device("desktop")}
        {expand && (
          <Tap
            accessibilityRole="button"
            accessibilityLabel="Ampliar vista previa"
            onPress={expand}
            style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="expand-outline" size={19} color={brand.forest} />
          </Tap>
        )}
      </View>
      {!collapsed && (
        <View
          style={small ? { height: 0, overflow: "hidden" } : undefined}
          accessibilityElementsHidden={small}
          importantForAccessibility={small ? "no-hide-descendants" : "auto"}
        >
          <CatalogPreview {...props} previewHeight={previewHeight} editing={false} edit={() => {}} />
        </View>
      )}
    </View>
  );
}
