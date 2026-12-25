import { ActivityIndicator, Image, Text, View } from "react-native";
import { brand } from "../../brand";
import { SomaMascot } from "../SomaMascot";
import DotTexture from "../DotTexture";
import { k } from "./kit";

export function WelcomeMark() {
  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <SomaMascot pose="hello" size={112} />
      <Image source={require("../../../assets/soma-wordmark.png")} style={{width: 164, height: 52}} resizeMode="contain" accessibilityLabel="SOMA" />
    </View>
  );
}

export function LaunchScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: brand.forest, alignItems: "center", justifyContent: "center", gap: 24 }}>
      <DotTexture corners="both" />
      <WelcomeMark />
      <ActivityIndicator color={brand.goldSoft} accessibilityLabel="Abriendo SOMA" />
    </View>
  );
}

export function BiometricArt({ verified, failed, initials }: { verified: boolean; failed: boolean; initials: string }) {
  return (
    <SomaMascot
      pose={verified ? "ok" : failed ? "notebook" : "rest"}
      size={116}
      fallback={<View style={k.avatarBig}><Text style={k.avatarBigText}>{initials}</Text></View>}
    />
  );
}
