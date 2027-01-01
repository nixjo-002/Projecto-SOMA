import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { accessLost } from "../manage/usePanelRead";
import { api, type Session } from "../api";
import { brand, radius, space, typography } from "../brand";
import Tap from "../components/Tap";
import SomaDialog from "../components/SomaDialog";
import { s } from "../member/ui";
import { Field, FormError, GhostButton, PrimaryButton, Sheet } from "../member/finance/kit";
import { CatalogForm, CatalogField } from "./CatalogForm";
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
function Categories({
  selected,
  onPick,
  includeUnused = false,
}: {
  selected: string;
  onPick: (key: string) => void;
  includeUnused?: boolean;
}) {
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space.small }}
    >
      {filters(includeUnused ? { ...labels, unused: "Sin usar" } : labels).map(({ key, label }) => {
        const checked = key === selected;
        return (
          <Tap
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            onPress={() => onPick(key)}
            style={{
              width: key === "unused" ? "100%" : "48%",
              minHeight: 48,
              justifyContent: "center",
              alignItems: "center",
              paddingVertical: 6,
              borderRadius: radius.field,
              backgroundColor: checked ? brand.forest : brand.paper,
            }}
          >
            <Text
              style={[
                typography.caption,
                { fontWeight: "700", textAlign: "center", color: checked ? brand.surface : brand.ink },
              ]}
            >
              {label}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}
function Picture({ asset, large = false }: { asset: Asset; large?: boolean }) {
  return (
    <Image
      accessibilityLabel={asset.title}
      source={{ uri: "data:image/webp;base64," + asset.thumb }}
      resizeMode={large || asset.kind === "logo" ? "contain" : "cover"}
      style={{
        width: "100%",
        aspectRatio: large ? 1.25 : 1,
        borderRadius: large ? radius.card : 0,
        backgroundColor: brand.surface,
      }}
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
  const [page, setPage] = useState<Page & { request: string }>();
  const [query, search] = useState("");
  const [filter, choose] = useState("all");
  const [showFilters, toggleFilters] = useState(false);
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
  const request = JSON.stringify([query, filter, offset, reload]);
  const stale = page?.request !== request;
  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      () => {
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
            else setPage({ ...data, request });
          })
          .catch((e: Error) => {
            if (!live) return;
            if (accessLost(e)) setPage(undefined);
            report(e.message);
          });
      },
      query ? 250 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, filter, offset, session, request]);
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
    toggleFilters(false);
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
      if (action === "delete") {
        setPage(old => old && {
          ...old, items: old.items.filter(asset => asset.id !== active.id),
          count: old.count - 1, total: old.total - 1,
        });
      }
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
  const full = (page?.count ?? 0) >= 128;
  const empty = !stale && page?.count === 0 && !query && filter === "all";
  const openUpload = () => {
    add(true);
    report("");
  };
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
      title={active ? "Detalle de imagen" : adding ? "Añadir imagen" : "Mis imágenes"}
      subtitle={destination ? "Elige " + destination : page ? page.count + " de 128 imágenes" : undefined}
      footer={
        active && target ? (
          <PrimaryButton
            label={"Usar como " + destination}
            disabled={busy}
            onPress={() => selected(active.id, active.thumb)}
          />
        ) : undefined
      }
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
          <CatalogForm>
            <CatalogField
              label="Nombre de la imagen"
              editable={!busy}
              maxLength={64}
              value={title}
              onChangeText={rename}
            />
          </CatalogForm>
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
          <CatalogForm>
            <Field label="Categoría">
              <Categories selected={kind} onPick={(key) => category(key as Kind)} />
            </Field>
            <CatalogField
              label="Nombre para buscarla después"
              editable={!busy}
              accessibilityLabel="Nombre de la imagen"
              value={title}
              onChangeText={rename}
              maxLength={64}
              placeholder="Ej. Caja de regalo de diciembre"
            />
          </CatalogForm>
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
          {empty ? (
            <View style={{ alignItems: "center", paddingVertical: space.large, gap: space.page }}>
              <View
                style={{
                  backgroundColor: brand.goldWash,
                  borderRadius: 40,
                  width: 80,
                  height: 80,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="images-outline" size={36} color={brand.forestDeep} />
              </View>
              <Text style={[typography.title, { textAlign: "center" }]}>Tu primera imagen</Text>
              <Text style={[s.text, { textAlign: "center" }]}>
                {destination
                  ? "Sube una imagen para usarla como " + destination + "."
                  : "Guarda aquí tus fotos y tu logo. Podrás usarlos en la portada, en tus productos o en la tarjeta de tu negocio."}
              </Text>
              <View style={{ alignSelf: "stretch" }}>
                <PrimaryButton label="Añadir imagen" disabled={busy} onPress={openUpload} />
              </View>
            </View>
          ) : (
            <>
              <View style={[s.row, { gap: space.small }]}>
                <View
                  style={[
                    s.row,
                    {
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: brand.surface,
                      borderRadius: radius.field,
                      paddingHorizontal: space.medium,
                      gap: space.small,
                    },
                  ]}
                >
                  <Ionicons name="search-outline" size={19} color={brand.muted} />
                  <TextInput
                    accessibilityLabel="Buscar imágenes"
                    placeholder="Buscar fotos"
                    value={query}
                    placeholderTextColor={brand.muted}
                    maxLength={64}
                    underlineColorAndroid="transparent"
                    style={{ flex: 1, minWidth: 0, minHeight: 48, fontSize: 16, color: brand.ink }}
                    onChangeText={(text) => {
                      move(0);
                      search(text);
                    }}
                  />
                </View>
                <Tap
                  accessibilityLabel="Añadir imagen"
                  accessibilityRole="button"
                  disabled={busy || full || stale}
                  onPress={openUpload}
                  style={{
                    minHeight: 48,
                    width: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: full ? brand.muted : brand.forest,
                    borderRadius: radius.field,
                  }}
                >
                  <Ionicons name="add" size={26} color={brand.surface} />
                </Tap>
              </View>
              {full && (
                <Text style={s.small}>Biblioteca llena. Elimina una imagen sin uso para añadir otra.</Text>
              )}
              <View style={[s.row, { gap: 8, justifyContent: "space-between", flexWrap: "wrap" }]}>
                {filters({ all: "Todas", favorites: "Favoritas" }).map(({ key, label }) => (
                  <Tap
                    key={key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: key === filter }}
                    onPress={() => {
                      toggleFilters(false);
                      move(0);
                      choose(key);
                    }}
                    style={{
                      minHeight: 48,
                      justifyContent: "center",
                      borderBottomWidth: 3,
                      borderColor: filter === key ? brand.forest : "transparent",
                    }}
                  >
                    <Text style={[s.label, { color: filter === key ? brand.forest : brand.muted }]}>
                      {label}
                    </Text>
                  </Tap>
                ))}
                <Tap
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showFilters }}
                  onPress={() => toggleFilters(!showFilters)}
                  style={[s.row, { gap: 4, minHeight: 48 }]}
                >
                  <Ionicons name="options-outline" color={brand.forest} size={18} />
                  <Text style={[s.label, { color: brand.forest }]}>Filtros</Text>
                </Tap>
              </View>
              {showFilters ? (
                <CatalogForm>
                  <Categories
                    includeUnused
                    selected={filter}
                    onPick={(key) => {
                      move(0);
                      choose(key);
                      toggleFilters(false);
                    }}
                  />
                </CatalogForm>
              ) : (
                filter !== "all" &&
                filter !== "favorites" && (
                  <Tap
                    accessibilityRole="button"
                    accessibilityLabel="Quitar filtro"
                    onPress={() => {
                      move(0);
                      choose("all");
                    }}
                    style={[
                      s.row,
                      {
                        minHeight: 48,
                        paddingHorizontal: space.medium,
                        backgroundColor: brand.surface,
                        borderRadius: radius.field,
                      },
                    ]}
                  >
                    <Text style={[s.label, { flex: 1 }]}>
                      {filter === "unused" ? "Sin usar" : labels[filter as Kind]}
                    </Text>
                    <Ionicons name="close" size={18} color={brand.forest} />
                  </Tap>
                )
              )}
              {stale && !error && <ActivityIndicator accessibilityLabel="Actualizando imágenes" />}
              {stale && !!page && !!error && <Text style={s.small}>Se muestran los resultados anteriores.</Text>}
              {!stale && page && !page.total && (
                <>
                  <Text style={s.text}>No hay imágenes con esta búsqueda o filtro.</Text>
                  <GhostButton label="Ver todas las imágenes" onPress={reset} />
                </>
              )}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  rowGap: space.medium,
                }}
              >
                {page?.items.map((asset) => {
                  const state = asset.used
                    ? "En catálogo"
                    : protectedIds.has(asset.id)
                      ? "En borrador"
                      : labels[asset.kind];
                  return (
                    <Tap
                      key={asset.id}
                      disabled={stale}
                      accessibilityRole="button"
                      accessibilityLabel={[asset.title, state, asset.favorite ? "Favorita" : ""]
                        .filter(Boolean)
                        .join(" · ")}
                      style={{
                        width: "48%",
                        borderRadius: radius.card,
                        overflow: "hidden",
                        backgroundColor: brand.surface,
                      }}
                      onPress={() => {
                        view(asset);
                        rename(asset.title);
                      }}
                    >
                      <Picture asset={asset} />
                      {asset.favorite && (
                        <View
                          style={{
                            position: "absolute",
                            right: 8,
                            top: 8,
                            backgroundColor: brand.surface,
                            padding: 6,
                            borderRadius: 18,
                          }}
                        >
                          <Ionicons name="star" size={15} color={brand.gold} />
                        </View>
                      )}
                      <View style={{ padding: space.medium, gap: space.tight }}>
                        <Text numberOfLines={2} style={[s.label, { minHeight: 38, lineHeight: 19 }]}>
                          {asset.title}
                        </Text>
                        <Text style={s.small}>{state}</Text>
                      </View>
                    </Tap>
                  );
                })}
              </View>
            </>
          )}
          {!stale && page && page.total > 12 && (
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
      {!!error && !active && !adding && <GhostButton label="Reintentar" onPress={() => refresh(n => n + 1)} />}
      {(active || adding) && <GhostButton label="Volver a la biblioteca" disabled={busy} onPress={back} />}
    </Sheet>
  );
}
