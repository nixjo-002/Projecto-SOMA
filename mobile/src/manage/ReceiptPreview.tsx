import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, ScrollView, Text, View } from "react-native";
import type { Session } from "../api";
import { brand } from "../brand";
import { GhostButton } from "../member/finance/kit";
import { s } from "../member/ui";
import { receiptSize } from "./receiptSize";
import { receiptImage } from "./receiptImage";

export function ReceiptPreview({ session, path, onReady }: {
  session: Session;
  path: string;
  onReady: (ready: boolean) => void;
}) {
  const [status, setStatus] = useState<"loading" | "ok" | "failed">("loading");
  const [attempt, retry] = useState(0);
  const [zoom, expand] = useState(false);
  const strip = useRef<ScrollView>(null);
  const [width, measure] = useState(0);
  const [aspect, setAspect] = useState(1);
  const size = receiptSize(width, aspect, zoom);
  const source = useMemo(() => receiptImage(session, path), [session, path]);
  if (status === "failed") {
    return (
      <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
        <Text style={s.label}>Imagen no disponible</Text>
        <Text style={s.text}>Revisa el original antes de registrar el pago.</Text>
        <GhostButton label="Reintentar carga" onPress={() => {
          retry(n => n + 1);
          setStatus("loading");
        }} />
      </View>
    );
  }
  return (
    <View onLayout={event => measure(event.nativeEvent.layout.width)}>
      {zoom && (
        <GhostButton label="Reducir imagen" onPress={() => { strip.current?.scrollTo({ x: 0, animated: false }); expand(false); }} />
      )}
      {zoom && size.width > width && (
        <Text style={[s.small, { textAlign: "center", marginBottom: 8 }]}>Desliza para ver los lados</Text>
      )}
      {width > 0 && (
        <ScrollView ref={strip} horizontal scrollEnabled={zoom && size.width > width}
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
          <Image
            key={attempt}
            source={source}
            accessible
            accessibilityLabel="Imagen del comprobante"
            resizeMode="contain"
            style={size}
            onLoad={({ nativeEvent }) => {
              setAspect(nativeEvent.source.width / nativeEvent.source.height);
              setStatus("ok");
              onReady(true);
            }}
            onError={() => { expand(false); setStatus("failed"); onReady(false); }}
          />
        </ScrollView>
      )}
      {status === "loading" && <ActivityIndicator accessibilityLabel="Abriendo imagen" color={brand.forest} />}
      {status === "ok" && !zoom && (
        <GhostButton label="Ampliar imagen" onPress={() => expand(true)} />
      )}
    </View>
  );
}
