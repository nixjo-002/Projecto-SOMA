import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import SomaDialog from "../components/SomaDialog";
import { s } from "../member/ui";
import { Chips, Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { canImprove, pickImage } from "./pickImage";

const labels = { photo: "Productos", cover: "Portadas", logo: "Logos", promo: "Promociones" };
type Kind = keyof typeof labels;
export type MediaTarget = {
  kind: "photo" | "cover" | "mobileCover" | "cardImage" | "logo" | "promo";
  apply: (id: string) => void;
};
type Asset = { id: string; thumb: string; title: string; kind: Kind; used: boolean; favorite: boolean };
type Page = { items: Asset[]; total: number; count: number };
const filters = (values: Record<string, string>) =>
  Object.entries(values).map(([key, label]) => ({ key, label }));
const path = "business/catalog-media";
function Picture({ asset, large = false }: { asset: Asset; large?: boolean }) {
  return (
    <Image
      accessibilityLabel={asset.title}
      source={{ uri: "data:image/webp;base64," + asset.thumb }}
      resizeMode="contain"
      style={{ width: "100%", aspectRatio: large ? 2 : 1.3, borderRadius: 14, backgroundColor: brand.paper }}
    />
  );
}
export function MediaLibrary({
  session,
  target,
  close,
  selected,
  protectedIds,
  legacyLogo,
}: {
  session: Session;
  target?: MediaTarget;
  close: () => void;
  selected: (id: string, thumb: string) => void;
  protectedIds: Set<string>;
  legacyLogo: boolean;
}) {
  const [page, setPage] = useState<Page>();
  const [query, search] = useState("");
  const [filter, choose] = useState("all");
  const [offset, move] = useState(0);
  const [reload, refresh] = useState(0);
  const [active, view] = useState<Asset>();
  const [adding, add] = useState(false);
  const [title, rename] = useState("");
  const [kind, category] = useState<Kind>(
    target?.kind === "mobileCover" || target?.kind === "cardImage" ? "cover" : (target?.kind ?? "photo"),
  );
  const [busy, working] = useState(false);
  const [error, report] = useState("");
  const [confirm, ask] = useState(false);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      () => {
        setPage(undefined);
        report("");
        api<Page>(path, session, { action: "list", search: query, filter, offset })
          .then((data) => {
            if (!live) return;
            if (
              !Array.isArray(data?.items) ||
              !Number.isInteger(data.count) ||
              !Number.isInteger(data.total)
            ) {
              report("No se pudo cargar la biblioteca. Vuelve a intentarlo.");
              return;
            }
            if (!data.items.length && offset > 0) move(0);
            else setPage(data);
          })
          .catch((e: Error) => {
            if (live) report(e.message);
          });
      },
      query ? 250 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, filter, offset, session, reload]);
  function back() {
    view(undefined);
    add(false);
    rename("");
    report("");
  }
  function reset() {
    back();
    search("");
    choose("all");
    move(0);
    refresh((x) => x + 1);
  }
  async function perform(fn: () => Promise<void>) {
    working(true);
    report("");
    try {
      await fn();
    } catch (e) {
      report((e as Error).message);
    } finally {
      working(false);
    }
  }
  function edit(action: "favorite" | "rename" | "delete") {
    if (!active) return;
    void perform(async () => {
      await api(path, session, {
        action,
        id: active.id,
        ...(action === "rename"
          ? { title: title.trim() }
          : action === "favorite"
            ? { favorite: !active.favorite }
            : {}),
      });
      back();
      refresh((x) => x + 1);
    });
  }
  function upload(importLogo = false) {
    void perform(async () => {
      let result: Pick<Asset, "id" | "thumb">;
      if (importLogo) result = await api(path, session, { action: "import-logo" });
      else {
        const image = await pickImage(
          kind === "promo"
            ? "promo"
            : kind === "cover" && target?.kind === "mobileCover"
              ? "mobileCover"
              : kind,
        );
        if (!image) return;
        result = await api("business/catalog-image", session, { image, kind, title: title.trim() });
      }
      if (target) selected(result.id, result.thumb);
      else reset();
    });
  }
  const blocked = active && (active.used || protectedIds.has(active.id));
  const destination =
    target &&
    {
      promo: "imagen de la sección",
      photo: "foto del producto",
      logo: "logotipo",
      cover: "portada de computadora",
      mobileCover: "portada móvil",
      cardImage: "foto de la tarjeta",
    }[target.kind];
  return (
    <Sheet
      visible
      fullHeight
      title={active ? "Detalle de imagen" : adding ? "Añadir imagen" : "Biblioteca multimedia"}
      subtitle={destination ? "Elige " + destination : page ? page.count + " de 128 imágenes" : undefined}
      busy={busy}
      pageKey={active?.id ?? (adding ? "new" : String(offset))}
      onClose={active || adding ? back : close}
    >
      {active ? (
        <>
          <Picture asset={active} large />
          <Text style={s.small}>
            {labels[active.kind]} ·{" "}
            {active.used ? "En el catálogo guardado" : blocked ? "En el borrador" : "Disponible"}
          </Text>
          {target && (
            <PrimaryButton
              label={"Usar como " + destination}
              disabled={busy}
              onPress={() => selected(active.id, active.thumb)}
            />
          )}
          <Field label="Nombre">
            <BusinessInput
              accessibilityLabel="Nombre de la imagen"
              editable={!busy}
              maxLength={64}
              value={title}
              onChangeText={rename}
            />
          </Field>
          {title.trim() !== active.title && (
            <PrimaryButton
              label="Guardar nombre"
              disabled={busy || !title.trim()}
              onPress={() => edit("rename")}
            />
          )}
          <GhostButton
            label={active.favorite ? "Quitar de favoritas" : "Añadir a favoritas"}
            disabled={busy}
            onPress={() => edit("favorite")}
          />
          {blocked ? (
            <Text style={s.small}>Para eliminarla, retírala del borrador y del catálogo guardado.</Text>
          ) : (
            <GhostButton label="Eliminar imagen" disabled={busy} onPress={() => ask(true)} />
          )}
          <SomaDialog
            spec={
              confirm
                ? {
                    title: "Eliminar imagen",
                    message:
                      "«" +
                      active.title +
                      "» se eliminará de la biblioteca de este negocio. Esta acción es permanente.",
                    actions: [
                      { label: "Cancelar", tone: "cancel" },
                      { label: "Eliminar", tone: "danger", onPress: () => edit("delete") },
                    ],
                  }
                : null
            }
            onClose={() => ask(false)}
          />
        </>
      ) : adding ? (
        <>
          <Field label="Categoría">
            <Chips items={filters(labels)} selected={kind} onPick={(key) => category(key as Kind)} />
          </Field>
          <Field label="Nombre para buscarla después">
            <BusinessInput
              editable={!busy}
              accessibilityLabel="Nombre de la imagen"
              value={title}
              onChangeText={rename}
              maxLength={64}
              placeholder="Ej. Caja de regalo de diciembre"
            />
          </Field>
          <Text style={s.small}>
            {canImprove(kind)
              ? "Elige la original o mejórala en tu teléfono. SOMA ajusta la copia a 675 kB como máximo."
              : kind === "logo"
                ? "PNG o JPEG sin recorte de hasta 675 kB."
                : "Hasta 675 kB."}{" "}
            La imagen queda en la biblioteca aunque descartes los cambios de la tienda.
          </Text>
          <PrimaryButton
            label={target ? "Subir y usar en el borrador" : "Subir desde la galería"}
            busy={busy}
            onPress={() => upload()}
          />
          {legacyLogo && (
            <GhostButton label="Copiar el logo guardado" disabled={busy} onPress={() => upload(true)} />
          )}
        </>
      ) : (
        <>
          <PrimaryButton
            label="Añadir imagen"
            disabled={busy || (page?.count ?? 0) >= 128}
            onPress={() => {
              add(true);
              report("");
            }}
          />
          {page?.count === 128 && (
            <Text style={s.small}>Biblioteca llena. Elimina una imagen sin uso para añadir otra.</Text>
          )}
          <BusinessInput
            accessibilityLabel="Buscar imágenes"
            placeholder="Buscar por nombre"
            value={query}
            maxLength={64}
            onChangeText={(text) => {
              move(0);
              search(text);
            }}
          />
          <Chips
            items={filters({ all: "Todas", favorites: "Favoritas", ...labels, unused: "Sin usar" })}
            selected={filter}
            onPick={(key) => {
              move(0);
              choose(key);
            }}
          />
          {!page && !error && <ActivityIndicator />}
          {page && !page.total && (
            <Text style={s.text}>
              {page.count
                ? "Prueba otro nombre o filtro."
                : "Empieza con tu logo o una foto del negocio. Para mostrarla en la página, elígela desde la portada, la marca o una ficha y guarda los cambios."}
            </Text>
          )}
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 18 }}
          >
            {page?.items.map((asset) => (
              <Tap
                accessibilityRole="button"
                accessibilityLabel={asset.title}
                key={asset.id}
                style={{ width: "48%", gap: 5 }}
                onPress={() => {
                  view(asset);
                  rename(asset.title);
                }}
              >
                <Picture asset={asset} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {asset.favorite && <Ionicons name="star" size={16} color={brand.gold} />}
                  <Text numberOfLines={2} style={[s.label, { flex: 1 }]}>
                    {asset.title}
                  </Text>
                </View>
                <Text style={s.small}>
                  {asset.used
                    ? "En catálogo"
                    : protectedIds.has(asset.id)
                      ? "En borrador"
                      : labels[asset.kind]}
                </Text>
              </Tap>
            ))}
          </View>
          {page && page.total > 12 && (
            <>
              <Text style={s.small}>
                {offset + 1}–{offset + page.items.length} de {page.total}
              </Text>
              {offset > 0 && <GhostButton label="Anterior" onPress={() => move(offset - 12)} />}
              {offset + 12 < page.total && (
                <GhostButton label="Siguiente" onPress={() => move(offset + 12)} />
              )}
            </>
          )}
        </>
      )}
      <FormError text={error} />
      {!!error && !active && !adding && <GhostButton label="Reintentar" onPress={reset} />}
      {(active || adding) && <GhostButton label="Volver a la biblioteca" disabled={busy} onPress={back} />}
    </Sheet>
  );
}
