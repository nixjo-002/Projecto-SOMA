import { sectionImages } from "./catalog";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View, useWindowDimensions } from "react-native";
import WebView from "react-native-webview";
import { api, apiOrigin } from "../api";
import { GhostButton, Segmented } from "../member/finance/kit";
import { s } from "../member/ui";
import { brand } from "../brand";
import { readPhotoScore, readPalette, draftTarget, previewScript, previewShop } from "./draftShop";
import type { PreviewProps } from "./CatalogPreview";

const url = apiOrigin + "/catalogo/borrador";
const source = { uri: url };
const samePage = (target: string) => target.split("#")[0] === url;

export function CatalogPreview(props: PreviewProps) {
  const [attempt, retry] = useState(0);
  return <Preview key={attempt} input={props} retry={() => retry((n) => n + 1)} />;
}
function Preview({ retry, input }: { input: PreviewProps; retry: () => void }) {
  const { height } = useWindowDimensions();
  const { session, images } = input;
  const { device, setDevice: select } = input;
  const logoRevision = useRef(0);
  const pending = useRef(new Map<string, Promise<{ photo: string }>>());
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
      if (logo !== lastLogo.current) {
        logoRevision.current++;
        if (logo) inject({ id: "logo", uri: logo });
      }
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
      inject({
        shop,
        editing: input.editing,
        desktop: device === "desktop",
        focus,
        live: input.live,
        logoRevision: logoRevision.current,
        analyzeLogo: !!input.onPalette && !!logo,
        analyzePhotos: !!input.onScore,
      });
      for (const item of shop.items) {
        if (!item.pictured || item.image || sent.current.has(item.id)) continue;
        try {
          // Reuse a fetch in progress when another keystroke replaces this render.
          let request = pending.current.get(item.id);
          if (!request) {
            request = api<{ photo: string }>(
              "business/products/" + item.id + (input.live ? "/thumbnail" : "/photo"),
              session,
            ).finally(() => pending.current.delete(item.id));
            pending.current.set(item.id, request);
          }
          const { photo } = await request;
          if (!sent.current.has(item.id) && web.current) {
            inject({ id: item.id, uri: "data:image/jpeg;base64," + photo });
            sent.current.add(item.id);
          }
          if (!live) return;
        } catch {
          if (!live) return;
          report("Faltan fotos por cargar. Vuelve a abrir la vista previa.");
        }
      }
    }
    const timer = setTimeout(() => void refresh(), input.live ? 90 : 250);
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
      {!input.live && (
        <Segmented
          value={device}
          options={[
            { value: "mobile", label: "Móvil" },
            { value: "desktop", label: "Computadora" },
          ]}
          onChange={select}
        />
      )}
      <View
        style={{
          height: input.previewHeight ?? Math.max(360, height - 380),
          overflow: "hidden",
          borderRadius: 16,
          borderColor: brand.line,
          borderWidth: 1,
        }}
      >
        <WebView
          applicationNameForUserAgent="SomaApp/catalog"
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
            if (state === "ready" && input.onScore) {
              const result = readPhotoScore(event.nativeEvent.url, url, event.nativeEvent.data, input);
              if (result) input.onScore(result.id, result.score);
            }
            if (state === "ready" && input.onPalette && logo && lastLogo.current === logo) {
              const palette = readPalette(
                event.nativeEvent.url,
                url,
                event.nativeEvent.data,
                logoRevision.current,
              );
              if (palette) input.onPalette(palette);
            }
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
      {(!input.live || error) && (
        <Text accessibilityLiveRegion="polite" style={[s.small, error ? { color: brand.danger } : null]}>
          {error
            ? "Vista sin actualizar. " + error
            : input.editing
              ? "Toca el logo, el texto, la portada o una ficha para hacer cambios privados."
              : input.ids.length
                ? "Borrador privado · Puedes probar el carrito sin enviar pedidos."
                : "Elige productos para ver sus fichas aquí."}
        </Text>
      )}
    </View>
  );
}
