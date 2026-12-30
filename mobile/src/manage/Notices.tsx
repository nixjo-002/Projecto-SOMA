import { useEffect, useState, useRef } from "react";
import { ActivityIndicator, Text, View, Switch } from "react-native";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Row, s, Eyebrow, Divider } from "../member/ui";
import { Sheet, Note, Chips, TextBox, FormError, GhostButton, PrimaryButton } from "../member/finance/kit";
import { monthShort } from "../member/format";
import { StatementSheet } from "./StatementSheet.native";
import { statementPdf } from "./statementPdf";
import { match } from "./roster";
import { titles } from "./groupSettings";
import { reminderDays, type Schedule } from "./reminderDays";

import { messageParts, recipientInfo } from "./messagePreview";

function formatted(text: string) {
  return messageParts(text).map((part, i) =>
    part.bold ? (
      <Text key={i} style={{ fontWeight: "800", color: brand.forest }}>
        {part.text}
      </Text>
    ) : (
      part.text
    ),
  );
}

type Welcome = {
  enabled: boolean;
  sent: number;
  waiting: number;
  withoutCharges: number;
  preview?: string;
  sendFrom?: string;
  document?: { fileName: string; uploadedAt: string; size: number };
  documentCaption: string;
};
type Message = { name: string; suffix: string; text: string; people: string[]; sent?: boolean };
type Props = {
  session: Session;
  year: number;
  slug: string;
  close: () => void;
  end: () => void;
  id: "welcome" | "notifications";
};

function Plan({
  draft,
  year,
  update,
  admin,
}: {
  draft: Schedule;
  year: number;
  update: (d: Schedule) => void;
  admin: boolean;
}) {
  const now = new Date();
  const [month, move] = useState(now.getFullYear() === year ? now.getMonth() : 0);
  const { fixed, fines } = reminderDays(year, month, draft);
  const days = draft.payment_days;
  const interval = draft.fine_notice_interval_days;
  const button = (
    icon: "remove" | "add" | "chevron-forward" | "chevron-back",
    label: string,
    disabled: boolean,
    onPress: () => void,
  ) => (
    <Tap
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{ padding: 10 }}
    >
      <Ionicons name={icon} size={22} color={disabled ? "#C7CCC6" : brand.forest} />
    </Tap>
  );
  return (
    <>
      <Card>
        <Eyebrow>Recordatorios automáticos</Eyebrow>
        {admin ? (
          <Chips
            items={[
              { key: "off", label: "Pausados" },
              { key: "test", label: "Simular" },
              { key: "on", label: "Activos" },
            ]}
            selected={!draft.enabled ? "off" : draft.dry_run ? "test" : "on"}
            onPick={(key) => update({ ...draft, enabled: key !== "off", dry_run: key === "test" })}
          />
        ) : (
          <Text style={s.label}>{!draft.enabled ? "Pausados" : draft.dry_run ? "Simulación" : "Activos"}</Text>
        )}
        <Text style={s.small}>
          {!draft.enabled
            ? "El horario se conserva mientras los avisos están en pausa."
            : draft.dry_run
              ? "SOMA calcula los avisos sin enviar WhatsApp."
              : "SOMA enviará avisos a quienes tengan pagos pendientes."}
        </Text>
      </Card>
      <Card>
        <Row>
          <Text style={s.label}>Días de aviso</Text>
          <Text style={s.small}>{days.length} de 4</Text>
        </Row>
        <Text style={s.small}>
          {days.length === 4 ? "Quita un día para elegir otro." : "Elige hasta cuatro días para recordar el pago."}{" "}
          Si el día no existe, se omite.
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
            const on = days.includes(d);
            const disabled = !admin || (on ? days.length === 1 : days.length === 4);
            return (
              <Tap
                key={d}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled }}
                disabled={disabled}
                onPress={() =>
                  update({
                    ...draft,
                    payment_days: on ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b),
                  })
                }
                style={{ width: "14.28%", padding: 2 }}
              >
                <View
                  style={{
                    height: 39,
                    borderRadius: 13,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: on ? brand.forest : "#F4F5F0",
                  }}
                >
                  <Text style={[s.label, { color: on ? "white" : disabled ? brand.muted : brand.forest }]}>
                    {d}
                  </Text>
                </View>
              </Tap>
            );
          })}
        </View>
        <Divider />
        <Row>
          <Text style={[s.label, { flex: 1 }]}>Avisar de multas</Text>
          <Switch
            disabled={!admin}
            value={draft.fine_notice_enabled}
            onValueChange={(v) => update({ ...draft, fine_notice_enabled: v })}
          />
        </Row>
        {draft.fine_notice_enabled && (
          <>
            <Text style={s.small}>Empiezan al día siguiente de cada recordatorio si hay multa pendiente.</Text>
            <Row style={{ justifyContent: "space-between" }}>
              {button("remove", "Reducir intervalo", !admin || interval <= 1, () =>
                update({ ...draft, fine_notice_interval_days: interval - 1 }),
              )}
              <Text style={s.label}>{interval === 1 ? "Cada día" : "Cada " + interval + " días"}</Text>
              {button("add", "Aumentar intervalo", !admin || interval >= 10, () =>
                update({ ...draft, fine_notice_interval_days: interval + 1 }),
              )}
            </Row>
          </>
        )}
      </Card>
      <Card>
        <Eyebrow>Ejemplo del horario</Eyebrow>
        <Row style={{ justifyContent: "space-between" }}>
          {button("chevron-back", "Mes anterior", month === 0, () => move(month - 1))}
          <Text style={s.label}>
            {monthShort(month)} · {year}
          </Text>
          {button("chevron-forward", "Mes siguiente", month === 11, () => move(month + 1))}
        </Row>
        <Text style={s.text}>Pagos · {fixed.join(", ") || "Sin fechas este mes"}</Text>
        {draft.fine_notice_enabled && (
          <Text style={s.text}>Multas · {fines.join(", ") || "Sin fechas este mes"}</Text>
        )}
      </Card>
    </>
  );
}

export function Notices({ session, year, slug, close, end, id }: Props) {
  const [welcome, set] = useState<Welcome>();
  const [original, save] = useState<Schedule>();
  const [draft, update] = useState<Schedule>();
  const [error, fail] = useState("");
  const [notice, tell] = useState("");
  const [busy, wait] = useState(false);
  const [attempt, retry] = useState(0);
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [messages, list] = useState<Message[]>();
  const [active, select] = useState<Message>();
  const [query, search] = useState("");
  const [pdf, show] = useState<string>();
  const lock = useRef(false);
  const admin = session.role === "admin";
  const path = "manage/groups/" + slug + "/notices/";
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(original);
  useEffect(() => {
    let live = true;
    api<Welcome | Schedule>(path + id, session)
      .then((d) => {
        if (!live) return;
        if ("payment_days" in d) {
          save(d);
          update(d);
        } else set(d);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [session, attempt, end, path, id]);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    tell("");
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof Error ? e.message : "No se pudo completar la operación.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function confirm(title: string, message: string, label: string, fn: () => void) {
    ask({
      title,
      message,
      actions: [
        { label, onPress: fn },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  function write(action: string, body: object) {
    void run(async () => {
      await api(
        path + action,
        session,
        welcome
          ? { ...body, previous: welcome.enabled, documentVersion: welcome.document?.uploadedAt ?? null }
          : body,
      );
      set(undefined);
      save(undefined);
      update(undefined);
      tell("Cambios guardados");
      retry((n) => n + 1);
    });
  }
  function attach() {
    void run(async () => {
      const result = await Picker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
      if (result.canceled) return;
      const item = result.assets[0];
      const file = new File(item.uri);
      if (!file.size || file.size > 5242880) throw Error("Elige un PDF de hasta 5 MB.");
      const contentBase64 = await file.base64();
      if (!statementPdf(contentBase64)) throw Error("No se pudo leer el PDF.");
      confirm(
        welcome?.document ? "¿Reemplazar el PDF?" : "¿Adjuntar el PDF?",
        item.name + " acompañará las próximas bienvenidas.",
        "Guardar PDF",
        () => write("attach", { fileName: item.name, contentBase64 }),
      );
    });
  }
  function leave() {
    if (!dirty) return close();
    confirm("¿Descartar cambios?", "Se mantendrá el horario anterior.", "Descartar", close);
  }
  const back = active
    ? () => select(undefined)
    : messages
      ? () => {
          list(undefined);
          search("");
        }
      : undefined;
  const visible = messages?.filter((m) => match([m.name, m.suffix, ...m.people].join(" "), query));
  if (pdf) return <StatementSheet welcome pdf={pdf} close={() => show(undefined)} />;
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title={active ? "Vista previa" : messages ? "Destinatarios" : titles[id]}
      onClose={leave}
      onBack={back}
      pageKey={active ? "message" : messages ? "list" : "main"}
      footer={
        <>
          {!!error && <FormError text={error} />}
          {busy && <ActivityIndicator color={brand.forest} />}
          {!messages && dirty && draft && (
            <PrimaryButton
              label="Guardar horario"
              busy={busy}
              onPress={() => {
                const submit = () => write("schedule", { ...draft, previous: original });
                if (draft.enabled && !draft.dry_run)
                  confirm(
                    "¿Guardar envíos por WhatsApp?",
                    "Recordatorios · " +
                      draft.payment_days.join(", ") +
                      (draft.fine_notice_enabled
                        ? "\nAvisos de multa cada " +
                          (draft.fine_notice_interval_days === 1
                            ? "día."
                            : draft.fine_notice_interval_days + " días.")
                        : ""),
                    "Guardar y activar",
                    submit,
                  );
                else submit();
              }}
            />
          )}
        </>
      }
    >
      {active ? (
        <>
          <Eyebrow>
            {active.name} · •••• {active.suffix}
          </Eyebrow>
          <Card>
            <Text selectable style={s.text}>
              {formatted(active.text)}
            </Text>
          </Card>
          {welcome?.document && (
            <Text style={s.small}>
              {welcome.document.fileName} · {formatted(welcome.documentCaption)}
            </Text>
          )}
        </>
      ) : messages ? (
        <>
          <Text style={s.small}>
            {welcome
              ? "Una conversación por teléfono. Un mensaje puede incluir a varios socios."
              : "Simulación con saldos de hoy y ajustes guardados, aunque hoy no toque enviar. Se omiten avisos ya procesados."}
          </Text>
          {messages.length > 0 && (
            <TextBox value={query} onChangeText={search} placeholder="Nombre o últimos 4 dígitos" />
          )}
          {!visible?.length ? (
            <Note>
              {query
                ? "Sin coincidencias."
                : welcome
                  ? "Todavía no hay bienvenidas para mostrar."
                  : year >
                      Number(
                        new Intl.DateTimeFormat("es-EC", {
                          year: "numeric",
                          timeZone: "America/Guayaquil",
                        }).format(new Date()),
                      )
                    ? "El ciclo " +
                      year +
                      " aún no empieza. Los pagos de enero aparecerán en la simulación a partir de ese mes."
                    : "Hoy no hay avisos pendientes para mostrar."}
            </Note>
          ) : (
            <Card>
              {visible.map((m, i) => (
                <View key={i}>
                  {i > 0 && <Divider />}
                  <Tap onPress={() => select(m)} style={{ paddingVertical: 12 }}>
                    <Row>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={s.label}>
                          {m.name} · •••• {m.suffix}
                        </Text>
                        {!!recipientInfo(m) && <Text style={s.small}>{recipientInfo(m)}</Text>}
                      </View>
                      <Ionicons name="chevron-forward" color={brand.muted} size={18} />
                    </Row>
                  </Tap>
                </View>
              ))}
            </Card>
          )}
        </>
      ) : (
        <>
          {!!notice && <Note>{notice}</Note>}
          {!welcome &&
            !draft &&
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
          {welcome && (
            <>
              <Card>
                <Row>
                  <Text style={[s.label, { flex: 1 }]}>Bienvenida por WhatsApp</Text>
                  <Switch
                    disabled={!admin || busy}
                    value={welcome.enabled}
                    onValueChange={(enabled) =>
                      confirm(
                        enabled ? "¿Activar la bienvenida?" : "¿Pausar la bienvenida?",
                        enabled
                          ? "Los socios con cuotas recibirán el mensaje una sola vez."
                          : "Se detendrán las próximas bienvenidas.",
                        enabled ? "Activar" : "Pausar",
                        () => write("toggle", { enabled }),
                      )
                    }
                  />
                </Row>
                <Text style={s.small}>
                  Desde el {(welcome.sendFrom || year + "-01-01").split("-").reverse().join("/")}, una vez por
                  socio cuando tenga cuotas asignadas.
                </Text>
                <Divider />
                <Row>
                  {[
                    [welcome.sent, "Enviadas"],
                    [welcome.waiting, "En espera"],
                    [welcome.withoutCharges, "Sin cuotas"],
                  ].map(([value, label]) => (
                    <View key={label} style={{ flex: 1 }}>
                      <Text style={s.title}>{value}</Text>
                      <Text style={s.small}>{label}</Text>
                    </View>
                  ))}
                </Row>
              </Card>
              {!admin && welcome.preview && (
                <Card>
                  <Eyebrow>Ejemplo de bienvenida</Eyebrow>
                  <Text style={s.text}>{formatted(welcome.preview)}</Text>
                </Card>
              )}
            </>
          )}
          {draft && <Plan draft={draft} year={year} update={update} admin={admin} />}
          {(!!draft || (!!welcome && admin)) && (
            <GhostButton
              disabled={busy}
              label={welcome ? "Ver destinatarios y mensajes" : "Simular avisos de hoy sin enviar"}
              onPress={() =>
                void run(async () =>
                  list(await api<Message[]>(path + (welcome ? "recipients" : "preview"), session)),
                )
              }
            />
          )}
          {welcome && (
            <Card>
              <Eyebrow>Documento opcional</Eyebrow>
              {welcome.document ? (
                <>
                  <Text style={s.label}>
                    {welcome.document.fileName} · {Math.ceil(welcome.document.size / 1024)} KB
                  </Text>
                  <Text style={s.small}>{formatted(welcome.documentCaption)}</Text>
                  <GhostButton
                    disabled={busy}
                    label="Guardar o compartir PDF"
                    onPress={() =>
                      void run(async () => {
                        const result = statementPdf((await api<{ pdf: string }>(path + "document", session)).pdf);
                        if (!result) throw Error("No se pudo abrir el PDF.");
                        show(result);
                      })
                    }
                  />
                </>
              ) : (
                <Text style={s.small}>
                  Puedes adjuntar el reglamento en PDF de hasta 5 MB. Llegará después del mensaje.
                </Text>
              )}
              {admin && (
                <GhostButton
                  disabled={busy}
                  label={welcome.document ? "Reemplazar PDF" : "Adjuntar PDF"}
                  onPress={attach}
                />
              )}
              {admin && welcome.document && (
                <GhostButton
                  disabled={busy}
                  label="Quitar PDF"
                  onPress={() =>
                    confirm(
                      "¿Quitar el PDF?",
                      "Las próximas bienvenidas llevarán solo el mensaje.",
                      "Quitar",
                      () => write("remove", {}),
                    )
                  }
                />
              )}
            </Card>
          )}
        </>
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
