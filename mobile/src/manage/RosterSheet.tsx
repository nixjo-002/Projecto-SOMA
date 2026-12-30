import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import SomaDialog, { type SomaDialogSpec } from "../components/SomaDialog";
import { Card, Eyebrow, Row, s } from "../member/ui";
import { Field, FormError, GhostButton, Note, PrimaryButton, Sheet, TextBox } from "../member/finance/kit";
import { money, periodName } from "../member/format";
import {
  heads,
  labels,
  match,
  modes,
  selectedTotal,
  statusName,
  toggle,
  type Directory,
  type Person,
  type Candidate,
  type Template,
  type Profile,
} from "./roster";

const titles = {
  main: "Ficha",
  add: "Añadir miembros",
  family: "Responsable familiar",
  soma: "Responsable de SOMA",
  alerts: "Avisos",
  edit: "Datos personales",
  status: "Estado del socio",
  charges: "Asignar cuotas",
  extra: "Cuenta adicional",
  guarantee: "Aval del socio",
};
type Page = keyof typeof titles;
type Props = {
  initial?: "family" | "alerts" | "guarantee" | "soma";
  person?: Person;
  queue?: string[];
  data: Directory;
  session: Session;
  end: () => void;
  path: string;
  close: () => void;
  detail: () => void;
  advanced: () => void;
  done: (msg: string, fees?: string[]) => void;
};
type Icon = React.ComponentProps<typeof Ionicons>["name"];
function Link({
  icon,
  label,
  press,
  danger = false,
  checked,
}: {
  icon: Icon;
  label: string;
  press: () => void;
  danger?: boolean;
  checked?: boolean;
}) {
  const color = danger ? brand.danger : brand.forest;
  return (
    <Tap
      accessibilityRole={checked === undefined ? "button" : "checkbox"}
      accessibilityState={{ checked }}
      onPress={press}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, minHeight: 50 }}
    >
      <Ionicons name={icon} size={20} color={color} />
      <Text style={[s.label, { flex: 1, color }]}>{label}</Text>
      <Ionicons
        name={checked === undefined ? "chevron-forward" : checked ? "checkmark-circle" : "ellipse-outline"}
        size={20}
        color={checked ? brand.forest : brand.muted}
      />
    </Tap>
  );
}
export function RosterSheet({
  initial,
  person: p,
  queue,
  data,
  session,
  end,
  path,
  close,
  done,
  detail,
  advanced,
}: Props) {
  const admin = session.role === "admin";
  const [page, go] = useState<Page>(initial ?? (queue ? "charges" : p ? "main" : "add"));
  const [dialog, ask] = useState<SomaDialogSpec | null>(null);
  const [query, search] = useState("");
  const [limit, more] = useState(10);
  const [ids, choose] = useState<string[]>([]);
  const [guarantee, guarantees] = useState<{ current: string | null; candidates: Candidate[] }>();
  const [guaranteeMessage, changedGuarantee] = useState("");
  const [candidates, set] = useState<Candidate[]>();
  const [template, load] = useState<Template>();
  const [keys, select] = useState<string[]>([]);
  const [reason, write] = useState("");
  const [name, rename] = useState(p?.extra && !/^Cuenta \d+$/.test(p.short || "") ? p.short || "" : "");
  const [form, edit] = useState(p?.profile);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [attempt, retry] = useState(0);
  const lock = useRef(false);
  const soma = data.people.find((m) => m.soma);
  const dependents = p ? data.people.filter((m) => m.head === p.id) : [];
  const regular = p && !p.extra && !p.soma;
  const suspended = p?.status === "suspended";
  const open = (next: Page) => {
    fail("");
    search("");
    more(10);
    load(undefined);
    select([]);
    go(next);
  };
  const back =
    page === "guarantee" && queue
      ? () => {
          fail("");
          go("charges");
        }
      : page === "main" || page === "add" || queue
        ? undefined
        : () => open(p ? "main" : "add");
  const next = queue?.slice(1);
  function showGuarantee() {
    fail("");
    search("");
    more(10);
    guarantees(undefined);
    go("guarantee");
  }
  const id = p?.id;
  useEffect(() => {
    if (page === "guarantee") {
      let live = true;
      api<{ current: string | null; candidates: Candidate[] }>(path + "guarantors", session, { id })
        .then((r) => {
          if (live) guarantees(r);
        })
        .catch((e) => {
          if (!live) return;
          if (e instanceof ApiError && e.status === 401) end();
          else fail(e.message || "No se pudieron consultar los avales.");
        });
      return () => {
        live = false;
      };
    }
    const need = page === "add" || page === "soma";
    if (!need && (page !== "charges" || template)) return;
    let live = true;
    const request = need
      ? api<Candidate[]>(path + "candidates", session)
      : api<Template>(path + "template", session, { id });
    request
      .then((r) => {
        if (!live) return;
        if (Array.isArray(r)) set(r);
        else {
          load(r);
          select(r.rows.map((item) => item.key));
        }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message || "No se pudo cargar la consulta.");
      });
    return () => {
      live = false;
    };
  }, [session, path, end, id, page, attempt, template]);
  async function save(action: string, body: object, msg: string) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const r = await api<{ userId?: string; created?: number; welcomeSent?: boolean }>(path + action, session, {
        id,
        ...body,
      });
      if (action === "guarantor" && queue) {
        changedGuarantee(msg);
        go("charges");
        return;
      }
      done(
        action === "assign"
          ? "Cuotas asignadas · " + r.created + (r.welcomeSent ? " · Bienvenida enviada" : "")
          : msg,
        action === "assign"
          ? next
          : action === "add"
            ? ids
            : action === "extra" && r.userId
              ? [r.userId]
              : undefined,
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) end();
      else fail(e instanceof Error ? e.message : "No se pudo guardar. Actualiza antes de reintentar.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function confirm(title: string, message: string, route: string, body: object, msg: string, danger = false) {
    ask({
      title,
      message,
      tone: danger ? "danger" : "forest",
      actions: [
        { label: title, tone: danger ? "danger" : "primary", onPress: () => void save(route, body, msg) },
        { label: "Cancelar", tone: "cancel" },
      ],
    });
  }
  const members = new Set(data.people.map((m) => m.id));
  const source: Candidate[] | undefined = page === "family" && p ? heads(data.people, p.id) : candidates;
  const options = source?.filter(
    (u) => (page !== "add" || !members.has(u.id)) && match(u.name + " " + (u.suffix || ""), query),
  );
  const guarantors = guarantee?.candidates.filter((c) => match(c.name, query));
  const total = selectedTotal(template?.rows ?? [], keys);
  const remaining = template?.rows.length ?? 0;
  const approveFees = () =>
    confirm(
      "Asignar cuotas",
      p?.name + " · " + keys.length + " cargos por " + money(total) + ". Podrá recibir la bienvenida del grupo.",
      "assign",
      { keys, version: template?.version },
      "Cuotas asignadas",
    );
  return (
    <Sheet
      visible
      fullHeight
      pageKey={page}
      busy={busy}
      onClose={close}
      onBack={initial ? close : back}
      title={page === "main" && p ? p.name : titles[page]}
      subtitle={
        p
          ? page === "main"
            ? [statusName(p), p.manager ? "Administrador del grupo" : null, p.extra ? "Cuenta adicional" : null]
                .filter(Boolean)
                .join(" · ")
            : p.name
          : undefined
      }
      footer={
        <>
          {!!error && <FormError text={error} />}
          {page === "add" && !!ids.length && (
            <PrimaryButton
              busy={busy}
              label={"Añadir al grupo · " + ids.length}
              onPress={() =>
                confirm(
                  "Añadir al grupo",
                  candidates
                    ?.filter((u) => ids.includes(u.id))
                    .map((u) => u.name)
                    .join(", ") + ". Después podrás revisar sus cuotas.",
                  "add",
                  { ids },
                  "Miembros añadidos",
                )
              }
            />
          )}
          {page === "charges" && !!remaining && (
            <PrimaryButton
              busy={busy}
              label={"Asignar " + keys.length + " · " + money(total)}
              disabled={!keys.length}
              onPress={approveFees}
            />
          )}
          {queue && page === "charges" && (
            <GhostButton
              label={next?.length ? "Siguiente socio" : "Terminar"}
              disabled={busy}
              onPress={() => done("Miembros actualizados", next)}
            />
          )}
        </>
      }
    >
      {page === "main" && p && (
        <>
          <PrimaryButton label="Ver cuenta e historial" onPress={detail} />
          {(p.headName || dependents.length > 0 || p.reason) && (
            <Card>
              {p.reason && <Text style={s.small}>{p.reason}</Text>}
              {p.headName && (
                <>
                  <Eyebrow>{p.extra ? "Titular" : "Responsable"}</Eyebrow>
                  <Text style={s.label}>{p.headName}</Text>
                </>
              )}
              {!!dependents.length && (
                <>
                  <Eyebrow>A su cargo</Eyebrow>
                  {dependents.map((d) => (
                    <Text key={d.id} style={s.label}>
                      {d.short || d.name}
                    </Text>
                  ))}
                </>
              )}
            </Card>
          )}
          <Card>
            <Link icon="pulse-outline" label="Estado y suspensión" press={() => open("status")} />
            {admin && p.status === "active" && (
              <Link icon="calendar-outline" label="Revisar cuotas por asignar" press={() => open("charges")} />
            )}
            {admin && regular && (
              <>
                <Link icon="create-outline" label="Editar datos" press={() => open("edit")} />
                <Link icon="shield-checkmark-outline" label="Aval del socio" press={showGuarantee} />
                <Link icon="people-outline" label="Responsable familiar" press={() => open("family")} />
                {p.head && (
                  <Link
                    icon="notifications-outline"
                    label="Quién recibe los avisos"
                    press={() => open("alerts")}
                  />
                )}
              </>
            )}
            {admin && p.soma && (
              <Link icon="people-outline" label="Cambiar responsable" press={() => open("soma")} />
            )}
            {admin && (p.extra || (regular && p.status === "active")) && (
              <Link
                icon="wallet-outline"
                label={p.extra ? "Renombrar cuenta" : "Abrir cuenta adicional"}
                press={() => open("extra")}
              />
            )}
          </Card>
          {admin && !p.soma && (
            <Card>
              <Eyebrow>Administración</Eyebrow>
              {regular && (
                <Link
                  icon="shield-outline"
                  label={p.manager ? "Quitar permisos de administrador" : "Hacer administrador del grupo"}
                  press={() =>
                    confirm(
                      p.manager ? "Quitar permisos" : "Dar permisos",
                      p.name +
                        (p.manager
                          ? " perderá el acceso administrativo a este grupo."
                          : " podrá gestionar el grupo, registrar cobros y recibir alertas de pagos."),
                      "manager",
                      { enabled: !p.manager },
                      "Permisos actualizados",
                      p.manager,
                    )
                  }
                />
              )}
              {!dependents.length && p.status !== "settled" && (
                <Link
                  icon="person-remove-outline"
                  label="Quitar del grupo"
                  danger
                  press={() =>
                    confirm(
                      "Quitar del grupo",
                      p.name +
                        ". También se quitarán sus cargos sin pagar. Si tiene pagos o préstamos se conservará su cuenta en el grupo.",
                      "remove",
                      {},
                      "Cuenta retirada del grupo",
                      true,
                    )
                  }
                />
              )}
            </Card>
          )}
        </>
      )}
      {page === "status" && p && (
        <>
          <Card>
            <Eyebrow>Estado actual</Eyebrow>
            <Text style={s.title}>{statusName(p)}</Text>
            {p.reason && <Text style={s.small}>{p.reason}</Text>}
          </Card>
          <Link icon="reader-outline" label="Revisar atrasos y liquidación" press={advanced} />
          {p.status === "active" && (
            <>
              <Note>
                Antes de suspender, revisa los pendientes. La suspensión puede enviar al socio un resumen de
                cierre.
              </Note>
              <Field label="Motivo">
                <TextBox multiline value={reason} maxLength={500} onChangeText={write} />
              </Field>
            </>
          )}
          {(p.status === "active" || suspended) && (
            <PrimaryButton
              busy={busy}
              tone={suspended ? "forest" : "danger"}
              disabled={!suspended && !reason.trim()}
              label={suspended ? "Reactivar socio" : "Suspender socio"}
              onPress={() =>
                confirm(
                  suspended ? "Reactivar socio" : "Suspender socio",
                  p.name + (suspended ? " volverá al estado activo." : " · " + reason),
                  "status",
                  { suspended: !suspended, reason },
                  "Estado actualizado",
                  !suspended,
                )
              }
            />
          )}
        </>
      )}
      {page === "edit" && form && p && (
        <>
          <Note>Estos datos identifican a la persona en todos sus grupos.</Note>
          {(Object.keys(labels) as (keyof Profile)[]).map((k) => (
            <Field key={k} label={labels[k]}>
              <TextBox
                value={form[k]}
                keyboardType={
                  k === "email" ? "email-address" : k === "cedula" || k === "telefono" ? "phone-pad" : "default"
                }
                autoCapitalize={k === "email" ? "none" : "words"}
                onChangeText={(val) => edit({ ...form, [k]: val })}
              />
            </Field>
          ))}
          <PrimaryButton
            busy={busy}
            label="Guardar cambios"
            onPress={() =>
              confirm(
                "Guardar cambios",
                "Se actualizará el perfil de " + p.name + " en SOMA.",
                "edit",
                { ...form, previous: p.profile },
                "Perfil guardado",
              )
            }
          />
        </>
      )}
      {page === "extra" && p && (
        <>
          <Note>
            {p.extra
              ? "Deja el nombre vacío para recuperar el número de cuenta."
              : "La cuenta tendrá sus propios movimientos y el titular recibirá sus avisos."}
          </Note>
          <Field label="Nombre de la cuenta (opcional)">
            <TextBox value={name} maxLength={40} onChangeText={rename} />
          </Field>
          <PrimaryButton
            busy={busy}
            label={p.extra ? "Guardar nombre" : "Crear cuenta"}
            onPress={() =>
              confirm(
                p.extra ? "Guardar nombre" : "Crear cuenta",
                p.name + " · " + (name.trim() || "Nombre automático"),
                p.extra ? "rename" : "extra",
                { name },
                "Cuenta guardada",
              )
            }
          />
        </>
      )}
      {page === "alerts" && p && (
        <Card>
          <Text style={s.small}>Responsable · {p.headName}</Text>
          {Object.entries(modes).map(([mode, label]) => (
            <Link
              icon="notifications-outline"
              label={label}
              checked={mode === p.mode}
              key={mode}
              press={() => {
                if (mode !== p.mode)
                  confirm("Cambiar avisos", p.name + " · " + label, "alerts", { mode }, "Avisos actualizados");
              }}
            />
          ))}
        </Card>
      )}
      {(page === "add" || page === "family" || page === "soma") && (
        <>
          {page === "add" && !soma && <GhostButton label="Sumar a SOMA como socio" onPress={() => open("soma")} />}
          {page === "soma" && (
            <Note>Elige a la persona que gestionará la cuenta de SOMA y recibirá sus avisos.</Note>
          )}
          {page === "family" && p?.head && (
            <GhostButton
              label={"Desvincular de " + p.headName}
              onPress={() =>
                confirm(
                  "Desvincular",
                  p.name + " dejará de estar a cargo de " + p.headName + ".",
                  "family",
                  { head: null, previous: p.head },
                  "Vínculo eliminado",
                  true,
                )
              }
            />
          )}
          <TextBox
            placeholder={page === "family" ? "Buscar socio" : "Nombre o últimos 4 dígitos de cédula"}
            value={query}
            onChangeText={search}
          />
          {!options && !error && <ActivityIndicator />}
          {options?.length === 0 && <Text style={s.small}>No hay coincidencias disponibles.</Text>}
          {options?.slice(0, limit).map((u) => (
            <Link
              key={u.id}
              icon="person-outline"
              label={u.name + (u.suffix ? " · " + u.suffix : "")}
              checked={page === "add" ? ids.includes(u.id) : u.id === p?.head}
              press={() => {
                if (page === "add") choose(toggle(ids, u.id));
                else if (page === "soma" && u.id !== soma?.head)
                  confirm(
                    "Asignar responsable",
                    u.name + " se hará cargo de SOMA.",
                    "soma",
                    { id: u.id, previous: soma?.head ?? null },
                    "Responsable guardado",
                  );
                else if (page === "family" && p && p.head !== u.id)
                  confirm(
                    "Asignar responsable",
                    u.name + " quedará a cargo de " + p.name + ".",
                    "family",
                    { head: u.id, previous: p.head },
                    "Responsable guardado",
                  );
              }}
            />
          ))}
          {options && options.length > limit && <GhostButton label="Ver más" onPress={() => more(limit + 15)} />}
        </>
      )}
      {page === "guarantee" && p && (
        <>
          <Note>
            El aval puede responder con sus ahorros por las deudas vencidas del socio. Asignarlo envía un aviso y
            no hace ningún cobro.
          </Note>
          {!guarantee && !error && <ActivityIndicator />}
          {guarantee && (
            <>
              {guarantee.current && (
                <Card>
                  <Eyebrow>Aval actual</Eyebrow>
                  <Text style={s.label}>
                    {data.people.find((m) => m.id === guarantee.current)?.name || "Socio del grupo"}
                  </Text>
                  <GhostButton
                    label="Quitar aval"
                    disabled={busy}
                    onPress={() =>
                      confirm(
                        "Quitar aval",
                        p.name + " quedará sin aval.",
                        "guarantor",
                        { previous: guarantee.current, guarantee: null },
                        "Aval retirado",
                        true,
                      )
                    }
                  />
                </Card>
              )}
              <TextBox placeholder="Buscar entre los socios habilitados" value={query} onChangeText={search} />
              {guarantors?.length === 0 && (
                <Text style={s.small}>
                  {query ? "Sin coincidencias." : "No hay socios habilitados como aval."}
                </Text>
              )}
              {guarantors?.slice(0, limit).map((c) => (
                <Link
                  key={c.id}
                  icon="person-outline"
                  label={c.name}
                  checked={c.id === guarantee.current}
                  press={() => {
                    if (c.id !== guarantee.current)
                      confirm(
                        "Asignar aval",
                        c.name + " será aval de " + p.name + ". Recibirá un aviso.",
                        "guarantor",
                        { previous: guarantee.current, guarantee: c.id },
                        "Aval asignado",
                      );
                  }}
                />
              ))}
              {guarantors && guarantors.length > limit && (
                <GhostButton label="Ver más" onPress={() => more(limit + 10)} />
              )}
            </>
          )}
        </>
      )}
      {page === "charges" && (
        <>
          {queue && regular && (
            <GhostButton label={guaranteeMessage || "Asignar aval (opcional)"} onPress={showGuarantee} />
          )}
          {!template && !error && <ActivityIndicator />}
          {template &&
            (!remaining ? (
              <Note>No hay cargos del grupo por copiar a esta cuenta.</Note>
            ) : (
              <>
                <Note>Elige qué meses le corresponden. Solo se muestran cargos que faltan.</Note>
                <GhostButton
                  label={keys.length ? "Quitar selección" : "Marcar todos"}
                  onPress={() => select(keys.length ? [] : template.rows.map((r) => r.key))}
                />
                {Array.from(new Set(template.rows.map((r) => r.label))).map((label) => (
                  <Card key={label}>
                    <Eyebrow>{label}</Eyebrow>
                    {template.rows
                      .filter((r) => r.label === label)
                      .map((r) => (
                        <Tap
                          key={r.key}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: keys.includes(r.key) }}
                          onPress={() => select(toggle(keys, r.key))}
                        >
                          <Row style={{ minHeight: 46, gap: 10 }}>
                            <Ionicons
                              name={keys.includes(r.key) ? "checkbox" : "square-outline"}
                              color={brand.forest}
                              size={22}
                            />
                            <Text style={[s.label, { flex: 1 }]}>{periodName(r.period)}</Text>
                            <Text style={s.label}>{money(r.amount)}</Text>
                          </Row>
                        </Tap>
                      ))}
                  </Card>
                ))}
              </>
            ))}
        </>
      )}
      {!!error && ["add", "soma", "charges", "guarantee"].includes(page) && (
        <GhostButton
          label="Actualizar consulta"
          onPress={() => {
            fail("");
            load(undefined);
            select([]);
            retry((x) => x + 1);
          }}
        />
      )}
      <SomaDialog spec={dialog} onClose={() => ask(null)} />
    </Sheet>
  );
}
