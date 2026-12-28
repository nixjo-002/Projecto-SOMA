import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Card, Eyebrow, s } from "../member/ui";
import { Chips, Field, GhostButton } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { completeSection, moveEntry, type StoreSection } from "./catalog";
import type { Product } from "./model";
import SomaDialog from "../components/SomaDialog";

const names = { featured: "Destacados", banner: "Banner", carousel: "Carrusel", gallery: "Galería" };
const hints = {
  featured: "Elige productos para abrir sus fichas desde la portada.",
  banner: "Una imagen con un mensaje y un enlace al catálogo.",
  carousel: "Elige de dos a seis imágenes para deslizar.",
  gallery: "Elige hasta seis imágenes para verlas en conjunto.",
};

export function SectionEditor({
  blocks,
  change,
  ids,
  products,
  images,
  choose,
  busy,
}: {
  blocks: StoreSection[];
  change: (next: StoreSection[]) => void;
  ids: string[];
  products: Product[];
  images: Record<string, string>;
  choose: (apply: (id: string) => void) => void;
  busy: boolean;
}) {
  const [active, select] = useState(-1);
  const [error, report] = useState("");
  const [confirm, ask] = useState(false);
  const block = blocks[active];
  function edit(index: number) {
    select(index);
    report("");
  }
  function patch(values: Partial<StoreSection>) {
    change(blocks.map((item, i) => (i === active ? { ...item, ...values } : item)));
    report("");
  }
  function insert(id: string) {
    if (block.refs.includes(id)) {
      report("Ya elegiste esta imagen.");
      return;
    }
    patch({ refs: [...block.refs, id] });
  }
  function order(index: number, refs: boolean) {
    const list = refs ? block.refs : blocks;
    if (list.length < 2) return null;
    return (
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[-1, 1].map((step) => (
          <View key={step} style={{ flex: 1 }}>
            <GhostButton
              label={step === 1 ? "Bajar" : "Subir"}
              disabled={busy || index + step < 0 || index + step >= list.length}
              onPress={() =>
                refs
                  ? patch({ refs: moveEntry(block.refs, index, step) })
                  : change(moveEntry(blocks, index, step))
              }
            />
          </View>
        ))}
      </View>
    );
  }
  if (!block)
    return (
      <>
        <Card>
          <Eyebrow>Secciones · {blocks.length} de 6</Eyebrow>
          <Text style={s.text}>
            Aparecen en este orden entre la portada y el catálogo. La vista previa muestra las secciones
            completas.
          </Text>
          {blocks.length < 6 && (
            <Field label="Añadir sección">
              <Chips
                items={Object.entries(names).map(([key, label]) => ({ key, label }))}
                onPick={(key) => {
                  const kind = key as StoreSection["kind"];
                  change([
                    ...blocks,
                    { kind, title: kind === "featured" ? "Destacados" : "", text: "", refs: [] },
                  ]);
                  edit(blocks.length);
                }}
              />
            </Field>
          )}
        </Card>
        {blocks.map((item, i) => (
          <Card key={i}>
            <Eyebrow>
              {i + 1} · {names[item.kind]}
            </Eyebrow>
            <Text style={s.label}>{item.title.trim() || hints[item.kind]}</Text>
            <Text style={s.small}>
              {completeSection(item, ids)
                ? item.refs.length + (item.kind === "featured" ? " productos" : " imágenes")
                : "Pendiente de completar"}
            </Text>
            {order(i, false)}
            <GhostButton disabled={busy} label="Editar sección" onPress={() => edit(i)} />
          </Card>
        ))}
      </>
    );
  const featured = block.kind === "featured";
  const max = block.kind === "banner" ? 1 : 6;
  const available = ids.filter((id) => !block.refs.includes(id));
  return (
    <Card>
      <Eyebrow>
        {active + 1} · {names[block.kind]}
      </Eyebrow>
      <Text style={s.text}>{hints[block.kind]}</Text>
      <Field label="Título">
        <BusinessInput
          editable={!busy}
          accessibilityLabel="Título de la sección"
          maxLength={64}
          value={block.title}
          onChangeText={(title) => patch({ title })}
        />
      </Field>
      <Field label="Mensaje opcional">
        <BusinessInput
          editable={!busy}
          accessibilityLabel="Mensaje de la sección"
          multiline
          maxLength={180}
          value={block.text}
          onChangeText={(text) => patch({ text })}
        />
      </Field>
      {block.refs.map((id, i) => (
        <View key={id} style={{ gap: 5 }}>
          {featured ? (
            <Text style={s.label}>
              {ids.includes(id)
                ? products.find((p) => p.id === id)?.name
                : "Fuera del catálogo · Quita o sustituye este producto"}
            </Text>
          ) : (
            <Image
              accessibilityLabel={"Imagen " + (i + 1)}
              source={{ uri: "data:image/webp;base64," + images[id] }}
              resizeMode="contain"
              style={{ height: 110, width: "100%", borderRadius: 12 }}
            />
          )}
          {order(i, true)}
          <GhostButton
            disabled={busy}
            label={featured ? "Quitar producto" : "Quitar imagen"}
            onPress={() => patch({ refs: block.refs.filter((ref) => ref !== id) })}
          />
        </View>
      ))}
      {block.refs.length < max &&
        (featured ? (
          available.length ? (
            <Field label="Añadir producto">
              <Chips
                items={available.map((key) => ({
                  key,
                  label: products.find((p) => p.id === key)?.name ?? "Producto",
                }))}
                onPick={insert}
              />
            </Field>
          ) : (
            !ids.length && <Text style={s.small}>Incluye primero una ficha en Productos.</Text>
          )
        ) : (
          <GhostButton label="Añadir desde biblioteca" disabled={busy} onPress={() => choose(insert)} />
        ))}
      {!!error && <Text style={s.small}>{error}</Text>}
      <GhostButton label="Volver a secciones" disabled={busy} onPress={() => edit(-1)} />
      <GhostButton label="Retirar sección" disabled={busy} onPress={() => ask(true)} />
      <SomaDialog
        spec={
          confirm
            ? {
                title: "Retirar sección",
                message: "Las imágenes y productos se conservarán. Guarda la página para aplicar el cambio.",
                actions: [
                  { label: "Cancelar", tone: "cancel" },
                  {
                    label: "Retirar",
                    tone: "danger",
                    onPress: () => {
                      change(blocks.filter((_, i) => i !== active));
                      edit(-1);
                    },
                  },
                ],
              }
            : null
        }
        onClose={() => ask(false)}
      />
    </Card>
  );
}
