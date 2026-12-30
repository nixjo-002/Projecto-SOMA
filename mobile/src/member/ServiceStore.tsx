import { webExtra } from "../businessPricing";
import { useState } from "react";
import { Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { brand, space, radius, typography, control } from "../brand";
import { money } from "../business/model";
import { themes } from "../business/catalog";
import Tap from "../components/Tap";
import { SomaMascot } from "../components/SomaMascot";
import { Hero, Eyebrow, s } from "./ui";
import { GhostButton, PrimaryButton, Segmented } from "./finance/kit";
import { type Renewal, benefits, canSubmit } from "./renewals";
import { budgetExample, features, firstSteps, orderExample, planName } from "./storeModel";

const art = [
  { id: "miel", source: require("../../assets/catalog/miel.webp") },
  { id: "bosque", source: require("../../assets/catalog/bosque.webp") },
  { id: "ebano", source: require("../../assets/catalog/ebano.webp") },
];
const quantity = [6, 12, 24];
const groceries = [6000, 8500, 12000];
const term = (p: Renewal) => (p.months === 1 ? "1 mes" : p.months + " meses");

export function StoreEntry({ open }: { open: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel="Tienda de servicios. Explorar planes y demostraciones"
      onPress={open}
    >
      <Hero style={st.entry} dots={false}>
        <View style={st.copy}>
          <Eyebrow light>Tienda de servicios</Eyebrow>
          <Text style={s.heroTitle}>Planes de SOMA</Text>
          <View style={s.row}>
            <Text style={st.link}>Explorar planes</Text>
            <Ionicons name="arrow-forward" size={20} color={brand.goldSoft} />
          </View>
        </View>
        {width / fontScale > 290 && (
          <View pointerEvents="none" accessible={false} style={st.art}>
            <Image accessible={false} style={st.cover} source={art[0].source} />
            <Image accessible={false} style={st.product} source={require("../../assets/items/cake.webp")} />
          </View>
        )}
      </Hero>
    </Tap>
  );
}

export function Welcome({ plan, name }: { plan: Renewal; name?: string }) {
  const step = firstSteps(plan);
  if (!step) return null;
  return (
    <View style={st.gap}>
      <View style={s.row}>
        <View style={st.copy}>
          <Eyebrow>Pago aprobado</Eyebrow>
          <Text style={s.title}>{name ? name + ", tu plan está listo" : "Tu plan está listo"}</Text>
        </View>
        <SomaMascot pose="ok" size={72} />
      </View>
      <Text style={s.text}>{step.hint}</Text>
      <PrimaryButton label={step.label} onPress={() => router.push(step.route)} />
    </View>
  );
}

function DemoChoices({
  labels,
  index,
  select,
}: {
  labels: string[];
  index: number;
  select: (index: number) => void;
}) {
  return (
    <View style={st.options} accessibilityRole="radiogroup">
      {labels.map((label, i) => (
        <Tap
          key={label}
          accessibilityRole="radio"
          accessibilityState={{ checked: index === i }}
          onPress={() => select(i)}
          style={[st.option, index === i && st.chosen]}
        >
          <Text style={[st.optionText, index === i && st.white]}>{label}</Text>
        </Tap>
      ))}
    </View>
  );
}

function Demo({ code }: { code: string }) {
  const [index, select] = useState(0);
  const personal = code === "personal";
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 295;
  if (code === "web") {
    const selected = themes.find((t) => t.id === art[index].id)!;
    return (
      <View style={[st.demo, st.cream]}>
        <View style={[s.row, narrow && st.column]}>
          <Image
            resizeMode="contain"
            style={st.preview}
            accessibilityLabel={"Página de muestra con plantilla " + selected.name}
            source={art[index].source}
          />
          <View style={narrow ? st.gap : st.copy}>
            <Eyebrow>Plantilla</Eyebrow>
            <Text style={s.title}>{selected.name}</Text>
            <Text accessibilityLiveRegion="polite" style={s.text}>
              {selected.use}
            </Text>
            <Text style={s.small}>Elige un diseño</Text>
          </View>
        </View>
        <DemoChoices
          index={index}
          select={select}
          labels={art.map((item) => themes.find((t) => t.id === item.id)!.name)}
        />
      </View>
    );
  }
  const order = orderExample(quantity[index]);
  const budget = budgetExample(groceries[index]);
  return (
    <View style={[st.demo, personal ? st.mint : st.cream]}>
      <View style={s.row}>
        <View style={st.copy}>
          <Eyebrow>{personal ? "Ejemplo mensual" : "Pedido de ejemplo"}</Eyebrow>
          <Text style={s.label}>{personal ? "Saldo disponible" : "Ganancia del pedido"}</Text>
          <Text accessibilityLiveRegion="polite" style={st.result}>
            {money(personal ? budget.balance : order.profit)}
          </Text>
        </View>
        {!narrow &&
          (personal ? (
            <SomaMascot pose="saving" size={90} />
          ) : (
            <Image
              source={require("../../assets/items/brownie.webp")}
              style={st.brownie}
              accessible={false}
            />
          ))}
      </View>
      {personal ? (
        <View style={st.bar}>
          <View style={[st.spent, { width: `${(budget.spent / budget.income) * 100}%` }]} />
        </View>
      ) : null}
      <Text style={s.text}>
        {personal
          ? "Ingresos " + money(budget.income) + " · Gastos " + money(budget.spent)
          : "Venta " + money(order.sale) + " · Costo " + money(order.cost)}
      </Text>
      <Text style={s.small}>
        {personal
          ? "Tienes $320 de gastos fijos. Cambia el gasto en alimentos."
          : "Cada brownie se vende a $2.50 y cuesta $1.45. El empaque suma $1 por pedido."}
      </Text>
      <DemoChoices
        index={index}
        select={select}
        labels={personal ? groceries.map((n) => "$" + n / 100) : quantity.map((n) => n + " uds.")}
      />
    </View>
  );
}

function Compare({ plans, select }: { plans: Renewal[]; select: (code: string) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 310 || plans.some((p) => p.cents >= 10000);
  return (
    <>
      <Text style={s.text}>Cada precio cubre el período indicado. Elige un plan para probarlo.</Text>
      {plans
        .filter((p) => p.promo && p.promoEnd)
        .map((p) => (
          <Text key={p.plan} style={s.small}>
            {p.title} · Precio de bienvenida hasta el {p.promoEnd?.split("-").reverse().join("/")}. Precio
            regular {money(p.cents + (p.promo ?? 0))}.
          </Text>
        ))}
      {stacked ? (
        plans.map((p) => (
          <View key={p.plan} style={st.line}>
            <Text style={s.title}>{p.title}</Text>
            <Text style={s.label}>
              {money(p.cents)} · {term(p)}
            </Text>
            {features
              .filter((f) => f.plans.includes(p.plan))
              .map((f) => (
                <Text key={f.label} style={s.text}>
                  ✓ {f.label}
                </Text>
              ))}
            <GhostButton label={"Probar " + planName(p.plan)} onPress={() => select(p.plan)} />
          </View>
        ))
      ) : (
        <View style={st.table}>
          <View style={st.row}>
            <Text style={[st.head, st.feature]}>Incluye</Text>
            {plans.map((p) => (
              <Text key={p.plan} style={st.head}>
                {planName(p.plan)}
              </Text>
            ))}
          </View>
          {features
            .filter((f) => plans.some((p) => f.plans.includes(p.plan)))
            .map((f) => (
              <View key={f.label} style={st.row}>
                <Text style={[s.small, st.feature]}>{f.label}</Text>
                {plans.map((p) => {
                  const included = f.plans.includes(p.plan);
                  return (
                    <View
                      accessible
                      accessibilityLabel={p.title + (included ? ", incluido" : ", no incluido")}
                      key={p.plan}
                      style={st.cell}
                    >
                      <Ionicons
                        name={included ? "checkmark-circle" : "remove"}
                        size={21}
                        color={included ? brand.forest : brand.fieldLine}
                      />
                    </View>
                  );
                })}
              </View>
            ))}
          <View style={st.row}>
            <Text style={[s.small, st.feature]}>Precio por período</Text>
            {plans.map((p) => (
              <Text key={p.plan} style={st.head}>
                {money(p.cents)}
                {"\n"}
                {term(p)}
              </Text>
            ))}
          </View>
        </View>
      )}
      {!stacked &&
        plans.map((p) => (
          <Tap accessibilityRole="button" key={p.plan} style={st.try} onPress={() => select(p.plan)}>
            <Text style={[s.label, st.flex]}>Probar {p.title}</Text>
            <Ionicons name="arrow-forward" size={20} color={brand.forest} />
          </Tap>
        ))}
    </>
  );
}

export function ServiceStore({
  plans,
  selected,
  select,
  checkout,
}: {
  plans: Renewal[];
  selected: string;
  select: (code: string) => void;
  checkout: (p: Renewal) => void;
}) {
  const personal = plans.find((p) => p.plan === "personal");
  const business = plans.find((p) => p.plan === "business");
  const web = plans.find((p) => p.plan === "web");
  const extra = webExtra(business, web);
  const p = plans.find((item) => item.plan === selected) ?? plans[0];
  if (!p) return <Text style={s.text}>No hay planes disponibles en este momento.</Text>;
  if (selected === "compare" && plans.length > 1) return <Compare plans={plans} select={select} />;
  return (
    <>
      {personal && (business || web) && (
        <Segmented
          adaptive
          value={p.plan === "personal" ? "personal" : "shop"}
          onChange={(v) => select(v === "personal" ? "personal" : (business?.plan ?? "web"))}
          options={[
            { value: "personal", label: "Finanzas" },
            { value: "shop", label: "Mi negocio" },
          ]}
        />
      )}
      {p.plan !== "personal" && business && web && (
        <View style={st.gap}>
          {!personal && <Text style={s.title}>Mi negocio</Text>}
          <View style={st.heading}>
            <Text style={s.label}>Gestión</Text>
            <Text style={st.price}>
              {money(business.cents)} · {term(business)}
            </Text>
          </View>
          <Tap
            style={st.addon}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: p.plan === "web" }}
            onPress={() => select(p.plan === "web" ? "business" : "web")}
          >
            <Ionicons
              color={brand.forest}
              size={23}
              name={p.plan === "web" ? "checkbox" : "square-outline"}
            />
            <View style={st.copy}>
              <Text style={s.label}>{extra === null ? "Gestión + Web" : "Web"}</Text>
              <Text style={s.small}>Página y catálogo público</Text>
            </View>
            <Text style={st.price}>
              {extra === null ? money(web.cents) + " · " + term(web) : "+" + money(extra)}
            </Text>
          </Tap>
        </View>
      )}
      <View style={st.gap}>
        <View style={st.heading}>
          <Text style={s.title}>
            {p.plan === "personal"
              ? p.title
              : business && web
                ? "Total"
                : p.plan === "business"
                  ? "Mi negocio · Gestión"
                  : "Gestión + Web"}
          </Text>
          <Text style={st.price}>
            {money(p.cents)} · {term(p)}
          </Text>
        </View>
        <Text style={s.text}>{benefits(p.plan)}</Text>
        {!!p.promo && p.promoEnd && (
          <Text style={s.label}>
            Ahorra {money(p.promo)} hasta el {p.promoEnd.split("-").reverse().join("/")}. Renovación a precio
            regular de {money(p.cents + p.promo)}.
          </Text>
        )}
      </View>
      <Demo key={p.plan} code={p.plan} />
      {canSubmit(p) ? (
        <PrimaryButton label={"Continuar · " + money(p.cents)} onPress={() => checkout(p)} />
      ) : (
        <Text style={s.text}>Contratación en pausa. Puedes explorar las demostraciones.</Text>
      )}
      {plans.length > 1 && <GhostButton label="Comparar planes" onPress={() => select("compare")} />}
      <Text style={s.small}>La administración de grupos se cobra al grupo según su configuración.</Text>
    </>
  );
}

const st = StyleSheet.create({
  entry: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: brand.forestDeep,
  },
  copy: { flex: 1, gap: space.small },
  gap: { gap: space.small },
  flex: { flex: 1 },
  art: { width: 88, height: 100 },
  cover: {
    position: "absolute",
    width: 84,
    height: 149,
    right: 0,
    top: 0,
    borderRadius: radius.field,
    transform: [{ rotate: "10deg" }],
  },
  product: {
    position: "absolute",
    height: 76,
    width: 76,
    left: -space.large,
    bottom: -space.page,
    transform: [{ rotate: "-10deg" }],
  },
  link: { ...typography.label, color: brand.goldSoft },
  addon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#E5EFE6",
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: space.small,
  },
  price: { ...typography.label, color: brand.forest },
  demo: { padding: space.page, gap: space.medium, borderRadius: radius.hero },
  cream: { backgroundColor: brand.goldWash },
  mint: { backgroundColor: brand.inactive },
  column: { flexDirection: "column" },
  preview: { height: 192, width: 110, borderRadius: radius.field },
  result: { ...typography.heading, color: brand.forestDeep },
  brownie: { width: 90, height: 90 },
  bar: {
    height: space.small,
    borderRadius: space.tight,
    backgroundColor: brand.forest,
    overflow: "hidden",
  },
  spent: { height: "100%", backgroundColor: brand.gold },
  options: { flexDirection: "row", flexWrap: "wrap", gap: space.tight },
  option: {
    flexGrow: 1,
    backgroundColor: brand.surface,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
    minHeight: control.target,
    paddingHorizontal: space.small,
  },
  optionText: { ...typography.label, color: brand.forest },
  chosen: { backgroundColor: brand.forest },
  white: { color: brand.surface },
  table: {
    backgroundColor: brand.surface,
    borderRadius: radius.card,
    paddingHorizontal: space.medium,
  },
  row: {
    flexDirection: "row",
    borderBottomColor: brand.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: control.target,
    alignItems: "center",
    paddingVertical: space.small,
  },
  cell: { flex: 1, alignItems: "center" },
  head: {
    ...typography.small,
    fontWeight: "700",
    color: brand.forest,
    textAlign: "center",
    flex: 1,
  },
  feature: { flex: 1.45, textAlign: "left" },
  try: { ...s.row, minHeight: control.target },
  line: { gap: space.small, borderBottomWidth: 1, borderColor: brand.line },
});
