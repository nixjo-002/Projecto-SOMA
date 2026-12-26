import { useState } from "react";
import { Image, Share, Text, ActivityIndicator } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import { s } from "../member/ui";
import type { Catalog } from "./catalog";

export function CatalogShare({
  link,
  catalog,
  name,
  close,
}: {
  link: string;
  catalog: Catalog;
  name: string;
  close: () => void;
}) {
  const [mode, choose] = useState<"card" | "qr">("card");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [ready, setReady] = useState("");
  const qr = mode === "qr";
  const uri = link + "/tarjeta?v=" + catalog.version + (qr ? "&qr=1" : "");
  const title = catalog.profile?.name?.trim() || name;
  const message = [title, catalog.profile?.tagline?.trim() || catalog.intro, "Catálogo de prueba local", link]
    .filter(Boolean)
    .join("\n");
  async function deliver(image: boolean) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      if (!image) {
        await Share.share({ message });
        return;
      }
      if (!(await Sharing.isAvailableAsync())) throw Error();
      const file = new File(Paths.cache, "soma-" + mode + "-" + Date.now() + ".png");
      try {
        await File.downloadFileAsync(uri, file);
        await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png" });
      } finally {
        if (file.exists) file.delete();
      }
    } catch {
      fail("No se pudo compartir. Comprueba la conexión local y vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible title="Compartir tienda" subtitle={title} busy={busy} onClose={close}>
      <Segmented
        value={mode}
        onChange={(value) => {
          if (value === mode) return;
          setReady("");
          choose(value);
          fail("");
        }}
        options={[
          { value: "card", label: "Tarjeta" },
          { value: "qr", label: "Código QR" },
        ]}
      />
      <Image
        key={uri}
        source={{ uri }}
        accessibilityLabel={(qr ? "Código QR de " : "Tarjeta de ") + title}
        accessible
        resizeMode="contain"
        style={{
          width: "100%",
          alignSelf: "center",
          aspectRatio: qr ? 1 : 1200 / 630,
          maxHeight: qr ? 300 : 260,
          borderRadius: 14,
        }}
        onLoad={() => setReady(uri)}
        onError={() => fail("No se pudo cargar la imagen. Comprueba que el catálogo esté activo.")}
      />
      {!error && ready !== uri && <ActivityIndicator />}
      <Text selectable style={s.text}>
        {link}
      </Text>
      <Text style={s.small}>
        Solo para pruebas. El enlace y el QR requieren acceso al servidor local. Elige WhatsApp u otra app en
        el menú de tu teléfono.
      </Text>
      <FormError text={error} />
      <PrimaryButton
        label={qr ? "Compartir QR" : "Compartir tarjeta"}
        disabled={ready !== uri}
        busy={busy}
        onPress={() => void deliver(true)}
      />
      <GhostButton label="Compartir enlace con mensaje" disabled={busy} onPress={() => void deliver(false)} />
    </Sheet>
  );
}
