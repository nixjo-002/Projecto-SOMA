import { accessLost } from "../manage/usePanelRead";
import { useCallback, useEffect, useState, useRef } from "react";
import { AppState, Text } from "react-native";
import { useFocusEffect } from "expo-router";
import { api, type Session } from "../api";
import { space } from "../brand";
import { Card, Hero, Eyebrow, s } from "../member/ui";
import { Sheet, PrimaryButton, GhostButton, FormError, Segmented } from "../member/finance/kit";
import { PurchaseRow } from "./PurchaseRow";
import {
  profiles,
  views,
  teamDate,
  type Workspace,
  type Invitation,
  type Inbox,
  type AgendaEntry,
  type AgendaView,
} from "./team";

const labels = { orders: "Pedidos", production: "Preparación" };
const status = { confirmed: "Confirmado", preparing: "En preparación", ready: "Listo para entregar" };

function Agenda({ shop, session, close }: { shop: Workspace; session: Session; close: () => void }) {
  const options = views(shop.role);
  const [view, select] = useState<AgendaView>(options[0]);
  const [pages, setPages] = useState<Partial<Record<AgendaView, AgendaEntry[]>>>({});
  const entries = pages[view];
  const [error, fail] = useState("");
  const [version, refresh] = useState(0);
  const [limits, show] = useState({ orders: 20, production: 20 });
  const limit = limits[view];
  useEffect(() => {
    let active = true;
    api<AgendaEntry[]>("workspaces/" + shop.id + "/" + view, session)
      .then((rows) => {
        if (active) { setPages(old => ({ ...old, [view]: rows })); fail(""); }
      })
      .catch((e) => {
        if (active && accessLost(e)) setPages({});
        if (active) fail(e instanceof Error ? e.message : "No pudimos consultar la agenda.");
      });
    return () => {
      active = false;
    };
  }, [session, shop.id, view, version]);
  function reload(next: AgendaView) {

    fail("");
    select(next);
    refresh((v) => v + 1);
  }
  return (
    <Sheet
      visible
      title={shop.name}
      subtitle={profiles[shop.role].title + " · Solo consulta"}
      onClose={close}
      pageKey={view}
    >
      {options.length > 1 ? (
        <Segmented
          adaptive
          value={view}
          options={options.map((value) => ({ value, label: labels[value] }))}
          onChange={reload}
        />
      ) : (
        <Eyebrow>{labels[view]}</Eyebrow>
      )}
      {!!error && <FormError text={error} />}
      {!entries ? error ? null : (
        <Text style={s.text}>Consultando agenda…</Text>
      ) : (
        <>
          {!entries.length ? (
            <Text style={s.text}>
              {view === "orders" ? "No hay pedidos pendientes de entrega." : "No hay pedidos por preparar."}
            </Text>
          ) : (
            <Text style={s.small}>Hora de Ecuador continental</Text>
          )}
          {entries.slice(0, limit).map((row) => (
            <Card key={row.quote}>
              <Eyebrow>{status[row.status]}</Eyebrow>
              <Text style={s.title}>
                {row.quantity} × {row.product}
              </Text>
              {!!row.customer && <Text style={s.label}>{row.customer}</Text>}
              {!!row.starts && !!row.finishes && (
                <Text style={s.text}>
                  Preparar desde el {teamDate(row.starts)} hasta el {teamDate(row.finishes)}
                </Text>
              )}
              <Text style={s.text}>Entrega · {teamDate(row.delivery)}</Text>
            </Card>
          ))}
          {entries.length > limit && <GhostButton label="Ver más pedidos" onPress={() => show(old => ({ ...old, [view]: old[view] + 20 }))} />}
        </>
      )}
      {(!!error || !!entries) && <GhostButton label="Actualizar agenda" onPress={() => reload(view)} />}
    </Sheet>
  );
}

export function TeamInbox({ session, refreshing }: { session: Session; refreshing: boolean }) {
  const [data, setData] = useState<Inbox>();
  const [shop, open] = useState<Workspace>();
  const [invite, review] = useState<Invitation>();
  const [declining, decline] = useState(false);
  const [error, fail] = useState("");
  const [replyError, report] = useState("");
  const [busy, sending] = useState(false);
  const [message, notice] = useState("");
  const serial = useRef(0);
  const lock = useRef(false);
  const load = useCallback(async () => {
    const key = ++serial.current;
    fail("");
    try {
      const result = await api<Inbox>("workspaces/inbox", session);
      if (key === serial.current) {
        setData(result);
        open(active => active && result.workspaces.find(w => w.id === active.id && w.role === active.role));
        review(active => active && result.invitations.find(i => i.id === active.id && i.role === active.role));
      }
    } catch (e) {
      if (key === serial.current) {
        if (accessLost(e)) { setData(undefined); open(undefined); review(undefined); }
        fail(e instanceof Error ? e.message : "No pudimos actualizar tus equipos.");
      }
    }
  }, [session]);
  useFocusEffect(useCallback(() => {
    if (!refreshing) void load();
  }, [load, refreshing]));
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
        else {
          serial.current++;
          open(undefined);
          review(undefined);
          setData(undefined);
        }
      });
      return () => {
        serial.current++;
        sub.remove();
        open(undefined);
        review(undefined);
        setData(undefined);
      };
    }, [load]),
  );
  async function reply() {
    if (!invite || lock.current) return;
    sending(true);
    lock.current = true;
    report("");
    try {
      await api("workspaces/reply", session, { id: invite.id, action: declining ? "decline" : "accept" });
      review(undefined);
      setData(current => current && ({ ...current, invitations: current.invitations.filter(i => i.id !== invite.id) }));
      notice(declining ? "Invitación rechazada." : "Ya puedes consultar la agenda de " + invite.name + ".");
      await load();
    } catch (e) {
      report(e instanceof Error ? e.message : "No pudimos enviar tu respuesta.");
    } finally {
      sending(false);
      lock.current = false;
    }
  }
  const retry = error ? <PurchaseRow icon="refresh-outline" title="Actualizar equipos" hint={error} onPress={load} /> : null;
  if (!data || (!message && !data.invitations.length && !data.workspaces.length)) return retry;
  return (
    <Card style={{ gap: space.small }}>
      <Eyebrow>Mis equipos</Eyebrow>
      {retry}
      {!!message && (
        <Text style={s.label} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}
      {data.invitations.map((i) => (
        <PurchaseRow
          key={i.id}
          icon="mail-unread-outline"
          title={"Invitación de " + i.name}
          hint={profiles[i.role].title + " · Revisar invitación"}
          onPress={() => {
            decline(false);
            report("");
            notice("");
            review(i);
          }}
        />
      ))}
      {data.workspaces.map((w) => (
        <PurchaseRow
          key={w.id}
          icon={profiles[w.role].icon}
          title={w.name}
          hint={profiles[w.role].title + " · " + w.ownerName}
          onPress={() => {
            notice("");
            open(w);
          }}
        />
      ))}
      {invite && (
        <Sheet
          visible
          title={declining ? "¿Rechazar invitación?" : "Invitación al equipo"}
          subtitle={invite.name}
          busy={busy}
          onClose={() => {
            if (declining) decline(false);
            else {
              review(undefined);
              void load();
            }
          }}
        >
          <Hero>
            <Eyebrow light>Tu perfil</Eyebrow>
            <Text style={s.heroTitle}>{profiles[invite.role].title}</Text>
            <Text style={s.heroText}>{profiles[invite.role].hint}</Text>
          </Hero>
          <Text style={s.label}>Titular · {invite.ownerName}</Text>
          <Text style={s.text}>
            {declining
              ? "Si cambias de opinión, el titular tendrá que invitarte de nuevo."
              : "Solo tendrás acceso de consulta. Aceptar no genera un cobro en tu cuenta."}
          </Text>
          <Text style={s.small}>Vence el {teamDate(invite.expires)} · Ecuador continental</Text>
          {!!replyError && <FormError text={replyError} />}
          <PrimaryButton
            tone={declining ? "danger" : "forest"}
            label={declining ? "Sí, rechazar" : "Aceptar invitación"}
            onPress={reply}
            busy={busy}
          />
          <GhostButton
            disabled={busy}
            label={declining ? "Volver" : "Rechazar invitación"}
            onPress={() => {
              report("");
              decline(!declining);
            }}
          />
        </Sheet>
      )}
      {shop && (
        <Agenda
          key={JSON.stringify([session.sessionId, shop.id, shop.role])}
          shop={shop}
          session={session}
          close={() => {
            open(undefined);
            void load();
          }}
        />
      )}
    </Card>
  );
}
