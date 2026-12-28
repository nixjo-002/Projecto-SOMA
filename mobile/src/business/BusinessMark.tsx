import { Image, Text, View } from "react-native";
import { display } from "../brand";
import { initials, palette } from "./panelIdentity";

export function BusinessMark({
  name,
  theme,
  logo,
  size = 60,
  uri,
}: {
  name: string;
  theme?: string;
  logo?: string | null;
  size?: number;
  uri?: string;
}) {
  const colors = palette(theme);
  const src = uri ?? (logo ? "data:image/webp;base64," + logo : "");
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.27,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: src ? "white" : colors.wash,
        borderWidth: 1,
        borderColor: "#0000000C",
      }}
    >
      {src ? (
        <Image
          source={{ uri: src }}
          resizeMode="contain"
          style={{ width: size * 0.87, height: size * 0.87, borderRadius: size * 0.14 }}
        />
      ) : (
        <Text
          maxFontSizeMultiplier={1.1}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: display, fontSize: size * 0.39, color: colors.color }}
        >
          {initials(name)}
        </Text>
      )}
    </View>
  );
}
