import * as Picker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Image, View, ActivityIndicator } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { GhostButton } from "../member/finance/kit";
export function Photo({
  session,
  id,
  size,
  source = "products",
}: {
  source?: "products" | "recipes";
  session: Session;
  id: string;
  size?: number;
}) {
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api<{ photo: string }>("business/" + source + "/" + id + "/photo", session)
      .then(({ photo }) => {
        if (live) setUrl("data:image/jpeg;base64," + photo);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [id, source, session, attempt]);
  if (failed)
    return (
      <View style={{ width: size ?? "100%" }}>
        <GhostButton
          label={size ? "Reintentar" : "Reintentar cargar foto"}
          onPress={() => {
            fail(false);
            retry(attempt + 1);
          }}
        />
      </View>
    );
  return url ? (
    <Image
      onError={() => {
        setUrl("");
        fail(true);
      }}
      accessibilityLabel={source === "recipes" ? "Foto de la receta" : "Foto del producto"}
      resizeMode={source === "recipes" ? "contain" : "cover"}
      style={{ width: size ?? "100%", height: size ?? 180, borderRadius: 16 }}
      source={{ uri: url }}
    />
  ) : (
    <View
      style={{
        width: size ?? "100%",
        height: size ?? 180,
        justifyContent: "center",
        backgroundColor: brand.paper,
        borderRadius: 16,
      }}
    >
      <ActivityIndicator color={brand.forest} accessibilityLabel="Cargando foto" />
    </View>
  );
}

export async function pickPhoto() {
  const res = await Picker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    base64: true,
    quality: 0.48,
    allowsEditing: true,
    aspect: [1, 1],
  });
  if (res.canceled) return;
  const image = res.assets[0].base64;
  if (!image || image.length > 900000)
    throw new Error("Recorta la foto o elige una más pequeña (hasta 675 kB).");
  return image;
}
