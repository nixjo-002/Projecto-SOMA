import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { brand, control, space, typography } from "../brand";
import Tap from "../components/Tap";
import { Eyebrow, s } from "../member/ui";
import { ItemIcon } from "./ItemIcon";
import { Details } from "./Details";
import { AmountRow } from "./FinancialSummary";
import { money, portions, type Quote } from "./model";
import { preparationCosts, quoteCosts } from "./quoteCosts";
import { marginLabel } from "./simulation";

type Part = ReturnType<typeof preparationCosts>[number];

function PartRow({ part }: { part: Part }) {
  const [open, setOpen] = useState(false);
  const { recipe, batches, materials, labor, services } = part;
  return (
    <View>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint="Consultar ingredientes y tiempo"
        style={styles.part}
        onPress={() => setOpen(!open)}
      >
        <Ionicons name={open ? "chevron-down" : "chevron-forward"} size={16} color={brand.forest} />
        <Text style={[typography.label, styles.grow]}>{part.name}</Text>
        <Text style={styles.amount}>{money(part.total)}</Text>
      </Tap>
      {open && (
        <View style={styles.detail}>
          <Text style={typography.caption}>
            {batches} {batches === 1 ? "tanda" : "tandas"} · {recipe.active * batches} min de trabajo
            {recipe.waiting ? " y " + recipe.waiting * batches + " min de espera" : ""}
          </Text>
          {!!part.spare && (
            <Text style={typography.caption}>Te quedan {portions(part.spare)} de esta preparación.</Text>
          )}
          {materials.map(({ item, quantity, cents }, i) => (
            <View key={i}>
              <AmountRow
                label={item.name + " · " + Number(quantity.toFixed(2)) + " " + item.unit}
                value={money(cents)}
              />
              <Text style={typography.small}>
                {item.supplier}
                {item.waste ? " · Incluye " + item.waste + " % de merma" : ""}
              </Text>
            </View>
          ))}
          {!!labor && <AmountRow label={"Tu tiempo · " + money(recipe.hourly) + "/h"} value={money(labor)} />}
          {!!services && <AmountRow label="Luz, agua, gas y otros gastos" value={money(services)} />}
          {!!recipe.steps && <Text style={typography.caption}>{recipe.steps}</Text>}
        </View>
      )}
    </View>
  );
}

export function Result({ q }: { q: Quote }) {
  const costs = quoteCosts(q);
  const parts = preparationCosts(q);
  const { partial, cost, profit, production, sold, produced, packaging, extra } = costs;
  const margin = marginLabel((profit * 100) / q.sale, q.goal);
  const active =
    q.recipe.active * q.batches +
    (q.preparations ?? []).reduce((sum, p) => sum + p.batches * p.recipe.active, 0);
  return (
    <View style={styles.body}>
      <View style={styles.summary}>
        <View style={s.row}>
          <ItemIcon name={q.product.name} icon={q.product.icon} size={56} />
          <View style={[styles.summary, styles.grow]}>
            <AmountRow
              label={q.quantity === 1 ? "Precio de venta" : q.quantity + " × " + money(q.price)}
              value={money(q.sale)}
            />
            <AmountRow
              label={partial ? "Costo de " + portions(sold) : "Costo del pedido"}
              value={money(cost)}
            />
          </View>
        </View>
        <View style={s.divider} />
        <View style={styles.row}>
          <Text style={typography.title}>
            {profit < 0 ? "Pérdida" : profit === 0 ? "Sin ganancia" : "Ganancia"}
            {profit ? " estimada" : ""}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.heading, { color: profit < 0 ? brand.danger : brand.forest }]}
          >
            {money(Math.abs(profit))}
          </Text>
        </View>
        {partial && (
          <Text style={styles.condition}>
            Si aprovechas {q.spare === 1 ? "la porción restante" : "las " + q.spare + " porciones restantes"}.
          </Text>
        )}
        <Text style={typography.caption}>
          Margen {margin}
          {q.goal ? " · Meta " + q.goal + " %" : ""}
          {q.quantity > 1 ? " · Costo medio " + money(cost / q.quantity) + " por unidad" : ""}
        </Text>
      </View>

      {partial && (
        <View style={styles.summary}>
          <Text style={typography.label}>
            Preparas {portions(produced)} y vendes {sold}
          </Text>
          <AmountRow label="Preparación de lo vendido" value={money(costs.share)} />
          {!!packaging && <AmountRow label="Empaque" value={money(packaging)} />}
          {q.extra && <AmountRow label={q.extra.name} value={money(extra)} />}
          <Text style={typography.body}>
            Preparar todo y entregar este pedido cuesta {money(q.cost)}. Si el resto se pierde,{" "}
            {q.profit < 0
              ? "pierdes " + money(-q.profit)
              : q.profit === 0
                ? "cubres el costo"
                : "ganas " + money(q.profit)}
            .
          </Text>
        </View>
      )}

      <View>
        <Eyebrow>{partial ? "Preparación de " + portions(produced) : "Desglose del costo"}</Eyebrow>
        {parts.map((part) => (
          <PartRow key={part.recipe.id} part={part} />
        ))}
        {!parts.length && <AmountRow label="Preparación" value={money(production)} />}
        {!partial && q.extra && (
          <View style={styles.fixed}>
            <Ionicons name="add-circle-outline" size={16} color={brand.muted} />
            <Text style={[typography.body, styles.grow]}>{q.extra.name}</Text>
            <Text style={styles.amount}>{money(extra)}</Text>
          </View>
        )}
        {!partial && packaging > 0 && (
          <View style={styles.fixed}>
            <Ionicons name="cube-outline" size={16} color={brand.muted} />
            <Text style={[typography.body, styles.grow]}>Empaque</Text>
            <Text style={styles.amount}>{money(packaging)}</Text>
          </View>
        )}
        {partial && (
          <View style={styles.total}>
            <AmountRow label="Producción completa" value={money(production)} />
          </View>
        )}
      </View>
      {q.extra && (
        <Text style={typography.caption}>
          El precio incluye {money(q.extra.charge * q.quantity)} por {q.extra.name}.
        </Text>
      )}
      {(q.client || q.day) && (
        <Text style={typography.label}>
          {[q.client, q.day?.split("-").reverse().join("/")].filter(Boolean).join(" · ")}
        </Text>
      )}
      {!!q.notes && <Text style={typography.body}>{q.notes}</Text>}
      {q.pricing && (
        <Text style={typography.caption}>
          {q.pricing.replacement
            ? "Precios actuales. Con la receta guardada, preparar todo costaba " +
              money(q.pricing.original) +
              "."
            : "Usas los costos de la receta guardada."}
          {"\n"}Cambió el precio de {q.pricing.names.join(", ")}.
        </Text>
      )}
      {!q.roundedUsage &&
        [q.recipe, ...(q.preparations ?? []).map((p) => p.recipe)].some((r) =>
          r.ingredients.some((i) => i.waste),
        ) && (
          <Text style={typography.caption}>
            Esta cotización conserva el costo anterior. Vuelve a cotizar para actualizar la merma.
          </Text>
        )}
      {!!q.simulation?.discount && (
        <AmountRow
          label={"Lista por porción · " + q.simulation.discount + " % de descuento"}
          value={money(q.simulation.list)}
        />
      )}
      <View style={styles.total}>
        <Text style={typography.caption}>
          {q.minutes} min de producción · {active} de trabajo
          {q.minutes > active ? " y " + (q.minutes - active) + " de espera" : ""}
        </Text>
        {q.shopping && (
          <Details label="Ver lista de compras">
            <View style={styles.summary}>
              <AmountRow label="Si compras desde cero" value={money(q.shopping.total)} />
              <Text style={typography.caption}>
                Aquí se cuentan paquetes completos. El costo de la receta solo incluye lo que usas.
              </Text>
              {q.shopping.items.map((item) => (
                <View key={item.id}>
                  <AmountRow label={item.name} value={money(item.cost)} />
                  <Text style={typography.caption}>
                    {item.supplier} · {item.packs} × {item.size} {item.unit}
                  </Text>
                  <Text style={typography.small}>
                    Uso previsto · {item.gross} {item.unit}
                  </Text>
                </View>
              ))}
            </View>
          </Details>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.page },
  summary: { gap: space.small },
  row: { ...s.row, justifyContent: "space-between", flexWrap: "wrap", rowGap: space.tight },
  fixed: { ...s.row, paddingVertical: space.small },
  part: { ...s.row, minHeight: control.target, paddingVertical: space.small },
  grow: { flex: 1 },
  amount: { ...typography.label, fontVariant: ["tabular-nums"] },
  condition: { ...typography.label, color: brand.forest },
  detail: {
    paddingLeft: space.page,
    gap: space.small,
    paddingBottom: space.medium,
    borderLeftWidth: 2,
    borderColor: brand.goldSoft,
  },
  total: { paddingTop: space.medium, borderTopWidth: 1, borderColor: brand.line },
});
