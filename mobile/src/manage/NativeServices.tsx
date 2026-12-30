import { Host, Switch } from "@expo/ui";
import { nextServiceCheck } from "../member/subscriptionSchedule";
import { WebOption } from "../components/WebOption";
import { ServicePlans } from "./ServicePlans";
import { ServiceClients, ServiceIcon } from "./ServiceClients";
import React, { useEffect, useRef, useState } from "react";
import { AppState, ActivityIndicator, Image, RefreshControl, ScrollView, Text, View } from "react-native";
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
import { Card, s, Eyebrow } from "../member/ui";

import { sessionEndMessage } from "../member/useMemberGroup";
import { Field, FormError, GhostButton, PrimaryButton, Segmented, Sheet } from "../member/finance/kit";
import {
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

function MonthlySwitch({
  enabled,
  change,
  disabled,
}: {
  enabled: boolean;
  change: (next: boolean) => void;
  disabled: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.label}>Renovación mensual</Text>
        <Text style={s.small}>
          {enabled ? "Cada mes se amplía sin cobro y se avisa al cliente." : "La cortesía termina al vencer."}
        </Text>
      </View>
      <Host matchContents style={{ width: 56, height: 48 }} colorScheme="light">
        <Switch value={enabled} onValueChange={change} disabled={disabled} />
      </Host>
    </View>
  );
}
type Props = {
  initialReview?: string;
  session: Session;
  onSessionEnd: () => void;
  onGroup: (slug: string) => void;
};
type Selection = { id: string; review?: Review };
type Tab = "collections" | "plans" | "users";
const date = (day: string) => day.split("-").reverse().join("/");
const term = (n: number) => (n === 1 ? "1 mes" : n + " meses");
const message = (e: unknown) => (e instanceof Error ? e.message : "No se pudo conectar con SOMA.");

export default function NativeServices({ initialReview, session, onSessionEnd, onGroup }: Props) {
  const wanted = useRef(initialReview);
  const [data, setData] = useState<Services>();
  const [loading, setLoading] = useState(true);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [tab, change] = useState<Tab>("users");
  const [month, chooseMonth] = useState("");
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
        if (wanted.current) {
          const review = result.pending.find((p) => p.id === wanted.current);
          wanted.current = undefined;
          if (review) select({ id: review.target, review });
          else notify("Este comprobante ya se revisó.");
        }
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
  // Keep an open form stable. The API revalidates its date and version on submission.
  useEffect(() => {
    if (selected || editing || instructions) return;
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      if (AppState.currentState !== "active") return;
      timer = setTimeout(
        () => {
          refresh((previous) => previous + 1);
          schedule();
        },
        nextServiceCheck(Date.now(), false),
      );
    }
    schedule();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh((previous) => previous + 1);
      schedule();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [selected, editing, instructions]);
  function load() {
    setLoading(true);
    refresh((previous) => previous + 1);
  }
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
            { value: "users", label: "Clientes" },
            { value: "collections", label: "Cobros" },
            { value: "plans", label: "Planes" },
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
          <Collections month={month} choose={chooseMonth} data={data} open={open} onGroup={onGroup} />
        ) : tab === "plans" ? (
          <ServicePlans
            data={data}
            loading={loading}
            configure={configure}
            instructions={() => editInstructions(true)}
          />
        ) : (
          <ServiceClients data={data} open={open} />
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
          plans={data.plans}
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
  const [monthly, setMonthly] = useState(false);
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
        p.title +
          (last?.autoRenew
            ? "\nSe detendrá la renovación mensual. La fecha de vencimiento se mantiene."
            : "\nEl vencimiento se mantiene. No se registra un cobro."),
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
          ? monthly
            ? "\nSin cobro. Al vencer se renovará cada mes hasta que lo desactives."
            : "\nSin cobro"
          : "\nImporte recibido " + money(p.cents - offer.discount) + " · Ref. " + input.trim()) +
        (offer.discount && trial === "0"
          ? "\nBeneficio por este período · " + money(offer.discount) + "\n" + offer.reason
          : "") +
        "\nSe habilitará el servicio.",
      {
        ...body,
        ...offer,
        ...(free && monthly && trial === "0" ? { autoRenew: true } : {}),
        reference: free ? "" : body.reference,
      },
    );
  }
  return (
    <Sheet
      visible
      title={name}
      subtitle={[user?.cedula, user?.phone].filter(Boolean).join(" · ")}
      busy={busy}
      onClose={close}
      onBack={
        plan
          ? () => {
              setTrial("0");
              setMonthly(false);
              setMode("standard");
              setAmount("");
              setWhy("");
              setPlan(undefined);
              edit("");
              fail("");
            }
          : undefined
      }
      pageKey={plan?.code}
    >
      {user?.active === false && (
        <Text style={s.label}>Cuenta inactiva. Registrar un pago no habilita el inicio de sesión.</Text>
      )}
      {proof ? (
        <>
          <Text style={s.title}>
            {proof.upgradeEnd ? "Web proporcional" : proof.enrollment ? "Alta" : "Renovación"} ·{" "}
            {title(proof.plan)} · {money(proof.cents)}
          </Text>
          <Text style={s.text}>
            {proof.upgradeEnd ? "Vence el " + date(proof.upgradeEnd) : term(proof.months)} · Ref.{" "}
            {proof.reference}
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
                  (proof.upgradeEnd
                    ? " · Web hasta el " + date(proof.upgradeEnd)
                    : " por " + term(proof.months)) +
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
              setMonthly(false);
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
                onChange={(v) => {
                  setMonthly(false);
                  setTrial(v);
                }}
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
          {mode === "courtesy" && trial === "0" && (
            <MonthlySwitch enabled={monthly} change={setMonthly} disabled={busy} />
          )}
          {mode !== "standard" && trial === "0" && (
            <Field
              label="Motivo obligatorio"
              hint={
                monthly
                  ? "Se guardará en el historial del cliente."
                  : "Solo se aplica a este período. La próxima renovación usará la tarifa del plan."
              }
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
        </>
      ) : (
        <>
          {Array.from(new Set(data.plans.map((p) => p.service))).map((service) => {
            const plans = data.plans.filter((p) => p.service === service);
            const last = history.find((e) => e.service === service);
            const current = plans.find((p) => p.code === last?.plan);
            const pending = data.pending.find((x) => x.target === id && plans.some((p) => p.code === x.plan));
            return (
              <View
                key={service}
                style={{ gap: 10, padding: 15, borderRadius: 18, backgroundColor: brand.surface }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <ServiceIcon service={service} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.label}>
                      {service === "personal" ? "Finanzas personales" : "Mi negocio"}
                    </Text>
                    {last && (
                      <Text
                        style={[
                          s.small,
                          {
                            fontWeight: "700",
                            color: last.accessUntil <= data.today ? brand.danger : brand.forest,
                          },
                        ]}
                      >
                        {current?.code === "web"
                          ? "Gestión + Web · "
                          : current?.code === "business"
                            ? "Gestión · "
                            : ""}
                        {serviceState(data.today, last)}
                      </Text>
                    )}
                  </View>
                </View>
                {last ? (
                  <Text style={s.small}>
                    {last.autoRenew ? "Próxima renovación" : "Vencimiento"} {date(last.ends)}
                    {!last.autoRenew && last.accessUntil !== last.ends
                      ? " · Fin de gracia " + date(last.accessUntil)
                      : ""}
                  </Text>
                ) : service === "personal" && user?.personal ? (
                  <Text style={s.small}>Perfil personal habilitado previamente.</Text>
                ) : null}
                {current &&
                  last?.action === "courtesy" &&
                  !last.trial &&
                  last.ends > data.today &&
                  !pending && (
                    <MonthlySwitch
                      enabled={!!last.autoRenew}
                      disabled={busy}
                      change={(next) =>
                        confirm(
                          next ? "Activar renovación" : "Desactivar renovación",
                          current.title +
                            (next
                              ? " se renovará cada mes sin cobro desde el "
                              : " dejará de renovarse. Se conserva el período hasta el ") +
                            date(last.ends) +
                            ".",
                          {
                            ...serviceChange(id, data.today, current, last, "courtesy"),
                            configureOnly: true,
                            autoRenew: next,
                          },
                        )
                      }
                    />
                  )}
                {last?.webUntil && last.webUntil > data.today && (
                  <Text style={s.label}>Web se ocultará el {date(last.webUntil)}. Gestión continúa.</Text>
                )}
                {pending ? (
                  <PrimaryButton label="Ver comprobante pendiente" onPress={() => review(pending)} />
                ) : (
                  <>
                    {last?.webQuote && (
                      <WebOption
                        key={last.id}
                        admin={id}
                        previous={last.id}
                        quote={last.webQuote}
                        busy={busy}
                        confirm={confirm}
                      />
                    )}
                    {paymentOptions(plans, data.today, last).map((p) => (
                      <View key={p.code} style={{ gap: 6 }}>
                        <PrimaryButton
                          label={
                            (last?.plan === p.code
                              ? "Renovar"
                              : plans.length === 1
                                ? "Activar"
                                : p.code === "business"
                                  ? "Activar Gestión"
                                  : p.code === "web"
                                    ? "Gestión + Web"
                                    : "Activar " + p.title) +
                            " · " +
                            money(p.cents)
                          }
                          disabled={busy}
                          onPress={() => setPlan(p)}
                        />
                        <Text style={[s.small, { textAlign: "center" }]}>
                          {"Por " +
                            term(p.months) +
                            (p.promo && p.promo_end && p.promo_end >= data.today
                              ? " · Oferta " + money(p.cents - p.promo) + " hasta " + date(p.promo_end)
                              : "")}
                        </Text>
                      </View>
                    ))}
                    {current && last && last.accessUntil > data.today && (
                      <GhostButton
                        label={last.action === "pause" ? "Reanudar acceso" : "Pausar acceso"}
                        disabled={busy}
                        onPress={() => record(current, last.action === "pause" ? "resume" : "pause")}
                      />
                    )}
                  </>
                )}
              </View>
            );
          })}
          {!!user?.memberships.length && <Eyebrow>Grupos</Eyebrow>}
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
          {!!history.length && <Eyebrow>Historial de servicios</Eyebrow>}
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
                  (x.webChange === "cancel"
                    ? "Baja de Web programada"
                    : x.webChange === "restore"
                      ? "Baja de Web anulada"
                      : x.action === "payment"
                        ? (x.webChange === "upgrade" ? "Web proporcional · " : "") + x.reference
                        : x.action === "courtesy"
                          ? x.automatic
                            ? "Renovación de cortesía"
                            : "Cortesía"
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
