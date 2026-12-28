import { Details } from "./Details";
import { SimulationQuote } from "./SimulationQuote";
import type { SalePlan } from "./quotePlan";
import { useState } from "react";
import { Text, View } from "react-native";
import type { Session } from "../api";
import { ShelfImage, ShelfAction } from "./Shelf";
import { ItemAction } from "./ItemAction";
import Tap from "../components/Tap";
import { palette } from "./panelIdentity";
import { brand, space, control } from "../brand";
import { Card, Eyebrow, Hero, s } from "../member/ui";
import { GhostButton, Segmented, Sheet } from "../member/finance/kit";
import type { Edit } from "./Editor";
import { ItemIcon } from "./ItemIcon";
import { Photo } from "./Photo";
import { StageList } from "./RecipeStages";
import { money, portions, recipeName, type Recipe, type Workshop } from "./model";
import { RecipeSimulator } from "./RecipeSimulator";
import { defaultScenario } from "./simulation";

type Tab = "ingredients" | "work" | "cost";
export function RecipeCard({
  recipe: r,
  presentations,
  data,
  current,
  edit,
  session,
  quoted,
  added,
}: {
  recipe: Recipe;
  presentations: Workshop["products"];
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
  const theme = data.identity?.theme;
  const colors = palette(theme);
  return (
    <Card style={{ gap: space.medium }}>
      <Tap
        accessibilityRole="button"
        accessibilityLabel={
          r.name + ", " + version + ", " + portions(r.portions) + " por tanda. Ver ingredientes"
        }
        onPress={() => open("ingredients")}
        style={s.row}
      >
        <ShelfImage source="recipes" session={session} item={r} theme={theme} />
        <View style={{ flex: 1, gap: space.tight }}>
          <Text style={s.small}>{version}</Text>
          <Text style={s.title}>{r.name}</Text>
          <Text style={[s.label, { color: colors.color }]}>{portions(r.portions)} por tanda</Text>
        </View>
      </Tap>
      <View style={{ gap: space.small }}>
        <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
          <Text style={s.label}>
            {r.active + r.waiting} min{r.components?.length ? " + subrecetas" : ""}
          </Text>
          <Text style={s.small}>
            {r.active} de trabajo · {r.waiting} de espera
          </Text>
        </View>
        {r.active + r.waiting > 0 && (
          <View
            style={{
              height: space.small,
              borderRadius: space.small,
              flexDirection: "row",
              overflow: "hidden",
            }}
          >
            <View style={{ flex: r.active, backgroundColor: colors.color }} />
            <View style={{ flex: r.waiting, backgroundColor: brand.gold }} />
          </View>
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          columnGap: space.medium,
          justifyContent: "space-between",
        }}
      >
        <ItemAction
          item={r.name}
          icon="list-outline"
          label={
            r.components?.length
              ? "Ingredientes y bases"
              : r.ingredients.length + (r.ingredients.length === 1 ? " ingrediente" : " ingredientes")
          }
          onPress={() => open("ingredients")}
        />
        <ItemAction
          item={r.name}
          icon="time-outline"
          label={
            r.stages?.length
              ? r.stages.length + (r.stages.length === 1 ? " etapa" : " etapas")
              : "Preparación"
          }
          onPress={() => open("work")}
        />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.medium }}>
        {current && (
          <ItemAction
            item={r.name}
            icon="create-outline"
            label="Editar"
            onPress={() => edit({ kind: "recipe", original: r })}
          />
        )}
        <ItemAction
          item={r.name}
          icon="copy-outline"
          label="Copiar"
          onPress={() => edit({ kind: "recipe", recipeTemplate: r })}
        />
        <ShelfAction
          primary
          label="Simular precio"
          icon="calculator-outline"
          theme={theme}
          press={() => open("cost")}
        />
        {!presentations.length && (
          <ShelfAction
            label="Crear producto"
            icon="add"
            theme={theme}
            press={() => edit({ kind: "product", recipe: r.id })}
          />
        )}
      </View>
      {!!presentations.length && (
        <Details
          label={
            presentations.length === 1
              ? "1 producto vinculado"
              : presentations.length + " productos vinculados"
          }
        >
          {presentations.map((p) => (
            <Tap
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={"Cotizar " + p.name + " por " + money(p.price)}
              style={[s.row, { minHeight: control.target }]}
              onPress={() => edit({ kind: "quote", product: p })}
            >
              <ItemIcon name={p.name} icon={p.icon} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{p.name}</Text>
                <Text style={s.small}>
                  {portions(p.portions)} · {money(p.price)}
                </Text>
              </View>
              <Text style={[s.label, { color: colors.color }]}>Cotizar</Text>
            </Tap>
          ))}
          <GhostButton label="Crear otro producto" onPress={() => edit({ kind: "product", recipe: r.id })} />
        </Details>
      )}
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
