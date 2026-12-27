import { useState } from "react";
import { Text, View } from "react-native";
import type { Session } from "../api";
import { brand, space, typography } from "../brand";
import Tap from "../components/Tap";
import { Card, s } from "../member/ui";
import { Sheet } from "../member/finance/kit";
import { ShelfImage, ShelfAction } from "./Shelf";
import { Photo } from "./Photo";
import { ItemAction } from "./ItemAction";
import { palette } from "./panelIdentity";
import { money, portions, recipeName, type Product, type Recipe, type Workshop } from "./model";
import type { Edit } from "./Editor";

export function ProductCard({
  product: p,
  current,
  recipes,
  latestRecipes,
  session,
  theme,
  estimate,
  edit,
  sell,
  source,
  restock,
}: {
  product: Product;
  current: boolean;
  recipes: Recipe[];
  latestRecipes: Recipe[];
  session: Session;
  theme?: string;
  estimate?: NonNullable<Workshop["priceReview"]>[number];
  edit: (edit: Edit) => void;
  sell: () => void;
  source?: { name: string; units: number };
  restock: () => void;
}) {
  const [zoom, setZoom] = useState(false);
  const image = <ShelfImage item={p} session={session} source="products" theme={theme} />;
  return (
    <Card style={{ gap: space.medium }}>
      <View style={s.row}>
        {p.pictured ? (
          <Tap
            accessibilityRole="button"
            accessibilityLabel={"Ampliar foto de " + p.name}
            onPress={() => setZoom(true)}
          >
            {image}
          </Tap>
        ) : (
          image
        )}
        <View style={{ flex: 1, gap: space.tight }}>
          <Text style={s.small}>
            Versión {p.revision} · {current ? "Actual" : "Anterior"}
          </Text>
          <Text style={s.title}>{p.name}</Text>
          <Text style={[typography.title, { color: palette(theme).color }]}>{money(p.price)}</Text>
        </View>
      </View>
      <View style={{ gap: space.tight }}>
        {p.recipe ? (
          <>
            <Text style={s.label}>{portions(p.portions)} por producto</Text>
            <Text style={s.text}>Receta · {recipeName(recipes, p.recipe)}</Text>
          </>
        ) : p.stockOffer ? (
          <>
            <Text style={s.label}>
              {source?.units ? source.units + " disponibles" : "Sin unidades disponibles"}
            </Text>
            <Text style={s.small}>Costo de compra automático · {source?.name}</Text>
          </>
        ) : (
          <Text style={s.text}>Venta directa · Indica el costo al vender. El inventario queda igual.</Text>
        )}
        {!!p.packaging && <Text style={s.small}>Empaque · {money(p.packaging)} por producto</Text>}
        {p.recipe && !latestRecipes.some((r) => r.id === p.recipe) && (
          <Text style={s.small}>
            Hay una receta más reciente. Este producto sigue usando la versión indicada.
          </Text>
        )}
      </View>
      <CostNotice estimate={estimate} price={p.price} />
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.medium }}>
        {current && (
          <ItemAction
            icon="create-outline"
            item={p.name}
            label="Editar"
            onPress={() => edit({ kind: "product", product: p })}
          />
        )}
        {current && p.stockOffer && !!source?.units && (
          <ItemAction icon="cart-outline" item={p.name} label="Reponer" onPress={restock} />
        )}
        {current && !!p.recipe && (
          <ItemAction
            icon="copy-outline"
            item={p.name}
            label="Variante"
            onPress={() => edit({ kind: "product", variantOf: p })}
          />
        )}
        {p.recipe ? (
          <ShelfAction
            theme={theme}
            icon="calculator-outline"
            primary
            label="Cotizar"
            press={() => edit({ kind: "quote", product: p })}
          />
        ) : (
          current && (
            <>
              {!p.stockOffer && !!latestRecipes.length && (
                <ItemAction
                  icon="link-outline"
                  item={p.name}
                  label="Vincular receta"
                  onPress={() => edit({ kind: "link", product: p })}
                />
              )}
              {p.stockOffer && !source?.units ? (
                <ShelfAction
                  theme={theme}
                  icon="cart-outline"
                  primary
                  label="Registrar compra"
                  press={restock}
                />
              ) : (
                <ShelfAction theme={theme} icon="cash-outline" primary label="Vender" press={sell} />
              )}
            </>
          )
        )}
      </View>
      {zoom && (
        <Sheet visible title={p.name} onClose={() => setZoom(false)}>
          <Photo session={session} id={p.id} expanded />
        </Sheet>
      )}
    </Card>
  );
}
function CostNotice({
  estimate,
  price,
}: {
  estimate?: NonNullable<Workshop["priceReview"]>[number];
  price: number;
}) {
  if (!estimate || estimate.cost <= estimate.original) return null;
  const { quantity, cost, original } = estimate;
  const net = quantity * price - cost;
  return (
    <View style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 6 }}>
      <Text style={s.label}>Subió el costo de reposición</Text>
      <Text style={s.small}>
        Con los últimos precios, producir {quantity} {quantity === 1 ? "unidad" : "unidades"} costaría{" "}
        {money(cost - original)} más. {net < 0 ? "Pérdida" : "Ganancia"} estimada por unidad ·{" "}
        {money(Math.abs(net) / quantity)}
      </Text>
    </View>
  );
}
