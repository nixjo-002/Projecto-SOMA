import { ActionButton } from "../components/ActionButton";
import { BusinessInput } from "./BusinessInput";
import { changeLabel, currentIds } from "./offerHistory";
import { IconPicker } from "./IconPicker";
import { knownIcon } from "./itemMatching";
import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ItemIcon } from "./ItemIcon";
import { Photo, pickPhoto } from "./Photo";
import { brand } from "../brand";
import { ProductEstimate } from "./ProductEstimate";
import { RecipeEditor } from "./RecipeEditor";
import { Choice } from "./Browse";
import SomaDialog from "../components/SomaDialog";
import { useMovementDraft } from "../updateAccess";
import { FieldIssue, readAmount, requiredText } from "./editorFields";
import { useState, useMemo, useRef } from "react";
import { Image, Text, View, type ScrollView, type TextInput } from "react-native";
import { api, type Session } from "../api";
import { s } from "../member/ui";
import { Sheet, Chips, Field, FormError, PrimaryButton, GhostButton } from "../member/finance/kit";
import {
  type Product,
  type Offer,
  type Quote,
  type Workshop,
  unitPrice,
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
  variantOf?: Product;
  recipe?: string;
  original?: Recipe;
  prior?: Offer;
  ingredient?: string;
  icon?: string | null;
  unit?: string;
  history?: Quote;
  forOrder?: boolean;
  perServing?: { name: string; list: number; created: (product: Product) => void };
};
type Props = {
  continueOrder?: (quote: Workshop["quotes"][number]) => void;
  edit: Edit;
  data: Workshop | null;
  session: Session;
  close: () => void;
  saved: () => void;
};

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
function ItemEditor({ edit, data, session, close, saved, continueOrder }: Props) {
  const { kind, product, history } = edit;
  useMovementDraft(!history);
  const editingProduct = kind === "product" ? product : undefined;
  const previous = editingProduct;
  const base = previous ?? edit.variantOf;
  const referencePrice = product?.price ?? edit.variantOf?.price;
  const [picking, setPicking] = useState(false);
  const [removePhoto, setRemovePhoto] = useState(false);
  const source = data?.recipes.find((r) => r.id === product?.recipe);
  const [fields, setFields] = useState<Record<string, string>>({
    icon: knownIcon(base?.icon ?? edit.icon) ?? "",
    size: edit.prior ? String(edit.prior.size) : "",
    supplier: edit.prior?.supplier ?? "",
    unit: edit.unit ?? "g",
    name: base?.name ?? edit.ingredient ?? edit.perServing?.name ?? "",
    recipe: base?.recipe ?? edit.recipe ?? "",
    portions: String(base?.portions ?? 1),
    packaging: ((base?.packaging ?? 0) / 100).toFixed(2),
    price:
      referencePrice !== undefined
        ? (referencePrice / 100).toFixed(2)
        : edit.perServing
          ? (edit.perServing.list / 100).toFixed(2)
          : "",
    quantity: "1",
    goal: "30",
  });
  const selectedRecipe = data?.recipes.find((r) => r.id === fields.recipe);
  const current = useMemo(
    () => (kind === "quote" && !history ? currentIds(data?.offers ?? []) : new Set<string>()),
    [kind, history, data?.offers],
  );
  const [offers, setOffers] = useState(source?.ingredients.map((i) => i.id) ?? []);
  const available = fields.available ?? "";
  const inputs = useRef<Record<string, TextInput | null>>({});
  const scroll = useRef<ScrollView>(null);
  const form = useRef<View>(null);
  function revealIssue(key: string) {
    const input = inputs.current[key];
    if (!form.current || !input?.isFocused()) return;
    // Android desplaza solo el control. Deja sitio para su etiqueta y el aviso.
    input.measureLayout(form.current, (_, y) => {
      if (input.isFocused()) scroll.current?.scrollTo({ y: Math.max(0, y - 94), animated: false });
    });
  }
  const [issue, setIssue] = useState<FieldIssue>();
  const order =
    kind === "offer"
      ? edit.prior
        ? ["cents"]
        : ["name", "supplier", "size", "cents"]
      : kind === "product"
        ? edit.perServing
          ? ["name", "packaging", "price"]
          : ["name", "portions", "packaging", "price"]
        : kind === "quote"
          ? ["quantity", "price", "goal", "available"]
          : ["name"];
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState("");
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Quote | undefined>(history);
  const [initial] = useState({ fields, offers });
  const [discard, askDiscard] = useState(false);
  function exit() {
    if (!history && (initial.fields !== fields || initial.offers !== offers || photo || removePhoto))
      askDiscard(true);
    else close();
  }
  function update(key: string, value: string) {
    if (issue?.key === key) setIssue(undefined);
    setFields({ ...fields, [key]: value });
    setPreview(undefined);
    setError("");
  }
  function field(key: string, label: string, type: "text" | "number" | "money" = "text", hint?: string) {
    const next = order[order.indexOf(key) + 1];
    const warning = issue?.key === key ? issue.message : undefined;
    return (
      <Field label={label} error={warning} hint={hint}>
        <BusinessInput
          currency={type === "money"}
          placeholder={type === "money" ? "0.00" : undefined}
          ref={(node) => {
            inputs.current[key] = node;
          }}
          accessibilityLabel={label}
          accessibilityHint={warning}
          invalid={!!warning}
          value={fields[key] ?? ""}
          onChangeText={(v) => update(key, v)}
          maxLength={90}
          returnKeyType={next ? "next" : "done"}
          submitBehavior={next ? "submit" : "blurAndSubmit"}
          onSubmitEditing={next ? () => inputs.current[next]?.focus() : undefined}
          selectTextOnFocus={type !== "text"}
          keyboardType={type === "money" ? "decimal-pad" : type === "number" ? "number-pad" : "default"}
        />
      </Field>
    );
  }
  const required = (key: string) => requiredText(key, fields[key]);
  const usd = (key: string, min = 0) => readAmount(key, fields[key], true, min);
  const count = (key: string, min = 1, max = 10000) => readAmount(key, fields[key], false, min, max);
  async function choose() {
    try {
      setError("");
      const image = await pickPhoto();
      if (!image) return;
      setPhoto(image);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer la imagen.");
    }
  }
  async function submit() {
    if (sending.current) return;
    sending.current = true;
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
            icon: fields.icon || undefined,
            supplier: required("supplier"),
            unit: fields.unit,
            size: count("size", 1, 10000000),
            cents: usd("cents", 1),
          });
          break;
        case "product": {
          if (edit.variantOf && required("name").toLowerCase() === edit.variantOf.name.trim().toLowerCase())
            throw new FieldIssue("name", "Distingue esta variante por tamaño, sabor o presentación.");
          if (edit.variantOf && !fields.recipe) throw new Error("Elige una receta para esta variante.");
          const body = {
            previous: editingProduct?.id,
            removePhoto,
            name: required("name"),
            icon: fields.icon || undefined,
            recipe: fields.recipe || undefined,
            portions: count("portions"),
            packaging: usd("packaging"),
            price: usd("price", 1),
            photo,
          };
          const created = await api<Pick<Product, "id" | "family" | "revision">>(
            "business/products",
            session,
            body,
          );
          if (edit.perServing) {
            edit.perServing.created({
              ...created,
              name: body.name,
              price: body.price,
              portions: body.portions,
              packaging: body.packaging,
              icon: body.icon,
              recipe: body.recipe ?? null,
              pictured: !!photo,
            });
            return;
          }
          break;
        }
        case "link":
          if (!fields.recipe?.trim()) throw new Error("Elige una receta.");
          await api("business/products/" + product!.id + "/link", session, { recipe: fields.recipe.trim() });
          break;
        case "quote": {
          const quantity = count("quantity");
          const price = usd("price", 1);
          const goal = count("goal", 0, 99);
          if (available) readAmount("available", available);
          const quote = await api<Quote & { id?: string; created_at?: string }>("business/quotes", session, {
            product: product!.id,
            offers,
            quantity,
            price,
            goal,
            save: !!preview,
          });
          if (!preview) {
            setPreview(quote);
            return;
          }
          if (edit.forOrder && continueOrder && quote.id && quote.created_at) {
            const { id, created_at, ...snapshot } = quote;
            continueOrder({ id, created_at, snapshot });
            return;
          }
        }
      }
      saved();
    } catch (e) {
      if (e instanceof FieldIssue) {
        setIssue(e);
        requestAnimationFrame(() => {
          inputs.current[e.key]?.focus();
          requestAnimationFrame(() => revealIssue(e.key));
        });
      } else setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const iconKind = kind === "offer" ? "supply" : "product";
  if (picking)
    return (
      <IconPicker
        name={fields.name}
        kind={iconKind}
        selected={knownIcon(fields.icon)}
        close={() => setPicking(false)}
        pick={(key) => {
          if (fields.icon !== (key ?? "")) update("icon", key ?? "");
          setPicking(false);
        }}
      />
    );
  return (
    <Sheet
      pageKey={preview ? "review" : "edit"}
      scrollRef={scroll}
      onResize={issue ? () => requestAnimationFrame(() => revealIssue(issue.key)) : undefined}
      visible
      fullHeight={kind === "quote"}
      title={
        preview && !history
          ? "Revisar cotización"
          : edit.forOrder
            ? "Cotizar pedido"
            : history
              ? "Cotización guardada"
              : previous
                ? "Editar producto"
                : edit.prior
                  ? "Actualizar precio"
                  : edit.variantOf
                    ? "Crear variante"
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
        <View ref={form} collapsable={false} pointerEvents={busy ? "none" : "auto"} style={{ gap: 14 }}>
          {edit.variantOf && (
            <Text style={s.text}>
              Partes de {edit.variantOf.name}. Ajusta el nombre, la receta y el precio. En Mi página puedes
              reunir ambas opciones en una ficha compartida.
            </Text>
          )}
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
          {kind === "shop" && field("name", "Nombre del negocio")}
          {(kind === "offer" || kind === "product") && (
            <View style={[s.row, { alignItems: "flex-start" }]}>
              {photo ? (
                <Image
                  accessibilityLabel="Nueva foto"
                  source={{ uri: "data:image/jpeg;base64," + photo }}
                  style={{ width: 74, height: 74, borderRadius: 18 }}
                />
              ) : editingProduct?.pictured && !removePhoto ? (
                <Photo session={session} id={editingProduct.id} size={74} />
              ) : (
                <Tap
                  accessibilityRole="button"
                  accessibilityLabel="Cambiar ilustración"
                  onPress={() => setPicking(true)}
                  style={{ padding: 5, borderRadius: 18, backgroundColor: brand.paper }}
                >
                  <ItemIcon name={fields.name} icon={fields.icon} kind={iconKind} size={64} />
                  <View
                    style={{
                      position: "absolute",
                      bottom: 0,
                      right: 0,
                      backgroundColor: brand.forest,
                      borderRadius: 14,
                      padding: 5,
                    }}
                  >
                    <Ionicons name="pencil" size={14} color="white" />
                  </View>
                </Tap>
              )}
              <View style={{ flex: 1 }}>
                {edit.prior ? (
                  <View style={{ gap: 4 }}>
                    <Text style={s.title}>{edit.prior.name}</Text>
                    <Text style={s.text}>
                      {edit.prior.supplier} · {edit.prior.size} {edit.prior.unit}
                    </Text>
                  </View>
                ) : (
                  field("name", kind === "offer" ? "Nombre del insumo" : "Nombre del producto")
                )}
              </View>
            </View>
          )}
          {kind === "product" && (
            <View style={{ borderBottomWidth: 1, borderColor: brand.line, paddingBottom: 4 }}>
              {editingProduct?.pictured && !photo && (
                <Text style={s.small}>
                  {removePhoto ? "La nueva versión quedará sin foto." : "Se conservará la foto actual."}
                </Text>
              )}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {!photo && !editingProduct?.pictured && (
                  <View style={{ flexGrow: 1, flexBasis: 145 }}>
                    <ActionButton
                      variant="text"
                      icon="color-palette-outline"
                      label="Ilustración"
                      onPress={() => setPicking(true)}
                    />
                  </View>
                )}
                <View style={{ flexGrow: 1, flexBasis: 145 }}>
                  <ActionButton
                    variant="text"
                    icon="camera-outline"
                    label={photo || editingProduct?.pictured ? "Cambiar foto" : "Agregar foto"}
                    onPress={choose}
                  />
                </View>
              </View>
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
            </View>
          )}
          {kind === "offer" && (
            <>
              {edit.prior ? (
                <Text style={s.text}>
                  Precio anterior · {money(edit.prior.cents)}. Se conservará en el historial.
                </Text>
              ) : (
                <>
                  {field(
                    "supplier",
                    "Proveedor",
                    "text",
                    "La tienda o persona que te vende este ingrediente.",
                  )}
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
                  {field("size", "Cantidad total del paquete (" + fields.unit + ")", "number")}
                </>
              )}
              {field(
                "cents",
                edit.prior ? "Nuevo precio del paquete (USD)" : "Precio del paquete (USD)",
                "money",
              )}
              {/^\d+$/.test(fields.size ?? "") &&
                Number(fields.size) > 0 &&
                Number(fields.cents?.replace(",", ".")) > 0 &&
                /^\d+([.,]\d{1,2})?$/.test(fields.cents ?? "") && (
                  <View style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 4 }}>
                    <Text style={s.small}>Precio comparable</Text>
                    <Text style={s.title}>
                      {unitPrice({
                        cents: Math.round(Number(fields.cents.replace(",", ".")) * 100),
                        size: Number(fields.size),
                        unit: fields.unit,
                      })}
                    </Text>
                    {edit.prior && (
                      <Text style={s.label}>
                        {changeLabel(
                          Math.round(Number(fields.cents.replace(",", ".")) * 100),
                          edit.prior.cents,
                        )}
                      </Text>
                    )}
                  </View>
                )}
              {edit.prior ? (
                <Text style={s.small}>Las recetas y cotizaciones guardadas conservarán sus costos.</Text>
              ) : (
                <Text style={s.small}>
                  {fields.unit === "g"
                    ? "1 kg equivale a 1000 g. "
                    : fields.unit === "ml"
                      ? "1 litro equivale a 1000 ml. "
                      : "En una docena hay 12 unidades. "}
                  Guardar el precio no suma existencias. Cuando compres, registra la entrada en Inventario.
                </Text>
              )}
            </>
          )}
          {edit.perServing && (
            <Text style={s.text}>
              Se vinculará a {edit.perServing.name}. Cada producto equivale a una porción. El descuento solo
              se aplica a la cotización.
            </Text>
          )}
          {!edit.perServing && (kind === "product" || kind === "link") && (
            <Field
              label="¿Cómo preparas este producto?"
              hint="Elige la receta de una tanda. Puedes usar la misma receta para vender unidades y cajas."
            >
              <Choice
                items={[
                  ...(kind === "product" && !edit.variantOf
                    ? [{ key: "", label: editingProduct?.recipe ? "Dejar sin receta" : "Vincular después" }]
                    : []),
                  ...recipeChoices(data?.recipes ?? [], fields.recipe),
                ]}
                selected={fields.recipe}
                onPick={(v) => update("recipe", v)}
              />
              {selectedRecipe && (
                <>
                  <Text style={s.label}>
                    {selectedRecipe.name} · Rinde {selectedRecipe.portions} porciones
                  </Text>
                  <Text style={s.small}>
                    {selectedRecipe.ingredients.length} ingredientes · {selectedRecipe.active} min de trabajo
                    · {selectedRecipe.waiting} min de espera
                  </Text>
                </>
              )}
            </Field>
          )}
          {kind === "link" && selectedRecipe && product && (
            <ProductEstimate
              session={session}
              recipe={selectedRecipe}
              portions={String(product.portions)}
              packaging={(product.packaging / 100).toFixed(2)}
              price={(product.price / 100).toFixed(2)}
            />
          )}
          {kind === "product" && (
            <>
              {!edit.perServing &&
                field(
                  "portions",
                  "Porciones por producto",
                  "number",
                  "Si vendes una caja de 4 brownies, escribe 4. Si vendes uno suelto, escribe 1.",
                )}
              {field(
                "packaging",
                "Empaque por producto (USD)",
                "money",
                "Suma caja, bolsa y etiqueta para una unidad de venta.",
              )}
              {field(
                "price",
                edit.perServing ? "Precio de catálogo (USD)" : "Precio de venta (USD)",
                "money",
              )}
              {selectedRecipe && (
                <ProductEstimate
                  session={session}
                  recipe={selectedRecipe}
                  portions={fields.portions}
                  packaging={fields.packaging}
                  price={fields.price}
                />
              )}
            </>
          )}
          {kind === "quote" && (
            <>
              {!preview && (
                <>
                  <View style={s.row}>
                    {product!.pictured ? (
                      <Photo size={62} id={product!.id} session={session} />
                    ) : (
                      <ItemIcon icon={product!.icon} name={product!.name} />
                    )}
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>{product!.name}</Text>
                      <Text style={s.text}>Precio de lista · {money(product!.price)}</Text>
                    </View>
                  </View>
                  {field("quantity", "Cantidad de productos", "number")}
                  {field("price", "Precio por producto (USD)", "money")}
                  {field(
                    "goal",
                    "Margen objetivo (%)",
                    "number",
                    "Con un margen del 30 %, buscas que te queden $3 de cada $10 de venta después de cubrir los costos calculados.",
                  )}
                  {field("available", "Minutos disponibles (opcional)", "number")}
                  {source?.ingredients.map((line, i) => (
                    <Field key={i} label={line.name + " · " + line.quantity + " " + line.unit + " por tanda"}>
                      <Choice
                        items={data!.offers
                          .filter(
                            (o) =>
                              (o.id === line.id || current.has(o.id)) &&
                              o.unit === line.unit &&
                              o.name.toLowerCase() === line.name.toLowerCase(),
                          )
                          .map((o) => ({
                            key: o.id,
                            label: (current.has(o.id) ? "" : "Precio de la receta · ") + offerLabel(o),
                          }))}
                        selected={offers[i]}
                        onPick={(id) => {
                          setOffers(offers.map((x, j) => (i === j ? id : x)));
                          setPreview(undefined);
                        }}
                      />
                    </Field>
                  ))}
                </>
              )}
              {preview && (
                <>
                  <Text style={s.label}>
                    {preview.quantity} × {money(preview.price)} · {preview.minutes} min de producción
                  </Text>
                  <Result q={preview} />
                  {!!available && (
                    <Text style={preview.minutes > Number(available) ? s.fine : s.label}>
                      {preview.minutes > Number(available)
                        ? "Faltan " + (preview.minutes - Number(available)) + " min para completar el pedido."
                        : "La preparación cabe en el tiempo disponible."}
                    </Text>
                  )}
                  {preview.suggested > preview.price && preview.suggested <= 10000000 && (
                    <GhostButton
                      label={"Probar " + money(preview.suggested) + " para alcanzar la meta"}
                      onPress={() => update("price", (preview.suggested / 100).toFixed(2))}
                    />
                  )}
                </>
              )}
            </>
          )}
          {edit.forOrder && preview && (
            <Text style={s.small}>
              Se guardará la cotización. Confirmarás el pedido después de elegir cliente y entrega.
            </Text>
          )}
          {!!error && <FormError text={error} />}
          <PrimaryButton
            label={
              edit.perServing
                ? "Guardar producto y revisar cotización"
                : previous
                  ? "Guardar versión " + (previous.revision + 1)
                  : kind === "quote"
                    ? preview
                      ? edit.forOrder
                        ? "Guardar y elegir cliente"
                        : "Guardar cotización"
                      : "Calcular"
                    : kind === "shop"
                      ? "Crear mi negocio"
                      : "Guardar"
            }
            onPress={submit}
            disabled={kind === "link" && !fields.recipe}
            busy={busy}
          />
          {preview && (
            <GhostButton label="Ajustar cotización" disabled={busy} onPress={() => setPreview(undefined)} />
          )}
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
