import { useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { money, monthLong, shortDay } from "../member/format";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { Card, Row, s } from "../member/ui";
import { normalized } from "./cycle";
import { assignments, decimal, selectVisible, type Draft, type Member } from "./activityDraft";

type Preview = {
  revision: string;
  due: string;
  amounts: number[];
  total: number;
  available: number | null;
  funding: { name: string; bucket: string; amount: number }[];
};
type Props = {
  session: Session;
  path: string;
  members: Member[];
  months: number;
  close: () => void;
  done: () => void;
  end: () => void;
};
export function ActivityEditor({ session, path, members, months, close, done, end }: Props) {
  const [step, go] = useState(0);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("unidades");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [investment, cost] = useState("");
  const [term, termMonths] = useState(1);
  const [day, deadline] = useState("15");
  const [selected, select] = useState<Draft>({});
  const [query, search] = useState("");
  const [editing, edit] = useState("");
  const [preview, show] = useState<Preview>();
  const [error, fail] = useState("");
  const [busy, working] = useState(false);
  const lock = useRef(false);
  const visible = members.filter((m) => normalized(m.name).includes(normalized(query)));
  const people = members.filter((m) => selected[m.id]);
  const rows = assignments(members, selected, { quantity, price });
  const investmentCost = decimal(investment || "0");
  const invalid =
    !name.trim() ||
    !unit.trim() ||
    !(decimal(price) > 0) ||
    !(decimal(quantity) > 0) ||
    !(investmentCost >= 0) ||
    !/^\d{1,2}$/.test(day) ||
    Number(day) < 1 ||
    Number(day) > 31;
  const invalidRows =
    !rows.length ||
    rows.some(
      (r) => !(r.quantity > 0 && r.pricePerUnit > 0 && Number((r.pricePerUnit * r.quantity).toFixed(2)) > 0),
    );
  const advance = (i: number) => {
    go(i);
    fail("");
    edit("");
  };
  async function next() {
    if (lock.current) return;
    if (!step) {
      advance(1);
      return;
    }
    lock.current = true;
    working(true);
    fail("");
    const body = {
      name,
      unitLabel: unit,
      termMonths: term,
      paymentDeadlineDay: Number(day),
      investmentCost,
      assignments: rows,
    };
    try {
      if (step === 1) {
        show(await api<Preview>(path + "preview", session, body));
        advance(2);
      } else {
        await api(path + "create", session, { ...body, revision: preview?.revision });
        done();
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else {
        if (step === 2) advance(1);
        fail(e instanceof Error ? e.message : "Revisa el historial antes de intentar de nuevo.");
      }
    } finally {
      working(false);
      lock.current = false;
    }
  }
  return (
    <Sheet
      visible
      fullHeight
      title={["Nueva actividad", "Elegir socios", "Revisar cargos"][step]}
      subtitle={"Paso " + (step + 1) + " de 3"}
      pageKey={String(step)}
      busy={busy}
      onClose={close}
      onBack={step ? () => advance(step - 1) : undefined}
      footer={
        <View style={{ gap: 8 }}>
          <FormError
            text={
              error ||
              (step === 1 && rows.length && invalidRows
                ? "Revisa las cantidades y precios. Cada cargo debe sumar al menos un centavo."
                : step === 0 && name.trim() && price && invalid
                  ? "Revisa la unidad, los importes y el día de vencimiento (1 a 31)."
                  : "")
            }
          />
          <PrimaryButton
            label={
              step === 0
                ? "Elegir socios"
                : step === 1
                  ? "Revisar cargos · " + rows.length
                  : "Confirmar y crear actividad"
            }
            busy={busy}
            disabled={step === 0 ? invalid : invalidRows}
            onPress={() => void next()}
          />
        </View>
      }
    >
      {step === 0 ? (
        <>
          <Field label="Nombre">
            <TextBox placeholder="Ej. Rifa de aniversario" value={name} onChangeText={setName} maxLength={100} />
          </Field>
          <Field label="¿Qué recibe cada socio?">
            <TextBox
              value={unit}
              onChangeText={setUnit}
              maxLength={50}
              placeholder="Boletos, platos, camisetas…"
            />
          </Field>
          <Row style={st.row}>
            <View style={st.fill}>
              <Field label="Cantidad">
                <TextBox value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" />
              </Field>
            </View>
            <View style={st.fill}>
              <Field label="Precio por unidad">
                <TextBox value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="$ 0,00" />
              </Field>
            </View>
          </Row>
          <Text style={s.small}>En el siguiente paso puedes ajustar estos valores por socio.</Text>
          <Field label="Inversión del grupo" hint="Déjala en blanco si la actividad no requiere dinero del grupo.">
            <TextBox value={investment} onChangeText={cost} keyboardType="decimal-pad" placeholder="$ 0,00" />
          </Field>
          <Field
            label="Mes de vencimiento"
            hint="Se genera un solo cargo por socio, disponible desde el próximo mes."
          >
            <View style={st.wrap}>
              {Array.from({ length: months }, (_, i) => (
                <Tap
                  key={i}
                  accessibilityRole="button"
                  accessibilityState={{ selected: term === i + 1 }}
                  style={[st.month, term === i + 1 && { backgroundColor: brand.forest }]}
                  onPress={() => termMonths(i + 1)}
                >
                  <Text style={[s.small, term === i + 1 && { color: "white" }]}>{monthLong(12 - months + i)}</Text>
                </Tap>
              ))}
            </View>
          </Field>
          <Field label="Día de vencimiento" hint="Si el mes es más corto se usará su último día.">
            <TextBox value={day} onChangeText={deadline} keyboardType="number-pad" maxLength={2} />
          </Field>
        </>
      ) : step === 1 ? (
        <>
          <TextBox placeholder="Buscar socio" value={query} onChangeText={search} />
          {visible.length ? (
            <GhostButton
              label={
                visible.every((m) => selected[m.id])
                  ? "Quitar selección visible"
                  : "Seleccionar visibles · " + visible.length
              }
              onPress={() => select(selectVisible(selected, visible))}
            />
          ) : (
            <Text style={s.small}>Sin coincidencias.</Text>
          )}
          {visible.map((m) => {
            const r = selected[m.id];
            return (
              <View key={m.id} style={st.person}>
                <Tap
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!r }}
                  style={st.row}
                  onPress={() => select(selectVisible(selected, [m]))}
                >
                  <Ionicons name={r ? "checkbox" : "square-outline"} color={brand.forest} size={22} />
                  <Text style={[s.label, st.fill]}>{m.name}</Text>
                </Tap>
                {r && (
                  <Tap
                    accessibilityRole="button"
                    style={st.row}
                    onPress={() => edit(editing === m.id ? "" : m.id)}
                  >
                    <Text style={[s.small, st.fill]}>
                      {r.quantity ?? quantity} {unit} × {"$"}
                      {r.price ?? price}
                    </Text>
                    <Text style={s.label}>{editing === m.id ? "Listo" : "Ajustar"}</Text>
                  </Tap>
                )}
                {r && editing === m.id && (
                  <Row style={st.row}>
                    {(["quantity", "price"] as const).map((key) => (
                      <View key={key} style={st.fill}>
                        <Field label={key === "quantity" ? "Cantidad" : "Precio"}>
                          <TextBox
                            keyboardType="decimal-pad"
                            value={r[key] ?? (key === "quantity" ? quantity : price)}
                            onChangeText={(v) => select({ ...selected, [m.id]: { ...r, [key]: v } })}
                          />
                        </Field>
                      </View>
                    ))}
                  </Row>
                )}
              </View>
            );
          })}
        </>
      ) : (
        preview && (
          <>
            <Card>
              <Text style={s.title}>{name.trim()}</Text>
              <Text style={s.small}>
                Vence el {shortDay(preview.due)} de {preview.due.slice(0, 4)}
              </Text>
              <Row>
                <Text style={s.text}>Por cobrar</Text>
                <Text style={s.label}>{money(preview.total / 100)}</Text>
              </Row>
              <Row>
                <Text style={s.text}>Inversión</Text>
                <Text style={s.label}>{money(investmentCost)}</Text>
              </Row>
              <Row>
                <Text style={s.text}>Resultado esperado</Text>
                <Text style={s.label}>{money(preview.total / 100 - investmentCost)}</Text>
              </Row>
            </Card>
            {preview.total < Math.round(investmentCost * 100) && (
              <Note>Los cargos no cubren toda la inversión.</Note>
            )}
            <Text style={s.label}>Cargos por socio · {rows.length}</Text>
            {people.map((m, i) => (
              <Row key={m.id}>
                <View style={st.fill}>
                  <Text style={s.label}>{m.name}</Text>
                  <Text style={s.small}>
                    {rows[i].quantity} {unit} × {money(rows[i].pricePerUnit)}
                  </Text>
                </View>
                <Text style={s.label}>{money(preview.amounts[i] / 100)}</Text>
              </Row>
            ))}
            {preview.available !== null && (
              <Text style={s.label}>Capital disponible · {money(preview.available)}</Text>
            )}
            {preview.funding.map((f, i) => (
              <Row key={i}>
                <Text style={[s.small, st.fill]}>
                  {f.bucket} · {f.name}
                </Text>
                <Text style={s.label}>{money(f.amount)}</Text>
              </Row>
            ))}
            <Note>Al confirmar se generan los cargos. Después solo podrás cambiar el nombre y la unidad.</Note>
          </>
        )
      )}
    </Sheet>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  person: { borderBottomWidth: 1, borderColor: brand.line, paddingVertical: 4 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  month: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: brand.surface,
  },
});
