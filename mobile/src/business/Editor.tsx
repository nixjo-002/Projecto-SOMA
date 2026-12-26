import { RecipeEditor } from "./RecipeEditor";
import { Choice } from "./Browse";
import SomaDialog from "../components/SomaDialog";
import { useMovementDraft } from "../updateAccess";
import { useState } from "react";
import { Image, Text, View } from "react-native";
import * as Picker from "expo-image-picker";
import { api, type Session } from "../api";
import { s } from "../member/ui";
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

export function Editor(props: Props) {
  if (props.edit.kind === "recipe" && props.data)
    return (
      <RecipeEditor
        data={props.data}
        session={props.session}
        original={props.edit.original}
        close={props.close}
        saved={props.saved}
      />
    );
  return <ItemEditor {...props} />;
}
function ItemEditor({ edit, data, session, close, saved }: Props) {
  const { kind, product, history } = edit;
  useMovementDraft(!history);
  const editingProduct = kind === "product" ? product : undefined;
  const previous = editingProduct;
  const [removePhoto, setRemovePhoto] = useState(false);
  const source = data?.recipes.find((r) => r.id === product?.recipe);
  const [fields, setFields] = useState<Record<string, string>>({
    unit: "g",
    name: previous?.name ?? edit.ingredient ?? "",
    recipe: editingProduct?.recipe ?? edit.recipe ?? "",
    portions: String(previous?.portions ?? 1),
    packaging: ((editingProduct?.packaging ?? 0) / 100).toFixed(2),
    price: product ? (product.price / 100).toFixed(2) : "",
    quantity: "1",
    goal: "30",
  });
  const [offers, setOffers] = useState(source?.ingredients.map((i) => i.id) ?? []);
  const [available, setAvailable] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Quote | undefined>(history);
  const [initial] = useState({ fields, offers });
  const [discard, askDiscard] = useState(false);
  function exit() {
    if (
      !history &&
      (initial.fields !== fields || initial.offers !== offers || photo || removePhoto || available)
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
      title={history ? "Cotización guardada" : previous ? "Editar producto" : titles[kind]}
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
              Vas a crear la versión {previous.revision + 1}. Las cotizaciones anteriores conservarán su
              precio y receta.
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
