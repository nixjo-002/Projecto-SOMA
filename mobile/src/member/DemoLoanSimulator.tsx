import { useState } from "react";
import { Text, View } from "react-native";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { Card, Eyebrow, Hero, s } from "./ui";
import { money, monthLong } from "./format";
import { GhostButton } from "./finance/kit";
import scenarios from "./demoScenarios.json";

const amounts = [...new Set(scenarios.cases.map((c) => c.amount))];
const terms = [...new Set(scenarios.cases.map((c) => c.term))];

function Choices({
  values,
  value,
  pick,
  currency = false,
}: {
  values: number[];
  value: number;
  pick: (v: number) => void;
  currency?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 5, flexWrap: "wrap" }}>
      {values.map((n) => {
        const active = n === value;
        return (
          <Tap
            key={n}
            accessibilityRole="button"
            accessibilityLabel={currency ? n + " dólares" : n + (n === 1 ? " mes" : " meses")}
            accessibilityState={{ selected: active }}
            onPress={() => pick(n)}
            style={{
              flexGrow: 1,
              minWidth: currency ? 48 : 40,
              minHeight: 44,
              borderRadius: 13,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: active ? brand.forest : brand.paper,
            }}
          >
            <Text style={{ fontWeight: "700", fontSize: 14, color: active ? "white" : brand.forest }}>
              {currency ? "$" : ""}
              {n}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

export function DemoLoanSimulator({ back }: { back: () => void }) {
  const [amount, setAmount] = useState(100);
  const [term, setTerm] = useState(2);
  const { base, rate } = scenarios;
  const loan = scenarios.cases.find((c) => c.amount === amount && c.term === term)!;
  const delta = loan.difference;
  const comparison = [
    ["Interés atribuido", base.attributed, loan.attributed],
    ["Meta personal", base.goal, loan.goal],
    ["Interés que pago", base.paid, loan.paid],
    ["Reparto estimado", base.payout, loan.payout],
    ["Resultado neto", base.net, loan.net],
  ] as const;
  return (
    <>
      <Card style={{ padding: 14 }}>
        <Eyebrow>Monto del préstamo</Eyebrow>
        <Choices values={amounts} value={amount} pick={setAmount} currency />
        <Eyebrow>Meses · {rate}% mensual</Eyebrow>
        <Choices values={terms} value={term} pick={setTerm} />
      </Card>
      <Hero style={{ backgroundColor: delta < 0 ? brand.forestDeep : brand.forest }}>
        <Eyebrow light>Diferencia neta estimada</Eyebrow>
        <Text
          accessibilityLiveRegion="polite"
          style={[s.heroTitle, { fontSize: 34, color: delta < 0 ? brand.goldSoft : "white" }]}
        >
          {delta > 0 ? "+" : ""}
          {money(delta)}
        </Text>
        <Text style={s.heroText}>
          {loan.reaches ? "Alcanzarías la meta." : "Seguirías por debajo de la meta."}{" "}
          {delta < 0
            ? "El costo supera el aumento del reparto."
            : delta > 0
              ? "El reparto aumentaría más que el costo."
              : "El neto quedaría igual."}
        </Text>
        <View
          style={[
            s.row,
            {
              borderTopWidth: 1,
              borderColor: "#ffffff40",
              paddingTop: 8,
              marginTop: 4,
              flexWrap: "wrap",
              justifyContent: "space-between",
            },
          ]}
        >
          <Text style={s.heroText}>Interés nuevo · {money(loan.cost)}</Text>
          <Text style={s.heroText}>Total · {money(loan.total)}</Text>
        </View>
      </Hero>
      <Card>
        <View style={s.row}>
          <Text style={[s.label, { flex: 1 }]}>Al cierre</Text>
          <Text style={s.small}>Sin préstamo</Text>
          <Text style={s.small}>Con préstamo</Text>
        </View>
        {comparison.map(([name, a, b], i) => (
          <View key={name}>
            {i === 4 && <View style={[s.divider, { marginBottom: 10 }]} />}
            <View style={s.row}>
              <Text style={[i === 4 ? s.label : s.text, { flex: 1 }]}>{name}</Text>
              {[a, b].map((value, k) => (
                <Text
                  key={k}
                  style={[
                    s.label,
                    {
                      width: "25%",
                      textAlign: "right",
                      fontSize: 15,
                      fontVariant: ["tabular-nums"],
                      fontWeight: i === 4 ? "800" : "500",
                    },
                  ]}
                >
                  {money(value)}
                </Text>
              ))}
            </View>
          </View>
        ))}
        <Text style={s.small}>
          El neto es el reparto menos los intereses que pagas. Ambos casos incluyen $12 pagados y $6 pendientes.
        </Text>
      </Card>
      <Card>
        <Eyebrow>Cuotas del nuevo préstamo</Eyebrow>
        {loan.payments.map((payment, i) => (
          <View key={i} style={s.row}>
            <Text style={[s.text, { flex: 1 }]}>{monthLong(6 + i)} 2027</Text>
            <Text style={s.label}>{money(payment)}</Text>
          </View>
        ))}
        <View style={s.divider} />
        <View style={s.row}>
          <Text style={[s.text, { flex: 1 }]}>Costo en intereses</Text>
          <Text style={s.label}>{money(loan.cost)}</Text>
        </View>
        <View style={s.row}>
          <Text style={[s.label, { flex: 1 }]}>Total a devolver</Text>
          <Text style={s.amount}>{money(loan.total)}</Text>
        </View>
      </Card>
      <Text style={s.text}>
        Ejemplo de junio de 2027. Supone que todos pagan, que el grupo presta $600 al mes de julio a noviembre y
        que se mantiene la regla del {scenarios.threshold}%. El reparto puede cambiar.
      </Text>
      <Text style={s.small}>
        Comparación hipotética. Hay intereses pendientes y no se está ofreciendo ni solicitando otro préstamo.
      </Text>
      <GhostButton label="Volver a la proyección" onPress={back} />
    </>
  );
}
