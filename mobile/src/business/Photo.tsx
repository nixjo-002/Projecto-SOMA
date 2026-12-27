import { pickImage } from "./pickImage";
import { useEffect, useState } from "react";
import { Image, View, ActivityIndicator } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { GhostButton } from "../member/finance/kit";
export function Photo({
  session,
  id,
  size,
  fallback,
  expanded,
  source = "products",
}: {
  source?: "products" | "recipes" | "quotes";
  session: Session;
  id: string;
  size?: number;
  expanded?: boolean;
  fallback?: React.ReactElement;
}) {
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api<{ photo: string }>("business/" + source + "/" + id + (size ? "/thumbnail" : "/photo"), session)
      .then(({ photo }) => {
        if (live) setUrl("data:image/jpeg;base64," + photo);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [id, source, session, attempt, size]);
  if (failed && fallback) return fallback;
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
      accessibilityLabel={source === "quotes" ? "Referencia del encargo" : source === "recipes" ? "Foto de la receta" : "Foto del producto"}
      resizeMode={expanded || source === "recipes" ? "contain" : "cover"}
      style={{ width: size ?? "100%", height: expanded ? 340 : (size ?? 180), borderRadius: 16 }}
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

export function pickPhoto() {
  return pickImage("photo");
}
