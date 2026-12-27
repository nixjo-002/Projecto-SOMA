import { useRef, useState } from "react";
import { Text } from "react-native";
import { Card, Eyebrow, s } from "../member/ui";
import { Chips, Field, GhostButton, Segmented } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { money } from "./model";
import {
  emptyEstimate,
  monthlyBatchOptions,
  estimateCosts,
  profileTotals,
  type Estimate,
} from "./batchCosts";

export function CostGuide({
  value,
  change,
  active,
  portions,
  previousRate,
  profile = false,
}: {
  previousRate?: number;
  profile?: boolean;
  value: Estimate;
  change: (v: Estimate) => void;
  active: number;
  portions: number;
}) {
  const [direct, chooseDirect] = useState(!!value.rate || (profile && !value.goal));
  const [water, showWater] = useState(!!(value.water || value.waterBatches));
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
  const options = monthlyBatchOptions(value.days);
  const laborDraft = useRef(value);
  const lightDraft = useRef(value);
  let total: ReturnType<typeof estimateCosts> | undefined;
  try {
    total = profile ? profileTotals(value) : estimateCosts(value, active);
  } catch {
    /* El botón de revisión indica el campo pendiente. */
  }
  let labor = total;
  if (!total && active) {
    try {
      labor = estimateCosts(
        { ...emptyEstimate, rate: value.rate, goal: value.goal, days: value.days, hours: value.hours },
        active,
      );
    } catch {
      /* Still entering hours. */
    }
  }
  const component = (cents: number) =>
    cents > 0 && cents < 0.5 ? "menos de $0,01" : money(Math.round(cents));
  return (
    <>
      {active > 0 && (
        <Card>
          <Eyebrow>{profile ? "Valor de tu hora" : "Tu trabajo · " + active + " min"}</Eyebrow>
          <Segmented
            adaptive
            value={direct ? "direct" : "goal"}
            options={[
              { value: "direct", label: "Sé mi tarifa" },
              { value: "goal", label: "Calcularla" },
            ]}
            onChange={(key) => {
              const next = key === "direct";
              if (next === direct) return;
              const prior = laborDraft.current;
              laborDraft.current = value;
              chooseDirect(next);
              change({
                ...value,
                rate: next ? prior.rate || (total?.hourly ? (total.hourly / 100).toFixed(2) : "") : "",
                goal: next ? "" : prior.goal,
                hours: next ? "" : prior.hours,
                days: next ? "" : prior.days,
              });
            }}
          />
          {direct ? (
            input("rate", "Por hora de trabajo (USD)", "4,50", true)
          ) : (
            <>
              {!!previousRate && (
                <GhostButton
                  label={"Usar " + money(previousRate) + "/h de otra receta"}
                  onPress={() => {
                    chooseDirect(true);
                    change({
                      ...value,
                      rate: (previousRate / 100).toFixed(2),
                      goal: "",
                      days: "",
                      hours: "",
                    });
                  }}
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
          {labor && !profile && (
            <Text style={s.label}>
              {money(labor.hourly)} por hora · {money(labor.labor)} por {active} min de trabajo
            </Text>
          )}
        </Card>
      )}
      <Text style={s.small}>
        Añade los gastos que conoces. SOMA los reparte entre las tandas. Los que dejes en blanco quedarán
        fuera del costo.
      </Text>
      {!light ? (
        <GhostButton label="Añadir luz" onPress={() => showLight(true)} />
      ) : (
        <Card>
          <Eyebrow>Luz · opcional</Eyebrow>
          <Segmented
            adaptive
            value={byDevice ? "device" : "monthly"}
            options={[
              { value: "monthly", label: "Por mes" },
              { value: "device", label: "Por equipo" },
            ]}
            onChange={(mode) => {
              if ((mode === "device") === byDevice) return;
              const prior = lightDraft.current;
              lightDraft.current = value;
              device(!byDevice);
              change({
                ...value,
                bill: !byDevice ? prior.bill : "",
                kwh: !byDevice ? prior.kwh : "",
                watts: !byDevice ? prior.watts : "",
                minutes: !byDevice ? prior.minutes : "",
                monthlyLight: byDevice ? prior.monthlyLight : "",
                monthlyBatches: byDevice ? prior.monthlyBatches : "",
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
                opción «Por equipo».
              </Text>
              {input("monthlyLight", "Luz del negocio al mes (USD)", "12", true)}
              {!!options.length && (
                <>
                  <Text style={s.small}>
                    En tus {value.days} días de trabajo, ¿cuántas tandas haces al día?
                  </Text>
                  <Chips
                    items={options}
                    selected={value.monthlyBatches}
                    onPick={(monthlyBatches) => change({ ...value, monthlyBatches })}
                  />
                </>
              )}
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
      {!water ? (
        <GhostButton label="Añadir agua" onPress={() => showWater(true)} />
      ) : (
        <Card>
          <Eyebrow>Agua · opcional</Eyebrow>
          <Text style={s.text}>
            Usa solo la parte de la factura que corresponde al negocio, incluida la limpieza.
          </Text>
          {input("water", "Gasto de agua del negocio (USD)", "6", true)}
          {!!value.monthlyBatches && !value.waterBatches && (
            <GhostButton
              label={"Usar las mismas " + value.monthlyBatches + " tandas de la luz"}
              onPress={() => change({ ...value, waterBatches: value.monthlyBatches })}
            />
          )}
          {input("waterBatches", "Tandas durante ese período", "40")}
          {total && !!value.water && <Text style={s.label}>Agua por tanda · {component(total.water)}</Text>}
          <GhostButton
            label="Excluir agua"
            onPress={() => {
              showWater(false);
              change({ ...value, water: "", waterBatches: "" });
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
          {!!value.monthlyBatches && !value.batches && (
            <GhostButton
              label={"Me dura un mes · " + value.monthlyBatches + " tandas"}
              onPress={() => change({ ...value, batches: value.monthlyBatches })}
            />
          )}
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
      {profile && total && (
        <Card>
          <Eyebrow>Valores para tus próximas recetas</Eyebrow>
          <Text style={s.title}>{total.hourly ? money(total.hourly) + " por hora" : "Hora por definir"}</Text>
          <Text style={s.label}>{money(total.extras)} de gastos por tanda</Text>
          <Text style={s.small}>El trabajo se calcula aparte según los minutos activos de cada receta.</Text>
        </Card>
      )}
      {!profile && total && (
        <Card>
          <Eyebrow>Trabajo y gastos de esta tanda</Eyebrow>
          <Text style={s.title}>
            {money(total.labor + total.extras)} · {money(Math.round((total.labor + total.extras) / portions))}{" "}
            por porción
          </Text>
          <Text style={s.small}>
            El siguiente paso incluye los ingredientes. El empaque se añade al crear el producto. Estos
            ajustes solo se aplican a esta receta.
          </Text>
        </Card>
      )}
    </>
  );
}
