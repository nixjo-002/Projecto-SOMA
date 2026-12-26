import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { Card, Eyebrow, Hero, s } from "../member/ui";
import { Field, GhostButton, PrimaryButton, Segmented, Sheet, TextBox } from "../member/finance/kit";
import type { Edit } from "./Editor";
import { ItemIcon } from "./ItemIcon";
import { Photo } from "./Photo";
import { StageList } from "./RecipeStages";
import { money, portions, recipeName, type Recipe, type Workshop } from "./model";
import { simulateBatch } from "./recipeDraft";

type Batch = {
  cost: number;
  active: number;
  waiting: number;
  materials: number;
  labor: number;
  extras: number;
};
type Tab = "ingredients" | "work" | "cost";
export function RecipeCard({
  recipe: r,
  data,
  current,
  edit,
  session,
}: {
  recipe: Recipe;
  data: Workshop;
  current: boolean;
  edit: (v: Edit) => void;
  session: Session;
}) {
  const [tab, open] = useState<Tab>();
  const [batch, setBatch] = useState<Batch>();
  const [failure, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [price, typePrice] = useState("");
  const simulation = batch && simulateBatch(batch.cost, r.portions, price);
  useEffect(() => {
    if (tab !== "cost" || batch) return;
    let live = true;
    api<Batch>("business/recipes/" + r.id + "/cost", session)
      .then((value) => {
        if (live) {
          fail("");
          setBatch(value);
        }
      })
      .catch((e) => {
        if (live) fail(e instanceof Error ? e.message : "No se pudo calcular la tanda.");
      });
    return () => {
      live = false;
    };
  }, [tab, batch, session, r.id, attempt]);
  const version = "Versión " + r.revision + " · " + (current ? "Actual" : "Anterior");
  return (
    <Card>
      <View style={s.row}>
        {r.pictured ? (
          <Photo session={session} source="recipes" id={r.id} size={80} />
        ) : (
          <ItemIcon name={r.name} size={74} />
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <Eyebrow>{version}</Eyebrow>
          <Text style={s.title}>{r.name}</Text>
          <Text style={s.small}>
            {portions(r.portions)} · {r.active + r.waiting} min{r.components?.length ? " + subrecetas" : ""}
          </Text>
        </View>
      </View>
      <View style={{ backgroundColor: brand.paper, borderRadius: 14, padding: 12, gap: 5 }}>
        <Text style={s.label}>
          {r.ingredients.length} {r.ingredients.length === 1 ? "ingrediente" : "ingredientes"}
          {r.components?.length
            ? " · " + r.components.length + (r.components.length === 1 ? " subreceta" : " subrecetas")
            : ""}
          {r.stages?.length ? " · " + r.stages.length + (r.stages.length === 1 ? " etapa" : " etapas") : ""}
        </Text>
        <Text style={s.small}>
          Trabajo · {r.active} min · Espera · {r.waiting} min
        </Text>
      </View>
      <PrimaryButton label="Ver ficha y costos" onPress={() => open("ingredients")} />
      <View style={s.row}>
        {current && (
          <View style={{ flex: 1 }}>
            <GhostButton label="Editar receta" onPress={() => edit({ kind: "recipe", original: r })} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <GhostButton label="Crear producto" onPress={() => edit({ kind: "product", recipe: r.id })} />
        </View>
      </View>
      {tab && (
        <Sheet
          visible
          fullHeight
          title={r.name}
          subtitle={version + " · " + portions(r.portions)}
          pageKey={tab}
          onClose={() => open(undefined)}
        >
          <Segmented
            adaptive
            value={tab}
            options={[
              { value: "ingredients", label: "Ingredientes" },
              { value: "work", label: "Preparación" },
              { value: "cost", label: "Costos" },
            ]}
            onChange={open}
          />
          {tab === "ingredients" && (
            <>
              {r.pictured && <Photo session={session} source="recipes" id={r.id} />}
              <Eyebrow>Para una tanda</Eyebrow>
              {r.ingredients.map((item, i) => (
                <View key={i} style={s.row}>
                  <ItemIcon
                    name={item.name}
                    kind="supply"
                    icon={item.icon ?? data.offers.find((o) => o.id === item.id)?.icon}
                    size={50}
                  />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.label}>{item.name}</Text>
                    <Text style={s.small}>
                      {item.supplier}
                      {item.waste ? " · Merma " + item.waste + " %" : ""}
                    </Text>
                  </View>
                  <Text style={s.label}>
                    {item.quantity} {item.unit}
                  </Text>
                </View>
              ))}
              {r.components?.map((part) => (
                <View key={part.recipe} style={s.row}>
                  <ItemIcon name={recipeName(data.recipes, part.recipe)} size={50} />
                  <Text style={[s.text, { flex: 1 }]}>
                    {recipeName(data.recipes, part.recipe)} · {portions(part.quantity)}
                  </Text>
                </View>
              ))}
              {r.ingredients.some((i) => i.waste) && (
                <Text style={s.small}>Las cantidades son útiles. El costo incluye la merma.</Text>
              )}
            </>
          )}
          {tab === "work" && (
            <>
              <Hero>
                <Eyebrow light>Tiempo de esta preparación</Eyebrow>
                <Text style={[s.title, { color: "white" }]}>{r.active + r.waiting} min</Text>
                <Text style={[s.text, { color: "white" }]}>
                  {r.active} min de trabajo · {r.waiting} min de espera
                </Text>
              </Hero>
              <StageList stages={r.stages} />
              {!!r.steps.trim() && <Text style={s.text}>{r.steps}</Text>}
              {!r.steps.trim() && !r.stages?.length && (
                <Text style={s.text}>
                  Esta versión solo tiene tiempos totales. Puedes añadir instrucciones al editar la receta.
                </Text>
              )}
            </>
          )}
          {tab === "cost" &&
            (batch ? (
              <>
                <Hero>
                  <Eyebrow light>Costo por tanda</Eyebrow>
                  <Text style={[s.title, { color: "white", fontSize: 32 }]}>{money(batch.cost)}</Text>
                  <Text style={[s.text, { color: "white" }]}>
                    {money(batch.cost / r.portions)} en promedio · {portions(r.portions)}
                  </Text>
                </Hero>
                <View style={{ backgroundColor: brand.paper, borderRadius: 16, padding: 14, gap: 12 }}>
                  {(
                    [
                      ["Ingredientes", batch.materials],
                      ["Trabajo · " + batch.active + " min", batch.labor],
                      ["Otros costos", batch.extras],
                    ] as const
                  ).map(([label, value]) => (
                    <View key={label} style={s.row}>
                      <Text style={[s.text, { flex: 1 }]}>{label}</Text>
                      <Text style={s.label}>{money(value)}</Text>
                    </View>
                  ))}
                  <Text style={s.small}>
                    Espera · {batch.waiting} min sin cargo de mano de obra.
                    {r.components?.length ? " Incluye las tandas completas de subrecetas." : ""}
                  </Text>
                </View>
                <Field
                  label="Simular precio por porción (USD)"
                  hint={
                    "Para cubrir costos, cobra al menos " +
                    money(Math.ceil(batch.cost / r.portions)) +
                    " por porción."
                  }
                >
                  <TextBox
                    accessibilityLabel="Precio por porción"
                    value={price}
                    onChangeText={typePrice}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    maxLength={10}
                  />
                </Field>
                {simulation ? (
                  <View
                    style={{
                      backgroundColor: simulation.net < 0 ? brand.goldWash : "#E7F3EB",
                      padding: 15,
                      borderRadius: 16,
                      gap: 5,
                    }}
                  >
                    <Text style={s.label}>
                      {simulation.net < 0 ? "Pérdida" : "Ganancia"} por tanda ·{" "}
                      {money(Math.abs(simulation.net))}
                    </Text>
                    <Text style={s.text}>
                      Venta {money(simulation.sale)} · Margen {simulation.margin.toFixed(1)} %
                    </Text>
                  </View>
                ) : (
                  !!price && <Text style={s.small}>Ingresa un precio positivo con hasta dos decimales.</Text>
                )}
                <Text style={s.small}>
                  Se venden todas las porciones, sin empaque y con los precios de esta versión. La simulación
                  no modifica tus productos.
                </Text>
              </>
            ) : failure ? (
              <>
                <Text style={s.text}>{failure}</Text>
                <GhostButton
                  label="Reintentar"
                  onPress={() => {
                    fail("");
                    retry(attempt + 1);
                  }}
                />
              </>
            ) : (
              <ActivityIndicator color={brand.forest} accessibilityLabel="Calculando costos" />
            ))}
        </Sheet>
      )}
    </Card>
  );
}
