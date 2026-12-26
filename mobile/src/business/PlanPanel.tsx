import { Amount } from "./MoneyRows";
import { BusinessInput } from "./BusinessInput";
import { useState } from "react";
import { Text, View } from "react-native";
import { brand } from "../brand";
import { todayEcuador } from "../member/finance/input";
import { Field, GhostButton, Chips } from "../member/finance/kit";
import { Bar, Card, Eyebrow, s } from "../member/ui";
import { money, numberField, recipeName, type Workshop } from "./model";
import { when } from "./orders";
import { percent, type Report } from "./insights";
import { breakEven, review, weekly } from "./planning";

export function Balance({ r, recorded }: { r: Report; recorded: number }) {
  const [input, setInput] = useState("");
  let expenses;
  try {
    expenses = numberField(input || "0", "Gastos", true, 0, 1e10);
  } catch {
    expenses = null;
  }
  const result = expenses === null ? null : breakEven(r, expenses + recorded);
  return (
    <Card>
      <Eyebrow>Punto de equilibrio del mes</Eyebrow>
      <Amount label="Gastos registrados" value={recorded} />
      {!!r.commercial && <Amount label="Reembolsos definitivos" value={r.commercial} />}
      <Amount label="Bajas y cancelaciones" value={r.losses + r.cancelledCost} />
      <Amount
        label="Resultado tras gastos y bajas"
        strong
        value={r.profit - recorded - r.losses - r.cancelledCost - (r.commercial ?? 0)}
      />
      <View style={s.divider} />
      <Field
        label="Simular gastos adicionales (USD)"
        hint="No se guarda. Excluye los gastos que ya incluiste en las recetas."
      >
        <BusinessInput
          accessibilityLabel="Gastos fijos adicionales"
          keyboardType="decimal-pad"
          value={input}
          placeholder="0,00"
          maxLength={12}
          invalid={expenses === null}
          onChangeText={setInput}
        />
      </Field>
      {!input && !recorded && !r.losses && !r.cancelledCost && !r.commercial ? (
        <Text style={s.text}>Ingresa tus gastos para estimar cuánto falta vender.</Text>
      ) : expenses === null ? (
        <Text accessibilityRole="alert" style={{ color: "#B42318" }}>
          Usa un importe de cero o más con hasta dos decimales.
        </Text>
      ) : !result ? (
        <Text style={s.text}>
          Se necesita un margen positivo en entregas con costo para proyectar la meta.
        </Text>
      ) : (
        <>
          <Text style={s.title}>
            {result.remaining ? money(result.remaining) + " por vender" : "Gastos cubiertos"}
          </Text>
          {result.target > 0 && (
            <Bar pct={(100 * r.measured) / result.target} track={brand.line} color={brand.forest} />
          )}
          <Amount label="Meta de ventas" value={result.target} />
          {!!expenses && <Amount label="Resultado simulado" value={result.balance} strong />}
          <Text style={s.small}>Proyección según el margen de las entregas con costo.</Text>
        </>
      )}
    </Card>
  );
}

export function PlanPanel({ data, inventory }: { data: Workshop; inventory: () => void }) {
  const [goal, setGoal] = useState("30");
  const today = todayEcuador();
  const plan = weekly(data, today);
  const { lines, missing } = review(data, Number(goal));
  const alerts = lines.filter((l) => l.suggested > l.product.price);
  const [all, setAll] = useState(false);
  return (
    <>
      <Text style={s.title}>Plan comercial</Text>
      <Card>
        <Eyebrow>Por iniciar · hasta el {plan.end.split("-").reverse().join("/")}</Eyebrow>
        <Text style={s.title}>{plan.work.reduce((n, o) => n + o.quantity, 0)} unidades por producir</Text>
        {plan.work.map((o) => (
          <View key={o.quote}>
            <Text style={s.label}>
              {o.quantity} × {o.product}
            </Text>
            <Text style={s.small}>
              {o.starts.slice(0, 10) < today ? "Atrasado · " : ""}
              {when(o.starts)}
            </Text>
          </View>
        ))}
        <Text style={s.small}>
          Próximos siete días y pendientes anteriores. Solo pedidos confirmados sin iniciar.
        </Text>
      </Card>
      <Card>
        <Eyebrow>Compras para el plan</Eyebrow>
        <Text style={s.title}>
          {plan.items.length ? money(plan.total) + " según cotizaciones" : "Sin faltantes previstos"}
        </Text>
        {plan.items.map((i) => (
          <View key={i.date + i.id} style={{ gap: 4 }}>
            <Text style={s.label}>
              {i.name} · {i.date.split("-").reverse().join("/")}
            </Text>
            <Text style={s.text}>
              {i.supplier} · {i.packs} × {i.size} {i.unit} · {money(i.cost)}
            </Text>
            {i.best && (
              <Text style={s.small}>
                Menor gasto para cubrir {i.shortage} {i.unit} · {i.best.supplier} · {i.best.packs} ×{" "}
                {i.best.size} {i.unit} por {money(i.best.total)} · oferta del {i.best.created_at.slice(0, 10)}
              </Text>
            )}
          </View>
        ))}
        <Text style={s.small}>
          Se descuentan las existencias del insumo elegido. Compara envases completos por nombre y unidad.
          Verifica la vigencia y compatibilidad antes de cambiar de oferta. Cada lote queda asociado a su
          oferta.
        </Text>
        <GhostButton label="Abrir inventario" onPress={inventory} />
      </Card>
      <Text style={s.title}>Precios a revisar</Text>
      <Card>
        <Eyebrow>Margen objetivo</Eyebrow>
        <Chips
          items={["0", "20", "30", "40", "50"].map((key) => ({ key, label: key + " %" }))}
          selected={goal}
          onPick={setGoal}
        />
        <Text style={s.label}>
          {alerts.length} de {lines.length} productos bajo el objetivo
        </Text>
        <Text style={s.small}>
          Simula vender las unidades completas de una tanda o producir una unidad si requiere más. Usa la
          última oferta registrada de cada proveedor y presentación. Los precios guardados se mantienen.
        </Text>
        {missing > 0 && (
          <Text style={s.small}>
            Sin cálculo · {missing}. Revisa el vínculo y las cantidades de la receta.
          </Text>
        )}
        {lines.length > alerts.length && (
          <GhostButton
            label={all ? "Solo bajo el objetivo" : "Ver todos los productos"}
            onPress={() => setAll(!all)}
          />
        )}
      </Card>
      {(all ? lines : alerts).map((l) => (
        <Card key={l.id} style={{ backgroundColor: l.profit < 0 ? brand.goldWash : "white" }}>
          <Eyebrow>
            {recipeName(data.recipes, l.product.recipe)} · {l.quantity} {l.quantity === 1 ? "ud." : "uds."}
          </Eyebrow>
          <Text style={s.title}>{l.product.name}</Text>
          <Text style={s.text}>
            Resultado · {money(l.profit)} ({percent(l.profit, l.sale)})
          </Text>
          {l.profit < 0 && (
            <Text style={s.label}>
              {l.original <= l.sale
                ? "Con la reposición entra en pérdida"
                : "A este volumen el precio no cubre el costo"}
            </Text>
          )}
          <Text style={s.small}>
            Costo de receta {money(l.original)} · Reposición {money(l.cost)}
          </Text>
          <Text style={s.label}>
            Precio actual {money(l.product.price)} · Mínimo por unidad para este volumen {money(l.suggested)}
          </Text>
          {l.profit < 0 && <Volume data={data} id={l.id} quantity={l.quantity} />}
        </Card>
      ))}
    </>
  );
}

function Volume({ data, id, quantity }: { data: Workshop; id: string; quantity: number }) {
  const example = data.quotes.find(
    (q) => q.snapshot.product.id === id && q.snapshot.quantity > quantity,
  )?.snapshot;
  return (
    <Text style={s.small}>
      Se incluyen tandas completas de cada preparación. Antes de cambiar el precio, cotiza un lote mayor.
      {example &&
        " En una cotización guardada de " +
          example.quantity +
          " uds. a " +
          money(example.price) +
          " cada una, el resultado estimado fue " +
          money(example.profit) +
          "."}
    </Text>
  );
}
