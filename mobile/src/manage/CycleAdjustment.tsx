import { useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import { DateField, Field, FormError, GhostButton, Note, PrimaryButton, Sheet } from "../member/finance/kit";
import { money, periodName, monthShort, longDay } from "../member/format";
import { Row, s } from "../member/ui";
import type { Balances, Concept } from "./cycle";

type Action = "delete" | "reschedule";
type Review = {
  revision: string;
  changed: number;
  protected: number;
  unchanged: number;
  items: { name: string; period: string; day: string; amount: number; type: Concept | "admin_fee" }[];
};
type Props = {
  session: Session;
  slug: string;
  data: Balances;
  current: string;
  admin: boolean;
  end: () => void;
  close: () => void;
  done: () => void;
  manage: () => void;
};
const names = { fee: "Cuota de ahorro", agasajo: "Agasajo", adminFee: "Gestión", admin_fee: "Gestión" };
const title = { reschedule: "Cambiar vencimiento", delete: "Eliminar cargos" };
export function CycleAdjustment({ session, slug, data, current, admin, end, close, done, manage }: Props) {
  const [action, start] = useState<Action>();
  const [types, select] = useState<Concept[]>(admin ? ["adminFee"] : ["fee"]);
  const [periods, set] = useState([current]);
  const [day, pick] = useState("");
  const [review, show] = useState<Review>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [saved, finish] = useState(0);
  const lock = useRef(false);
  const deleting = action === "delete";
  const hasGift = !admin && data.lines.some((l) => l.gift);
  const available = Array.from({ length: 12 }, (_, i) => String(data.year) + "-" + String(i + 1).padStart(2, "0"));
  const valid = types.length > 0 && periods.length > 0 && (deleting || !!day);
  function back() {
    if (lock.current) return;
    if (saved) return done();
    fail("");
    if (review) show(undefined);
    else if (action) start(undefined);
    else close();
  }
  async function send() {
    if (lock.current || !valid || !action) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const payload = { action, types, periods, ...(deleting ? {} : { day }), revision: review?.revision };
      const result = await api<Review>(
        "manage/groups/" + slug + "/cycle/adjust-" + (review ? "confirm" : "preview"),
        session,
        payload,
      );
      if (review) {
        if (result.changed !== review.changed) throw new Error();
        finish(result.changed);
      } else show(result);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else
        fail(
          e instanceof ApiError
            ? e.message
            : "No se pudo comprobar el resultado. Revisa los cargos antes de intentarlo otra vez.",
        );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  if (saved)
    return (
      <Sheet visible fullHeight title="Cambios guardados" onClose={done}>
        <Text style={typography.title}>
          {deleting ? "Cargos eliminados" : "Vencimientos actualizados"} · {saved}
        </Text>
        <PrimaryButton label="Listo" onPress={done} />
      </Sheet>
    );
  if (!action)
    return (
      <Sheet
        visible
        fullHeight
        title={admin ? "Gestión" : "Aportes"}
        subtitle={"Ciclo " + data.year}
        onClose={close}
      >
        {(["reschedule", "delete"] as const).map((mode) => (
          <Tap
            key={mode}
            style={st.option}
            accessibilityRole="button"
            onPress={() => {
              set([current]);
              pick("");
              select(admin ? ["adminFee"] : ["fee"]);
              start(mode);
            }}
          >
            <Ionicons
              name={mode === "delete" ? "trash-outline" : "calendar-outline"}
              color={mode === "delete" ? brand.danger : brand.forest}
              size={22}
            />
            <Text style={[s.label, st.fill]}>{title[mode]}</Text>
            <Ionicons name="chevron-forward" color={brand.muted} size={18} />
          </Tap>
        ))}
        <GhostButton label={admin ? "Entregas y configuración" : "Configuración de aportes"} onPress={manage} />
      </Sheet>
    );
  if (review)
    return (
      <Sheet
        visible
        fullHeight
        key="review"
        title={deleting ? "Revisar eliminación" : "Revisar vencimiento"}
        subtitle={"Ciclo " + data.year}
        busy={busy}
        onBack={back}
        onClose={close}
        footer={
          review.changed > 0 && !error ? (
            <PrimaryButton
              busy={busy}
              tone={deleting ? "danger" : "forest"}
              label={(deleting ? "Eliminar cargos" : "Cambiar vencimientos") + " · " + review.changed}
              onPress={send}
            />
          ) : (
            <GhostButton label="Volver a la selección" onPress={back} />
          )
        }
      >
        <Text style={typography.title}>
          {review.changed ? review.changed + " cargos para todo el grupo" : "No hay cargos que cambiar"}
        </Text>
        <Text style={s.small}>
          {types.map((t) => names[t]).join(" · ")} · {periods.map((p) => periodName(p)).join(", ")}
        </Text>
        {!deleting && (
          <Text style={s.label}>
            Nuevo vencimiento · {longDay(day)} de {data.year}
          </Text>
        )}
        {review.protected > 0 && (
          <Note>
            Se conservan {review.protected} cargos protegidos por pagos, transferencias, anticipos o su estado.
          </Note>
        )}
        {review.unchanged > 0 && <Note>{review.unchanged} ya tienen esa fecha.</Note>}
        {!!review.changed && (
          <Note>
            {deleting
              ? "Se eliminarán solo los cargos de esta lista. Esta operación no se puede deshacer."
              : "La nueva fecha puede cambiar las multas pendientes."}
          </Note>
        )}
        {!!error && <FormError text={error} />}
        {review.items.map((item, i) => (
          <View key={i} style={st.row}>
            <Row>
              <Text style={[s.label, st.fill]}>{item.name}</Text>
              <Text style={s.label}>{money(item.amount)}</Text>
            </Row>
            <Text style={s.small}>
              {names[item.type]} · {periodName(item.period)} · Vence el {longDay(item.day)}
            </Text>
          </View>
        ))}
      </Sheet>
    );
  return (
    <Sheet
      visible
      fullHeight
      key="choose"
      title={title[action]}
      subtitle={"Todo el grupo · " + data.year}
      busy={busy}
      onBack={back}
      onClose={close}
      footer={
        <PrimaryButton
          label={deleting ? "Revisar eliminación" : "Revisar vencimiento"}
          disabled={!valid}
          busy={busy}
          onPress={send}
        />
      }
    >
      <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 16 }}>
        {hasGift ? (
          <Field label="Conceptos">
            {(["fee", "agasajo"] as const).map((type) => (
              <Tap
                key={type}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: types.includes(type) }}
                style={st.option}
                onPress={() => select(types.includes(type) ? types.filter((t) => t !== type) : [...types, type])}
              >
                <Ionicons
                  name={types.includes(type) ? "checkbox" : "square-outline"}
                  size={21}
                  color={brand.forest}
                />
                <Text style={s.label}>{names[type]}</Text>
              </Tap>
            ))}
          </Field>
        ) : (
          <Text style={typography.title}>{admin ? names.adminFee : names.fee}</Text>
        )}
        <Field label={deleting ? "Meses de los cargos" : "Mes del cargo"}>
          <View style={st.months}>
            {available.map((p, i) => {
              const on = periods.includes(p);
              return (
                <Tap
                  key={p}
                  accessibilityLabel={periodName(p)}
                  accessibilityRole={deleting ? "checkbox" : "radio"}
                  accessibilityState={{ checked: on }}
                  style={[st.tile, on && st.active]}
                  onPress={() => {
                    fail("");
                    if (!deleting && !on) pick("");
                    set(!deleting ? [p] : on ? periods.filter((v) => v !== p) : [...periods, p].sort());
                  }}
                >
                  <Text style={[s.label, on && st.light]}>{monthShort(i)}</Text>
                </Tap>
              );
            })}
          </View>
        </Field>
        {types.includes("agasajo") && <Note>El agasajo se registra en enero aunque venza después.</Note>}
        {!deleting && (
          <Field label="Nuevo vencimiento">
            <DateField
              key={periods[0]}
              value={day}
              onChange={pick}
              today={data.today}
              min={data.year + "-01-01"}
              max={data.year + "-12-31"}
              cycleStart={periods[0] + "-01"}
            />
          </Field>
        )}
        <Note>
          Solo se incluyen cargos pendientes sin dinero aplicado. La búsqueda de socios no limita esta operación.
        </Note>
        {!!error && <FormError text={error} />}
      </View>
    </Sheet>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: brand.paper,
  },
  row: { paddingVertical: 10, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
  months: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: {
    width: "22%",
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: brand.paper,
    borderRadius: 14,
  },
  active: { backgroundColor: brand.forest },
  light: { color: "white" },
});
