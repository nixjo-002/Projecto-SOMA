import { CakeSummary } from "./CakeSummary";
import { Details } from "./Details";
import { grossAmount } from "./recipeDraft";
import { FinancialSummary, AmountRow } from "./FinancialSummary";
import { brand } from "../brand";
import { useState } from "react";
import { Segmented } from "../member/finance/kit";
import { Text, View } from "react-native";
import { Eyebrow, s } from "../member/ui";
import { priceComparison, money, type Quote, type Recipe, portions } from "./model";

export function Result({ q, compact = false }: { q: Quote; compact?: boolean }) {
  const r = q.recipe;
  const [tab, setTab] = useState<"summary" | "work" | "buy">("summary");
  const { bars, netPerUnit } = priceComparison(q);
  const active =
    r.active * q.batches + (q.preparations ?? []).reduce((sum, p) => sum + p.batches * p.recipe.active, 0);

  return (
    <>
      <FinancialSummary
        sale={q.sale}
        cost={q.cost}
        goal={q.goal}
        packaging={q.product.packaging * q.quantity}
      />
      {(q.client || q.day) && <Text style={s.label}>{[q.client, q.day?.split("-").reverse().join("/")].filter(Boolean).join(" · ")}</Text>}
      {!!q.notes && <Text style={s.text}>{q.notes}</Text>}
      {q.extra && <Text style={s.text}>{q.quantity} × {q.extra.name} · Costo {money(q.extra.cost * q.quantity)} · Cobro {money(q.extra.charge * q.quantity)} incluidos</Text>}
      {q.pricing && (
        <Text style={s.small}>
          {q.pricing.replacement
            ? "Costo con precios actuales " + money(q.cost) + " · Con la receta guardada " + money(q.pricing.original)
            : "Usas los costos de la receta guardada."}
          {"\n"}Cambió el precio de {q.pricing.names.join(", ")}.
        </Text>
      )}
      {!q.roundedUsage &&
        [r, ...(q.preparations ?? []).map((p) => p.recipe)].some((recipe) =>
          recipe.ingredients.some((item) => item.waste),
        ) && (
          <Text style={s.small}>
            Esta cotización conserva el costo anterior. La lista de compras usa el redondeo actual. Vuelve a
            cotizar para revisar el margen antes de vender.
          </Text>
        )}
      {!!q.simulation?.discount && (
        <AmountRow
          label={"Lista por porción · " + q.simulation.discount + " % de descuento"}
          value={money(q.simulation.list)}
        />
      )}
      {compact && q.spare > 0 && (
        <Text style={s.text}>
          El costo incluye la preparación completa.{" "}
          {q.spare === 1 ? "Queda 1 porción" : "Quedan " + q.spare + " porciones"} sin vender.
        </Text>
      )}
      <Details label="Ver precios, preparación y compras" initiallyOpen={!compact}>
        <Segmented
          adaptive
          value={tab}
          onChange={setTab}
          options={[
            { value: "summary", label: "Precio" },
            { value: "work", label: "Tandas" },
            { value: "buy", label: "Compras" },
          ]}
        />
        {tab === "summary" && (
          <>
            <Eyebrow>Comparación por unidad</Eyebrow>
            {bars.map(({ label, value, width }, index) => (
              <View key={label} style={{ gap: 6 }}>
                <View style={s.row}>
                  <Text style={[s.text, { flex: 1 }]}>{label}</Text>
                  <Text style={s.label}>{money(value)}</Text>
                </View>
                <View style={{ height: 7, borderRadius: 8, backgroundColor: brand.line }}>
                  <View
                    style={{
                      height: 7,
                      borderRadius: 8,
                      backgroundColor: [brand.muted, brand.forest, brand.gold][index],
                      width: `${width}%`,
                    }}
                  />
                </View>
              </View>
            ))}
            <View style={{ gap: 6 }}>
              <Text style={s.label}>
                {netPerUnit === 0
                  ? "El precio cubre justo el costo."
                  : (netPerUnit < 0 ? "Pérdida" : "Ganancia") +
                    " media por unidad · " +
                    (Math.abs(netPerUnit) < 0.5 ? "menos de $0.01" : money(Math.abs(netPerUnit)))}
              </Text>
              {q.suggested > q.price && (
                <Text style={s.text}>
                  {q.goal ? "Para alcanzar tu margen" : "Para cubrir el costo"}, sube{" "}
                  {money(q.suggested - q.price)} por unidad.
                </Text>
              )}
            </View>
            <Text style={s.label}>
              {active} min de trabajo
              {q.minutes > active ? " y " + (q.minutes - active) + " min de espera" : ""}
            </Text>
            <Text style={s.text}>
              {q.spare === 1
                ? "Sobra una porción. "
                : q.spare
                  ? "Sobran " + q.spare + " porciones. "
                  : "Se vende toda la producción final. "}
              Solo se empaca lo vendido.
            </Text>
          </>
        )}
        {tab === "buy" && q.shopping && (
          <>
            <Eyebrow>Compra de insumos desde cero</Eyebrow>
            <Text style={s.title}>{money(q.shopping.total)}</Text>
            <Text style={s.text}>
              Aquí pagas paquetes completos. Al calcular tu ganancia solo contamos lo que usas. Si necesitas
              parte de un huevo, contamos el huevo entero.
            </Text>
            {q.shopping.items.map((item) => (
              <View key={item.id} style={{ gap: 5 }}>
                <View style={s.divider} />
                <View style={s.row}>
                  <Text style={[s.label, { flex: 1 }]}>{item.name}</Text>
                  <Text style={s.amount}>{money(item.cost)}</Text>
                </View>
                <Text style={s.text}>
                  {item.supplier} · {item.packs} × {item.size} {item.unit}
                </Text>
                <Text style={s.small}>
                  Uso previsto con merma · {item.gross} {item.unit}
                </Text>
              </View>
            ))}
            <Text style={s.small}>Sin empaque, trabajo ni otros gastos. Precios de la cotización.</Text>
          </>
        )}
        {tab === "work" && (
          <>
            <CakeSummary quote={q} />
            <Eyebrow>Orden de preparación · {q.minutes} min</Eyebrow>
            {q.preparations?.map((part) => (
              <View key={part.recipe.id} style={{ gap: 8 }}>
                <Text style={s.label}>
                  {part.recipe.name} · {part.batches} {part.batches === 1 ? "tanda" : "tandas"} ·{" "}
                  {part.minutes} min
                </Text>
                <Text style={s.text}>
                  Se necesitan {portions(part.required)}.
                  {part.spare ? " Excedente de " + portions(part.spare) + "." : ""}
                </Text>
                <Breakdown r={part.recipe} batches={part.batches} rounded={q.roundedUsage} />
                <View style={s.divider} />
              </View>
            ))}
            <Text style={s.label}>
              {r.name} · {q.batches} {q.batches === 1 ? "tanda" : "tandas"} ·{" "}
              {q.batches * (r.active + r.waiting)} min
            </Text>
            <Breakdown r={r} batches={q.batches} rounded={q.roundedUsage} />
            <Text style={s.small}>
              Empaque por producto {money(q.product.packaging)}. Los componentes se muestran redondeados.
            </Text>
          </>
        )}
      </Details>
    </>
  );
}

function Breakdown({ r, batches, rounded }: { r: Recipe; batches: number; rounded?: boolean }) {
  return (
    <>
      <Eyebrow>
        {r.name} · v{r.revision ?? 1} · Total de esta preparación
      </Eyebrow>
      {r.ingredients.map((o, i) => {
        const gross = rounded
          ? grossAmount(o.quantity, o.unit, o.waste, batches)
          : (o.quantity * batches * 100) / (100 - (o.waste ?? 0));
        return (
          <Text key={i} style={s.text}>
            {o.name} · {o.supplier} · {money((o.cents * gross) / o.size)}
            {"\n"}
            {o.waste
              ? Number(gross.toFixed(2)) + " " + o.unit + " con " + o.waste + " % de merma para obtener "
              : ""}
            {o.quantity * batches} {o.unit}
          </Text>
        );
      })}
      {!!r.steps && <Text style={s.text}>{r.steps}</Text>}
      <Text style={s.text}>
        Trabajo {money((r.hourly * r.active * batches) / 60)} · Otros {money(r.extras * batches)}
      </Text>
    </>
  );
}
