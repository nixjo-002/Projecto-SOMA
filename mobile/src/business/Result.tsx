import { Text, View } from "react-native";
import { Hero, BigMoney, Eyebrow, s } from "../member/ui";
import { money, type Quote } from "./model";

export function Result({ q }: { q: Quote }) {
  const r = q.recipe;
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
      <Text style={s.label}>
        {q.batches} {q.batches === 1 ? "tanda" : "tandas"} · {q.minutes} min en serie
      </Text>
      <Text style={s.text}>
        {q.spare === 1
          ? "Sobra una porción. "
          : q.spare
            ? "Sobran " + q.spare + " porciones. "
            : "Se utiliza toda la producción. "}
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
      <View style={s.divider} />
      <Eyebrow>{r.name} · Por tanda</Eyebrow>
      {r.ingredients.map((o, i) => (
        <Text key={i} style={s.text}>
          {o.quantity} {o.unit} de {o.name} · {o.supplier} · {money((o.cents * o.quantity) / o.size)}
        </Text>
      ))}
      <Text style={s.text}>
        Trabajo {money((r.hourly * r.active) / 60)} · Otros {money(r.extras)}
      </Text>
      <Text style={s.small}>
        Empaque por producto {money(q.product.packaging)}. Los componentes se muestran redondeados.
      </Text>
    </>
  );
}
