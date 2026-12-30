import { useState, useRef } from "react";
import { Text } from "react-native";
import { type InterestDetails, type Projection, effectiveRate, openingAmount } from "./personal";
import { Option } from "./DirectoryKit";
import {
  Field,
  Chips,
  Sheet,
  PrimaryButton,
  GhostButton,
  DateField,
  FormError,
  Note,
  TextBox,
} from "../member/finance/kit";
import { s, Card, Eyebrow } from "../member/ui";
import { money, longDay, periodName } from "../member/format";
import { Amount } from "./ClosingKit";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";

type Props = {
  interest: InterestDetails;
  manageHolidays?: boolean;
  hasManagedCapital: boolean;
  today: string;
  request: (path: string, body?: object, method?: "POST" | "PUT" | "DELETE") => Promise<unknown>;
  done: (message: string) => void;
};
type Page = "menu" | "settings" | "projection" | "holidays" | "reconcile";
const titles = {
  menu: "Interés bancario",
  settings: "Ajustes de la cuenta",
  projection: "Proyección de interés",
  holidays: "Feriados de todas las cuentas",
  reconcile: "Conciliar con el banco",
};
export function PersonalInterest(props: Props) {
  const [page, go] = useState<Page>();
  return (
    <>
      <Option
        icon="options-outline"
        title={props.interest.settings.enabled ? "Administrar interés" : "Activar o simular interés"}
        onPress={() => go("menu")}
      />
      {page && <SheetContent {...props} page={page} go={go} />}
    </>
  );
}
function SheetContent({
  interest,
  manageHolidays,
  hasManagedCapital,
  today,
  request,
  done,
  page,
  go,
}: Props & { page: Page; go: (page?: Page) => void }) {
  const current = interest.settings;
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const [label, name] = useState(current.accountLabel);
  const [rate, edit] = useState(String(+(current.effectiveRate * 100).toFixed(4)));
  const [basis, base] = useState(String(current.dayBasis));
  const [include, toggle] = useState(current.includeGroupCapital);
  const [start, date] = useState(current.startOn && current.startOn >= today ? current.startOn : tomorrow);
  const [holidayDay, choose] = useState(today);
  const [holiday, setHoliday] = useState("");
  const [months, range] = useState("12");
  const [deposit, setDeposit] = useState("0");
  const [forecast, show] = useState<Projection>();
  const [entry, pick] = useState<InterestDetails["accruals"][number]>();
  const [amount, enter] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  const annual = effectiveRate(rate);
  const bank = openingAmount(amount);
  const extra = openingAmount(deposit);
  async function run(path: string, body?: object, method?: "POST" | "PUT" | "DELETE") {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const result = await request(path, body, method);
      if (body) done("Cambios guardados.");
      else show(result as Projection);
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo completar.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function confirm(
    title: string,
    message: string,
    path: string,
    body: object,
    method: "POST" | "PUT" | "DELETE" = "POST",
  ) {
    ask({
      title,
      message,
      actions: [
        { label: "Confirmar", onPress: () => run(path, body, method) },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  return (
    <Sheet
      visible
      fullHeight
      title={titles[page]}
      pageKey={entry?.id || page}
      onClose={() => go()}
      onBack={
        page === "menu"
          ? undefined
          : () => {
              fail("");
              if (entry) pick(undefined);
              else go("menu");
            }
      }
      busy={busy}
      footer={error ? <FormError text={error} /> : undefined}
    >
      {page === "menu" && (
        <>
          <Option
            title={current.enabled ? "Ajustar tasa y cuenta" : "Activar interés diario"}
            sub={current.accountLabel}
            icon="settings-outline"
            onPress={() => go("settings")}
          />
          <Option
            title="Simular rendimiento"
            sub="Con o sin aportes mensuales"
            icon="trending-up-outline"
            onPress={() => go("projection")}
          />
          {!!interest.accruals.length && (
            <Option
              title="Conciliar con el banco"
              icon="checkmark-circle-outline"
              onPress={() => go("reconcile")}
            />
          )}
          {manageHolidays && <Option
            title="Feriados"
            sub="Calendario compartido por todas las cuentas"
            icon="calendar-outline"
            onPress={() => go("holidays")}
          />}
        </>
      )}
      {page === "settings" && (
        <>
          <Field label="Nombre de la cuenta">
            <TextBox maxLength={80} value={label} onChangeText={name} />
          </Field>
          <Field label="Tasa efectiva anual (%)" hint="Ejemplo · 4,75 equivale al 4,75 % anual">
            <TextBox value={rate} keyboardType="decimal-pad" onChangeText={edit} />
          </Field>
          <Field label="Días que usa el banco para el cálculo">
            <Chips items={["360", "365"].map((key) => ({ key, label: key }))} selected={basis} onPick={base} />
          </Field>
          {hasManagedCapital && <Option
            title="Incluir capital administrado"
            checked={include}
            onPress={() => toggle(!include)}
          />}
          {!current.enabled && (
            <Field label="Primer día de interés">
              <DateField value={start} min={today} today={today} onChange={date} />
            </Field>
          )}
          <PrimaryButton
            label={current.enabled ? "Guardar ajustes" : "Activar interés"}
            disabled={!annual || !label.trim()}
            busy={busy}
            onPress={() =>
              confirm(
                "¿Aplicar el interés diario?",
                label +
                  " · " +
                  rate +
                  " % anual sobre " +
                  basis +
                  " días. " +
                  (hasManagedCapital && include ? "Incluye capital administrado." : "Solo saldo personal.") +
                  (current.enabled ? "" : " Desde el " + longDay(start, "0000") + "."),
                "interest",
                {
                  accountLabel: label.trim(),
                  effectiveRate: annual,
                  dayBasis: Number(basis),
                  includeGroupCapital: include,
                  ...(current.enabled ? {} : { enabled: true, startOn: start }),
                },
                "PUT",
              )
            }
          />
          {current.enabled && (
            <GhostButton
              label="Desactivar interés"
              disabled={busy}
              onPress={() =>
                confirm(
                  "¿Detener el interés diario?",
                  "Las acreditaciones anteriores se conservan.",
                  "interest",
                  { enabled: false },
                  "PUT",
                )
              }
            />
          )}
        </>
      )}
      {page === "projection" && (
        <>
          <Field label="Meses">
            <Chips
              selected={months}
              onPick={(v) => {
                if (busy) return;
                range(v);
                show(undefined);
              }}
              items={["6", "12", "24"].map((key) => ({ key, label: key }))}
            />
          </Field>
          <Field label="Aporte mensual opcional">
            <TextBox
              editable={!busy}
              keyboardType="decimal-pad"
              value={deposit}
              onChangeText={(v) => {
                setDeposit(v);
                show(undefined);
              }}
            />
          </Field>
          <PrimaryButton
            label="Simular sin guardar"
            busy={busy}
            disabled={extra === null || extra < 0}
            onPress={() => run("interest/projection?months=" + months + "&monthlyDeposit=" + extra)}
          />
          {forecast && (
            <>
              <Card>
                <Amount label="Saldo de partida" value={forecast.baseBalance} />
                <Amount label="Interés estimado" value={forecast.totalInterest} />
                <Amount label="Saldo proyectado" value={forecast.endBalance} />
              </Card>
              {forecast.approximate && (
                <Note>El calendario de feriados está incompleto. El interés puede variar.</Note>
              )}
              <Eyebrow>Interés por mes</Eyebrow>
              {forecast.months.map((m) => (
                <Amount
                  key={m.month}
                  label={periodName(m.month) + (m.partial ? " · Parcial" : "")}
                  value={m.interest}
                />
              ))}
            </>
          )}
        </>
      )}
      {page === "reconcile" &&
        (entry ? (
          <>
            <Card>
              <Eyebrow>{longDay(entry.accrualOn, "0000")}</Eyebrow>
              <Amount label="Calculado" value={entry.computedAmount} />
              <Amount label="Registrado" value={entry.recordedAmount} />
            </Card>
            <Field label="Importe que acreditó el banco">
              <TextBox keyboardType="decimal-pad" value={amount} onChangeText={enter} />
            </Field>
            <PrimaryButton
              label="Conciliar"
              busy={busy}
              disabled={!bank || bank < 0 || bank > 1000000}
              onPress={() =>
                confirm(
                  "¿Actualizar el interés?",
                  longDay(entry.accrualOn, "0000") +
                    " · De " +
                    money(entry.recordedAmount) +
                    " a " +
                    money(bank ?? 0) +
                    ". Se ajustará el saldo.",
                  "interest/accruals/" + entry.id + "/reconcile",
                  { bankAmount: bank },
                )
              }
            />
          </>
        ) : (
          interest.accruals.map((a) => (
            <Option
              key={a.id}
              title={longDay(a.accrualOn, "0000")}
              sub={money(a.recordedAmount) + (a.bankAmount === null ? " · Calculado" : " · Conciliado")}
              onPress={() => {
                pick(a);
                enter(String(a.recordedAmount));
              }}
            />
          ))
        ))}
      {manageHolidays && page === "holidays" && (
        <>
          <Note>Estos cambios afectan al cálculo del interés de todas las cuentas.</Note>
          <DateField today={today} value={holidayDay} onChange={choose} />
          <TextBox placeholder="Nombre del feriado" maxLength={80} value={holiday} onChangeText={setHoliday} />
          <PrimaryButton
            label="Agregar feriado"
            busy={busy}
            disabled={!holiday.trim()}
            onPress={() =>
              confirm(
                "¿Agregar a todas las cuentas?",
                holiday + " · " + longDay(holidayDay, "0000"),
                "interest/holidays",
                { date: holidayDay, name: holiday.trim() },
              )
            }
          />
          <Text style={s.label}>Próximos feriados</Text>
          {interest.upcomingHolidays.map((h) => (
            <Option
              key={h.date}
              title={h.name}
              sub={longDay(h.date, "0000") + " · Quitar"}
              icon="calendar-outline"
              onPress={() =>
                confirm(
                  "¿Quitar de todas las cuentas?",
                  h.name + " · " + longDay(h.date, "0000"),
                  "interest/holidays/" + h.date,
                  {},
                  "DELETE",
                )
              }
            />
          ))}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
