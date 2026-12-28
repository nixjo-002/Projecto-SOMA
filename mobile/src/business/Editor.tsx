import { quoteCosts } from "./quoteCosts";
import { PreparationPicker } from "./PreparationPicker";
import { useCosts } from "./RecipeSimulator";
import {resaleEstimate,type ReceiptLine} from "./receivedStock";
import { resaleOptions } from "./counterSale";
import { todayEcuador } from "../member/finance/input";
import { presentation } from "./simulation";
import { Details } from "./Details";
import { ProductStart } from "./ProductStart";
import {
  quoteEntry,
  quoteTotals,
  saleUnit,
  presentationName,
  presentationDrafts,
  formats,
  orderSize,
  packSizes,
  quotable,
  type NextStep,
} from "./guidance";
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
import { ProductChoices } from "./OrderStart";
import { Choice } from "./Browse";
import SomaDialog from "../components/SomaDialog";
import { useMovementDraft } from "../updateAccess";
import { FieldIssue, readAmount, requiredText } from "./editorFields";
import { useState, useMemo, useRef } from "react";
import { Image, Text, View, type ScrollView, type TextInput } from "react-native";
import { api, type Session } from "../api";
import { s } from "../member/ui";
import { quoteDetails } from "./quoteDetails";
import { DateField, Sheet, Chips, Field, FormError, PrimaryButton, GhostButton } from "../member/finance/kit";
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
  direct?: boolean;
  cake?: boolean;
  recipeTemplate?: Recipe;
  received?:ReceiptLine;
  recipe?: string;
  original?: Recipe;
  prior?: Offer;
  ingredient?: string;
  icon?: string | null;
  unit?: string;
  history?: Quote;
  historyId?: string;
  retryPrice?: Pick<Quote, "price" | "quantity" | "goal">;
  forOrder?: boolean;
  quoteAfterLink?: boolean;
  perServing?: { name: string; list: number; created: (product: Product) => void };
};
type Props = {
  continueOrder?: (quote: Workshop["quotes"][number]) => void;
  edit: Edit;
  data: Workshop | null;
  session: Session;
  back?: () => void;
  close: () => void;
  saved: (next?: NextStep) => void;
  createRecipe?: () => void;
  forPurchase?: boolean;
  forOpening?: boolean;
  newSupply?: (o: Offer) => void;
};

export function Editor(props: Props) {
  const [chosen, choose] = useState<Product>();
  const [start, pick] = useState<Edit>();
  const e = props.edit;
  if (
    e.kind === "product" &&
    !e.direct &&
    !e.product &&
    !e.variantOf &&
    !e.recipe &&
    !e.perServing &&
    props.data &&
    props.createRecipe
  ) {
    if (start) return <ItemEditor {...props} edit={start} back={() => pick(undefined)} />;
    return (
      <ProductStart
        session={props.session}
        data={props.data}
        pick={pick}
        close={props.close}
        createRecipe={props.createRecipe}
      />
    );
  }
  if (props.edit.kind === "quote" && !props.edit.product && !props.edit.history && props.data) {
    if (chosen)
      return (
        <ItemEditor
          {...props}
          edit={quoteEntry(chosen, props.edit.forOrder)}
          back={() => choose(undefined)}
        />
      );
    return (
      <Sheet
        visible
        fullHeight
        title="¿Qué vas a cotizar?"
        subtitle="Elige la presentación que recibirá tu cliente."
        onClose={props.close}
      >
        <ProductChoices data={props.data} selectProduct={choose} />
      </Sheet>
    );
  }
  if (props.edit.kind === "recipe" && props.data)
    return (
      <RecipeEditor
        data={props.data}
        session={props.session}
        original={props.edit.original}
        cake={props.edit.cake}
        recipeTemplate={props.edit.recipeTemplate}
        close={props.close}
        saved={props.saved}
        supply={(done) => (
          <ItemEditor
            session={props.session}
            data={props.data}
            edit={{ kind: "offer" }}
            close={() => done()}
            saved={() => done()}
            newSupply={done}
          />
        )}
      />
    );
  return <ItemEditor {...props} />;
}
function ItemEditor({
  edit,
  data,
  session,
  close,
  back,
  saved,
  continueOrder,
  newSupply,
  forPurchase,
  forOpening,
}: Props) {
  const { kind, product, history } = edit;
  useMovementDraft(!history);
  const editingProduct = kind === "product" ? product : undefined;
  const previous = editingProduct;
  const base = previous ?? edit.variantOf;
  const referencePrice = edit.retryPrice?.price ?? product?.price ?? edit.variantOf?.price;
  const [picking, setPicking] = useState(false);
  const [removePhoto, setRemovePhoto] = useState(false);
  const source = data?.recipes.find((r) => r.id === product?.recipe);
  const [advanced, details] = useState(false);
  const initialRecipe = data?.recipes.find((r) => r.id === edit.recipe);
  const manual = edit.direct || (!!editingProduct && !base?.recipe && editingProduct.portions === 1);
  const preparation = !manual && kind === "product" && data?.activity === "preparations" && !edit.perServing;
  const [switchPresentation] = useState(presentationDrafts);
  const initialSize =
    edit.cake && initialRecipe
      ? String(initialRecipe.portions)
      : preparation && !base && initialRecipe && initialRecipe.portions > 1
        ? ""
        : String(base?.portions ?? 1);
  const [fields, setFields] = useState<Record<string, string>>({
    icon: knownIcon(base?.icon ?? edit.icon) ?? "",
    size: edit.prior ? String(edit.prior.size) : "",
    supplier: edit.prior?.supplier ?? "",
    unit: edit.unit ?? "g",
    name: base?.name ?? edit.ingredient ?? edit.perServing?.name ?? presentationName(initialRecipe, initialSize),
    recipe: base?.recipe ?? edit.recipe ?? "",
    stockOffer: edit.received?.offer ?? base?.stockOffer ?? "",
    portions: initialSize,
    packaging: ((base?.packaging ?? 0) / 100).toFixed(2),
    price:
      referencePrice !== undefined
        ? (referencePrice / 100).toFixed(2)
        : edit.perServing
          ? (edit.perServing.list / 100).toFixed(2)
          : "",
    quantity: String(edit.retryPrice?.quantity ?? 1),
    goal: String(edit.retryPrice?.goal ?? 30),
  });
  const selectedRecipe = data?.recipes.find((r) => r.id === fields.recipe);
  const sameSize = useMemo(
    () =>
      kind === "product" && selectedRecipe && !base && !edit.perServing
        ? quotable(data?.products ?? []).find(
            (p) => p.recipe === selectedRecipe.id && p.portions === Number(fields.portions),
          )
        : undefined,
    [kind, selectedRecipe, base, edit.perServing, data?.products, fields.portions],
  );
  const [pricing, setPricing] = useState(false);
  const direct = kind === "product" && !base?.recipe && manual;
  const stockOptions=useMemo(()=>direct && data?resaleOptions(data.offers,data.stock.lots,data.stock.today??todayEcuador()):[],[data,direct]);
  const estimate=edit.received && fields.stockOffer===edit.received.offer ? resaleEstimate(edit.received,fields.packaging,fields.price):null;
  const formatStep = kind === "product" && !direct && !edit.perServing && !pricing;
  const format = selectedRecipe ? presentation(selectedRecipe.portions, fields.portions) : null;
  const productUnit = saleUnit({ name: fields.name ?? "", portions: Number(fields.portions) });
  const [customSize, setCustomSize] = useState(false);
  const sizes = selectedRecipe ? formats(selectedRecipe.portions) : [];
  const enterSize = !direct && (customSize || (!!fields.portions && !sizes.some((size) => size.key === fields.portions)));
  const compare = preparation && formatStep && !!selectedRecipe;
  const estimateBatches = compare
    ? 1
    : kind === "link" || (kind === "product" && !formatStep)
      ? format?.batches ?? 0
      : 0;
  const costs = useCosts(session, selectedRecipe, estimateBatches);
  const current = useMemo(
    () => (kind === "quote" && !history ? currentIds(data?.offers ?? []) : new Set<string>()),
    [kind, history, data?.offers],
  );
  const clientOptions = useMemo(() => {
    if (kind !== "quote" || !data || history || edit.forOrder) return [];
    const clients = data.customers.filter((c) => c.id !== data.shop.id);
    return clients.length ? [
      { key: "", label: "Cliente nuevo o por definir" },
      ...clients.map((c) => ({ key: c.id, label: c.name + (c.phone ? " · " + c.phone : "") })),
    ] : [];
  }, [kind, data, history, edit.forOrder]);
  const [offers, setOffers] = useState(source?.ingredients.map((i) => i.id) ?? []);
  const available = fields.available ?? "";
  const run = source && product ? orderSize(fields.quantity, product.portions, source.portions) : null;
  const unit = saleUnit(product ?? { name: "", portions: 2 });
  const totals =
    kind === "quote" && product ? quoteTotals(fields.quantity, fields.price, product.packaging, fields.charge) : null;
  const fullBatch = source && product ? Math.floor(source.portions / product.portions) : 0;
  const canQuote = kind === "product" && !previous && !edit.perServing && !!selectedRecipe;
  const suppliers = useMemo(
    () => (kind === "offer" ? [...new Set(data?.offers.map((o) => o.supplier))].slice(0, 4) : []),
    [kind, data?.offers],
  );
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
  const order = formatStep
    ? enterSize
      ? ["name", "portions"]
      : ["name"]
    : kind === "offer"
      ? edit.prior
        ? ["cents"]
        : ["name", "supplier", "size", "cents"]
      : kind === "product"
        ? edit.perServing
          ? ["name", "packaging", "price"]
          : enterSize
            ? ["name", "portions", "packaging", "price"]
            : ["name", "packaging", "price"]
        : kind === "quote"
          ? advanced
            ? ["quantity", "price", "goal", "available"]
            : ["quantity", "price"]
          : ["name"];
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState("");
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Quote | undefined>(history);
  const reviewCosts = preview && quoteCosts(preview);
  const [initial] = useState({ fields, offers });
  const [discard, askDiscard] = useState(false);
  const [leave, setLeave] = useState<() => void>(() => close);
  function exit(destination = close) {
    setLeave(() => destination);
    if (!history && (initial.fields !== fields || initial.offers !== offers || photo || removePhoto))
      askDiscard(true);
    else destination();
  }
  function update(key: string, value: string) {
    if (issue?.key === key) setIssue(undefined);
    const next = { ...fields, [key]: value };
    if (key === "customer") next.client = "";
    if (key === "price" || key === "charge") rememberPrice(undefined);
    if (preparation && key === "recipe" && value !== fields.recipe && !base) {
      setCustomSize(false);
      next.portions = data?.recipes.find((r) => r.id === value)?.portions === 1 ? "1" : "";
    }
    if (
      kind === "product" &&
      !base &&
      !edit.perServing &&
      (key === "recipe" || key === "portions") &&
      fields.name === presentationName(selectedRecipe, fields.portions)
    ) {
      next.name = presentationName(
        data?.recipes.find((r) => r.id === next.recipe),
        next.portions,
      );
    }
    if (preparation && (fields.recipe !== next.recipe || fields.portions !== next.portions)) {
      Object.assign(next, switchPresentation(fields, next));
    }
    setFields(next);
    setPreview(undefined);
    setError("");
  }
  function field(key: string, label: string, type: "text" | "number" | "money" = "text", hint?: string) {
    const next = order.includes(key) ? order[order.indexOf(key) + 1] : undefined;
    const warning = issue?.key === key ? issue.message : undefined;
    return (
      <Field label={label} error={warning} hint={hint}>
        <BusinessInput
          multiline={key === "notes" || (key === "name" && kind === "product")}
          currency={type === "money"}
          placeholder={type === "money" ? "0.00" : undefined}
          ref={(node) => {
            inputs.current[key] = node;
          }}
          accessibilityLabel={label}
          accessibilityHint={warning}
          invalid={!!warning}
          value={fields[key] ?? ""}
          onChangeText={(v) => update(key, key === "name" ? v.replace(/[\r\n]+/g, " ") : v)}
          maxLength={key === "notes" ? 500 : 90}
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
  const [priorPrice, rememberPrice] = useState<number>();
  async function submit(proceed = false, trial?: number, changePricing?: boolean) {
    if (sending.current) return;
    sending.current = true;
    setError("");
    setBusy(true);
    try {
      switch (kind) {
        case "shop":
          await api("business", session, { name: required("name"), activity: "preparations" });
          break;
        case "offer": {
          const supply = {
            name: required("name"),
            icon: fields.icon || undefined,
            supplier: required("supplier"),
            unit: fields.unit,
            size: count("size", 1, 10000000),
            cents: usd("cents", 1),
          };
          const { id } = await api<{ id: string }>("business/offers", session, supply);
          if (newSupply) {
            newSupply({ ...supply, id, created_at: new Date().toISOString() });
            return;
          }
          break;
        }
        case "product": {
          if (edit.variantOf && required("name").toLowerCase() === edit.variantOf.name.trim().toLowerCase())
            throw new FieldIssue("name", "Distingue esta variante por tamaño, sabor o presentación.");
          if (edit.variantOf && !fields.recipe) throw new Error("Elige una receta para esta variante.");
          if (preparation && !selectedRecipe) throw new Error("Elige una receta para continuar.");
          if (compare && !fields.portions && !customSize) throw new Error("Elige cómo vas a vender la tanda.");
          if (formatStep) {
            required("name");
            count("portions");
            setIssue(undefined);
            setPricing(true);
            return;
          }
          const body = {
            previous: editingProduct?.id,
            stockOffer: direct ? fields.stockOffer || null : undefined,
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
          if (proceed && canQuote) {
            saved({ kind: "quote", id: created.id });
            return;
          }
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
          if (edit.quoteAfterLink) {
            saved({ kind: "quote", id: product!.id });
            return;
          }
          break;
        case "quote": {
          const quantity = count("quantity");
          const info = quoteDetails(fields);
          const price = trial === undefined ? usd("price", 1) : trial - (info.extra?.charge ?? 0);
          const goal = count("goal", 0, 99);
          if (available) readAmount("available", available);
          const saving = !!preview && trial === undefined && changePricing === undefined;
          const quote = await api<Quote & { id?: string; created_at?: string }>("business/quotes", session, {
            product: product!.id,
            offers,
            ...info,
            replacement: data?.activity === "preparations"
              ? changePricing ?? (fields.pricing !== "original")
              : undefined,
            expectedCost: saving ? preview?.cost : undefined,
            photo: saving ? photo : undefined,
            quantity,
            price,
            goal,
            save: saving,
          });
          if (!saving) {
            if (changePricing !== undefined)
              setFields({ ...fields, pricing: changePricing ? "current" : "original" });
            if (trial !== undefined) {
              rememberPrice(priorPrice === undefined ? preview?.price : undefined);
              setFields({ ...fields, price: (price / 100).toFixed(2) });
            }
            setPreview(quote);
            return;
          }
          if ((edit.forOrder || proceed) && continueOrder && quote.id && quote.created_at) {
            const { id, created_at, ...snapshot } = quote;
            continueOrder({ id, created_at, snapshot });
            return;
          }
        }
      }
      saved();
    } catch (e) {
      if (e instanceof FieldIssue) {
        if (kind === "quote" && (e.key === "goal" || e.key === "available")) details(true);
        setIssue(e);
        if (["addon", "cost", "charge"].includes(e.key)) setError("Revisa el adicional. " + e.message);
        requestAnimationFrame(() => {
          inputs.current[e.key]?.focus();
          requestAnimationFrame(() => revealIssue(e.key));
        });
      } else {
        if (e instanceof Error && e.message.includes("Cambió el costo")) setPreview(undefined);
        setError(e instanceof Error ? e.message : "No se pudo guardar.");
      }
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
      footer={preview && !history && edit.forOrder ? (
        <PrimaryButton label="Continuar a cliente y entrega" busy={busy} onPress={() => submit()} />
      ) : undefined}
      pageKey={preview ? "review" : pricing ? "pricing" : "edit"}
      scrollRef={scroll}
      onResize={issue ? () => requestAnimationFrame(() => revealIssue(issue.key)) : undefined}
      visible
      fullHeight={kind === "quote" || kind === "product"}
      title={
        preview && !history
          ? edit.forOrder ? "Revisar precio" : "Revisar cotización"
          : edit.forOrder && kind === "quote"
            ? "Producto y precio"
            : history
              ? "Cotización guardada"
              : previous
                ? "Editar producto"
                : edit.prior
                  ? "Actualizar precio"
                  : edit.variantOf
                    ? "Copiar producto"
                    : titles[kind]
      }
      subtitle={
        formatStep
          ? "1 de 2 · Presentación"
          : pricing
            ? "2 de 2 · Empaque y precio"
            : kind === "quote" && !preview
              ? undefined
              : (history?.product.name ?? product?.name ?? data?.shop.name)
      }
      busy={busy}
      onClose={() => exit()}
      onBack={
        pricing ? () => {
          setPricing(false);
          setError("");
          setIssue(undefined);
        } : preview && !history ? () => {
          rememberPrice(undefined);
          setError("");
          setPreview(undefined);
        } : back ? () => exit(back) : undefined
      }
    >
      {history ? (
        <>
          <Result q={history} />
          {history.reference && edit.historyId && (
            <Details label="Ver foto de referencia">
              <Photo source="quotes" expanded id={edit.historyId} session={session} />
            </Details>
          )}
        </>
      ) : (
        <View ref={form} collapsable={false} pointerEvents={busy ? "none" : "auto"} style={{ gap: 14 }}>
          {edit.variantOf && !pricing && (
            <Text style={s.text}>
              Copiaste {edit.variantOf.name}. Cambia el nombre y revisa el empaque y el precio antes de
              guardar.
            </Text>
          )}
          {previous && edit.received && (
            <Text style={s.text}>Al guardar, las próximas ventas de {previous.name} descontarán unidades de esta compra. Las ventas anteriores se conservan.</Text>
          )}
          {previous && !edit.received && !pricing && (
            <Text style={s.text}>
              Vas a crear la versión {previous.revision + 1}. Las cotizaciones anteriores conservarán su
              precio y receta.
            </Text>
          )}
          {kind === "shop" && (
            <Text style={s.text}>
              Tu espacio de repostería y preparaciones tendrá sus propias recetas, pedidos, existencias y caja.
            </Text>
          )}
          {kind === "shop" && field("name", "Nombre del negocio")}
          {(kind === "offer" || (kind === "product" && !pricing)) && (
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
          {kind === "product" && !pricing && (
            <View style={{ borderBottomWidth: 1, borderColor: brand.line, paddingBottom: 4 }}>
              {editingProduct?.pictured && !photo && (
                <Text style={s.small}>
                  {removePhoto ? "La nueva versión quedará sin foto." : "Se conservará la foto actual."}
                </Text>
              )}
              <Details
                label={
                  photo || editingProduct?.pictured ? "Foto del producto" : "Foto o ilustración (opcional)"
                }
                initiallyOpen={!!photo}
              >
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
              </Details>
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
                    "La tienda o persona que te vende el artículo.",
                  )}
                  {!!suppliers.length && (
                    <Chips
                      items={suppliers.map((label) => ({ key: label, label }))}
                      selected={fields.supplier}
                      onPick={(v) => update("supplier", v)}
                    />
                  )}
                  <Field label="¿Cómo viene el paquete?" hint={forPurchase?"Para vender por unidad, elige Unidades. Si compras cada pieza por separado, escribe 1 en la cantidad del paquete.":undefined}>
                    <Chips
                      items={[
                        { key: "g", label: "Gramos" },
                        { key: "ml", label: "Mililitros" },
                        { key: "u", label: "Unidades" },
                      ]}
                      selected={fields.unit}
                      onPick={(v) => {
                        if (v !== fields.unit) {
                          setFields({ ...fields, unit: v, size: "" });
                          setIssue(undefined);
                        }
                      }}
                    />
                  </Field>
                  <Chips
                    items={packSizes(fields.unit).map(([key, label]) => ({ key, label }))}
                    selected={fields.size}
                    onPick={(v) => update("size", v)}
                  />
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
                  {forOpening
                    ? "Guarda el precio del paquete completo. A continuación indica cuánto te queda."
                    : data?.stock.inventoryMode === "off" ? "Guarda el precio del paquete completo para calcular los costos de tus recetas." : forPurchase
                      ? "El precio se guardará ahora. La cantidad entrará en inventario cuando confirmes la compra."
                      : "Guardar el precio no suma existencias. Cuando recibas el ingrediente, regístralo en Compras."}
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
          {(formatStep || kind === "link") && (
            <Field
              label={selectedRecipe ? "Receta elegida" : "¿Qué receta usas?"}
              hint={selectedRecipe ? undefined : "Puedes vender la misma receta por unidad o en cajas."}
            >
              <Choice
                items={[
                  ...(data?.activity !== "preparations" && kind === "product" && !edit.variantOf
                    ? [{ key: "", label: editingProduct?.recipe ? "Dejar sin receta" : "Vincular después" }]
                    : []),
                  ...recipeChoices(data?.recipes ?? [], fields.recipe),
                ]}
                selected={fields.recipe}
                onPick={(v) => update("recipe", v)}
              />
            </Field>
          )}
          {kind === "link" && product && (
            <Text style={s.text}>
              {product.name} · {product.portions === 1 ? "1 porción" : product.portions + " porciones"} por{" "}
              {saleUnit(product).one}. Al confirmar se guardará la receta en el producto.
            </Text>
          )}
          {kind === "link" && selectedRecipe && product && (
            <ProductEstimate
              costs={costs}
              recipe={selectedRecipe}
              unit={saleUnit(product)}
              portions={String(product.portions)}
              packaging={(product.packaging / 100).toFixed(2)}
              price={(product.price / 100).toFixed(2)}
            />
          )}
          {formatStep && (
            <>
              {compare ? (
                <PreparationPicker
                  compound={!!selectedRecipe.components?.length && data?.stock.inventoryMode !== "off"}
                  yieldCount={selectedRecipe.portions}
                  selected={enterSize ? "custom" : fields.portions}
                  costs={costs}
                  pick={(value) => {
                    setCustomSize(value === "custom");
                    update("portions", value === "custom" ? "" : value);
                    if (value === "custom") requestAnimationFrame(() => inputs.current.portions?.focus());
                  }}
                />
              ) : selectedRecipe && !edit.perServing && (
                <Field label="¿Cómo lo vendes?">
                  <Chips
                    items={[...sizes, { key: "custom", label: "Otra cantidad" }]}
                    selected={enterSize ? "custom" : fields.portions}
                    onPick={(v) => {
                      setCustomSize(v === "custom");
                      if (v !== "custom") update("portions", v);
                      else requestAnimationFrame(() => inputs.current.portions?.focus());
                    }}
                  />
                </Field>
              )}
              {!edit.perServing &&
                enterSize &&
                field(
                  "portions",
                  "Porciones por producto",
                  "number",
                  "Si vendes una caja de 4 brownies, escribe 4. Si vendes uno suelto, escribe 1.",
                )}
              {sameSize && (
                <Text style={s.small}>
                  Ya vendes «{sameSize.name}» a {money(sameSize.price)}. Si es otra presentación, dale un
                  nombre que la distinga.
                </Text>
              )}
              {format && (!compare || enterSize) && (
                <Text accessibilityLiveRegion="polite" style={s.label}>
                  {format.batches === 1 ? "Una tanda" : format.batches + " tandas"} rinde
                  {format.batches === 1 ? "" : "n"} {format.units}{" "}
                  {format.units === 1 ? productUnit.one : productUnit.many} de{" "}
                  {Number(fields.portions) === 1 ? "1 porción" : Number(fields.portions) + " porciones"}
                  {format.spare
                    ? " y " +
                      (format.spare === 1 ? "sobra 1 porción" : "sobran " + format.spare + " porciones")
                    : ""}
                  .
                </Text>
              )}
              {!selectedRecipe && !preparation && (
                <Text style={s.label}>
                  Podrás guardar el producto. Para cotizar o tomar pedidos tendrás que vincular una receta.
                </Text>
              )}
            </>
          )}
          {direct && data?.activity !== "preparations" && (
            <Field label="¿De dónde sale el costo?" hint={fields.stockOffer
                ? "Cada venta descontará una unidad del artículo elegido. SOMA calculará su costo según los lotes disponibles."
                : stockOptions.length ? "Si eliges una compra, SOMA descontará las unidades vendidas. Con costo manual el inventario queda igual."
                : "Al vender indicarás el costo. Para descontar existencias, registra una compra en unidades y vuelve a editar este producto."}>
              {edit.received ? (
                <Text style={s.label}>{data?.offers.find(o=>o.id===fields.stockOffer)?.name} · {edit.received.units} {edit.received.units===1?"unidad recibida":"unidades recibidas"}</Text>
              ) : (
                <Choice items={[{key:"",label:"Indicar el costo al vender"},...stockOptions]}
                  hint="Buscar artículo o proveedor" selected={fields.stockOffer} onPick={v=>update("stockOffer",v)} />
              )}
            </Field>
          )}
          {kind === "product" && !formatStep && (
            <>
              {pricing && (
                <View style={{ gap: 4 }}>
                  <Text style={s.title}>{fields.name}</Text>
                  <Text style={s.text}>
                    {fields.portions === "1" ? "1 porción" : Number(fields.portions) + " porciones"} por{" "}
                    {productUnit.one}
                    {selectedRecipe ? " · " + selectedRecipe.name : " · Sin receta"}
                  </Text>
                </View>
              )}
              {field(
                "packaging",
                "Empaque por " + productUnit.one + " (USD)",
                "money",
                "Incluye la bolsa, caja o etiqueta. Deja 0 si no usas empaque.",
              )}
              {field(
                "price",
                edit.perServing ? "Precio de catálogo (USD)" : "Precio por " + productUnit.one + " (USD)",
                "money",
              )}
              {estimate && (
                <View style={{gap:8}}>
                  <Text style={s.label}>Costo por unidad con empaque · {money(estimate.cost)}</Text>
                  {estimate.profit!==null && <Text accessibilityLiveRegion="polite" style={[s.label,{color:estimate.profit<0?brand.danger:brand.forest}]}>
                    {estimate.profit<0?"Perderías "+money(-estimate.profit):estimate.profit===0?"Cubres el costo":"Te quedarían "+money(estimate.profit)} por unidad
                  </Text>}
                  {estimate.suggested!==null&&<GhostButton label={"Usar "+money(estimate.suggested)+" · margen 30 %"} onPress={()=>update("price",(estimate.suggested!/100).toFixed(2))}/>}
                  <Text style={s.small}>Estimación con esta compra. Al vender, SOMA usa los costos de los lotes que salen.</Text>
                </View>
              )}
              {selectedRecipe && (
                <ProductEstimate
                  costs={costs}
                  recipe={selectedRecipe}
                  portions={fields.portions}
                  packaging={fields.packaging}
                  price={fields.price}
                  unit={productUnit}
                  suggest={(v) => update("price", v)}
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
                      <Text style={s.small}>
                        Lista · {money(product!.price)} por {unit.one}. Puedes cambiarlo solo para esta venta.
                      </Text>
                    </View>
                  </View>
                  {edit.retryPrice && (
                    <Text style={s.small}>
                      Nueva cotización con el mínimo calculado anteriormente. Revisa los costos actuales antes de guardar. La original se conserva.
                    </Text>
                  )}
                  {field(
                    "quantity",
                    "¿Cuánt" + (unit.article === "Una" ? "as " : "os ") + unit.many + " te pidieron?",
                    "number",
                    product!.portions > 1
                      ? "Cada " + unit.one + " lleva " + product!.portions + " porciones."
                      : undefined,
                  )}
                  {fullBatch > 1 && (
                    <Chips
                      items={[
                        { key: "1", label: unit.article + " " + unit.one },
                        ...(fullBatch > 2 ? [{ key: "2", label: "2 " + unit.many }] : []),
                        { key: String(fullBatch), label: fullBatch + " " + unit.many },
                      ]}
                      selected={fields.quantity}
                      onPick={(v) => update("quantity", v)}
                    />
                  )}
                  {field("price", "Precio por " + unit.one + " (USD)", "money", fields.charge ? "Precio base sin el adicional." : undefined)}
                  {data?.activity === "preparations" && (
                    <>
                      <Details label={fields.addon || "Añadir un detalle con costo"} initiallyOpen={!!(fields.addon || fields.cost || fields.charge)}>
                        <Text style={s.small}>Por cada {unit.one}. Se incluye una vez en el costo de preparación. El catálogo queda igual.</Text>
                        {field("addon", "Adicional", "text", "Ej. Mariposa de chocolate")}
                        {field("cost", "¿Cuánto te cuesta? (USD)", "money")}
                        {field("charge", "¿Cuánto sumas al precio? (USD)", "money", "Déjalo vacío si va incluido.")}
                      </Details>
                      <Details label={edit.forOrder ? "Foto de referencia" : fields.client || (fields.customer && clientOptions.find(c => c.key === fields.customer)?.label) || "Cliente, fecha y referencia"} initiallyOpen={!!(fields.client || fields.day || fields.notes || fields.customer || photo)}>
                        {!edit.forOrder && (<>
                        {clientOptions.length > 0 && (
                          <Choice
                            hint="Buscar cliente"
                            items={clientOptions}
                            selected={fields.customer ?? ""}
                            onPick={v => update("customer", v)}
                          />
                        )}
                        {!fields.customer && field("client", "Nombre para la cotización (opcional)", "text", "Si haces el pedido, llevaremos este nombre al formulario de entrega.")}
                        <Field label="Fecha tentativa" hint="El horario se reserva al confirmar el pedido.">
                          <DateField value={fields.day ?? ""} today={todayEcuador()} min={todayEcuador()} optional onChange={v => update("day", v)} />
                        </Field>
                        {field("notes", "Indicaciones", "text", "Ej. Rosas lilas y letras doradas")}
                        </>)}
                        {photo && <Image accessibilityLabel="Foto del encargo" resizeMode="contain" source={{uri: "data:image/jpeg;base64," + photo}} style={{width:"100%",height:200}} />}
                        <GhostButton label={photo ? "Quitar foto" : "Adjuntar foto de referencia"} onPress={() => photo ? setPhoto(undefined) : void choose()} />
                        <Text style={s.small}>La referencia queda en la cotización y el pedido. No se publica en tu tienda.</Text>
                      </Details>
                    </>
                  )}
                  {(totals || run) && (
                    <View style={{ gap: 6 }}>
                      {totals && (
                        <Text style={s.title} accessibilityLiveRegion="polite">
                          Total al cliente · {money(totals.sale)}
                        </Text>
                      )}
                      {run && (
                        <Text style={s.label}>
                          {run.batches === 1 ? "1 tanda" : run.batches + " tandas"} · Preparas{" "}
                          {run.needed + run.spare} {run.needed + run.spare === 1 ? "porción" : "porciones"}.
                          Entregas {run.needed}
                          {run.spare
                            ? " y " + (run.spare === 1 ? "queda 1" : "quedan " + run.spare)
                            : " sin sobrantes"}
                          .
                        </Text>
                      )}
                      {run && run.spare > 0 && (
                        <Text style={s.small}>
                          Se cuenta toda la producción
                          {totals?.packaging
                            ? " y " +
                              money(totals.packaging) +
                              " de empaque para " +
                              totals.count +
                              " " +
                              (totals.count === 1 ? unit.one : unit.many)
                            : ""}
                          .
                        </Text>
                      )}
                    </View>
                  )}
                  {totals && quoteTotals(fields.quantity, fields.price, 0)?.unit !== product!.price ? (
                    <GhostButton
                      label={"Restablecer precio base · " + money(product!.price)}
                      onPress={() => update("price", (product!.price / 100).toFixed(2))}
                    />
                  ) : null}

                  {!!available && !advanced && (
                    <Text style={s.small}>Tiempo disponible · {available} min</Text>
                  )}
                  {source?.ingredients.some((item, i) => !current.has(offers[i] ?? item.id)) && (
                    <Text style={s.fine}>
                      Hay precios anteriores. Revisa los proveedores antes de calcular.
                    </Text>
                  )}
                  <GhostButton
                    label={advanced ? "Ocultar ajustes" : "Margen, tiempo y proveedores"}
                    onPress={() => details(!advanced)}
                  />
                  {advanced && (
                    <>
                      {field(
                        "goal",
                        "Margen objetivo (%)",
                        "number",
                        "Con un margen del 30 %, buscas que te queden $3 de cada $10 de venta después de cubrir los costos calculados.",
                      )}
                      {field("available", "Minutos disponibles (opcional)", "number")}
                      {source?.ingredients.map((line, i) => (
                        <Field
                          key={i}
                          label={line.name + " · " + line.quantity + " " + line.unit + " por tanda"}
                        >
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
                </>
              )}
              {preview && (
                <>
                  <Result q={preview} />
                  {preview.spare > 0 && data && data.stock.lots.reduce((sum,lot) =>
                    lot.recipe === preview.recipe.id && (!lot.expiry || lot.expiry >= (data.stock.today ?? todayEcuador()))
                      ? sum + lot.remaining : sum, 0) >= preview.quantity * preview.product.portions && (
                    <Text style={s.label}>Ya tienes porciones preparadas. Si las entregas ahora, usa Ventas → Vender ahora para descontarlas sin preparar otra tanda.</Text>
                  )}
                  {!!photo && <Text style={s.small}>Foto de referencia adjunta</Text>}
                  {preview.pricing && (
                    <GhostButton
                      label={preview.pricing.replacement ? "Recalcular con costos de la receta" : "Recalcular con precios actuales"}
                      disabled={busy}
                      onPress={() => void submit(false, undefined, !preview.pricing?.replacement)}
                    />
                  )}
                  {!!available && (
                    <Text style={preview.minutes > Number(available) ? s.fine : s.label}>
                      {preview.minutes > Number(available)
                        ? "Faltan " + (preview.minutes - Number(available)) + " min para completar el pedido."
                        : "La preparación cabe en el tiempo disponible."}
                    </Text>
                  )}
                  {priorPrice !== undefined ? (
                    <GhostButton
                      label={"Volver a " + money(priorPrice) + " por " + unit.one}
                      disabled={busy}
                      onPress={() => void submit(false, priorPrice)}
                    />
                  ) : (
                    reviewCosts && reviewCosts.suggested > preview.price &&
                    reviewCosts.suggested <= 10000000 && (
                      <GhostButton
                        label={
                          "Probar " +
                          money(reviewCosts.suggested) +
                          " por " +
                          unit.one +
                          (preview.goal ? " para llegar al " + preview.goal + " %" : " para cubrir el costo") +
                          (reviewCosts.partial ? " si aprovechas el resto" : "")
                        }
                        disabled={busy}
                        onPress={() => void submit(false, reviewCosts.suggested)}
                      />
                    )
                  )}
                </>
              )}
            </>
          )}
          {edit.forOrder && preview && (
            <Text style={s.small}>
              Al continuar se guarda la cotización. Confirmas el pedido en el siguiente paso.
            </Text>
          )}
          {!!error && <FormError text={error} />}
          {!(preview && edit.forOrder) && <PrimaryButton
            label={
              formatStep
                ? "Continuar al precio"
                : newSupply
                  ? forPurchase || forOpening
                    ? "Guardar precio y continuar"
                    : "Guardar y usar en la receta"
                  : canQuote
                    ? "Guardar y cotizar"
                    : edit.perServing
                      ? "Guardar producto y revisar cotización"
                      : previous && edit.received
                        ? "Guardar vínculo y precio"
                      : previous
                        ? "Guardar versión " + (previous.revision + 1)
                        : kind === "quote"
                          ? preview
                            ? "Guardar cotización"
                            : "Revisar costo y ganancia"
                          : kind === "link"
                            ? edit.quoteAfterLink
                              ? "Vincular y cotizar"
                              : "Vincular receta"
                            : kind === "shop"
                              ? "Crear mi negocio"
                              : direct ? "Guardar producto" : "Guardar"
            }
            onPress={() => submit(canQuote)}
            disabled={kind === "link" && !fields.recipe}
            busy={busy}
          />}
          {canQuote && !formatStep && (
            <GhostButton disabled={busy} label="Guardar solo el producto" onPress={() => submit()} />
          )}
          {pricing && (
            <GhostButton
              label="Cambiar presentación"
              disabled={busy}
              onPress={() => {
                setPricing(false);
                setError("");
                setIssue(undefined);
              }}
            />
          )}
          {preview && !edit.forOrder && continueOrder && (
            <GhostButton label="Guardar y preparar pedido" disabled={busy} onPress={() => submit(true)} />
          )}
          {preview && (
            <GhostButton
              label={edit.forOrder ? "Cambiar cantidad o precio" : "Editar cotización"}
              disabled={busy}
              onPress={() => {
                rememberPrice(undefined);
                setError("");
                setPreview(undefined);
              }}
            />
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
              { label: "Descartar cambios", tone: "danger", onPress: leave },
              { label: "Seguir editando", tone: "cancel" },
            ],
          }}
          onClose={() => askDiscard(false)}
        />
      )}
    </Sheet>
  );
}
