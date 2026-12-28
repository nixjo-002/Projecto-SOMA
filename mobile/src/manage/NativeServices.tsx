import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, RefreshControl, ScrollView, Text, View } from "react-native";
import { PaymentInstructions } from "./PaymentInstructions";
import PlanEditor from "./PlanEditor";
import { Row } from "./ServiceRow";
import { api, type Session } from "../api";
import { brand } from "../brand";
import { Browse } from "../business/Browse";
import { money } from "../business/model";
import Collections from "./Collections";
import { FieldInput } from "../components/FieldInput";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Hero, s, Eyebrow } from "../member/ui";
import { monthLong } from "../member/format";
import { sessionEndMessage } from "../member/useMemberGroup";
import { Field, FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import {
  conversions,
  benefit,
  type Offer,
  paymentOptions,
  serviceChange,
  serviceState,
  type Entry,
  type Plan,
  type Review,
  type Services,
} from "./services";

const path = "manage/services";
type Props = {
  session: Session;
  onSessionEnd: () => void;
  onGroup: (slug: string) => void;
};
type Selection = { id: string; review?: Review };
type Tab = "collections" | "summary" | "users" | "review";
const date = (day: string) => day.split("-").reverse().join("/");
const term = (n: number) => (n === 1 ? "1 mes" : n + " meses");
const message = (e: unknown) => (e instanceof Error ? e.message : "No se pudo conectar con SOMA.");

export default function NativeServices({ session, onSessionEnd, onGroup }: Props) {
  const [data, setData] = useState<Services>();
  const [loading, setLoading] = useState(true);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [tab, change] = useState<Tab>("summary");
  const [instructions, editInstructions] = useState(false);
  const [editing, configure] = useState<Plan>();
  const [selected, select] = useState<Selection>();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    api<Services>(path, session)
      .then((result) => {
        if (!live) return;
        setData(result);
        fail("");
      })
      .catch((e) => {
        if (!live) return;
        if (sessionEndMessage(e)) onSessionEnd();
        else fail(message(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [session, onSessionEnd, revision]);
  function load() {
    setLoading(true);
    refresh((previous) => previous + 1);
  }
  const users = useMemo(() => new Map(data?.users.map((u) => [u.id, u])), [data]);
  const groups = useMemo(() => new Map(data?.groups.map((g) => [g.id, g])), [data]);
  if (!data)
    return loading ? (
      <ActivityIndicator style={{ flex: 1 }} color={brand.forest} />
    ) : (
      <Card>
        {!!notice && <Text style={s.label}>{notice}</Text>}
        <FormError text={error} />
        <GhostButton label="Reintentar" onPress={load} />
      </Card>
    );
  const r = data.summary;
  const title = (code: string) => data.plans.find((p) => p.code === code)?.title ?? code;
  const name = (id: string) => users.get(id)?.name || "Cuenta no disponible";
  const open = (id: string, review?: Review) => {
    if (!loading) {
      notify("");
      select({ id, review });
    }
  };
  return (
    <>
      <View style={{ padding: 12 }}>
        <Segmented<Tab>
          adaptive
          value={tab}
          options={[
            { value: "summary", label: "Resumen" },
            { value: "collections", label: "Cobros" },
            { value: "users", label: "Titulares" },
            { value: "review", label: "Revisar · " + data.pending.length },
          ]}
          onChange={change}
        />
      </View>
      <ScrollView
        key={tab}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 32,
          gap: 14,
        }}
      >
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={s.label}>
            {notice}
          </Text>
        )}
        {!!error && <FormError text={"No se pudo actualizar. " + error} />}
        {tab === "collections" ? (
          <Collections data={data} open={open} onGroup={onGroup} />
        ) : tab === "summary" ? (
          <>
            <Hero>
              <Eyebrow light>
                Ingresos · {monthLong(Number(data.today.slice(5, 7)) - 1)} {data.today.slice(0, 4)}
              </Eyebrow>
              <Text style={s.heroTitle}>{money(r.total)}</Text>
              <Text style={s.heroText}>
                Suscripciones {money(r.individual)} · Grupos {money(r.groups)}
              </Text>
            </Hero>
            <Card>
              {data.settings && (
                <Row
                  title="Cómo pagar a SOMA"
                  detail={
                    data.settings.instructions
                      ? "Instrucciones publicadas · Editar"
                      : "Configura el pago para habilitar nuevas contrataciones"
                  }
                  open={loading ? undefined : () => editInstructions(true)}
                />
              )}
              <View style={s.divider} />
              <Eyebrow>Ingresos por plan</Eyebrow>
              <Text style={s.small}>Toca un plan para cambiar sus condiciones.</Text>
              {data.plans.map((p) => (
                <Row
                  key={p.code}
                  open={loading ? undefined : () => configure(p)}
                  title={p.title}
                  detail={
                    money(p.cents) +
                    " por " +
                    term(p.months) +
                    (p.promo && p.promo_end && p.promo_end >= data.today
                      ? "\nOferta · " + money(p.cents - p.promo) + " hasta " + date(p.promo_end)
                      : "")
                  }
                  value={money(r.amounts[p.code] ?? 0)}
                />
              ))}
              <View style={s.divider} />
              <Text style={s.text}>
                {r.active} activas · {r.grace} en gracia{"\n"}
                {r.paused} pausadas · {r.expired} vencidas
              </Text>
              {!!data.pending.length && (
                <GhostButton
                  label={"Revisar comprobantes (" + data.pending.length + ")"}
                  onPress={() => change("review")}
                />
              )}
            </Card>
            <Card>
              <Eyebrow>De prueba a pago</Eyebrow>
              <Text style={s.small}>
                Porcentaje de titulares que pagaron el mismo plan tras probarlo. Se cuentan todas las pruebas,
                incluidas las que siguen activas.
              </Text>
              {data.plans.map((p) => {
                const result = conversions(data.events, p.code);
                return (
                  <Row
                    key={p.code}
                    title={p.title}
                    detail={
                      result.trials
                        ? result.converted + " de " + result.trials + " pasaron a pago"
                        : "Sin pruebas registradas"
                    }
                    value={result.percent === null ? "—" : result.percent + " %"}
                  />
                );
              })}
            </Card>
            <Card>
              <Text style={s.title}>Renovaciones</Text>
              <Row title="Proyección a 30 días" value={money(r.forecast)} />
              <Text style={s.small}>
                Si cada suscripción de pago activa que vence en ese plazo se renueva una vez. Se usa la tarifa
                actual o el importe en revisión.
              </Text>
              <View style={s.divider} />
              <Text style={s.small}>En gracia, próximas a vencer en 7 días y vencidas.</Text>
              {!r.due.length && <Text style={s.text}>Sin vencimientos por atender.</Text>}
              <Browse
                items={r.due}
                hint="Buscar titular o plan"
                label={(x) => name(x.target) + " " + title(x.plan)}
              >
                {(x) => {
                  const pending = data.pending.find(
                    (item) => item.target === x.target && item.plan === x.plan,
                  );
                  return (
                    <Row
                      key={x.target + x.plan}
                      title={name(x.target)}
                      detail={
                        title(x.plan) +
                        " · " +
                        x.status +
                        " · " +
                        date(x.status === "En gracia" ? x.accessUntil : x.ends) +
                        (pending ? " · Comprobante en revisión" : "")
                      }
                      open={users.has(x.target) ? () => open(x.target, pending) : undefined}
                    />
                  );
                }}
              </Browse>
            </Card>
            <Card>
              <Text style={s.title}>Transferencias de grupos</Text>
              <Text style={s.small}>Solo transferencias del mes. Los anticipos ya están incluidos.</Text>
              {!data.payouts.length && <Text style={s.text}>Sin transferencias este mes.</Text>}
              <Browse
                items={data.payouts}
                hint="Grupo o destinatario"
                label={(x) => groups.get(x.groupId)?.name + " " + x.name}
              >
                {(x) => (
                  <Row
                    key={x.id}
                    title={groups.get(x.groupId)?.name ?? "Grupo"}
                    value={money(x.cents)}
                    detail={
                      date(x.day) +
                      " · " +
                      x.name +
                      (x.reconciliation === "matched" ? "" : " · Revisar en Cobros")
                    }
                  />
                )}
              </Browse>
            </Card>
          </>
        ) : tab === "users" ? (
          <Card>
            <Text style={s.title}>Titulares · {data.users.length}</Text>
            <Browse
              alwaysSearch
              items={data.users}
              hint="Nombre, cédula o teléfono"
              label={(u) => [u.name, u.cedula, u.phone].join(" ")}
            >
              {(u) => (
                <Row
                  key={u.id}
                  title={u.name}
                  detail={[u.cedula, u.phone].filter(Boolean).join(" · ")}
                  open={() => open(u.id)}
                />
              )}
            </Browse>
          </Card>
        ) : (
          <Card>
            <Text style={s.title}>Comprobantes de servicios</Text>
            {!data.pending.length && (
              <Text style={s.text}>Estás al día. No hay comprobantes pendientes.</Text>
            )}
            <Browse
              items={data.pending}
              hint="Titular o referencia"
              label={(x) => name(x.target) + " " + x.reference}
            >
              {(x) => (
                <Row
                  key={x.id}
                  title={name(x.target)}
                  detail={
                    (x.enrollment ? "Alta" : "Renovación") + " · " + title(x.plan) + " · " + x.reference
                  }
                  value={money(x.cents)}
                  open={() => open(x.target, x)}
                />
              )}
            </Browse>
          </Card>
        )}
      </ScrollView>
      {instructions && (
        <PaymentInstructions
          session={session}
          settings={data.settings}
          onSessionEnd={onSessionEnd}
          close={() => editInstructions(false)}
          done={() => {
            editInstructions(false);
            notify("Instrucciones de pago actualizadas.");
            setData(undefined);
            load();
          }}
        />
      )}
      {editing && (
        <PlanEditor
          session={session}
          onSessionEnd={onSessionEnd}
          today={data.today}
          plan={editing}
          changes={data.changes ?? []}
          close={() => configure(undefined)}
          done={() => {
            notify("Condiciones actualizadas · " + editing.title);
            configure(undefined);
            setData(undefined);
            load();
          }}
        />
      )}
      {selected && (
        <Details
          key={selected.review?.id ?? selected.id}
          session={session}
          onSessionEnd={onSessionEnd}
          onGroup={onGroup}
          selected={selected}
          data={data}
          close={() => select(undefined)}
          review={(x) => open(x.target, x)}
          done={(msg) => {
            select(undefined);
            notify(msg);
            setData(undefined);
            void load();
          }}
        />
      )}
    </>
  );
}

function Details({
  session,
  onSessionEnd,
  onGroup,
  selected,
  data,
  close,
  review,
  done,
}: Props & {
  selected: Selection;
  data: Services;
  close: () => void;
  review: (x: Review) => void;
  done: (msg: string) => void;
}) {
  const { id, review: proof } = selected;
  const user = data.users.find((u) => u.id === id);
  const [plan, setPlan] = useState<Plan>();
  const [mode, setMode] = useState<Offer>("standard");
  const [amount, setAmount] = useState("");
  const [why, setWhy] = useState("");
  const [trial, setTrial] = useState("0");
  const offer =
    trial !== "0"
      ? {
          discount: plan?.cents ?? 0,
          reason: "Prueba de " + trial + " días",
          trial: Number(trial),
        }
      : benefit(mode, plan?.cents ?? 0, amount, why);
  const [input, edit] = useState("");
  const [photo, setPhoto] = useState("");
  const [ready, setReady] = useState(false);
  const [error, fail] = useState("");
  const [dialog, show] = useState<SomaDialogSpec | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    if (!proof) return;
    let alive = true;
    api<{ photo: string }>(path + "/proof/" + proof.id, session)
      .then((res) => {
        if (alive) setPhoto(res.photo);
      })
      .catch((e) => {
        if (!alive) return;
        if (sessionEndMessage(e)) onSessionEnd();
        else fail(message(e));
      });
    return () => {
      alive = false;
    };
  }, [proof, session, onSessionEnd]);
  const history = data.events.filter((e) => e.target === id && e.service !== "group");
  const title = (code: string) => data.plans.find((p) => p.code === code)?.title ?? code;
  const name = user?.name || "Cuenta no disponible";
  async function send(body: unknown) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    fail("");
    try {
      await api(path + (proof ? "/review" : ""), session, body);
      done("Cambio registrado para " + name + ".");
    } catch (e) {
      if (sessionEndMessage(e)) onSessionEnd();
      else fail(message(e) + " Cierra y actualiza antes de reintentar.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function confirm(label: string, description: string, body: unknown, danger = false) {
    show({
      title: label,
      message: name + "\n" + description + (user?.active === false ? "\nLa cuenta seguirá inactiva." : ""),
      tone: danger ? "danger" : "forest",
      actions: [
        { label: "Volver", tone: "cancel" },
        {
          label,
          tone: danger ? "danger" : "primary",
          onPress: () => void send(body),
        },
      ],
    });
  }
  function record(p: Plan, action: Entry["action"]) {
    const last = history.find((e) => e.service === p.service);
    const start = last && last.ends > data.today ? last.ends : data.today;
    const body = serviceChange(id, data.today, p, last, action, input);
    if (action === "pause" || action === "resume") {
      confirm(
        action === "pause" ? "Pausar acceso" : "Reanudar acceso",
        p.title + "\nEl vencimiento se mantiene. No se registra un cobro.",
        body,
        action === "pause",
      );
      return;
    }
    if (!offer) return;
    const free = action === "courtesy";
    confirm(
      trial !== "0" ? "Activar prueba" : free ? "Conceder cortesía" : "Registrar pago",
      p.title +
        " · " +
        (trial !== "0" ? trial + " días sin gracia ni cobro automático" : term(p.months)) +
        " desde " +
        date(start) +
        (free
          ? "\nSin cobro"
          : "\nImporte recibido " + money(p.cents - offer.discount) + " · Ref. " + input.trim()) +
        (offer.discount && trial === "0"
          ? "\nBeneficio por este período · " + money(offer.discount) + "\n" + offer.reason
          : "") +
        "\nSe habilitará el servicio.",
      { ...body, ...offer, reference: free ? "" : body.reference },
    );
  }
  return (
    <Sheet
      visible
      title={name}
      subtitle={[user?.cedula, user?.phone].filter(Boolean).join(" · ")}
      busy={busy}
      onClose={close}
      pageKey={plan?.code}
    >
      {user?.active === false && (
        <Text style={s.label}>Cuenta inactiva. Registrar un pago no habilita el inicio de sesión.</Text>
      )}
      {proof ? (
        <>
          <Text style={s.title}>
            {proof.enrollment ? "Alta" : "Renovación"} · {title(proof.plan)} · {money(proof.cents)}
          </Text>
          <Text style={s.text}>
            {term(proof.months)} · Ref. {proof.reference}
          </Text>
          {photo ? (
            <Image
              accessibilityLabel="Comprobante de pago"
              source={{ uri: "data:image/jpeg;base64," + photo }}
              resizeMode="contain"
              style={{ height: 320, width: "100%" }}
              onLoad={() => setReady(true)}
              onError={() => fail("No se puede mostrar la imagen.")}
            />
          ) : (
            !error && <ActivityIndicator />
          )}
          <PrimaryButton
            label="Aprobar pago"
            busy={busy}
            disabled={!ready || !!input.trim() || !user}
            onPress={() =>
              confirm(
                "Aprobar pago",
                title(proof.plan) +
                  " · " +
                  money(proof.cents) +
                  " por " +
                  term(proof.months) +
                  "\nRef. " +
                  proof.reference +
                  "\nSe registrará el pago y se habilitará el servicio.",
                { id: proof.id, decision: "approve", reason: "" },
              )
            }
          />
          <Field label="Motivo si necesita corrección">
            <FieldInput
              maxLength={300}
              value={input}
              onChangeText={edit}
              placeholder="Explica qué debe corregir"
            />
          </Field>
          <GhostButton
            label="Pedir corrección"
            disabled={busy || !input.trim()}
            onPress={() =>
              confirm(
                "Pedir corrección",
                proof.reference + "\n" + input.trim(),
                { id: proof.id, decision: "reject", reason: input.trim() },
                true,
              )
            }
          />
        </>
      ) : plan ? (
        <>
          <Text style={s.title}>{plan.title}</Text>
          <Text style={s.text}>
            {trial === "0"
              ? money(plan.cents) + " por " + term(plan.months) + " · " + plan.grace + " días de gracia"
              : "Prueba gratuita · " + trial + " días"}
          </Text>
          <Segmented<Offer>
            adaptive
            value={mode}
            onChange={(m) => {
              setTrial("0");
              setMode(m);
              edit("");
              setAmount("");
              setWhy("");
            }}
            options={[
              { label: "Normal", value: "standard" },
              { label: "Descuento", value: "discount" },
              { label: "Cortesía", value: "courtesy" },
            ]}
          />
          {mode === "discount" && (
            <Field label="Descuento en USD" hint="Debe ser menor que el precio del período">
              <FieldInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            </Field>
          )}
          {mode === "courtesy" && !history.some((e) => e.service === plan.service) && (
            <>
              <Eyebrow>Duración de la cortesía</Eyebrow>
              <Segmented<string>
                adaptive
                value={trial}
                onChange={setTrial}
                options={[
                  { label: "Período completo", value: "0" },
                  ...["7", "14", "30"].map((value) => ({
                    value,
                    label: value + " días",
                  })),
                ]}
              />
              {trial !== "0" && (
                <Text style={s.small}>
                  Prueba única por servicio. Al vencer se cierra el acceso, incluso si ya lo tenía por el
                  sistema anterior. Sin gracia ni cobro automático.
                </Text>
              )}
            </>
          )}
          {mode !== "standard" && trial === "0" && (
            <Field
              label="Motivo obligatorio"
              hint="Solo se aplica a este período. La próxima renovación usará la tarifa del plan."
            >
              <FieldInput value={why} onChangeText={setWhy} maxLength={200} />
            </Field>
          )}
          {offer && (
            <Text style={s.label}>
              {mode === "courtesy"
                ? "Acceso sin cobro"
                : "Total recibido · " + money(plan.cents - offer.discount)}
            </Text>
          )}
          {mode !== "courtesy" && (
            <Field label="Referencia única del pago recibido">
              <FieldInput
                maxLength={100}
                value={input}
                onChangeText={edit}
                placeholder="Número de comprobante"
              />
            </Field>
          )}
          <PrimaryButton
            label={
              trial !== "0" ? "Revisar prueba" : mode === "courtesy" ? "Revisar cortesía" : "Revisar pago"
            }
            disabled={!offer || (mode !== "courtesy" && !input.trim())}
            busy={busy}
            onPress={() => record(plan, mode === "courtesy" ? "courtesy" : "payment")}
          />
          <GhostButton
            label="Volver a la ficha"
            disabled={busy}
            onPress={() => {
              setTrial("0");
              setMode("standard");
              setAmount("");
              setWhy("");
              setPlan(undefined);
              edit("");
              fail("");
            }}
          />
        </>
      ) : (
        <>
          {Array.from(new Set(data.plans.map((p) => p.service))).map((service) => {
            const plans = data.plans.filter((p) => p.service === service);
            const last = history.find((e) => e.service === service);
            const current = plans.find((p) => p.code === last?.plan);
            const pending = data.pending.find((x) => x.target === id && plans.some((p) => p.code === x.plan));
            return (
              <View key={service} style={{ gap: 8 }}>
                <Eyebrow>{service === "personal" ? "Finanzas personales" : "Mi negocio"}</Eyebrow>
                <Text style={s.label}>
                  {current ? current.title + " · " : ""}
                  {serviceState(data.today, last)}
                </Text>
                {last ? (
                  <Text style={s.small}>
                    Vencimiento {date(last.ends)}
                    {last.accessUntil !== last.ends ? " · Fin de gracia " + date(last.accessUntil) : ""}
                  </Text>
                ) : service === "personal" && user?.personal ? (
                  <Text style={s.small}>Perfil personal habilitado previamente.</Text>
                ) : null}
                {pending ? (
                  <PrimaryButton label="Ver comprobante pendiente" onPress={() => review(pending)} />
                ) : (
                  <>
                    {current && last && last.accessUntil > data.today && (
                      <GhostButton
                        label={last.action === "pause" ? "Reanudar acceso" : "Pausar acceso"}
                        onPress={() => record(current, last.action === "pause" ? "resume" : "pause")}
                      />
                    )}
                    {paymentOptions(plans, data.today, last).map((p) => (
                      <Row
                        key={p.code}
                        title={"Activar o renovar · " + p.title}
                        detail={
                          money(p.cents) +
                          " por " +
                          term(p.months) +
                          (p.promo && p.promo_end && p.promo_end >= data.today
                            ? "\nOferta · " + money(p.cents - p.promo) + " hasta " + date(p.promo_end)
                            : "")
                        }
                        open={() => setPlan(p)}
                      />
                    ))}
                  </>
                )}
                <View style={s.divider} />
              </View>
            );
          })}
          <Eyebrow>Grupos</Eyebrow>
          {!user?.memberships.length && <Text style={s.small}>Sin grupos asociados.</Text>}
          {user?.memberships.map((m) => {
            const g = data.groups.find((x) => x.id === m.id);
            if (!g) return null;
            const slug = g.slug;
            return (
              <Row
                key={m.id}
                title={g.name + " · " + g.cycle_year}
                detail={
                  (m.admin ? "Administrador" : "Socio") +
                  (m.status === "suspended" ? " suspendido" : m.status === "settled" ? " liquidado" : "") +
                  " · " +
                  (!g.enabled
                    ? "Administración desactivada"
                    : g.amount && Number.isFinite(Number(g.amount))
                      ? "Tarifa " + money(Math.round(Number(g.amount) * 100))
                      : "Tarifa sin configurar")
                }
                open={slug ? () => onGroup(slug) : undefined}
              />
            );
          })}
          <Eyebrow>Historial de servicios</Eyebrow>
          {!history.length && <Text style={s.small}>Sin movimientos registrados.</Text>}
          <Browse
            items={history}
            hint="Plan o referencia"
            label={(x) => title(x.plan) + " " + (x.reference ?? "")}
          >
            {(x) => (
              <Row
                key={x.id}
                title={title(x.plan)}
                detail={
                  date(x.recordedOn) +
                  " · " +
                  (x.action === "payment"
                    ? x.reference
                    : x.action === "courtesy"
                      ? "Cortesía"
                      : x.action === "pause"
                        ? "Pausa"
                        : "Reanudación") +
                  (x.trial
                    ? " · " + x.reason
                    : x.discount
                      ? " · Beneficio " + money(x.discount) + " · " + x.reason
                      : "") +
                  (x.actor ? "\nResponsable · " + x.actor : "")
                }
                value={x.action === "payment" ? money(x.cents) : undefined}
              />
            )}
          </Browse>
        </>
      )}
      {!!error && <FormError text={error} />}
      <SomaDialog spec={dialog} onClose={() => show(null)} />
    </Sheet>
  );
}
