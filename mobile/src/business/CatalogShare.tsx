import { PhotoEditor } from "./PhotoEditor";
import { originalPhoto, photoQuery } from "./photoEdit";
import { PosterControls, PosterPicker, type PosterId } from "./PosterPicker";
import { publicationPath, loadPosts, matchesPost, type Publication } from "./catalogPosts";
import Tap from "../components/Tap";
import { useEffect, useRef, useState } from "react";
import { type ScrollView, View, Image, Share, Text, ActivityIndicator } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import { s } from "../member/ui";
import type { Catalog } from "./catalog";

const formats = {
  wide: { ratio: 1200 / 630, size: "1200 × 630" },
  square: { ratio: 1, size: "1080 × 1080" },
  story: { ratio: 9 / 16, size: "1080 × 1920" },
};
export function CatalogShare({
  link,
  post,
  catalog,
  name,
  close,
}: {
  link: string;
  post?: Publication;
  catalog: Catalog;
  name: string;
  close: () => void;
}) {
  const editorScroll = useRef<ScrollView>(null);
  const [photo, setPhoto] = useState(originalPhoto);
  const [editing, edit] = useState(false);
  const [template, setTemplate] = useState<PosterId>("general");
  const [picking, pick] = useState(false);
  const [expanded, expand] = useState(false);
  const [mode, choose] = useState<"card" | "qr">("card");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [format, resize] = useState<keyof typeof formats>(post ? "square" : "wide");
  const [style, restyle] = useState<"classic" | "night" | "studio">("classic");
  const [reverse, flip] = useState(false);
  const [attempt, retry] = useState(0);
  const qr = mode === "qr";
  const options = qr ? "qr=1" : `format=${format}&style=${style}&layout=${reverse ? "reverse" : "normal"}`;
  const base =
    link +
    "/tarjeta?v=" +
    catalog.version +
    "&" +
    options +
    (post ? "&post=" + encodeURIComponent(post.key) + "&template=" + template : "");
  const uri = base + (qr ? "" : photoQuery(photo));
  const destination = link + (post ? publicationPath(post.path, template) : "");
  const [preview, show] = useState<{ url: string; file: string }>();
  const [ready, setReady] = useState("");
  const file = preview?.url === uri ? preview.file : undefined;
  useEffect(() => {
    let active = true;
    let complete = false;
    const png = new File(
      Paths.cache,
      "soma-" + Date.now() + "-" + Math.random().toString(36).slice(2) + ".png",
    );
    function remove() {
      if (png.exists) png.delete();
    }
    const timer = setTimeout(async () => {
      try {
        await File.downloadFileAsync(uri, png);
        if (active) show({ url: uri, file: png.uri });
      } catch {
        if (active) fail("No se pudo cargar la imagen. Comprueba que el catálogo esté activo.");
      } finally {
        complete = true;
        if (!active) remove();
      }
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
      if (complete) remove();
    };
  }, [uri, attempt]);
  function reset() {
    show(undefined);
    setReady("");
    fail("");
  }
  const title = catalog.profile?.name?.trim() || name;
  const message = [
    title,
    ...(post ? [post.title, post.lead, post.detail] : [catalog.profile?.tagline?.trim() || catalog.intro]),
    "Catálogo de prueba local",
    destination,
  ]
    .filter(Boolean)
    .join("\n");
  async function deliver(image: boolean) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      if (post && !matchesPost(post, await loadPosts(link, catalog.version))) {
        fail("La publicación cambió. Vuelve al estudio para ver la versión actual.");
        return;
      }
      if (!image) {
        await Share.share({ message });
        return;
      }
      if (!file || ready !== file || !(await Sharing.isAvailableAsync())) throw Error();
      await Sharing.shareAsync(file, { mimeType: "image/png", UTI: "public.png" });
    } catch {
      fail("No se pudo compartir. Comprueba la conexión local y vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  function invert() {
    reset();
    flip(!reverse);
  }
  if (editing)
    return (
      <PhotoEditor
        base={base}
        existing={file}
        ratio={formats[format].ratio}
        initial={photo}
        close={() => edit(false)}
        apply={(next) => {
          if (photoQuery(next) !== photoQuery(photo)) {
            reset();
            setPhoto(next);
          }
          edit(false);
        }}
      />
    );
  if (picking)
    return (
      <PosterPicker
        value={template}
        close={() => pick(false)}
        select={(id) => {
          if (id !== template) {
            reset();
            setTemplate(id);
          }
          pick(false);
        }}
      />
    );
  if (expanded && file)
    return (
      <Sheet
        visible
        fullHeight
        title={title}
        subtitle={qr ? "Código QR" : formats[format].size + " px"}
        pageKey="detail"
        onClose={() => expand(false)}
      >
        <Tap accessibilityRole="button" accessibilityLabel="Volver al editor" onPress={() => expand(false)}>
          <Image
            source={{ uri: file }}
            style={{ width: "100%", aspectRatio: qr ? 1 : formats[format].ratio, borderRadius: 14 }}
            resizeMode="contain"
          />
        </Tap>
        <GhostButton label="Volver al editor" onPress={() => expand(false)} />
      </Sheet>
    );
  return (
    <Sheet
      visible
      fullHeight
      title={post ? "Editar publicación" : "Compartir tienda"}
      scrollRef={editorScroll}
      onResize={() => editorScroll.current?.scrollTo({ y: 0, animated: false })}
      subtitle="Toca la imagen para ampliar"
      busy={busy}
      onClose={close}
    >
      <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 12 }}>
        <Segmented
          value={mode}
          onChange={(value) => {
            if (mode !== value) {
              reset();
              choose(value);
            }
          }}
          options={[
            { value: "card", label: post ? "Anuncio" : "Tarjeta" },
            { value: "qr", label: "Código QR" },
          ]}
        />
        {!qr && (
          <Segmented
            value={format}
            onChange={(value) => {
              if (format !== value) {
                reset();
                resize(value);
              }
            }}
            options={[
              { value: "wide", label: post ? "Apaisado" : "Enlace" },
              { value: "square", label: "Cuadrado" },
              { value: "story", label: "Historia" },
            ]}
          />
        )}
        <Tap
          accessibilityRole="button"
          accessibilityLabel={qr ? "Ampliar QR" : "Ampliar tarjeta"}
          disabled={!file || ready !== file || busy}
          onPress={() => expand(true)}
          style={{
            width: "100%",
            aspectRatio: qr ? 1 : formats[format].ratio,
            maxHeight: qr ? 300 : format === "wide" ? 230 : 260,
            alignSelf: "center",
            justifyContent: "center",
          }}
        >
          {file && (
            <Image
              key={file}
              source={{ uri: file }}
              accessibilityLabel={(qr ? "Código QR de " : "Tarjeta de ") + title}
              accessible
              resizeMode="contain"
              style={{ width: "100%", height: "100%", borderRadius: 14 }}
              onLoad={() => setReady(file)}
              onError={() => {
                show(undefined);
                fail("No se pudo abrir la imagen.");
              }}
            />
          )}
          {!error && !file && <ActivityIndicator />}
        </Tap>
        {!qr && (
          <>
            <Segmented
              value={style}
              onChange={(value) => {
                if (style !== value) {
                  reset();
                  restyle(value);
                }
              }}
              options={[
                { value: "classic", label: "Clásico" },
                { value: "night", label: "Noche" },
                { value: "studio", label: "Estudio" },
              ]}
            />
            {post ? (
              <PosterControls
                value={template}
                edit={() => pick(true)}
                reverse={reverse}
                disabled={busy}
                flip={invert}
              />
            ) : (
              <GhostButton
                disabled={busy}
                label={reverse ? "Restaurar posición" : "Invertir composición"}
                onPress={invert}
              />
            )}
            {(post ? post.pictured : catalog.profile?.cardImage) && (
              <GhostButton
                label={photoQuery(photo) ? "Editar foto · Ajustada" : "Mejorar foto"}
                disabled={busy}
                onPress={() => edit(true)}
              />
            )}
            {!post && !catalog.profile?.cardImage && (
              <Text style={s.small}>Puedes añadir una foto desde Marca → Foto de la tarjeta digital.</Text>
            )}
          </>
        )}
      </View>
      <FormError text={error} />
      {!!error && !file && (
        <GhostButton
          label="Reintentar"
          onPress={() => {
            reset();
            retry(attempt + 1);
          }}
        />
      )}
      <Text style={s.small}>Enlace y QR de prueba. Solo en la red local.</Text>
      <PrimaryButton
        label={qr ? "Compartir QR" : "Compartir · " + formats[format].size}
        disabled={!file || ready !== file}
        busy={busy}
        onPress={() => void deliver(true)}
      />
      <Text selectable style={s.text}>
        {post ? message : link}
      </Text>
      <GhostButton label="Compartir enlace con mensaje" disabled={busy} onPress={() => void deliver(false)} />
      {post && <GhostButton label="Volver al estudio" disabled={busy} onPress={close} />}
    </Sheet>
  );
}
