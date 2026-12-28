import { Details } from "./Details";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import type { Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Sheet, GhostButton, PrimaryButton } from "../member/finance/kit";
import { PurchaseRow } from "./PurchaseRow";
import { s, Card } from "../member/ui";
import { Browse } from "./Browse";
import type { Edit } from "./Editor";
import { recipeShelf } from "./guidance";
import { ItemIcon } from "./ItemIcon";
import { money, portions, type Workshop } from "./model";
import { Photo } from "./Photo";

export function ProductStart({
  data,
  session,
  pick,
  close,
  createRecipe,
}: {
  data: Workshop;
  session: Session;
  pick: (edit: Edit) => void;
  close: () => void;
  createRecipe: () => void;
}) {
  const rows = recipeShelf(data.recipes, data.products);
  const preparing = data.activity === "preparations";
  return (
    <Sheet
      visible
      fullHeight
      title={preparing && !data.stock.manualProducts ? "¿Qué receta vas a usar?" : "¿Qué vas a vender?"}
      subtitle={preparing && !data.stock.manualProducts
        ? "Con una receta puedes vender porciones, cajas o la preparación completa."
        : "Puedes vender artículos comprados o productos que elaboras."}
      onClose={close}
    >
      {(!preparing || data.stock.manualProducts) && (
        <>
          <PurchaseRow
            icon="pricetag-outline"
            title="Producto para venta directa"
            hint={preparing ? "Sin receta. Indica el costo por unidad al vender." : "Usa las unidades de una compra o indica el costo al vender."}
            onPress={() => pick({ kind: "product", direct: true })}
          />
          <View style={s.divider} />
          <Text style={s.label}>Producto elaborado con receta</Text>
          <Text style={s.small}>Calcula los costos, prepara cotizaciones y toma pedidos.</Text>
        </>
      )}
      {rows.length === 0 ? (
        <PrimaryButton label="Crear mi primera receta" onPress={createRecipe} />
      ) : (
        <GhostButton label="Crear otra receta" onPress={createRecipe} />
      )}

      <Browse
        items={rows}
        hint="Buscar receta o producto"
        label={(row) => [row.recipe.name, ...row.products.map((p) => p.name)].join(" ")}
      >
        {({ recipe, products }) => (
          <Card key={recipe.id}>
            <Tap
              accessibilityRole="button"
              accessibilityLabel={"Usar receta " + recipe.name + ", rinde " + portions(recipe.portions)}
              onPress={() => pick({ kind: "product", recipe: recipe.id })}
              style={s.row}
            >
              {recipe.pictured ? (
                <Photo session={session} source="recipes" id={recipe.id} size={54} />
              ) : (
                <ItemIcon name={recipe.name} size={54} />
              )}
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.label}>{recipe.name}</Text>
                <Text style={s.small}>
                  Rinde {portions(recipe.portions)} · {recipe.active} min de {recipe.components?.length ? "montaje" : "trabajo"}
                </Text>
                <Text style={[s.label, { color: brand.forest }]}>Usar esta receta</Text>
              </View>
              <Ionicons name="chevron-forward" color={brand.forest} size={20} />
            </Tap>
            {products.length > 0 && (
              <Details label={"Copiar presentación (" + products.length + ")"}>
                {products.map((p) => (
                  <Tap
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={
                      "Copiar " + p.name + ", " + portions(p.portions) + ", " + money(p.price)
                    }
                    onPress={() => pick({ kind: "product", variantOf: p })}
                    style={[s.row, { paddingVertical: 10, borderTopWidth: 1, borderColor: brand.line }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.label}>{p.name}</Text>
                      <Text style={s.small}>
                        {portions(p.portions)} · {money(p.price)}
                      </Text>
                    </View>
                    <Ionicons name="copy-outline" size={20} color={brand.forest} />
                  </Tap>
                ))}
              </Details>
            )}
          </Card>
        )}
      </Browse>
    </Sheet>
  );
}
