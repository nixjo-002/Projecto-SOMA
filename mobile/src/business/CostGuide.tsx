import { useState } from "react";
import { Text } from "react-native";
import { Card, Eyebrow, s } from "../member/ui";
import { Field, GhostButton } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { money } from "./model";
import { estimateCosts, type Estimate } from "./batchCosts";

export function CostGuide({
  value,
  change,
  active,
  portions,
  previousRate,
}: {
  previousRate?: number;
  value: Estimate;
  change: (v: Estimate) => void;
  active: number;
  portions: number;
}) {
  const [byDevice, device] = useState(!!(value.bill || value.watts || value.minutes || value.kwh));
  const [light, showLight] = useState(byDevice || !!(value.monthlyLight || value.monthlyBatches));
  const [gas, showGas] = useState(!!(value.refill || value.batches));
  const [other, showOther] = useState(!!value.other);
  function input(key: keyof Estimate, label: string, example: string, currency = false) {
    return (
      <Field label={label}>
        <BusinessInput
          accessibilityLabel={label}
          currency={currency}
          value={value[key]}
          placeholder={"Ej. " + example}
          keyboardType={currency ? "decimal-pad" : "number-pad"}
          onChangeText={(text) => change({ ...value, [key]: text })}
        />
      </Field>
    );
  }
  let total;
  try {
    total = estimateCosts(value, active);
  } catch {
    /* El botón de revisión indica el campo pendiente. */
  }
  const component = (cents: number) =>
    cents > 0 && cents < 0.5 ? "menos de $0,01" : money(Math.round(cents));
  return (
    <>
      {active > 0 && (
        <Card>
          <Eyebrow>Tu trabajo · {active} min</Eyebrow>
          {value.rate ? (
            <GhostButton
              label={"Usando " + money(Number(value.rate) * 100) + "/h · Calcular de nuevo"}
              onPress={() => change({ ...value, rate: "" })}
            />
          ) : (
            <>
              {!!previousRate && (
                <GhostButton
                  label={"Usar " + money(previousRate) + "/h de otra receta"}
                  onPress={() => change({ ...value, rate: (previousRate / 100).toFixed(2) })}
                />
              )}
              <Text style={s.text}>
                ¿Cuánto quieres pagarte al mes? Cuenta solo las horas que dedicas a producir. SOMA hará las
                cuentas.
              </Text>
              {input("goal", "Sueldo mensual que buscas (USD)", "600", true)}
              {input("days", "Días que produces al mes", "20")}
              {input("hours", "Horas de producción por día", "5")}
            </>
          )}
          {total && (
            <Text style={s.label}>
              {money(total.hourly)} por hora · {money(total.labor)} en esta tanda
            </Text>
          )}
        </Card>
      )}
      <Text style={s.small}>
        Completa solo lo que usas. Si dejas una sección vacía, ese gasto queda fuera del cálculo.
      </Text>
      {!light ? (
        <GhostButton label="Añadir luz" onPress={() => showLight(true)} />
      ) : (
        <Card>
          <Eyebrow>Luz · opcional</Eyebrow>
          <GhostButton
            label={byDevice ? "Usar gasto mensual del negocio" : "Calcular con la factura y el equipo"}
            onPress={() => {
              device(!byDevice);
              change({
                ...value,
                bill: "",
                kwh: "",
                watts: "",
                minutes: "",
                monthlyLight: "",
                monthlyBatches: "",
              });
            }}
          />
          {byDevice ? (
            <>
              <Text style={s.text}>
                Busca el valor de energía y el consumo en la misma factura. La potencia está en la etiqueta
                del horno o equipo.
              </Text>
              {input("bill", "Valor de la energía (USD)", "18", true)}
              {input("kwh", "Consumo de la factura (kWh)", "150")}
              {input("watts", "Potencia del equipo (W)", "1500")}
              {input("minutes", "Minutos encendido por tanda", "40")}
              <Text style={s.small}>
                Estimación a potencia constante. Un horno con termostato puede consumir menos.
              </Text>
            </>
          ) : (
            <>
              <Text style={s.text}>
                Reparte el gasto del negocio entre tandas similares. Si la factura es de toda la casa, usa la
                opción de factura y equipo.
              </Text>
              {input("monthlyLight", "Luz del negocio al mes (USD)", "12", true)}
              {input("monthlyBatches", "Tandas que produces al mes", "40")}
            </>
          )}
          {total && !!(value.monthlyLight || value.bill) && (
            <Text style={s.label}>Luz por tanda · {component(total.electricity)}</Text>
          )}
          <GhostButton
            label="Excluir luz"
            onPress={() => {
              showLight(false);
              change({
                ...value,
                bill: "",
                kwh: "",
                watts: "",
                minutes: "",
                monthlyLight: "",
                monthlyBatches: "",
              });
            }}
          />
        </Card>
      )}
      {!gas ? (
        <GhostButton label="Añadir gas" onPress={() => showGas(true)} />
      ) : (
        <Card>
          <Eyebrow>Gas · opcional</Eyebrow>
          {input("refill", "Costo de la recarga (USD)", "3", true)}
          {input("batches", "¿Para cuántas tandas similares alcanza?", "20")}
          <Text style={s.small}>
            Si compartes el gas con tu hogar, usa solo la parte de la recarga que dedicas al negocio.
          </Text>
          {total && !!value.refill && <Text style={s.label}>Gas por tanda · {component(total.gas)}</Text>}
          <GhostButton
            label="Excluir gas"
            onPress={() => {
              showGas(false);
              change({ ...value, refill: "", batches: "" });
            }}
          />
        </Card>
      )}
      {other ? (
        input("other", "Otros gastos por tanda (USD)", "0,25", true)
      ) : (
        <GhostButton label="Añadir otro gasto" onPress={() => showOther(true)} />
      )}
      {total && (
        <Card>
          <Eyebrow>Trabajo y gastos de esta tanda</Eyebrow>
          <Text style={s.title}>
            {money(total.labor + total.extras)} · {money(Math.round((total.labor + total.extras) / portions))}{" "}
            por porción
          </Text>
          <Text style={s.small}>
            Faltan ingredientes y empaque. Guardaremos {money(total.hourly)}/h y {money(total.extras)} de
            gastos por tanda. Los datos de la factura no se guardan.
          </Text>
        </Card>
      )}
    </>
  );
}
