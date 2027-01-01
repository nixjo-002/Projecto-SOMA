import { useListField, useListPosition } from "../components/listMemory";
import { useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { Card, s, Row, Divider, Eyebrow } from "../member/ui";
import { Chips, Sheet, TextBox, GhostButton, PrimaryButton, Note, Field } from "../member/finance/kit";
import { labels, match, toggle } from "./roster";
import { useDirectory, useDecision, Option, type Access } from "./DirectoryKit";
import {
  accountLabel,
  filterAccounts,
  selection,
  options,
  type Account,
  type Petition,
  type Connections,
} from "./directory";

type Detail = { person: Account } | { request: Petition } | { batch: Account[] };
export function NativeUsers(props: Access) {
  const directory = useDirectory<Account[]>(props, "accounts");
  const petitions = useDirectory<Petition[]>(props, "requests");
  const [detail, open] = useState<Detail>();
  const [tab, pick] = useListField<string>("users-tab", "all");
  const [query, search] = useListField<string>("users", "");
  const position = useListPosition("users");
  const [selected, choose] = useState<string[]>([]);
  const [multi, mode] = useState(false);
  const [notice, tell] = useState("");
  const people = directory.data ?? [];
  const requests = petitions.data ?? [];
  const [requestLimit, moreRequests] = useState(8);
  const names = useMemo(() => new Map(directory.data?.map(u => [u.id, u.name])), [directory.data]);
  const ids = useMemo(() => new Set(selected), [selected]);
  const batch = ids.size ? people.filter(u => ids.has(u.id)) : [];
  const rows = filterAccounts(people, query, tab);
  function reset() {
    mode(false);
    choose([]);
  }
  function refresh() {
    reset();
    directory.refresh();
    petitions.refresh();
  }
  const pending = people.filter((p) => !p.active).length;
  return (
    <>
      <FlatList {...position}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
        refreshing={directory.pulling || petitions.pulling}
        onRefresh={refresh}
        data={rows}
        keyExtractor={(u) => u.id}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 12 }}>
            {!!notice && <Note>{notice}</Note>}
            {petitions.loading}
            <TextBox value={query} onChangeText={search} placeholder="Nombre, cédula, teléfono o grupo" />
            {!!requests.length && !multi && !query.trim() && (
              <Card>
                <Eyebrow>Solicitudes · {requests.length}</Eyebrow>
                {requests.slice(0, requestLimit).map((r) => (
                  <Option
                    key={r.id}
                    title={names.get(r.userId) || r.name || "Solicitud"}
                    sub={r.title}
                    icon={r.closure ? "person-remove-outline" : "create-outline"}
                    onPress={() => !petitions.blocked && open({ request: r })}
                  />
                ))}
                {requests.length > requestLimit && (
                  <GhostButton label={"Ver más solicitudes · " + requestLimit + " de " + requests.length}
                    onPress={() => moreRequests(n => n + 8)} />
                )}
              </Card>
            )}
            <Row>
              <Text style={[s.title, { flex: 1 }]}>Cuentas · {people.length}</Text>
              <GhostButton
                label={multi ? "Cancelar" : "Seleccionar"}
                onPress={() => (multi ? reset() : mode(true))}
              />
            </Row>
            <Chips
              items={[
                { key: "all", label: "Todas" },
                { key: "active", label: "Activas" },
                { key: "inactive", label: "Sin acceso · " + pending },
              ]}
              selected={tab}
              onPick={pick}
            />
            {tab === "inactive" && (
              <Text style={s.small}>
                Incluye cuentas nuevas y suspendidas. Comprueba la identidad antes de activar el acceso.
              </Text>
            )}
            {directory.loading}
          </View>
        }
        ListEmptyComponent={directory.data ? <Note>No hay cuentas con ese filtro.</Note> : null}
        renderItem={({ item: u }) => (
          <View style={{ backgroundColor: "white", paddingHorizontal: 13, borderRadius: 16, marginBottom: 7 }}>
            <Option
              title={u.name}
              icon={u.active ? "person-outline" : "lock-closed-outline"}
              sub={[
                u.active ? "Activa" : "Sin acceso",
                "•••• " + u.profile.cedula.slice(-4),
                !u.profile.telefono ? "Sin teléfono" : !u.verified ? "WhatsApp sin verificar" : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              checked={multi ? ids.has(u.id) : undefined}
              onPress={() => !directory.blocked && (multi ? choose(toggle(selected, u.id)) : open({ person: u }))}
            />
          </View>
        )}
      />
      {multi && (
        <View style={{ padding: 12 }}>
          <PrimaryButton
            label={"Revisar selección · " + batch.length}
            disabled={!batch.length || directory.blocked}
            onPress={() => open({ batch })}
          />
        </View>
      )}
      {detail && (
        <AccountEditor
          {...props}
          detail={detail}
          people={people}
          close={() => open(undefined)}
          done={(msg) => {
            open(undefined);
            tell(msg);
            reset();
            directory.afterSave();
            petitions.afterSave();
          }}
        />
      )}
    </>
  );
}

function AccountEditor(
  props: Access & { detail: Detail; people: Account[]; close: () => void; done: (msg: string) => void },
) {
  const { detail, people, close } = props;
  const p = "person" in detail ? detail.person : undefined;
  const r = "request" in detail ? detail.request : undefined;
  const batch = "batch" in detail ? detail.batch : p ? [p] : [];
  const [page, go] = useState("main");
  const [profile, change] = useState(p?.profile);
  const [query, search] = useState("");
  const [note, write] = useState("");
  const [relative, setRelative] = useState<Account>();
  const [kind, setKind] = useState("");
  const [role, setRole] = useState("");
  const [inverse, setInverse] = useState("");
  const [limit, more] = useState(12);
  const [confirm, type] = useState("");
  const { busy, decide, feedback, ask } = useDecision(props, props.done);
  const family = useDirectory<Connections>(props, page === "family" ? "families" : "");
  const related = family.data?.relationships.filter((x) => x.userA === p?.id || x.userB === p?.id) ?? [];
  const available = people.filter(
    (x) =>
      x.id !== p?.id &&
      !related.some((y) => y.userA === x.id || y.userB === x.id) &&
      match(x.name + " " + x.profile.cedula, query),
  );
  const category = family.data?.kinds.find((x) => x.kind === kind);
  const heading =
    p?.name ?? (r ? people.find((x) => x.id === r.userId)?.name || r.name || "Solicitud" : "Revisar selección");
  function back() {
    if (kind) {
      setKind("");
      setRole("");
      setInverse("");
      return;
    }
    if (relative) {
      setRelative(undefined);
      setKind("");
      setRole("");
      setInverse("");
    } else go("main");
  }
  function leave(fn: () => void) {
    if (page === "edit" && JSON.stringify(profile) !== JSON.stringify(p?.profile))
      ask({
        title: "¿Descartar los cambios?",
        actions: [
          {
            label: "Descartar",
            tone: "danger",
            onPress: () => {
              change(p?.profile);
              fn();
            },
          },
          { label: "Seguir editando", tone: "cancel" },
        ],
      });
    else fn();
  }
  function access(active: boolean) {
    const target = batch.filter((u) => u.active !== active);
    if (!target.length) return null;
    const label = (active ? "Activar" : "Suspender") + " acceso" + (batch.length > 1 ? " · " + target.length : "");
    return (
      <Option
        title={label}
        icon={active ? "lock-open-outline" : "lock-closed-outline"}
        onPress={() =>
          decide(
            label,
            target.map(accountLabel).join("\n") +
              "\n\n" +
              (active
                ? "Podrán entrar a SOMA. Se puede enviar un aviso por WhatsApp."
                : "Se cerrarán las sesiones y se desvincularán los dispositivos. Los pagos y las membresías se conservan."),
            active ? "Activar" : "Suspender",
            active ? "bulk-approve" : "bulk-suspend",
            { selected: selection(target) },
            !active,
          )
        }
      />
    );
  }
  const resolve = (approve: boolean) =>
    r &&
    decide(
      approve ? (r.closure ? "¿Atender la baja?" : "¿Aplicar el cambio?") : "¿Rechazar la solicitud?",
      heading + "\n" + (approve ? r.after : note || "Se conservarán los datos actuales."),
      approve ? "Confirmar" : "Rechazar",
      "resolve",
      { id: r.id, closure: r.closure, version: r.version, approve, note: approve ? "" : note },
      !approve || r.closure,
    );
  const single = p ? { id: p.id, version: p.version } : undefined;
  return (
    <Sheet
      visible
      fullHeight
      busy={busy}
      title={
        page === "family"
          ? "Vínculos familiares"
          : page === "edit"
            ? "Editar perfil"
            : page === "delete"
              ? "Eliminar cuentas"
              : heading
      }
      subtitle={page !== "main" ? heading : undefined}
      pageKey={page + (relative?.id ?? "") + kind}
      onClose={() => leave(close)}
      onBack={page !== "main" ? () => leave(back) : undefined}
      footer={feedback}
    >
      {r && (
        <>
          <Card>
            <Eyebrow>{r.title}</Eyebrow>
            {!!r.before && (
              <>
                <Text style={s.small}>Actual · {r.before}</Text>
                <Divider />
              </>
            )}
            <Text style={s.label}>{r.after}</Text>
            {!!r.note && <Text style={s.small}>{r.note}</Text>}
          </Card>
          {r.blockers.map((x) => (
            <Note key={x}>{x}</Note>
          ))}
          {!r.blockers.length && (
            <PrimaryButton
              label={r.closure ? "Atender solicitud" : "Aprobar cambio"}
              busy={busy}
              onPress={() => resolve(true)}
            />
          )}
          <Field label="Motivo si rechazas (opcional)">
            <TextBox value={note} onChangeText={write} placeholder="El socio verá este mensaje" />
          </Field>
          <GhostButton label="Rechazar solicitud" onPress={() => resolve(false)} />
        </>
      )}
      {!r && page === "main" && (
        <>
          {p ? (
            <>
              <Card>
                <Eyebrow>{p.active ? "Acceso activo" : "Sin acceso"}</Eyebrow>
                <Text selectable style={s.label}>
                  {p.profile.telefono || "Sin teléfono"}
                </Text>
                <Text style={s.small}>
                  {p.profile.email || "Sin correo"} · {p.profile.cedula}
                </Text>
                <Text style={s.small}>{p.groups.join(" · ") || "Sin grupo"}</Text>
                <Divider />
                <Option title="Editar perfil" icon="create-outline" onPress={() => go("edit")} />
                <Option title="Vínculos familiares" icon="people-outline" onPress={() => go("family")} />
              </Card>
              <Eyebrow>Acceso a SOMA</Eyebrow>
            </>
          ) : (
            <Card>
              {batch.map((u) => (
                <Text key={u.id} style={s.label}>
                  {accountLabel(u)} · {u.active ? "Activa" : "Sin acceso"}
                </Text>
              ))}
            </Card>
          )}
          <Card>
            {access(true)}
            {access(false)}
            {p && !p.verified && !!p.profile.telefono && (
              <Option
                title="Verificar WhatsApp"
                icon="logo-whatsapp"
                onPress={() =>
                  decide(
                    "¿Confirmas que verificaste el número?",
                    accountLabel(p) +
                      " · " +
                      p.profile.telefono +
                      "\nConfirma solo si comprobaste que pertenece a esta persona.",
                    "Marcar como verificado",
                    "verify-whatsapp",
                    single!,
                  )
                }
              />
            )}
            {p && (
              <Option
                title="Restablecer contraseña"
                icon="key-outline"
                onPress={() =>
                  decide(
                    "¿Restablecer la contraseña?",
                    accountLabel(p) +
                      " volverá a entrar con su cédula como clave provisional. Comprueba su identidad antes de continuar.",
                    "Restablecer",
                    "reset-password",
                    single!,
                    true,
                  )
                }
              />
            )}
          </Card>
          <Option
            title={p ? "Eliminar cuenta" : "Eliminar selección"}
            danger
            icon="trash-outline"
            onPress={() => go("delete")}
          />
        </>
      )}
      {page === "delete" && (
        <>
          <Note>
            Se borrarán las cuentas, sus membresías y cargos sin pagar. SOMA bloquea la eliminación si existe
            historial financiero. Esta acción es irreversible.
          </Note>
          {batch.map((u) => (
            <Text key={u.id} style={s.label}>
              {accountLabel(u)}
            </Text>
          ))}
          <Field label="Escribe ELIMINAR para continuar">
            <TextBox value={confirm} onChangeText={type} autoCapitalize="characters" />
          </Field>
          <PrimaryButton
            label="Eliminar definitivamente"
            tone="danger"
            busy={busy}
            disabled={confirm !== "ELIMINAR"}
            onPress={() =>
              decide(
                "¿Eliminar estas cuentas?",
                batch.map(accountLabel).join("\n"),
                "Eliminar",
                "bulk-delete",
                { selected: selection(batch) },
                true,
              )
            }
          />
        </>
      )}
      {page === "edit" && p && profile && (
        <>
          {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
            <Field key={key} label={labels[key]}>
              <TextBox
                value={profile[key] ?? ""}
                onChangeText={(v) => change({ ...profile, [key]: v })}
                autoCapitalize={key === "email" ? "none" : "words"}
                keyboardType={
                  key === "telefono"
                    ? "phone-pad"
                    : key === "cedula"
                      ? "number-pad"
                      : key === "email"
                        ? "email-address"
                        : "default"
                }
              />
            </Field>
          ))}
          <Field label="Sexo">
            <Chips
              selected={profile.sexo}
              items={[
                { key: "F", label: "Mujer" },
                { key: "M", label: "Hombre" },
              ]}
              onPick={(v) => change({ ...profile, sexo: v as "M" | "F" })}
            />
          </Field>
          <PrimaryButton
            label="Guardar perfil"
            busy={busy}
            disabled={JSON.stringify(profile) === JSON.stringify(p.profile)}
            onPress={() =>
              decide(
                "¿Actualizar el perfil?",
                p.name +
                  "\n" +
                  Object.entries(profile)
                    .filter(([k, v]) => p.profile[k as keyof typeof profile] !== v)
                    .map(([k, v]) => (labels[k as keyof typeof labels] || "Sexo") + " · " + (v || "Sin dato"))
                    .join("\n"),
                "Guardar",
                "update",
                { ...single, profile },
              )
            }
          />
        </>
      )}
      {page === "family" && p && (
        <>
          {family.loading}
          {family.data && !relative && (
            <>
              <Note>
                El parentesco ayuda a sugerir responsables. No cambia quién recibe los avisos ni asigna avales.
              </Note>
              {related.map((x) => {
                const other = x.userA === p.id ? x.userB : x.userA;
                const name = people.find((u) => u.id === other)?.name || "Familiar";
                return (
                  <Card key={x.id}>
                    <Option
                      title={name}
                      sub={x.userA === p.id ? x.bRole : x.aRole}
                      icon="unlink-outline"
                      onPress={() =>
                        decide(
                          "¿Quitar el vínculo?",
                          accountLabel(p) + " y " + name,
                          "Desvincular",
                          "unlink",
                          { personId: p.id, relativeId: other, id: x.id, aRole: x.aRole, bRole: x.bRole },
                          true,
                        )
                      }
                    />
                  </Card>
                );
              })}
              <Eyebrow>Añadir familiar</Eyebrow>
              <TextBox value={query} onChangeText={search} placeholder="Nombre o cédula" />
              <Card>
                {available.slice(0, limit).map((u) => (
                  <Option
                    key={u.id}
                    title={u.name}
                    sub={"•••• " + u.profile.cedula.slice(-4)}
                    onPress={() => setRelative(u)}
                  />
                ))}
                {!available.length && <Text style={s.small}>Sin coincidencias.</Text>}
                {available.length > limit && <GhostButton label="Ver más" onPress={() => more((n) => n + 15)} />}
              </Card>
            </>
          )}
          {family.data && relative && (
            <>
              {!category ? (
                <>
                  <Eyebrow>Tipo de parentesco</Eyebrow>
                  <Text style={s.small}>
                    {accountLabel(p)}
                    {"\n"}
                    {accountLabel(relative)}
                  </Text>
                  <Card>
                    {family.data.kinds.map((k) => (
                      <Option
                        title={k.label || k.a.join(", ")}
                        key={k.kind}
                        onPress={() => {
                          setKind(k.kind);
                          setRole("");
                          setInverse("");
                        }}
                      />
                    ))}
                  </Card>
                </>
              ) : (
                <>
                  <Card>
                    <Option
                      title={category.label || "Parentesco"}
                      sub="Cambiar tipo de parentesco"
                      icon="people-outline"
                      onPress={() => {
                        setKind("");
                        setRole("");
                        setInverse("");
                      }}
                    />
                  </Card>
                  <Field label={accountLabel(p)}>
                    <Chips
                      items={options([category]).map((key) => ({ key, label: key }))}
                      selected={role}
                      onPick={(v) => {
                        setRole(v);
                        const items = options([category], v);
                        setInverse(items.length === 1 ? items[0] : "");
                      }}
                    />
                  </Field>
                  <Field label={accountLabel(relative)}>
                    {role ? (
                      <Chips
                        items={options([category], role).map((key) => ({ key, label: key }))}
                        selected={inverse}
                        onPick={setInverse}
                      />
                    ) : (
                      <Text style={s.small}>Elige primero el parentesco de arriba.</Text>
                    )}
                  </Field>
                  <PrimaryButton
                    label="Vincular familiares"
                    busy={busy}
                    disabled={!role || !inverse}
                    onPress={() =>
                      decide(
                        "¿Guardar parentesco?",
                        accountLabel(p) + " · " + role + "\n" + accountLabel(relative) + " · " + inverse,
                        "Vincular",
                        "link",
                        { personId: p.id, relativeId: relative.id, role, inverseRole: inverse },
                      )
                    }
                  />
                </>
              )}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
