import { useEffect, useState } from "react";
import { Image, View, ActivityIndicator } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { GhostButton } from "../member/finance/kit";
export function Photo({ session, id, size }: { session: Session; id: string; size?: number }) {
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api<{ photo: string }>("business/products/" + id + "/photo", session)
      .then(({ photo }) => {
        if (live) setUrl("data:image/jpeg;base64," + photo);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [id, session, attempt]);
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
      accessibilityLabel="Foto del producto"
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
