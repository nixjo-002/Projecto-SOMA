import { Details } from "./Details";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Text, View } from "react-native";
import type { Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Sheet, GhostButton, PrimaryButton } from "../member/finance/kit";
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
  return (
    <Sheet
      visible
      fullHeight
      title="¿Qué vas a vender?"
      subtitle={
        rows.length
          ? "Elige una receta o copia un producto para cambiar su tamaño y precio."
          : "Con una receta podrás calcular cuánto te cuesta cada producto."
      }
      onClose={close}
    >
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
                  Rinde {portions(recipe.portions)} · {recipe.active} min de trabajo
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
      <Details label="Aún no tengo la receta">
        <Text style={s.text}>
          Puedes guardar el nombre, la presentación y el precio. Para cotizar y recibir pedidos tendrás que
          vincular una receta.
        </Text>
        <GhostButton label="Registrar producto sin receta" onPress={() => pick({ kind: "product" })} />
      </Details>
    </Sheet>
  );
}
