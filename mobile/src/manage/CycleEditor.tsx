import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import Tap from "../components/Tap";
import { brand, typography } from "../brand";
import { money, monthLong, monthShort } from "../member/format";
import { FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { Card, Row, s } from "../member/ui";
import { forgetCash } from "../offline/store";
import { normalized, selection, type Concept, type Editor, type Plan } from "./cycle";

type Preview = {
  revision: string;
  fresh: number;
  already: number;
  total: number;
  members: number;
  byType: Record<Concept, number>;
  people: { id: string; cents: number }[];
};
type Props = { session: Session; slug: string; end: () => void; close: () => void };
const titles = { fee: "Cuota de ahorro", adminFee: "Gestión", agasajo: "Agasajo" };
const concepts: Concept[] = ["fee", "adminFee", "agasajo"];

function Chip({ text, active, press }: { text: string; active: boolean; press: () => void }) {
  return (
    <Tap
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      style={[st.chip, active && st.selected]}
      onPress={press}
    >
      <Text style={[s.label, active && st.white]}>{text}</Text>
    </Tap>
  );
}

export function CycleEditor({ session, slug, end, close }: Props) {
  const path = "manage/groups/" + slug + "/cycle/";
  const [editor, load] = useState<Editor>();
  const [plan, update] = useState<Plan>();
  const [review, setReview] = useState<Preview>();
  const [query, search] = useState("");
  const [people, show] = useState(false);
  const [expanded, expand] = useState<Concept>();
  const [error, fail] = useState("");
  const [saved, finish] = useState<string>();
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api<Editor>(path + "editor", session)
      .then((data) => {
        if (live) {
          load(data);
          update(data.initial);
        }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, session, end, attempt]);
  async function submit() {
    if (!plan || !editor || lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const input = { plan, version: editor.version };
      if (review) {
        const result = await api<{ created: number; existing: number; inactive: number }>(
          path + "confirm",
          session,
          { ...input, revision: review.revision },
        );
        if (!Number.isInteger(result.created))
          throw new Error("Actualiza los cargos para comprobar el resultado.");
        void forgetCash(session.user.id, slug).catch(() => undefined);
        finish(
          "Cargos creados · " +
            result.created +
            "\nYa existían · " +
            result.existing +
            (result.inactive ? "\nSocios inactivos omitidos · " + result.inactive : ""),
        );
      } else setReview(await api<Preview>(path + "preview", session, input));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof ApiError ? e.message : "Actualiza los cargos antes de volver a intentarlo.");
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  const back = () => {
    if (people) show(false);
    else if (review && !saved && !error) setReview(undefined);
    else close();
  };
  if (error || !editor || !plan || saved)
    return (
      <Sheet visible fullHeight title="Cargos del ciclo" onClose={close}>
        {saved ? (
          <>
            <Text style={typography.title}>{saved}</Text>
            <PrimaryButton label="Listo" onPress={close} />
          </>
        ) : error ? (
          <>
            <FormError text={error} />
            <GhostButton
              label="Volver a consultar cargos"
              onPress={() => {
                fail("");
                load(undefined);
                update(undefined);
                setReview(undefined);
                retry((n) => n + 1);
              }}
            />
          </>
        ) : (
          <ActivityIndicator color={brand.forest} />
        )}
      </Sheet>
    );
  const enabled = concepts.filter((t) => editor.terms[t].enabled);
  const active = enabled.filter((t) =>
    t === "agasajo" ? plan.agasajo : plan[t === "fee" ? "feeMonths" : "adminFeeMonths"].length > 0,
  );
  const visible = editor.members.filter((p) => normalized(p.name).includes(normalized(query.trim())));
  const selected = editor.members.filter((p) => plan.members[p.id]?.some((t) => active.includes(t))).length;
  const names = new Map(editor.members.map((m) => [m.id, m.name]));
  if (people)
    return (
      <Sheet
        key="people"
        visible
        fullHeight
        title="Socios y conceptos"
        onClose={back}
        onBack={back}
        footer={<PrimaryButton label={"Listo · " + selected + " socios"} onPress={back} />}
      >
        <TextBox
          placeholder="Buscar socio"
          value={query}
          onChangeText={search}
          accessibilityLabel="Buscar socio"
        />
        <Text style={s.small}>Aplicar a los socios visibles</Text>
        <View style={st.wrap}>
          {active.map((t) => {
            const eligible = visible.filter((m) => m.allowed.includes(t));
            const all = eligible.length > 0 && eligible.every((m) => plan.members[m.id]?.includes(t));
            return eligible.length ? (
              <Chip
                key={t}
                text={titles[t]}
                active={all}
                press={() => update(selection(plan, visible, t, !all))}
              />
            ) : null;
          })}
        </View>
        {visible.map((person) => (
          <View style={st.person} key={person.id}>
            <Text style={s.label}>{person.name}</Text>
            {person.inactive ? (
              <Text style={s.small}>Sin cargos nuevos por su estado</Text>
            ) : (
              <View style={st.wrap}>
                {active
                  .filter((t) => person.allowed.includes(t))
                  .map((t) => {
                    const checked = plan.members[person.id]?.includes(t) ?? false;
                    return (
                      <Chip
                        key={t}
                        text={titles[t]}
                        active={checked}
                        press={() => update(selection(plan, [person], t, !checked))}
                      />
                    );
                  })}
              </View>
            )}
          </View>
        ))}
      </Sheet>
    );
  if (review)
    return (
      <Sheet
        key="preview"
        visible
        fullHeight
        busy={busy}
        title="Revisar cargos"
        subtitle={"Ciclo " + editor.year}
        onBack={back}
        onClose={close}
        footer={
          review.fresh ? (
            <PrimaryButton busy={busy} label={"Crear " + review.fresh + " cargos"} onPress={submit} />
          ) : (
            <GhostButton label="Volver a la selección" onPress={back} />
          )
        }
      >
        <View style={st.total}>
          <Text style={st.white}>
            {review.members} socios · {review.fresh} cargos nuevos
          </Text>
          <Text style={[typography.heading, st.white]}>{money(review.total)}</Text>
        </View>
        <Note>
          {review.fresh ? "Solo se crearán los cargos nuevos." : "La selección no genera cargos nuevos."} Ya
          existían {review.already}.
        </Note>
        {active.map((t) => (
          <Row key={t}>
            <Text style={s.label}>{titles[t]}</Text>
            <Text style={s.amount}>{review.byType[t]}</Text>
          </Row>
        ))}
        {review.people.map((p) => (
          <Row key={p.id}>
            <Text style={[s.text, st.fill]}>{names.get(p.id)}</Text>
            <Text style={s.label}>{money(p.cents / 100)}</Text>
          </Row>
        ))}
      </Sheet>
    );
  return (
    <Sheet
      key="selection"
      visible
      fullHeight
      busy={busy}
      title="Crear cargos"
      subtitle={"Ciclo " + editor.year}
      onClose={close}
      footer={<PrimaryButton busy={busy} label="Revisar cargos" disabled={!selected} onPress={submit} />}
    >
      {enabled.length === 0 && <Note>No hay conceptos habilitados.</Note>}
      {enabled.map((t) => {
        const term = editor.terms[t];
        const monthly = t !== "agasajo";
        const key = t === "fee" ? "feeMonths" : "adminFeeMonths";
        const months = plan[key];
        const allowed = Array.from({ length: term.skipDecember ? 11 : 12 }, (_, i) => i);
        const all = months.length === allowed.length;
        const open = expanded === t;
        const subtitle = monthly
          ? all
            ? "Todos los meses habilitados"
            : months.length
              ? months.map(monthShort).join(", ")
              : "Sin meses seleccionados"
          : plan.agasajo
            ? "Incluido"
            : "Sin incluir";
        return (
          <Card key={t}>
            <Tap
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              disabled={busy}
              onPress={() =>
                monthly ? expand(open ? undefined : t) : update({ ...plan, agasajo: !plan.agasajo })
              }
            >
              <Row>
                <Text style={[s.label, st.fill]}>{titles[t]}</Text>
                <Text style={s.amount}>{money(term.amount)}</Text>
                <Ionicons
                  name={
                    monthly ? (open ? "chevron-up" : "chevron-down") : plan.agasajo ? "checkbox" : "square-outline"
                  }
                  size={22}
                  color={brand.forest}
                />
              </Row>
              <Text style={s.small}>{subtitle}</Text>
              <Text style={s.small}>
                {monthly
                  ? "Día de pago · " + term.dueDay + (term.skipDecember ? " · Sin diciembre" : "")
                  : "Vence el " + term.dueDay + " de " + monthLong(term.dueMonth ?? 0)}
              </Text>
            </Tap>
            {monthly && open && (
              <>
                <View style={st.wrap}>
                  {allowed.map((m) => (
                    <Chip
                      key={m}
                      text={monthShort(m)}
                      active={months.includes(m)}
                      press={() =>
                        !busy &&
                        update({
                          ...plan,
                          [key]: months.includes(m)
                            ? months.filter((i) => i !== m)
                            : [...months, m].sort((a, b) => a - b),
                        })
                      }
                    />
                  ))}
                </View>
                <GhostButton
                  disabled={busy}
                  label={all ? "Quitar todos" : "Elegir todos"}
                  onPress={() => update({ ...plan, [key]: all ? [] : allowed })}
                />
              </>
            )}
          </Card>
        );
      })}
      <GhostButton
        disabled={!active.length || busy}
        label={"Elegir socios · " + selected + " seleccionados"}
        onPress={() => {
          search("");
          show(true);
        }}
      />
      <Note>Los cargos existentes se conservan. Podrás revisar el total y el reparto antes de crear.</Note>
    </Sheet>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: "center",
    backgroundColor: brand.paper,
    borderRadius: 13,
  },
  selected: { backgroundColor: brand.forest },
  white: { color: "white" },
  total: { padding: 18, borderRadius: 18, gap: 8, backgroundColor: brand.forestDeep },
  person: { gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: brand.line },
});
