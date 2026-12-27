import { SimulationQuote } from "./SimulationQuote";
import type { SalePlan } from "./quotePlan";
import { useState } from "react";
import { Text, View } from "react-native";
import type { Session } from "../api";
import { brand } from "../brand";
import { Card, Eyebrow, Hero, s } from "../member/ui";
import { GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import type { Edit } from "./Editor";
import { ItemIcon } from "./ItemIcon";
import { Photo } from "./Photo";
import { StageList } from "./RecipeStages";
import { portions, recipeName, type Recipe, type Workshop } from "./model";
import { RecipeSimulator } from "./RecipeSimulator";
import { defaultScenario } from "./simulation";

type Tab = "ingredients" | "work" | "cost";
export function RecipeCard({
  recipe: r,
  data,
  current,
  edit,
  session,
  quoted,
  added,
}: {
  recipe: Recipe;
  data: Workshop;
  current: boolean;
  edit: (v: Edit) => void;
  session: Session;
  quoted: (quote: Workshop["quotes"][number], order: boolean) => void;
  added: (product: Workshop["products"][number]) => void;
}) {
  const [tab, open] = useState<Tab>();
  const [plan, setPlan] = useState<SalePlan>();
  const [scenario, setScenario] = useState(() => defaultScenario(r.portions));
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
      <PrimaryButton label="Simular cuánto cobrar" onPress={() => open("cost")} />
      <GhostButton label="Ver ingredientes y preparación" onPress={() => open("ingredients")} />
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
      {plan ? (
        <SimulationQuote
          recipe={r}
          data={data}
          session={session}
          plan={plan}
          added={added}
          close={() => setPlan(undefined)}
          saved={(quote, order) => {
            setPlan(undefined);
            open(undefined);
            quoted(quote, order);
          }}
        />
      ) : (
        tab && (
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
            {tab === "cost" && (
              <RecipeSimulator
                quote={setPlan}
                recipe={r}
                session={session}
                fields={scenario}
                change={setScenario}
              />
            )}
          </Sheet>
        )
      )}
    </Card>
  );
}
