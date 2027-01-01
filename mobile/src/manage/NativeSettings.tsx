import { accessLost } from "./usePanelRead";
import { useGroupTab } from "./GroupTab";
import { TabReads } from "./tabReads";
import { Families } from "./Families";
import { Notices } from "./Notices";
import { useContext, useEffect, useState, useRef } from "react";
import { ActivityIndicator, Switch, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Row, s, Screen, Eyebrow, Divider } from "../member/ui";
import { Chips, Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { money, monthShort } from "../member/format";
import { cashSettings, cashToolsPath, groupPath } from "../management";
import { forgetCash } from "../offline/store";
import { AdminPayouts } from "./AdminPayouts";
import {
  changes,
  fields,
  fines,
  hint,
  inputs,
  modules,
  titles,
  valid,
  type Summary,
  type Detail,
  type Values,
  type History,
} from "./groupSettings";

type Props = { route?: string; slug: string; session: Session; end: () => void; navigate: (path: string) => void };
const guides: Record<string, string> = {
  fees: "El ahorro se cobra cada mes. Si eliges un día que no existe en un mes, vence el último día.",
  adminFee:
    "Cada socio aporta este valor adicional. La cuenta que recibe el dinero se elige en Pago al administrador.",
  agasajo: "Un solo aporte anual por socio. Elige en qué mes vence.",
  loans: "La tasa se aplica a los próximos préstamos. La multa se calcula sobre el interés pendiente.",
  extraActivity: "El precio y la fecha se definen al crear cada actividad en Caja.",
  annual: "Estos porcentajes se aplican al cierre del ciclo. No generan movimientos de caja al guardarlos.",
  limit: "SOMA señala a quién revisar al alcanzar este número de meses. La suspensión requiere tu decisión.",
  capital:
    "Separa el dinero de cuotas, agasajo, ahorro extra y Fondo SOMA. La elección queda fija desde el primer préstamo, actividad o depósito de ahorro extra.",
  fines:
    "Al activar esta opción, las multas cobradas durante el ciclo pasan de Caja al Fondo SOMA. Al desactivarla se quedan en Caja.",
  receipts:
    "SOMA puede registrar automáticamente los comprobantes que cumplen las reglas. Los casos dudosos quedan para revisión.",
  messages: "Publica avisos de inicio de mes, resúmenes, préstamos y actividades en el chat vinculado.",
  suggestions: "SOMA pregunta a un socio a la vez si le interesa un préstamo para alcanzar su meta de interés.",
  birthday: "SOMA envía un saludo por WhatsApp a cada socio en su cumpleaños.",
  chat: "Desde el WhatsApp de SOMA envía únicamente el código en el grupo de este ciclo. Vuelve a abrir este ajuste para verificar el vínculo.",
};
const icons: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  fees: "wallet-outline",
  adminFee: "briefcase-outline",
  agasajo: "gift-outline",
  loans: "cash-outline",
  extraActivity: "ticket-outline",
  fines: "hourglass-outline",
  limit: "calendar-outline",
  capital: "layers-outline",
  annual: "pie-chart-outline",
  payouts: "swap-horizontal-outline",
  history: "time-outline",
  family: "people-outline",
  receipts: "receipt-outline",
  chat: "logo-whatsapp",
  birthday: "balloon-outline",
  notifications: "notifications-outline",
  welcome: "hand-left-outline",
  suggestions: "bulb-outline",
  messages: "chatbubbles-outline",
};
function Link({ id, sub, open, disabled }: { disabled: boolean; id: string; sub?: string; open: () => void }) {
  return (
    <Tap
      accessibilityRole="button"
      disabled={disabled}
      onPress={open}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 5 }}
    >
      <View
        style={{ backgroundColor: sub === "Desactivado" ? "#F2F1ED" : "#E7F1E8", borderRadius: 14, padding: 10 }}
      >
        <Ionicons name={icons[id]} color={sub === "Desactivado" ? brand.muted : brand.forest} size={22} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.label}>{titles[id]}</Text>
        {!!sub && <Text style={s.small}>{sub}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={brand.muted} />
    </Tap>
  );
}
const date = new Intl.DateTimeFormat("es-EC", {
  timeZone: "America/Guayaquil",
  dateStyle: "medium",
  timeStyle: "short",
});
function ChangeList({ rows }: { rows: History[] }) {
  const [active, show] = useState("");
  const [limit, more] = useState(10);
  return (
    <>
      {!rows.length && <Note>No hay cambios registrados.</Note>}
      {rows.slice(0, limit).map((e) => (
        <Card key={e.id}>
          <Tap accessibilityRole="button" onPress={() => show(active === e.id ? "" : e.id)}>
            <Row>
              <Text style={[s.label, { flex: 1 }]}>{e.label}</Text>
              <Ionicons name={active === e.id ? "chevron-up" : "chevron-down"} size={18} />
            </Row>
            <Text style={s.small}>
              {date.format(new Date(e.at))} · {e.actor}
            </Text>
          </Tap>
          {active === e.id &&
            (e.changes.length ? (
              e.changes.map((c) => (
                <View key={c.label}>
                  <Text style={s.label}>{c.label}</Text>
                  <Text style={s.small}>
                    {c.before} → {c.after}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={s.small}>Sin detalle disponible.</Text>
            ))}
        </Card>
      ))}
      {rows.length > limit && <GhostButton label="Ver más" onPress={() => more(limit + 10)} />}
    </>
  );
}
export function NativeSettings({ route, slug, session, navigate, end }: Props) {
  const { read, peek, preview } = useContext(TabReads);
  const [finish] = useState(() => end);
  const path = "manage/groups/" + slug + "/settings/";
  const [data, set] = useState<Summary | undefined>(() => preview<Summary>(path + "summary", session));
  const [current, open] = useState("");
  const [version, update] = useState(0);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [pulling, pull] = useState(false);
  const [checkedVisit, confirm] = useState(-1);
  const query = new URLSearchParams(route?.split("?")[1]);
  const fromCash = cashSettings(route);
  const detail = fromCash ?? query.get("detail");
  const panel = detail || current;
  const close = () => (detail ? navigate(fromCash ? cashToolsPath(slug, query.get("period")) : groupPath(slug, "config")) : open(""));
  function refresh(manual = false) {
    pull(manual);
    confirm(-1);
    fail("");
    notify("");
    update((n) => n + 1);
  }
  const visit = useGroupTab(!current && !detail);
  const loading = checkedVisit !== visit.number && (version > 0 || !peek(path + "summary", session));
  useEffect(() => {
    let live = true;
    read<Summary>(path + "summary", session)
      .then((r) => {
        if (live) { set(r); fail(""); }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) finish();
        else {
          if (accessLost(e)) set(undefined);
          fail(e.message || "No se pudo consultar el grupo.");
        }
      })
      .finally(() => {
        if (live) {
          confirm(visit.number);
          pull(false);
        }
      });
    return () => {
      live = false;
    };
  }, [visit, read, path, session, version, finish]);
  if (!data)
    return loading ? (
      <ActivityIndicator style={{ flex: 1 }} color={brand.forest} />
    ) : (
      <Screen>
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={() => refresh()} />
      </Screen>
    );
  const section = (title: string, items: string[]) => (
    <>
      <Eyebrow>{title}</Eyebrow>
      <Card>
        {items.map((id, i) => (
          <View key={id} style={{ gap: 8 }}>
            {i > 0 && <Divider />}
            <Link
              disabled={loading || !!error}
              id={id}
              sub={
                modules.includes(id)
                  ? hint(id, data.modules[id])
                  : id === "limit"
                    ? data.limit
                      ? data.limit + " meses"
                      : "Sin seguimiento"
                    : id === "capital"
                      ? data.capital
                        ? "Activadas"
                        : "Desactivadas"
                      : undefined
              }
              open={() => open(id)}
            />
          </View>
        ))}
      </Card>
    </>
  );
  return (
    <Screen refreshing={pulling} onRefresh={() => refresh(true)}>
      {!!error && <>
        <FormError text={"Configuración sin actualizar. " + error} />
        <GhostButton label="Reintentar" onPress={() => refresh()} />
      </>}
      {session.role !== "admin" && (
        <Note>Puedes consultar las reglas. Los cambios corresponden al administrador de SOMA.</Note>
      )}
      {!!notice && <Note>{notice}</Note>}
      {section("Aportes y préstamos · " + data.year, modules)}
      {section("Dinero y cierre", [
        ...(data.modules.adminFee.enabled ? ["payouts"] : []),
        "fines",
        "limit",
        "capital",
        "annual",
      ])}
      {section("WhatsApp y avisos", [
        "chat",
        "receipts",
        "notifications",
        "messages",
        "welcome",
        "birthday",
        ...(data.capital && data.modules.loans.enabled ? ["suggestions"] : []),
      ])}
      {section("Supervisión", ["family", "history"])}
      {panel === "family" ? (
        <Families session={session} slug={slug} close={close} end={finish} />
      ) : panel === "welcome" || panel === "notifications" ? (
        <Notices id={panel} year={data.year} session={session} slug={slug} close={close} end={finish} />
      ) : current === "payouts" ? (
        <AdminPayouts session={session} slug={slug} end={finish} changed={refresh} close={close} />
      ) : (
        !!current && (
          <Editor
            id={current}
            session={session}
            path={path}
            end={finish}
            close={close}
            done={() => {
              close();
              refresh();
              notify(titles[current] + " · Cambios guardados");
              void forgetCash(session.user.id, slug).catch(() => undefined);
            }}
          />
        )
      )}
    </Screen>
  );
}
function Editor({
  id,
  session,
  path,
  end,
  close,
  done,
}: {
  id: string;
  session: Session;
  path: string;
  end: () => void;
  close: () => void;
  done: () => void;
}) {
  const [info, set] = useState<Detail>();
  const [d, draft] = useState<Values>({});
  const [history, show] = useState<History[]>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [attempt, retry] = useState(0);
  const [copied, copy] = useState(false);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    const request =
      id === "history"
        ? api<History[]>(path + "history", session)
        : api<Detail>(path + "read", session, { key: id });
    request
      .then((r) => {
        if (!live) return;
        if (Array.isArray(r)) show(r);
        else {
          set(r);
          draft(r.values);
        }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message || "No se pudo abrir el ajuste.");
      });
    return () => {
      live = false;
    };
  }, [session, path, id, attempt, end]);
  const readonly = session.role !== "admin" || info?.locked || busy;
  const edited = info ? changes(id, info.values, d) : [];
  const ok = valid(id, d);
  const patch = (f: string, v: string | boolean) => draft((prev) => ({ ...prev, [f]: v }));
  const toggle = (f: string, label: string) => (
    <Row>
      <Text style={[s.label, { flex: 1 }]}>{label}</Text>
      <Switch disabled={!!readonly} value={d[f] === true} onValueChange={(v) => patch(f, v)} />
    </Row>
  );
  const input = (f: string) => (
    <Field
      key={f}
      label={id === "receipts" && f === "maxAmount" ? "Máximo por pago ($) · vacío sin límite" : fields[f]}
    >
      <TextBox
        editable={!readonly}
        keyboardType={
          f === "destinationName" ? "default" : f === "destinationAccount" ? "number-pad" : "decimal-pad"
        }
        value={String(d[f] ?? "")}
        onChangeText={(v) => patch(f, f === "destinationName" ? v : v.replace(",", "."))}
      />
    </Field>
  );
  async function save() {
    if (!info || readonly || lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await api(path + "save", session, { key: id, version: info.version, values: d });
      done();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const review = () =>
    ask({
      title: titles[id],
      message: modules.includes(id)
        ? "La regla se aplicará a operaciones nuevas. Los cargos ya creados conservan sus condiciones."
        : id === "chat"
          ? "Dejarás de recibir comprobantes de este chat."
          : guides[id],
      details: edited,
      actions: [
        { label: "Guardar cambios", onPress: () => void save() },
        { label: "Seguir editando", tone: "cancel" },
      ],
    });
  function leave() {
    if (!edited.length) return close();
    ask({
      title: "¿Descartar los cambios?",
      actions: [
        { label: "Descartar", tone: "danger", onPress: close },
        { label: "Seguir editando", tone: "cancel" },
      ],
    });
  }
  const shown = inputs(id, d);
  const preview = info?.info;
  const editable = !!info && !info.locked && session.role === "admin";
  return (
    <Sheet
      visible
      fullHeight
      title={titles[id]}
      onClose={leave}
      busy={busy}
      footer={
        <>
          {!!error && <FormError text={error} />}
          {editable && !!edited.length && (
            <PrimaryButton busy={busy} disabled={!ok} label="Revisar cambios" onPress={review} />
          )}
        </>
      }
    >
      {!info &&
        !history &&
        (error ? (
          <GhostButton
            label="Reintentar"
            onPress={() => {
              fail("");
              retry((n) => n + 1);
            }}
          />
        ) : (
          <ActivityIndicator />
        ))}
      {history && <ChangeList rows={history} />}
      {info && (
        <>
          {info.locked && (
            <Note>
              {id === "capital"
                ? "El grupo ya usó capital. Las bolsas quedan fijas."
                : "El cierre ya fijó estas reglas."}
            </Note>
          )}
          {"enabled" in d && (
            <Card>
              {toggle("enabled", id === "fines" ? "Enviar al Fondo SOMA" : d.enabled ? "Activo" : "Desactivado")}
              {d.enabled === true && "test" in d && toggle("test", "Probar solo con administración")}
            </Card>
          )}
          <Text style={s.text}>
            {id === "chat" && d.linked ? "El grupo de WhatsApp está vinculado." : guides[id]}
          </Text>
          {id === "fines" && (
            <Card>
              <Eyebrow>Multas cobradas</Eyebrow>
              <Text style={s.title}>{money(preview?.collected ?? 0)}</Text>
              <Text style={s.small}>{d.enabled ? "Destino · Fondo SOMA" : "Destino · Caja del grupo"}</Text>
            </Card>
          )}
          {id === "chat" && (
            <>
              {!!preview?.linkCode && !info.values.linked && (
                <GhostButton
                  label={(copied ? "Copiado · " : "Copiar código · ") + preview.linkCode}
                  onPress={() => void Clipboard.setStringAsync(preview.linkCode!).then(() => copy(true))}
                />
              )}
              {!!info.values.linked && editable && (
                <GhostButton
                  label={d.linked ? "Desvincular chat" : "Conservar vínculo"}
                  onPress={() => patch("linked", !d.linked)}
                />
              )}
            </>
          )}
          {d.enabled === true && id === "agasajo" && (
            <Field label="Mes de vencimiento">
              <Chips
                selected={String(d.months)}
                items={Array.from({ length: 12 }, (_, i) => ({ key: String(i + 1), label: monthShort(i) }))}
                onPick={(m) => {
                  if (!readonly) patch("months", m);
                }}
              />
            </Field>
          )}
          {shown.filter((f) => !f.startsWith("fine")).map(input)}
          {id === "fees" && d.enabled === true && toggle("skipDecember", "Omitir el ahorro de diciembre")}
          {d.enabled === true && "fineType" in d && (
            <>
              <Field label="Multa por atraso">
                <Chips
                  selected={String(d.fineType)}
                  items={Object.entries(fines).map(([key, label]) => ({ key, label }))}
                  onPick={(v) => {
                    if (!readonly) patch("fineType", v);
                  }}
                />
              </Field>
              {shown.filter((f) => f.startsWith("fine")).map(input)}
            </>
          )}
          {!ok && editable && <Note>Revisa los importes y límites. Usa hasta dos decimales.</Note>}
          {ok && d.enabled === true && ["fees", "adminFee", "agasajo"].includes(id) && (
            <Card>
              <Eyebrow>Por socio en un ciclo completo</Eyebrow>
              <Text style={s.title}>
                {money(
                  (Math.round(Number(d.amount) * 100) *
                    (id === "agasajo" ? 1 : id === "fees" && d.skipDecember ? 11 : 12)) /
                    100,
                )}
              </Text>
              <Text style={s.small}>Sin multas · solo como referencia</Text>
            </Card>
          )}
          {preview?.preview && (
            <Card>
              <Eyebrow>Ejemplo de mensaje</Eyebrow>
              <Text style={s.text}>{preview.preview}</Text>
            </Card>
          )}
          {preview?.previews && (
            <Card>
              <Eyebrow>Ejemplo de inicio de mes</Eyebrow>
              <Text style={s.text}>{preview.previews.monthStart}</Text>
            </Card>
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
