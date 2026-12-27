import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { GhostButton, Segmented, Sheet } from "../member/finance/kit";
import { s } from "../member/ui";
import { Browse } from "./Browse";
import { ItemIcon } from "./ItemIcon";
import { money, portions, type Product, type Workshop } from "./model";
import { unusedQuotes } from "./orders";

type Props = {
  data: Workshop;
  products: Product[];
  close: () => void;
  manage: () => void;
  selectProduct: (product: Product) => void;
  selectQuote: (quote: Workshop["quotes"][number]) => void;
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

export function OrderStart({ data, products, close, manage, selectProduct, selectQuote }: Props) {
  const ready = useMemo(() => products.filter((p) => p.recipe), [products]);
  const quotes = useMemo(() => unusedQuotes(data), [data]);
  const [mode, select] = useState(ready.length || !quotes.length ? "products" : "quotes");
  return (
    <Sheet visible fullHeight title="Nuevo pedido" onClose={close}>
      {quotes.length > 0 && (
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
      {mode === "products" || !quotes.length ? (
        <>
          <Text style={s.text}>
            {ready.length
              ? "Elige un producto para calcular el precio y el tiempo de preparación."
              : "Para cotizar necesitas un producto con receta."}
          </Text>
          <View style={{ gap: 6 }}>
            <Browse items={ready} hint="Buscar producto" label={(p) => p.name}>
              {(p) => (
                <Option
                  key={p.id}
                  product={p}
                  detail={portions(p.portions) + " por producto"}
                  price={money(p.price)}
                  choose={() => selectProduct(p)}
                />
              )}
            </Browse>
          </View>
          <GhostButton label="Gestionar productos" onPress={manage} />
        </>
      ) : (
        <>
          <Text style={s.text}>
            {quotes.length
              ? "Cotizaciones recientes sin pedido. Se conservan los precios guardados."
              : "No hay cotizaciones disponibles entre las últimas 50. Puedes empezar desde Productos."}
          </Text>
          <View style={{ gap: 6 }}>
            <Browse items={quotes} hint="Buscar cotización" label={(q) => q.snapshot.product.name}>
              {(q) => (
                <Option
                  key={q.id}
                  product={q.snapshot.product}
                  detail={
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
