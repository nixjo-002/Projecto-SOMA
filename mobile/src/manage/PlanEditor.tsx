import { webExtra } from "../businessPricing";
import { useRef, useState } from "react";
import { Switch, Text, View } from "react-native";
import { api, type Session } from "../api";
import { money } from "../business/model";
import { FieldInput } from "../components/FieldInput";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Field, Segmented, PrimaryButton, Sheet, FormError } from "../member/finance/kit";
import { Eyebrow, s } from "../member/ui";
import { sessionEndMessage } from "../member/useMemberGroup";
import { Browse } from "../business/Browse";
import { planChanges, previewPlan, welcomeOffer } from "./planPricing";
import { brand, display } from "../brand";
import Tap from "../components/Tap";
import Ionicons from "@expo/vector-icons/Ionicons";
import { parsePrice, planTerms, type Plan, type Services } from "./services";

export default function PlanEditor({
  plan,
  plans,
  today,
  session,
  changes,
  onSessionEnd,
  close,
  done,
}: {
  plan: Plan;
  plans: Plan[];
  today: string;
  session: Session;
  changes: Services["changes"];
  onSessionEnd: () => void;
  close: () => void;
  done: () => void;
}) {
  const management = plans.find((p) => p.code === "business");
  const bundle = plans.find((p) => p.code === "web");
  const extra = webExtra(management, bundle);
  const [total, setTotal] = useState((plan.cents / 100).toFixed(2));
  const [additional, setAdditional] = useState(((extra ?? 0) / 100).toFixed(2));
  const [months, setMonths] = useState(String(plan.months));
  const editingExtra =
    plan.code === "web" && management && extra !== null && extra > 0 && Number(months) === management.months;
  const price = editingExtra
    ? parsePrice(additional)
      ? ((management.cents + parsePrice(additional)) / 100).toFixed(2)
      : ""
    : total;
  const title =
    plan.code === "business" ? "Mi negocio · Gestión" : plan.code === "web" ? "Mi negocio · Web" : plan.title;
  const [grace, setGrace] = useState(String(plan.grace));
  const [reminder, setReminder] = useState(String(plan.reminder ?? 7));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, fail] = useState("");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const active = welcomeOffer(plan, today);
  const [tab, change] = useState<"price" | "dates" | "offer">("price");
  const [expanded, expand] = useState(false);
  const [promote, toggle] = useState(!!active);
  const [amount, setAmount] = useState(active ? (active.discount / 100).toFixed(2) : "");
  const [days, setDays] = useState(active ? String(active.days) : "");
  const base = planTerms(price, months, grace, reminder);
  const terms = previewPlan(today, price, months, grace, reminder, promote, amount, days);
  const validRate = !!planTerms(price, months, "0", "1");

  const differences = terms ? planChanges(active ? plan : { ...plan, promo: 0 }, terms, money) : [];
  const history = changes.filter((x) => x.plan === plan.code);
  async function save() {
    if (!terms || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api("manage/services/plan", session, {
        today,
        plan: plan.code,
        revision: plan.revision,
        ...base,
        promo: terms.promo,
        promoDays: terms.promoDays,
      });
      done();
    } catch (e) {
      if (sessionEndMessage(e)) onSessionEnd();
      else
        fail(
          (e instanceof Error ? e.message : "Error al guardar.") + " Cierra y actualiza antes de reintentar.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet
      visible
      title={title}
      busy={busy}
      onClose={close}
      pageKey={tab}
      fullHeight
      pinned={
        <View style={{ paddingHorizontal: 20, paddingVertical: 6 }}>
          <Segmented<"price" | "dates" | "offer">
            adaptive
            value={tab}
            onChange={change}
            options={[
              { value: "price", label: "Tarifa" },
              { value: "dates", label: "Plazos" },
              { value: "offer", label: "Oferta" },
            ]}
          />
        </View>
      }
      footer={
        <PrimaryButton
          label="Revisar cambios"
          busy={busy}
          disabled={!differences.length}
          onPress={() =>
            terms &&
            show({
              title: "Actualizar " + title,
              message:
                terms.reminder !== (plan.reminder ?? 7)
                  ? "El aviso cambiará para todos los clientes del plan. Los períodos pagados y comprobantes pendientes conservan sus condiciones."
                  : "Los períodos pagados y los comprobantes pendientes conservan sus condiciones.",
              details: differences,
              actions: [
                { label: "Volver", tone: "cancel" },
                { label: "Guardar condiciones", onPress: save },
              ],
            })
          }
        />
      }
    >
      <View style={{ padding: 15, borderRadius: 18, backgroundColor: brand.forest, gap: 5 }}>
        <Eyebrow light>{plan.code === "web" ? "Total Gestión + Web" : "Vista previa en tienda"}</Eyebrow>
        {terms ? (
          <>
            <Text style={{ fontFamily: display, fontSize: 24, color: brand.surface }}>
              {money(terms.first)} por {terms.months === 1 ? "1 mes" : terms.months + " meses"}
            </Text>
            {terms.promo_end && (
              <Text style={s.heroText}>
                Primer pago hasta el {terms.promo_end.split("-").reverse().join("/")} · Renovación{" "}
                {money(terms.cents)}
              </Text>
            )}
            <Text style={s.heroText}>
              Aviso {terms.reminder} {terms.reminder === 1 ? "día" : "días"} antes ·{" "}
              {terms.grace
                ? terms.grace + (terms.grace === 1 ? " día" : " días") + " de gracia"
                : "Sin gracia"}
            </Text>
          </>
        ) : (
          <Text style={s.heroText}>
            {!validRate
              ? "Revisa la tarifa y la duración."
              : !base
                ? "Revisa los plazos del plan."
                : "Completa la oferta o desactívala."}
          </Text>
        )}
      </View>
      {tab === "price" ? (
        <>
          <Field
            label={
              editingExtra
                ? "Precio adicional de Web"
                : plan.code === "web"
                  ? "Precio total de Gestión + Web"
                  : "Precio por período"
            }
            hint={
              editingExtra
                ? "Se suma a los " + money(management.cents) + " de Gestión."
                : plan.code === "business" && bundle
                  ? "El total de Gestión + Web se mantiene en " +
                    money(bundle.cents) +
                    " por " +
                    bundle.months +
                    (bundle.months === 1 ? " mes." : " meses.")
                  : undefined
            }
            error={
              !planTerms(price, "1", "0", "1")
                ? "Usa entre $0,01 y $100.000,00 con hasta dos decimales."
                : undefined
            }
          >
            <FieldInput
              currency
              value={editingExtra ? additional : total}
              keyboardType="decimal-pad"
              onChangeText={editingExtra ? setAdditional : setTotal}
              editable={!busy}
            />
          </Field>
          <Field
            label="Duración en meses"
            hint="De 1 a 36 meses"
            error={!planTerms("1", months, "0", "1") ? "Escribe un número entero del 1 al 36." : undefined}
          >
            <FieldInput
              value={months}
              keyboardType="number-pad"
              onChangeText={(v) => {
                if (editingExtra && Number(v) !== management.months) setTotal(price);
                if (
                  !editingExtra &&
                  plan.code === "web" &&
                  management &&
                  Number(v) === management.months &&
                  extra !== null &&
                  extra > 0
                ) {
                  const diff = parsePrice(total) - management.cents;
                  setAdditional(diff > 0 ? (diff / 100).toFixed(2) : "");
                }
                setMonths(v);
              }}
              editable={!busy}
            />
          </Field>
        </>
      ) : tab === "dates" ? (
        <>
          <Field
            label="Avisar antes del vencimiento"
            hint="Días de anticipación del aviso en Inicio"
            error={!planTerms("1", "1", "0", reminder) ? "Elige entre 1 y 30 días." : undefined}
          >
            <FieldInput
              value={reminder}
              keyboardType="number-pad"
              onChangeText={setReminder}
              editable={!busy}
            />
          </Field>
          <Field
            label="Días de gracia"
            hint="Días de acceso después del vencimiento. Usa 0 para cortar el acceso al vencer."
            error={!planTerms("1", "1", grace, "1") ? "Elige entre 0 y 30 días." : undefined}
          >
            <FieldInput value={grace} keyboardType="number-pad" onChangeText={setGrace} editable={!busy} />
          </Field>
        </>
      ) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.label}>Descuento de bienvenida</Text>
              <Text style={s.small}>Solo para la primera contratación en la tienda.</Text>
            </View>
            <Switch
              accessibilityLabel="Descuento de bienvenida"
              value={promote}
              disabled={busy}
              onValueChange={toggle}
              trackColor={{ true: brand.forest }}
            />
          </View>
          {promote ? (
            <>
              <Field label="Descuento en dólares">
                <FieldInput
                  currency
                  value={amount}
                  keyboardType="decimal-pad"
                  onChangeText={setAmount}
                  placeholder="0.00"
                  editable={!busy}
                />
              </Field>
              <Field label="Duración de la oferta en días" hint="De 1 a 365, incluido hoy en Ecuador">
                <FieldInput
                  value={days}
                  keyboardType="number-pad"
                  onChangeText={setDays}
                  placeholder="Ej. 14"
                  editable={!busy}
                />
              </Field>
              {base && !terms && !!amount && !!days && (
                <FormError text="Usa un descuento positivo menor que la tarifa y una duración de 1 a 365 días." />
              )}
            </>
          ) : (
            !!active && <Text style={s.fine}>Al guardar se retirará la oferta de bienvenida.</Text>
          )}
        </>
      )}
      {!!error && <FormError text={error} />}
      {!!history.length && (
        <>
          <Tap
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => expand(!expanded)}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              minHeight: 46,
            }}
          >
            <Text style={s.label}>Historial de cambios</Text>
            <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={19} color={brand.forest} />
          </Tap>
          {expanded && (
            <Browse items={history} hint="Fecha o responsable" label={(x) => x.day + " " + x.actor}>
              {(x) => (
                <Text key={x.revision} style={s.text}>
                  {x.day} · {x.actor}
                  {planChanges(x.before, x.after, money)
                    .map((d) => "\n" + d.label + " · " + d.value)
                    .join("")}
                </Text>
              )}
            </Browse>
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
