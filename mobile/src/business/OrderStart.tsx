import { pendingOrders, type OrderQuote, type PendingOrder } from "./orderDraft";
import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { GhostButton, Segmented, Sheet } from "../member/finance/kit";
import { s } from "../member/ui";
import { Browse } from "./Browse";
import { ItemIcon } from "./ItemIcon";
import { isCake } from "./cake";
import { PurchaseRow } from "./PurchaseRow";
import { latest, money, portions, type Recipe, type Product, type Workshop } from "./model";
import { quoteChoices, saleUnit } from "./guidance";
import { unusedQuotes } from "./orders";

type Props = {
  userId: string;
  data: Workshop;
  products: Product[];
  history: React.ReactNode;
  close: () => void;
  manage: () => void;
  cake: (template?: Recipe) => void;
  selectProduct: (product: Product) => void;
  selectQuote: (quote: OrderQuote) => void;
};

function Option({
  product,
  detail,
  price,
  choose,
}: {
  product: Product;
  detail: string;
  price: string;
  choose: () => void;
}) {
  return (
    <Tap
      accessibilityRole="button"
      onPress={choose}
      style={[s.row, { paddingVertical: 14, borderBottomWidth: 1, borderColor: brand.line }]}
    >
      <ItemIcon name={product.name} icon={product.icon} size={48} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.label}>{product.name}</Text>
        <Text style={s.small}>{detail}</Text>
        <Text style={[s.label, { color: brand.forest }]}>{price}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={brand.forest} />
    </Tap>
  );
}

export function ProductChoices({ data, selectProduct }: Pick<Props, "data" | "selectProduct">) {
  const products = useMemo(
    () => quoteChoices(data.products, !!data.recipes.length),
    [data.products, data.recipes.length],
  );
  return (
    <Browse
      items={products}
      hint="Buscar producto o presentación"
      label={(p) => p.name + " " + portions(p.portions)}
    >
      {(p) => (
        <Option
          key={p.id}
          product={p}
          detail={
            p.recipe ? portions(p.portions) + " por " + saleUnit(p).one : "Falta receta · Vincular y cotizar"
          }
          price={money(p.price)}
          choose={() => selectProduct(p)}
        />
      )}
    </Browse>
  );
}

export function OrderStart({
  data,
  userId,
  history,
  products,
  close,
  manage,
  cake,
  selectProduct,
  selectQuote,
}: Props) {
  const ready = useMemo(() => products.filter((p) => p.recipe), [products]);
  const quotes = useMemo(() => unusedQuotes(data), [data]);
  const [drafts, setDrafts] = useState<PendingOrder[]>([]);
  const [readError, setReadError] = useState(false);
  useEffect(() => {
    let live = true;
    void pendingOrders(userId, data.shop.id, data.orders, data.customers)
      .then((items) => { if (live) setDrafts(items); })
      .catch(() => { if (live) setReadError(true); });
    return () => { live = false; };
  }, [userId, data.shop.id, data.orders, data.customers]);
  const [customizing, customize] = useState(false);
  const templates = useMemo(() => latest(data.recipes).filter(isCake), [data.recipes]);
  const [mode, select] = useState(
    ready.length || (!quotes.length && !data.moreQuotes) ? "products" : "quotes",
  );
  if (customizing)
    return (
      <Sheet visible fullHeight title="Torta por encargo" onClose={close} onBack={() => customize(false)}>
        <PurchaseRow
          icon="add-circle-outline"
          title="Crear una combinación"
          hint="Elige el bizcocho, el relleno y la decoración."
          onPress={() => cake()}
        />
        <Text style={s.label}>Adaptar una receta guardada</Text>
        <Text style={s.small}>
          Se creará una copia. Para cambiar solo los colores o el mensaje, elige el producto en Nuevo pedido.
        </Text>
        <Browse items={templates} hint="Buscar torta" label={(r) => r.name}>
          {(r) => (
            <PurchaseRow
              key={r.id}
              icon="copy-outline"
              title={r.name}
              hint={portions(r.portions)}
              onPress={() => cake(r)}
            />
          )}
        </Browse>
        <GhostButton label="Volver a productos" onPress={() => customize(false)} />
      </Sheet>
    );
  return (
    <Sheet visible fullHeight title="Nuevo pedido" onClose={close}>
      {readError && <Text style={s.small}>No se pudieron leer los borradores del teléfono.</Text>}
      {drafts.map(({ quote: draft, hint }) => (
        <PurchaseRow
          key={draft.id}
          icon="create-outline"
          title={"Retomar · " + draft.snapshot.product.name}
          hint={hint}
          onPress={() => selectQuote(draft)}
        />
      ))}
      {(quotes.length > 0 || data.moreQuotes || mode === "quotes") && (
        <Segmented
          adaptive
          value={mode}
          onChange={select}
          options={[
            { value: "products", label: "Productos" },
            { value: "quotes", label: "Cotizaciones" },
          ]}
        />
      )}
      {mode === "products" ? (
        <>
          <Text style={s.text}>
            {ready.length
              ? data.activity === "preparations"
                ? "Elige un producto. Podrás añadir adornos, indicaciones y una foto."
                : "Elige un producto para calcular el precio y el tiempo de preparación."
              : products.some((p) => !p.stockOffer) && data.recipes.length
                ? "Elige un producto para vincular su receta y calcular el pedido."
                : "Para cotizar necesitas un producto con receta."}
          </Text>
          <ProductChoices data={data} selectProduct={selectProduct} />
          {data.activity === "preparations" && data.recipes.length > 0 && (
            <GhostButton
              label="Crear otra combinación de torta"
              onPress={() => (templates.length ? customize(true) : cake())}
            />
          )}
          <GhostButton label="Gestionar productos" onPress={manage} />
        </>
      ) : (
        <>
          <Text style={s.text}>
            {quotes.length
              ? "Cotizaciones sin pedido. Se conservan los precios guardados."
              : data.moreQuotes
                ? "Puedes buscar en cotizaciones anteriores."
                : "Ya usaste las cotizaciones guardadas."}
          </Text>
          <View style={{ gap: 6 }}>
            <Browse
              items={quotes}
              footer={history}
              alwaysSearch
              hint="Buscar cliente o producto"
              label={(q) => [q.snapshot.product.name, q.snapshot.client].join(" ")}
            >
              {(q) => (
                <Option
                  key={q.id}
                  product={q.snapshot.product}
                  detail={
                    (q.snapshot.client ? q.snapshot.client + " · " : "") +
                    new Date(q.created_at).toLocaleDateString("es-EC", { timeZone: "America/Guayaquil" }) +
                    " · " +
                    q.snapshot.minutes +
                    " min"
                  }
                  price={
                    q.snapshot.quantity + " × " + money(q.snapshot.price) + " · " + money(q.snapshot.sale)
                  }
                  choose={() => selectQuote(q)}
                />
              )}
            </Browse>
          </View>
        </>
      )}
    </Sheet>
  );
}
