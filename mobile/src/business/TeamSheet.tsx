import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand, space, radius, control } from "../brand";
import Tap from "../components/Tap";
import { Field, Sheet, PrimaryButton, GhostButton, FormError } from "../member/finance/kit";
import { Hero, Eyebrow, s } from "../member/ui";
import { BusinessInput } from "./BusinessInput";
import { PurchaseRow } from "./PurchaseRow";
import { profiles, teamChange, teamDate, type StaffRole, type Staff, type Pending } from "./team";
import type { Item } from "./model";

type Review = {
  title: string;
  person: string;
  detail: string;
  action: string;
  path: string;
  body: object;
  danger?: boolean;
};
export function TeamSheet({ shop, session, close }: { shop: Item; session: Session; close: () => void }) {
  const base = "workspaces/" + shop.id + "/";
  const [team, setTeam] = useState<{ members: Staff[]; pending: Pending[] }>();
  const [error, fail] = useState("");
  const [success, notice] = useState("");
  const [editor, edit] = useState<"new" | Staff>();
  const [role, pick] = useState<StaffRole>("seller");
  const [email, write] = useState("");
  const [review, confirm] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const serial = useRef(0);
  const load = useCallback(
    (active: () => boolean = () => true) => {
      const id = ++serial.current;
      return Promise.all([api<Staff[]>(base + "team", session), api<Pending[]>(base + "invitations", session)])
        .then(([members, pending]) => {
          if (active() && id === serial.current) {
            fail("");
            setTeam({ members, pending });
          }
        })
        .catch((e: unknown) => {
          if (active() && id === serial.current) {
            setTeam(undefined);
            fail(e instanceof Error ? e.message : "No pudimos cargar tu equipo.");
          }
        });
    },
    [base, session],
  );
  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => {
      active = false;
    };
  }, [load]);
  function back() {
    fail("");
    notice("");
    if (review) confirm(undefined);
    else if (editor) edit(undefined);
    else close();
  }
  async function apply() {
    if (!review || lock.current) return;
    lock.current = true;
    setBusy(true);
    fail("");
    try {
      await api(base + review.path, session, review.body);
      confirm(undefined);
      edit(undefined);
      write("");
      notice(
        review.path === "invitations"
          ? "Invitación enviada. Aparecerá en Inicio de su cuenta SOMA."
          : "Equipo actualizado.",
      );
      await load();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        confirm(undefined);
        if (review.path !== "invitations") edit(undefined);
        await load();
      }
      fail(e instanceof Error ? e.message : "No pudimos actualizar el equipo.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function prepare(revoke = false) {
    if (!editor) return;
    if (editor === "new") {
      confirm({
        title: "¿Enviar invitación?",
        person: email.trim(),
        detail: "La persona tendrá siete días para aceptar desde Inicio.",
        action: "Enviar invitación",
        path: "invitations",
        body: { email: email.trim(), role },
      });
    } else {
      const body = teamChange(editor, revoke ? "revoke" : role);
      if (body)
        confirm({
          title: revoke ? "¿Retirar el acceso?" : "¿Cambiar el perfil?",
          person: editor.name,
          detail: revoke
            ? "Perderá el acceso a este negocio. Sus otras cuentas y los pedidos se conservarán."
            : "El cambio se aplicará en su próxima consulta.",
          action: revoke ? "Retirar acceso" : "Guardar perfil",
          path: "team",
          body,
          danger: revoke,
        });
    }
  }
  const title =
    review?.title ?? (editor === "new" ? "Invitar a mi equipo" : editor ? "Editar acceso" : "Mi equipo");
  return (
    <Sheet visible title={title} subtitle={shop.name} onClose={close} onBack={review || editor ? back : undefined} busy={busy} pageKey={title}>
      {review ? (
        <>
          <Hero>
            <Text style={s.heroTitle}>{review.person}</Text>
            {!review.danger && (
              <>
                <Eyebrow light>{profiles[role].title}</Eyebrow>
                <Text style={s.heroText}>{profiles[role].hint}</Text>
              </>
            )}
          </Hero>
          <Text style={s.text}>{review.detail}</Text>
          <PrimaryButton
            label={review.action}
            tone={review.danger ? "danger" : "forest"}
            busy={busy}
            onPress={apply}
          />
          <GhostButton label="Volver" disabled={busy} onPress={back} />
        </>
      ) : editor ? (
        <>
          {editor === "new" ? (
            <Field
              label="Correo de su cuenta SOMA"
              hint="Usa el correo de una cuenta activa. Recibirá la invitación dentro de la aplicación."
            >
              <BusinessInput
                accessibilityLabel="Correo de su cuenta SOMA"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="nombre@ejemplo.com"
                value={email}
                maxLength={254}
                onChangeText={write}
              />
            </Field>
          ) : (
            <Text style={s.title}>{editor.name}</Text>
          )}
          <Eyebrow>¿Qué podrá consultar?</Eyebrow>
          <View style={{ gap: space.small }}>
            {(Object.keys(profiles) as StaffRole[]).map((key) => {
              const p = profiles[key],
                selected = key === role;
              return (
                <Tap
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => pick(key)}
                  style={[
                    s.row,
                    {
                      minHeight: control.target,
                      padding: space.medium,
                      borderRadius: radius.field,
                      backgroundColor: selected ? brand.forest : brand.paper,
                    },
                  ]}
                >
                  <Ionicons name={p.icon} size={22} color={selected ? brand.goldSoft : brand.forest} />
                  <View style={{ flex: 1, gap: space.tight }}>
                    <Text style={[s.label, selected && { color: brand.surface }]}>{p.title}</Text>
                    <Text style={selected ? s.heroText : s.small}>{p.hint}</Text>
                  </View>
                  <Ionicons
                    name={selected ? "checkmark-circle" : "ellipse-outline"}
                    size={20}
                    color={selected ? brand.surface : brand.muted}
                  />
                </Tap>
              );
            })}
          </View>
          <Text style={s.small}>Ningún perfil puede ver costos, registrar cobros ni editar pedidos.</Text>
          <PrimaryButton
            label={editor === "new" ? "Revisar invitación" : "Revisar cambio"}
            disabled={editor === "new" ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) : editor.role === role}
            onPress={() => prepare()}
          />
          {editor !== "new" && (
            <Tap
              accessibilityRole="button"
              style={{ minHeight: control.target, justifyContent: "center" }}
              onPress={() => prepare(true)}
            >
              <Text style={[s.label, { color: brand.danger, textAlign: "center" }]}>Retirar acceso</Text>
            </Tap>
          )}
          <GhostButton label="Volver al equipo" onPress={back} />
        </>
      ) : team ? (
        <>
          <Hero>
            <Eyebrow light>Tu equipo</Eyebrow>
            <Text style={s.heroTitle}>
              {team.members.length === 1 ? "Solo tú tienes acceso" : team.members.length + " personas con acceso"}
            </Text>
            <Text style={s.heroText}>Comparte las agendas de trabajo sin compartir tu contraseña.</Text>
          </Hero>
          {!!success && (
            <Text accessibilityLiveRegion="polite" style={s.label}>
              {success}
            </Text>
          )}
          <PrimaryButton
            label="Invitar a una persona"
            onPress={() => {
              notice("");
              fail("");
              pick("seller");
              edit("new");
            }}
          />
          {!!team.pending.length && <Eyebrow>Por aceptar</Eyebrow>}
          {team.pending.map((i) => (
            <PurchaseRow
              key={i.id}
              icon="mail-outline"
              title={i.email}
              hint={profiles[i.role].title + " · Vence el " + teamDate(i.expires)}
              onPress={() => {
                fail("");
                confirm({
                  title: "¿Cancelar invitación?",
                  person: i.email,
                  detail: "Esta invitación dejará de estar disponible.",
                  action: "Cancelar invitación",
                  danger: true,
                  path: "cancel",
                  body: { id: i.id },
                });
              }}
            />
          ))}
          <Eyebrow>Con acceso</Eyebrow>
          {team.members.map((m) =>
            m.role === "owner" ? (
              <View key={m.userId} style={s.row}>
                <Ionicons name="key-outline" color={brand.forest} size={22} />
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{m.name}</Text>
                  <Text style={s.small}>Titular · Tú</Text>
                </View>
              </View>
            ) : (
              <PurchaseRow
                key={m.userId}
                icon={profiles[m.role].icon}
                title={m.name}
                hint={profiles[m.role].title}
                onPress={() => {
                  if (m.role !== "owner") {
                    notice("");
                    fail("");
                    pick(m.role);
                    edit(m);
                  }
                }}
              />
            ),
          )}
          <GhostButton
            label="Actualizar equipo"
            onPress={() => {
              notice("");
              setTeam(undefined);
              void load();
            }}
          />
        </>
      ) : !error ? (
        <Text style={s.text}>Cargando equipo…</Text>
      ) : null}
      {!!error && <FormError text={error} />}
      {!team && !!error && (
        <GhostButton
          label="Reintentar"
          onPress={() => {
            fail("");
            void load();
          }}
        />
      )}
    </Sheet>
  );
}
