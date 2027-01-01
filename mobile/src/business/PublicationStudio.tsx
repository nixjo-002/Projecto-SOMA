import { useEffect, useState } from "react";
import { ActivityIndicator, View, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import { s } from "../member/ui";
import { Sheet, Segmented, FormError, GhostButton } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { CatalogShare } from "./CatalogShare";
import { loadPosts, type Publication } from "./catalogPosts";
import type { Catalog } from "./catalog";

export function PublicationStudio({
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
  const [posts, setPosts] = useState<Publication[]>();
  const [error, fail] = useState("");
  const [kind, select] = useState<Publication["kind"]>("product");
  const [selected, open] = useState<Publication>();
  const [search, filter] = useState("");
  const [limit, more] = useState(12);
  const [loading, wait] = useState(true);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadPosts(link, catalog.version, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setPosts(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          fail("No se pudo consultar la tienda. Comprueba la conexión o actualiza el catálogo.");
      })
      .finally(() => { if (!controller.signal.aborted) wait(false); });
    return () => controller.abort();
  }, [link, catalog.version, attempt]);
  function refresh() {
    fail("");
    wait(true);
    retry((n) => n + 1);
  }
  if (selected)
    return (
      <CatalogShare
        post={selected}
        catalog={catalog}
        name={name}
        link={link}
        close={() => {
          open(undefined);
          refresh();
        }}
      />
    );
  const group = posts?.filter((row) => row.kind === kind);
  const visible = group?.filter((row) => row.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Sheet
      visible
      fullHeight
      title="Estudio de publicaciones"
      subtitle="Elige qué compartir de tu tienda guardada."
      onClose={close}
      pageKey={kind}
    >
      <Segmented
        value={kind}
        onChange={(next) => {
          filter("");
          more(12);
          select(next);
        }}
        options={[
          { value: "product", label: "Productos" },
          { value: "offer", label: "Ofertas" },
          { value: "news", label: "Novedades" },
        ]}
      />
      {loading && <ActivityIndicator accessibilityLabel="Actualizando publicaciones" />}
      {!!error && (
        <>
          <FormError text={error} />
          <GhostButton label="Reintentar" onPress={refresh} />
        </>
      )}
      {!group ? null : !group.length ? (
        <Text style={s.text}>
          {kind === "offer"
            ? "No hay ofertas vigentes. Crea una en Promociones y guarda los cambios."
            : kind === "news"
              ? "Añade un anuncio superior en Diseño o una sección de tipo banner con texto y guarda los cambios."
              : "Elige productos en tu catálogo y guarda los cambios."}
        </Text>
      ) : (
        <>
          {(group.length > 5 || !!search) && (
            <BusinessInput
              value={search}
              onChangeText={text => { filter(text); more(12); }}
              placeholder="Buscar por nombre"
              accessibilityLabel="Buscar publicación"
            />
          )}
          {!visible?.length && <Text style={s.text}>No encontramos coincidencias.</Text>}
          <View>
            {visible?.slice(0, limit).map((post) => (
              <Tap
                key={post.key}
                disabled={loading || !!error}
                accessibilityRole="button"
                accessibilityLabel={post.title + ", " + post.lead + ", " + post.detail}
                onPress={() => open(post)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 17,
                  borderBottomColor: brand.line,
                  borderBottomWidth: 1,
                }}
              >
                <View style={{ flex: 1, gap: 5 }}>
                  <Text style={typography.title}>{post.title}</Text>
                  {kind !== "news" && (
                    <Text style={[typography.label, { color: brand.forest }]}>{post.lead}</Text>
                  )}
                  <Text numberOfLines={2} style={s.small}>
                    {post.detail}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={brand.forest} />
              </Tap>
            ))}
          </View>
          {visible && visible.length > limit && (
            <GhostButton label={"Ver más · " + limit + " de " + visible.length} onPress={() => more(n => n + 12)} />
          )}
        </>
      )}
    </Sheet>
  );
}
