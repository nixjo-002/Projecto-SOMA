import { sectionImages } from "./catalog";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View, useWindowDimensions } from "react-native";
import WebView from "react-native-webview";
import { api, apiOrigin } from "../api";
import { GhostButton, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import { brand } from "../brand";
import { draftTarget, previewScript, previewShop } from "./draftShop";
import type { PreviewProps } from "./CatalogPreview";

const url = apiOrigin + "/catalogo/borrador";
const source = { uri: url };
const samePage = (target: string) => target.split("#")[0] === url;

export function CatalogPreview(props: PreviewProps) {
  const [open, toggle] = useState(true);
  const [attempt, retry] = useState(0);
  return (
    <>
      {!props.expanded && (
        <GhostButton
          label={open ? "Ocultar vista previa" : "Ver mi página en vivo"}
          onPress={() => toggle(!open)}
        />
      )}
      {open && <Preview key={attempt} input={props} retry={() => retry((n) => n + 1)} />}
    </>
  );
}
function Preview({ retry, input }: { input: PreviewProps; retry: () => void }) {
  const { height } = useWindowDimensions();
  const { session, images } = input;
  const [device, select] = useState<"mobile" | "desktop">("mobile");
  const [state, status] = useState<"loading" | "ready" | "failed">("loading");
  const [error, report] = useState("");
  const web = useRef<WebView>(null);
  const sent = useRef(new Set<string>());
  const lastLogo = useRef("");
  const { logo, focus } = input;
  useEffect(() => {
    if (state !== "loading") return;
    const timer = setTimeout(() => status("failed"), 12000);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    if (state !== "ready") return;
    let live = true;
    const inject = (value: unknown) => web.current?.injectJavaScript(previewScript(url, value));
    async function refresh() {
      let shop;
      try {
        shop = previewShop(input);
      } catch (e) {
        report((e as Error).message);
        return;
      }
      report("");
      if (logo && logo !== lastLogo.current) inject({ id: "logo", uri: logo });
      lastLogo.current = logo;
      const keys = [
        ...sectionImages(shop.profile),
        shop.profile.cover,
        shop.profile.mobileCover,
        ...shop.items.flatMap((item) => [item.image, ...(item.gallery ?? [])]),
      ];
      for (const id of keys) {
        if (!id || !images[id] || sent.current.has(id)) continue;
        inject({ id, uri: "data:image/webp;base64," + images[id] });
        sent.current.add(id);
      }
      inject({ shop, editing: input.editing, desktop: device === "desktop", focus });
      for (const item of shop.items) {
        if (!item.pictured || item.image || sent.current.has(item.id)) continue;
        try {
          const { photo } = await api<{ photo: string }>("business/products/" + item.id + "/photo", session);
          if (!live) return;
          inject({ id: item.id, uri: "data:image/jpeg;base64," + photo });
          sent.current.add(item.id);
        } catch {
          if (!live) return;
          report("Faltan fotos por cargar. Vuelve a abrir la vista previa.");
        }
      }
    }
    const timer = setTimeout(() => void refresh(), 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [device, state, images, session, logo, focus, input]);
  if (state === "failed")
    return (
      <View>
        <Text style={s.small}>No se pudo cargar la tienda local. Tus cambios siguen en el editor.</Text>
        <GhostButton label="Reintentar vista previa" onPress={retry} />
      </View>
    );
  return (
    <View style={{ gap: 8 }}>
      <Segmented
        value={device}
        options={[
          { value: "mobile", label: "Móvil" },
          { value: "desktop", label: "Computadora" },
        ]}
        onChange={select}
      />
      <View
        style={{
          height: input.expanded ? Math.max(360, height - 380) : device === "mobile" ? 350 : 280,
          overflow: "hidden",
          borderRadius: 16,
          borderColor: brand.line,
          borderWidth: 1,
        }}
      >
        <WebView
          ref={web}
          source={source}
          nestedScrollEnabled
          thirdPartyCookiesEnabled={false}
          allowFileAccess={false}
          onShouldStartLoadWithRequest={(request) => samePage(request.url)}
          onError={() => status("failed")}
          onHttpError={(event) => {
            if (samePage(event.nativeEvent.url)) status("failed");
          }}
          onMessage={(event) => {
            if (state === "ready" && input.editing && !error) {
              const target = draftTarget(event.nativeEvent.url, url, event.nativeEvent.data, input.ids);
              if (target) input.edit(target.target === "cover" ? { ...target, device } : target);
            }
            if (
              (samePage(event.nativeEvent.url) || event.nativeEvent.url.replace(/\/$/, "") === apiOrigin) &&
              event.nativeEvent.data === "draft-ready"
            ) {
              sent.current.clear();
              lastLogo.current = "";
              status("ready");
            }
          }}
        />
        {state === "loading" && (
          <View
            style={{
              position: "absolute",
              inset: 0,
              justifyContent: "center",
              backgroundColor: brand.surface,
            }}
          >
            <ActivityIndicator />
          </View>
        )}
      </View>
      <Text accessibilityLiveRegion="polite" style={[s.small, error ? { color: brand.danger } : null]}>
        {error
          ? "Vista sin actualizar. " + error
          : input.editing
            ? "Toca el logo, el texto, la portada o una ficha para hacer cambios privados."
            : input.ids.length
              ? "Borrador privado · Puedes probar el carrito sin enviar pedidos."
              : "Elige productos para ver sus fichas aquí."}
      </Text>
    </View>
  );
}
