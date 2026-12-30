import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, typography } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { money, shortDay } from "../member/format";
import { Card, Row, s } from "../member/ui";
import { FineReceipt } from "../member/FineReceipt";
import { forgetCash } from "../offline/store";
import { ManualPayment } from "./ManualPayment";
import { ActivityEditor } from "./ActivityEditor";
import { normalized } from "./cycle";
import type { Member } from "./activityDraft";

type Line = {
  id: string;
  name: string;
  member: string;
  activity: string | null;
  due: string;
  paid: number;
  pending: number;
  fine: number;
  finePaid: number;
};
type Activity = {
  id: string;
  name: string;
  unit: string;
  cost: number;
  archived: boolean;
  revision: string;
  assignments: { member: string; quantity: number; price: number }[];
};
type Data = {
  year: number;
  today: string;
  months: number;
  members: Member[];
  lines: Line[];
  activities: Activity[];
};
const dollars = (n: number) => money(n / 100);
const pending = (l: Line) => l.pending + l.fine;
const owed = (lines: Line[]) => lines.reduce((sum, l) => sum + pending(l), 0);
const received = (lines: Line[]) => lines.reduce((sum, l) => sum + l.paid + l.finePaid, 0);
export function GroupActivities({ session, slug, end }: { session: Session; slug: string; end: () => void }) {
  const path = "manage/groups/" + slug + "/activity/";
  const [data, set] = useState<Data>();
  const [attempt, retry] = useState(0);
  const [error, fail] = useState("");
  const [message, notify] = useState("");
  const [creating, create] = useState(false);
  const [selected, pick] = useState("");
  const [paying, pay] = useState("");
  const [query, search] = useState("");
  const [editing, edit] = useState(false);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [busy, working] = useState(false);
  const lock = useRef(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const close = () => {
    pick("");
    pay("");
    search("");
    edit(false);
    fail("");
  };
  const refresh = () => {
    close();
    set(undefined);
    retry((i) => i + 1);
  };
  const changed = (text: string) => {
    void forgetCash(session.user.id, slug).catch(() => undefined);
    create(false);
    notify(text);
    refresh();
  };
  useEffect(() => {
    let active = true;
    api<Data>(path + "list", session)
      .then((d) => {
        if (active) set(d);
      })
      .catch((e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, session, end, attempt]);
  if (!data)
    return error ? (
      <View style={st.body}>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={refresh} />
      </View>
    ) : (
      <ActivityIndicator style={st.fill} color={brand.forest} />
    );
  const activities = [...data.activities];
  if (data.lines.some((l) => !l.activity))
    activities.push({
      id: "legacy",
      name: "Otros cargos de actividades",
      unit: "",
      cost: 0,
      archived: false,
      revision: "",
      assignments: [],
    });
  const a = activities.find((x) => x.id === selected);
  const linesFor = (id: string) => data.lines.filter((l) => (l.activity || "legacy") === id);
  const lines = linesFor(selected).sort((x, y) => pending(y) - pending(x) || x.name.localeCompare(y.name));
  const filtered = lines.filter((l) => normalized(l.name).includes(normalized(query)));
  const done = () => changed("Caja actualizada.");
  async function save(action: "archive" | "rename") {
    if (!a || lock.current) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      await api(path + action, session, { id: a.id, revision: a.revision, name, unitLabel: unit });
      changed(
        action === "archive" ? "Actividad archivada. Se conservan los cargos y pagos." : "Actividad actualizada.",
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof Error ? e.message : "No se pudo actualizar la actividad.");
    } finally {
      lock.current = false;
      working(false);
    }
  }
  return (
    <>
      <ScrollView contentContainerStyle={st.body}>
        <Row>
          <Text style={[s.title, st.fill]}>Actividades · {data.year}</Text>
          <Tap
            accessibilityLabel="Actualizar actividades"
            accessibilityRole="button"
            style={{ padding: 12 }}
            onPress={() => {
              notify("");
              refresh();
            }}
          >
            <Ionicons name="refresh" size={22} color={brand.forest} />
          </Tap>
        </Row>
        {message && <Note>{message}</Note>}
        {data.lines.length > 0 && (
          <View style={st.hero}>
            <Text style={st.light}>Por cobrar a socios</Text>
            <Text style={[typography.title, st.light, { fontSize: 32 }]}>{dollars(owed(data.lines))}</Text>
            <Text style={st.light}>Cobrado · {dollars(received(data.lines))}</Text>
          </View>
        )}
        {data.months > 0 && data.members.length ? (
          <PrimaryButton label="Crear actividad" onPress={() => create(true)} />
        ) : (
          <Note>
            {!data.months
              ? "El cobro empieza el próximo mes. Para crear una actividad, el inicio y el vencimiento deben estar dentro de " +
                data.year +
                "."
              : "Necesitas socios activos para asignar cargos."}
          </Note>
        )}
        {!activities.length && (
          <Card>
            <Ionicons name="balloon-outline" size={32} color={brand.forest} />
            <Text style={s.label}>Aún no hay actividades</Text>
            <Text style={s.small}>
              Aquí puedes organizar una rifa o una venta y revisar cuánto pagó cada socio.
            </Text>
          </Card>
        )}
        {activities.map((x) => {
          const ls = linesFor(x.id);
          return (
            <Tap key={x.id} accessibilityRole="button" style={st.card} onPress={() => pick(x.id)}>
              <Row>
                <Text style={[s.label, st.fill]}>{x.name}</Text>
                <Ionicons name="chevron-forward" size={19} color={brand.muted} />
              </Row>
              <Text style={s.small}>
                {x.archived ? "Archivada · " : ""}
                {ls.length} cargos{ls.length > 0 && x.revision ? " · Vence " + shortDay(ls[0].due) : ""}
              </Text>
              <Row>
                <Text style={s.small}>Cobrado {dollars(received(ls))}</Text>
                <Text style={s.label}>
                  {owed(ls) ? dollars(owed(ls)) + " pendientes" : ls.length ? "Al día" : "Sin cargos"}
                </Text>
              </Row>
            </Tap>
          );
        })}
      </ScrollView>
      {creating && (
        <ActivityEditor
          session={session}
          path={path}
          months={data.months}
          members={data.members}
          close={() => create(false)}
          done={() => changed("Actividad creada. Los cargos ya están en Caja.")}
          end={end}
        />
      )}
      {paying ? (
        <ManualPayment
          session={session}
          slug={slug}
          member={paying}
          onClose={() => pay("")}
          onDone={done}
          onSavingsDone={done}
          onSessionEnd={end}
        />
      ) : (
        a && (
          <Sheet
            visible
            fullHeight
            busy={busy}
            title={editing ? "Editar actividad" : a.name}
            pageKey={editing ? "edit" : "detail"}
            onClose={close}
            onBack={editing ? () => edit(false) : undefined}
          >
            {editing ? (
              <>
                <Field label="Nombre">
                  <TextBox value={name} onChangeText={setName} maxLength={100} />
                </Field>
                <Field label="Unidad">
                  <TextBox value={unit} onChangeText={setUnit} maxLength={50} />
                </Field>
                <Note>Se conservan los participantes, importes y vencimientos originales.</Note>
                <PrimaryButton
                  label="Guardar cambios"
                  disabled={!name.trim() || !unit.trim()}
                  busy={busy}
                  onPress={() => void save("rename")}
                />
              </>
            ) : (
              <>
                {a.revision && (
                  <Text style={s.small}>
                    {a.archived ? "Archivada · " : ""}Inversión del grupo · {money(a.cost)}
                  </Text>
                )}
                <Row>
                  <Text style={s.label}>Por cobrar</Text>
                  <Text style={s.amount}>{dollars(owed(lines))}</Text>
                </Row>
                {a.revision && !a.archived && (
                  <Row style={{ gap: 16 }}>
                    <View style={st.fill}>
                      <GhostButton
                        label="Editar"
                        onPress={() => {
                          setName(a.name);
                          setUnit(a.unit);
                          edit(true);
                        }}
                      />
                    </View>
                    <View style={st.fill}>
                      <GhostButton
                        label="Archivar"
                        onPress={() =>
                          ask({
                            title: "¿Archivar " + a.name + "?",
                            message:
                              "Los cargos pendientes seguirán en Caja y se conservarán los pagos. No podrás registrar ventas nuevas.",
                            actions: [
                              { label: "Archivar", tone: "primary", onPress: () => void save("archive") },
                              { label: "Cancelar", tone: "cancel" },
                            ],
                          })
                        }
                      />
                    </View>
                  </Row>
                )}
                <TextBox value={query} onChangeText={search} placeholder="Buscar socio" />
                {!filtered.length && <Text style={s.small}>Sin cargos para mostrar.</Text>}
                {filtered.map((l) => {
                  const r = a.assignments.find((i) => i.member === l.member);
                  return (
                    <Card key={l.id}>
                      <Text style={s.label}>{l.name}</Text>
                      {r && (
                        <Text style={s.small}>
                          {r.quantity} {a.unit} × {money(r.price)}
                        </Text>
                      )}
                      <Text style={s.small}>
                        Vence el {shortDay(l.due)} · Cobrado {dollars(l.paid + l.finePaid)}
                      </Text>
                      <FineReceipt fine={l.finePaid / 100} base={l.paid / 100} />
                      <FineReceipt fine={l.fine / 100} base={l.pending / 100} pending />
                      {pending(l) > 0 ? (
                        <GhostButton
                          label={"Abrir Caja · " + dollars(pending(l)) + " pendientes"}
                          onPress={() => pay(l.member)}
                        />
                      ) : (
                        <Text style={s.label}>Pagado</Text>
                      )}
                    </Card>
                  );
                })}
              </>
            )}
            <FormError text={error} />
            <SomaDialog spec={dialog} onClose={() => ask(null)} />
          </Sheet>
        )
      )}
    </>
  );
}
const st = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: 16, gap: 14, paddingBottom: 40 },
  hero: { padding: 20, borderRadius: 20, gap: 6, backgroundColor: brand.forestDeep },
  light: { color: "white", fontSize: 16 },
  card: { gap: 10, padding: 16, borderRadius: 18, backgroundColor: brand.surface },
});
