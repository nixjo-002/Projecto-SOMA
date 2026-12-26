import { Choice } from "./Browse";
import SomaDialog from "../components/SomaDialog";
import { useMovementDraft } from "../updateAccess";
import { useState, useMemo } from "react";
import { Image, Text, View } from "react-native";
import * as Picker from "expo-image-picker";
import { api, type Session } from "../api";
import { s, Eyebrow } from "../member/ui";
import { Sheet, Chips, Field, FormError, TextBox, PrimaryButton, GhostButton } from "../member/finance/kit";
import {
  type Product,
  type Quote,
  type Workshop,
  numberField,
  offerLabel,
  money,
  recipeChoices,
  type Recipe,
} from "./model";
import { Result } from "./Result";

const titles = {
  shop: "Mi negocio",
  offer: "Registrar precio",
  recipe: "Nueva receta",
  product: "Nuevo producto",
  link: "Vincular receta",
  quote: "Cotizar",
};
export type Edit = {
  kind: keyof typeof titles;
  product?: Product;
  recipe?: string;
  original?: Recipe;
  ingredient?: string;
  history?: Quote;
};
type Props = { edit: Edit; data: Workshop | null; session: Session; close: () => void; saved: () => void };

export function Editor({ edit, data, session, close, saved }: Props) {
  const { kind, product, history } = edit;
  useMovementDraft(!history);
  const original = edit.original;
  const editingProduct = kind === "product" ? product : undefined;
  const previous = original ?? editingProduct;
  const [removePhoto, setRemovePhoto] = useState(false);
  const source = data?.recipes.find((r) => r.id === product?.recipe);
  const [fields, setFields] = useState<Record<string, string>>({
    unit: "g",
    name: previous?.name ?? edit.ingredient ?? "",
    recipe: editingProduct?.recipe ?? edit.recipe ?? "",
    portions: String(previous?.portions ?? 1),
    active: original ? String(original.active) : "",
    hourly: original ? (original.hourly / 100).toFixed(2) : "",
    steps: original?.steps ?? "",
    waiting: String(original?.waiting ?? 0),
    extras: ((original?.extras ?? 0) / 100).toFixed(2),
    packaging: ((editingProduct?.packaging ?? 0) / 100).toFixed(2),
    price: product ? (product.price / 100).toFixed(2) : "",
    quantity: "1",
    goal: "30",
  });
  const [offers, setOffers] = useState(source?.ingredients.map((i) => i.id) ?? []);
  const emptyLine = { offer: "", quantity: "", waste: "0" };
  const [lines, setLines] = useState(
    original?.ingredients.map((i) => ({
      offer: i.id,
      quantity: String(i.quantity),
      waste: String(i.waste ?? 0),
    })) ?? [emptyLine],
  );
  const [parts, setParts] = useState(
    original?.components?.map((i) => ({ recipe: i.recipe, quantity: String(i.quantity) })) ?? [],
  );
  const [available, setAvailable] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Quote | undefined>(history);
  const offerOptions = useMemo(
    () => data?.offers.map((o) => ({ key: o.id, label: o.name + " · " + offerLabel(o) })) ?? [],
    [data],
  );
  const [initial] = useState({ fields, lines, parts, offers });
  const [discard, askDiscard] = useState(false);
  function exit() {
    if (
      !history &&
      (initial.fields !== fields ||
        initial.lines !== lines ||
        initial.parts !== parts ||
        initial.offers !== offers ||
        photo ||
        removePhoto ||
        available)
    )
      askDiscard(true);
    else close();
  }
  function update(key: string, value: string) {
    setFields({ ...fields, [key]: value });
    setPreview(undefined);
    setError("");
  }
  function field(key: string, label: string, type: "text" | "number" | "money" | "steps" = "text") {
    return (
      <Field label={label}>
        <TextBox
          accessibilityLabel={label}
          value={fields[key] ?? ""}
          onChangeText={(v) => update(key, v)}
          multiline={type === "steps"}
          maxLength={type === "steps" ? 2000 : 90}
          keyboardType={type === "money" ? "decimal-pad" : type === "number" ? "number-pad" : "default"}
        />
      </Field>
    );
  }
  function required(key: string) {
    if (!fields[key]?.trim()) throw new Error("Completa el nombre y los datos requeridos.");
    return fields[key].trim();
  }
  const usd = (key: string, label: string, min = 0) => numberField(fields[key] ?? "", label, true, min);
  const count = (key: string, label: string, min = 1, max = 10000) =>
    numberField(fields[key] ?? "", label, false, min, max);
  async function choose() {
    try {
      setError("");
      const res = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.48,
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (res.canceled) return;
      const image = res.assets[0].base64;
      if (!image || image.length > 900000)
        throw new Error("Recorta la foto o elige una más pequeña (hasta 675 kB).");
      setPhoto(image);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer la imagen.");
    }
  }
  async function submit() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      switch (kind) {
        case "shop":
          await api("business", session, { name: required("name") });
          break;
        case "offer":
          await api("business/offers", session, {
            name: required("name"),
            supplier: required("supplier"),
            unit: fields.unit,
            size: count("size", "Presentación", 1, 10000000),
            cents: usd("cents", "Precio", 1),
          });
          break;
        case "recipe": {
          if (!lines.length && !parts.length)
            throw new Error("Agrega al menos un ingrediente o una subreceta.");
          if (parts.some((p) => !p.recipe)) throw new Error("Selecciona cada subreceta.");
          if (new Set(parts.map((p) => p.recipe)).size !== parts.length)
            throw new Error("Suma las porciones de la misma subreceta en una sola línea.");
          if (lines.some((l) => !l.offer)) throw new Error("Elige la oferta de cada ingrediente.");
          await api("business/recipes", session, {
            previous: original?.id,
            components: parts.map((p) => ({
              recipe: p.recipe,
              quantity: numberField(p.quantity, "Porciones de subreceta", false, 1, 10000),
            })),
            name: required("name"),
            portions: count("portions", "Rendimiento"),
            active: count("active", "Tiempo activo", 0, 10080),
            waiting: count("waiting", "Espera", 0, 10080),
            hourly: usd("hourly", "Valor de tu hora"),
            extras: usd("extras", "Otros costos"),
            steps: fields.steps ?? "",
            ingredients: lines.map((l) => ({
              offer: l.offer,
              waste: numberField(l.waste, "Merma", false, 0, 99),
              quantity: numberField(l.quantity, "Cantidad de insumo"),
            })),
          });
          break;
        }
        case "product":
          await api("business/products", session, {
            previous: editingProduct?.id,
            removePhoto,
            name: required("name"),
            recipe: fields.recipe || undefined,
            portions: count("portions", "Porciones"),
            packaging: usd("packaging", "Empaque"),
            price: usd("price", "Precio", 1),
            photo,
          });
          break;
        case "link":
          await api("business/products/" + product!.id + "/link", session, { recipe: required("recipe") });
          break;
        case "quote": {
          if (available) numberField(available, "Tiempo disponible");
          const quote = await api<Quote>("business/quotes", session, {
            product: product!.id,
            offers,
            price: usd("price", "Precio", 1),
            quantity: count("quantity", "Cantidad"),
            goal: count("goal", "Margen", 0, 99),
            save: !!preview,
          });
          if (!preview) {
            setPreview(quote);
            return;
          }
        }
      }
      saved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      visible
      fullHeight={kind === "quote"}
      title={
        history
          ? "Cotización guardada"
          : previous
            ? "Editar " + (original ? "receta" : "producto")
            : titles[kind]
      }
      subtitle={history?.product.name ?? product?.name ?? data?.shop.name}
      busy={busy}
      onClose={exit}
    >
      {history ? (
        <>
          <Text style={s.label}>
            {history.quantity} × {money(history.price)}
          </Text>
          <Result q={history} />
        </>
      ) : (
        <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 14 }}>
          {previous && (
            <Text style={s.text}>
              Vas a crear la versión {previous.revision + 1}.{" "}
              {original
                ? "Los productos y otras recetas conservarán su versión hasta que los edites."
                : "Las cotizaciones anteriores conservarán su precio y receta."}
            </Text>
          )}
          {kind === "shop" && (
            <Text style={s.text}>
              Crea tu espacio privado para calcular costos y cotizar en dólares. Los datos quedan separados de
              tus ahorros.
            </Text>
          )}
          {kind !== "quote" &&
            kind !== "link" &&
            field("name", kind === "offer" ? "Insumo" : kind === "shop" ? "Nombre del negocio" : "Nombre")}
          {kind === "offer" && (
            <>
              {field("supplier", "Proveedor")}
              <Field label="Unidad base">
                <Chips
                  items={[
                    { key: "g", label: "Gramos" },
                    { key: "ml", label: "Mililitros" },
                    { key: "u", label: "Unidades" },
                  ]}
                  selected={fields.unit}
                  onPick={(v) => update("unit", v)}
                />
              </Field>
              {field("size", "Cantidad en la presentación (" + fields.unit + ")", "number")}
              {field("cents", "Precio del paquete (USD)", "money")}
              {/^\d+$/.test(fields.size ?? "") &&
                Number(fields.size) > 0 &&
                /^\d+([.,]\d{1,2})?$/.test(fields.cents ?? "") && (
                  <Text style={s.label}>
                    {money(
                      (Number(fields.cents.replace(",", ".")) * 100 * (fields.unit === "u" ? 1 : 1000)) /
                        Number(fields.size),
                    )}{" "}
                    por {fields.unit === "u" ? "unidad" : fields.unit === "ml" ? "litro" : "kg"}
                  </Text>
                )}
              <Text style={s.small}>
                {fields.unit === "g"
                  ? "1 kg equivale a 1000 g. "
                  : fields.unit === "ml"
                    ? "1 litro equivale a 1000 ml. "
                    : "En una docena hay 12 unidades. "}
                Usa el mismo nombre y unidad para comparar proveedores.
              </Text>
            </>
          )}
          {kind === "recipe" && (
            <>
              <Eyebrow>Rendimiento e ingredientes</Eyebrow>
              {field("portions", "Porciones vendibles por tanda", "number")}
              {lines.map((line, index) => {
                const selected = data?.offers.find((o) => o.id === line.offer);
                function change(patch: Partial<typeof line>) {
                  setLines(lines.map((l, i) => (index === i ? { ...l, ...patch } : l)));
                }
                return (
                  <View key={index} style={{ gap: 10 }}>
                    <Eyebrow>Ingrediente {index + 1}</Eyebrow>
                    <Choice
                      hint="Buscar insumo o proveedor"
                      items={offerOptions}
                      selected={line.offer}
                      onPick={(offer) => change({ offer })}
                    />
                    <Field label={"Cantidad útil (" + (selected?.unit ?? "elige oferta") + ")"}>
                      <TextBox
                        accessibilityLabel={"Cantidad usada " + (index + 1)}
                        keyboardType="number-pad"
                        value={line.quantity}
                        onChangeText={(quantity) => change({ quantity })}
                      />
                    </Field>
                    <Field label="Merma del insumo (%)">
                      <TextBox
                        keyboardType="number-pad"
                        accessibilityLabel={"Merma " + (index + 1)}
                        value={line.waste}
                        onChangeText={(waste) => change({ waste })}
                      />
                    </Field>
                    {Number(line.waste) > 0 && Number(line.waste) < 100 && Number(line.quantity) > 0 && (
                      <Text style={s.small}>
                        Necesitas {((Number(line.quantity) * 100) / (100 - Number(line.waste))).toFixed(2)}{" "}
                        {selected?.unit} antes de la merma.
                      </Text>
                    )}
                    {(lines.length > 1 || parts.length > 0) && (
                      <GhostButton
                        label="Quitar ingrediente"
                        onPress={() => setLines(lines.filter((_, i) => i !== index))}
                      />
                    )}
                  </View>
                );
              })}
              {lines.length < 80 && (
                <GhostButton label="Agregar ingrediente" onPress={() => setLines([...lines, emptyLine])} />
              )}
              {parts.map((part, index) => {
                function change(patch: Partial<typeof part>) {
                  setParts(parts.map((p, i) => (index === i ? { ...p, ...patch } : p)));
                }
                return (
                  <View key={index} style={{ gap: 10 }}>
                    <Eyebrow>Subreceta {index + 1}</Eyebrow>
                    <Choice
                      items={recipeChoices(data!.recipes, part.recipe, original?.family)}
                      selected={part.recipe}
                      onPick={(recipe) => change({ recipe })}
                    />
                    <Field label="Porciones necesarias por tanda">
                      <TextBox
                        accessibilityLabel={"Porciones de subreceta " + (index + 1)}
                        keyboardType="number-pad"
                        value={part.quantity}
                        onChangeText={(quantity) => change({ quantity })}
                      />
                    </Field>
                    <GhostButton
                      label="Quitar subreceta"
                      onPress={() => setParts(parts.filter((_, i) => i !== index))}
                    />
                  </View>
                );
              })}
              {parts.length < 20 && data?.recipes.some((r) => r.family !== original?.family) && (
                <GhostButton
                  label="Agregar subreceta"
                  onPress={() => setParts([...parts, { recipe: "", quantity: "1" }])}
                />
              )}
              {parts.length > 0 && (
                <Text style={s.text}>
                  Registra solo el trabajo adicional. SOMA sumará las tandas y los tiempos de las subrecetas.
                </Text>
              )}
              <Eyebrow>Tiempo y costos por tanda</Eyebrow>
              {field("active", "Trabajo activo (min)", "number")}
              {field("hourly", "Valor de tu hora (USD)", "money")}
              {field("waiting", "Espera, horno o enfriado (min)", "number")}
              {field("extras", "Energía y otros costos por tanda (USD)", "money")}
              {field("steps", "Preparación (opcional)", "steps")}
            </>
          )}
          {(kind === "product" || kind === "link") && (
            <Field label="Receta">
              <Choice
                items={[
                  ...(kind === "product"
                    ? [{ key: "", label: editingProduct?.recipe ? "Dejar sin receta" : "Vincular después" }]
                    : []),
                  ...recipeChoices(data?.recipes ?? [], fields.recipe),
                ]}
                selected={fields.recipe}
                onPick={(v) => update("recipe", v)}
              />
            </Field>
          )}
          {kind === "product" && (
            <>
              {field("portions", "Porciones por producto (ej. caja de 6)", "number")}
              {field("packaging", "Empaque por producto (USD)", "money")}
              {field("price", "Precio de venta (USD)", "money")}
              {photo && (
                <Image
                  source={{ uri: "data:image/jpeg;base64," + photo }}
                  style={{ width: 120, height: 120, borderRadius: 16 }}
                />
              )}
              {editingProduct?.pictured && !photo && (
                <Text style={s.small}>
                  {removePhoto ? "La nueva versión quedará sin foto." : "Se conservará la foto actual."}
                </Text>
              )}
              <GhostButton
                label={photo || editingProduct?.pictured ? "Cambiar foto" : "Agregar foto"}
                onPress={choose}
              />
              {photo ? (
                <GhostButton label="Descartar foto nueva" onPress={() => setPhoto(undefined)} />
              ) : (
                editingProduct?.pictured && (
                  <GhostButton
                    label={removePhoto ? "Conservar foto" : "Quitar foto"}
                    onPress={() => setRemovePhoto(!removePhoto)}
                  />
                )
              )}
            </>
          )}
          {kind === "quote" && (
            <>
              {field("quantity", "Cantidad de productos", "number")}
              {field("price", "Precio por producto (USD)", "money")}
              {field("goal", "Margen objetivo (%)", "number")}
              <Field label="Minutos disponibles (opcional)">
                <TextBox
                  value={available}
                  accessibilityLabel="Minutos disponibles"
                  keyboardType="number-pad"
                  onChangeText={(v) => {
                    setAvailable(v);
                    setPreview(undefined);
                  }}
                />
              </Field>
              {source?.ingredients.map((line, i) => (
                <Field key={i} label={line.name + " · " + line.quantity + " " + line.unit + " por tanda"}>
                  <Choice
                    items={data!.offers
                      .filter((o) => o.unit === line.unit && o.name.toLowerCase() === line.name.toLowerCase())
                      .map((o) => ({ key: o.id, label: offerLabel(o) }))}
                    selected={offers[i]}
                    onPick={(id) => {
                      setOffers(offers.map((x, j) => (i === j ? id : x)));
                      setPreview(undefined);
                    }}
                  />
                </Field>
              ))}
              {preview && (
                <>
                  <Result q={preview} />
                  {!!available && (
                    <Text style={preview.minutes > Number(available) ? s.fine : s.label}>
                      {preview.minutes > Number(available)
                        ? "Faltan " + (preview.minutes - Number(available)) + " min para completar el pedido."
                        : "La preparación cabe en el tiempo disponible."}
                    </Text>
                  )}
                  {preview.suggested > 0 &&
                    preview.suggested !== preview.price &&
                    preview.suggested <= 10000000 && (
                      <GhostButton
                        label={"Probar " + money(preview.suggested)}
                        onPress={() => update("price", (preview.suggested / 100).toFixed(2))}
                      />
                    )}
                </>
              )}
            </>
          )}
          {!!error && <FormError text={error} />}
          <PrimaryButton
            label={
              previous
                ? "Guardar versión " + (previous.revision + 1)
                : kind === "quote"
                  ? preview
                    ? "Guardar cotización"
                    : "Calcular"
                  : kind === "shop"
                    ? "Crear mi negocio"
                    : "Guardar"
            }
            onPress={submit}
            disabled={kind === "link" && !fields.recipe}
            busy={busy}
          />
        </View>
      )}
      {discard && (
        <SomaDialog
          spec={{
            title: "¿Descartar los cambios?",
            message: "Si sales ahora se perderá lo que has escrito.",
            tone: "danger",
            actions: [
              { label: "Descartar cambios", tone: "danger", onPress: close },
              { label: "Seguir editando", tone: "cancel" },
            ],
          }}
          onClose={() => askDiscard(false)}
        />
      )}
    </Sheet>
  );
}
