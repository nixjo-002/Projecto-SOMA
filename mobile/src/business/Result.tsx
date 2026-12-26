import { useState } from "react";
import { Segmented } from "../member/finance/kit";
import { Text, View } from "react-native";
import { Hero, BigMoney, Eyebrow, s } from "../member/ui";
import { money, type Quote, type Recipe, portions } from "./model";

export function Result({ q }: { q: Quote }) {
  const r = q.recipe;
  const [tab, setTab] = useState<"summary" | "work" | "buy">("summary");
  const active =
    r.active * q.batches + (q.preparations ?? []).reduce((sum, p) => sum + p.batches * p.recipe.active, 0);

  return (
    <>
      <Hero>
        <Eyebrow light>{q.profit < 0 ? "Pérdida estimada" : "Resultado estimado"}</Eyebrow>
        <BigMoney light value={q.profit / 100} />
        <Text style={s.heroText}>
          {q.quantity} × {money(q.price)} · Margen {((q.profit * 100) / q.sale).toFixed(1)} %
        </Text>
        <Text style={s.heroText}>
          Venta {money(q.sale)} · Costo {money(q.cost)}
        </Text>
      </Hero>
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
          <Text style={s.label}>Costo por producto {money(q.cost / q.quantity)}</Text>
          <Text style={s.label}>
            {q.minutes} min en serie · {active} min de trabajo y {q.minutes - active} min de espera
          </Text>
          <Text style={s.text}>
            {q.spare === 1
              ? "Sobra una porción. "
              : q.spare
                ? "Sobran " + q.spare + " porciones. "
                : "Se vende toda la producción final. "}
            Solo se empaca lo vendido.
          </Text>
          <Text style={s.label}>
            Para un margen de {q.goal} % necesitas {money(q.suggested)} por producto.
          </Text>
          {q.suggested > q.price && (
            <Text style={s.fine}>
              {q.profit < 0 ? "Este pedido genera una pérdida." : "El precio queda por debajo de tu meta."}
            </Text>
          )}
        </>
      )}
      {tab === "buy" && q.shopping && (
        <>
          <Eyebrow>Compra de insumos desde cero</Eyebrow>
          <Text style={s.title}>{money(q.shopping.total)}</Text>
          <Text style={s.text}>
            Si no tienes existencias, compra paquetes completos. El costo de producción solo incluye lo
            consumido.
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
          <Eyebrow>Orden de preparación · {q.minutes} min</Eyebrow>
          {q.preparations?.map((part) => (
            <View key={part.recipe.id} style={{ gap: 8 }}>
              <Text style={s.label}>
                {part.recipe.name} · {part.batches} {part.batches === 1 ? "tanda" : "tandas"} · {part.minutes}{" "}
                min
              </Text>
              <Text style={s.text}>
                Se necesitan {portions(part.required)}.
                {part.spare ? " Excedente de " + portions(part.spare) + "." : ""}
              </Text>
              <Breakdown r={part.recipe} />
              <View style={s.divider} />
            </View>
          ))}
          <Text style={s.label}>
            {r.name} · {q.batches} {q.batches === 1 ? "tanda" : "tandas"} ·{" "}
            {q.batches * (r.active + r.waiting)} min
          </Text>
          <Breakdown r={r} />
          <Text style={s.small}>
            Empaque por producto {money(q.product.packaging)}. Los componentes se muestran redondeados.
          </Text>
        </>
      )}
    </>
  );
}

function Breakdown({ r }: { r: Recipe }) {
  return (
    <>
      <Eyebrow>
        {r.name} · v{r.revision ?? 1} · Por tanda
      </Eyebrow>
      {r.ingredients.map((o, i) => {
        const gross = (o.quantity * 100) / (100 - (o.waste ?? 0));
        return (
          <Text key={i} style={s.text}>
            {o.name} · {o.supplier} · {money((o.cents * gross) / o.size)}
            {"\n"}
            {o.waste ? gross.toFixed(2) + " " + o.unit + " con " + o.waste + " % de merma para obtener " : ""}
            {o.quantity} {o.unit}
          </Text>
        );
      })}
      {!!r.steps && <Text style={s.text}>{r.steps}</Text>}
      <Text style={s.text}>
        Trabajo {money((r.hourly * r.active) / 60)} · Otros {money(r.extras)}
      </Text>
    </>
  );
}
