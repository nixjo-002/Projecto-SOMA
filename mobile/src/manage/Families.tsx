import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { Card, s, Divider } from "../member/ui";
import { Chips, FormError, GhostButton, Note, Sheet, TextBox } from "../member/finance/kit";
import { match, modes, type Person } from "./roster";
import { RosterSheet } from "./RosterSheet";
type Member = Person & { guarantor?: string; isNew?: boolean; suggestion?: string; hasPhone?: boolean };
type Directory = { people: Member[]; year: number };
type Action = "family" | "soma" | "alerts" | "guarantee";
export function Families({
  session,
  slug,
  close,
  end,
}: {
  session: Session;
  slug: string;
  close: () => void;
  end: () => void;
}) {
  const path = "manage/groups/" + slug + "/roster/";
  const [data, set] = useState<Directory>();
  const [tab, pick] = useState("home");
  const [query, search] = useState("");
  const [attempt, retry] = useState(0);
  const [error, fail] = useState("");
  const [notice, tell] = useState("");
  const [active, expand] = useState("");
  const [edit, open] = useState<{ p: Member; action: Action }>();
  const admin = session.role === "admin";
  useEffect(() => {
    let live = true;
    api<Directory>(path + "families", session)
      .then((d) => {
        if (live) set(d);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) end();
        else fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [attempt, session, path, end]);
  if (edit && data)
    return (
      <RosterSheet
        initial={edit.action}
        person={edit.p}
        session={session}
        path={path}
        data={data}
        end={end}
        close={() => open(undefined)}
        detail={close}
        advanced={close}
        done={(msg) => {
          tell(msg);
          open(undefined);
          set(undefined);
          retry((n) => n + 1);
        }}
      />
    );
  const people = data?.people ?? [];
  const names = new Map(people.map((p) => [p.id, p.name]));
  const regular = people.filter((p) => !p.soma && !p.extra);
  const missing = regular.filter((p) => p.isNew && !p.guarantor);
  const family = tab === "home";
  const rows = (family ? people : tab === "missing" ? missing : regular)
    .filter((p) =>
      match(
        [
          p.name,
          family ? (names.get(p.head ?? "") ?? p.headName) : names.get(p.guarantor ?? ""),
          family && names.get(p.suggestion ?? ""),
        ]
          .filter(Boolean)
          .join(" "),
        query,
      ),
    )
    .sort((a, b) =>
      family
        ? Number(!!(b.head || b.suggestion)) - Number(!!(a.head || a.suggestion))
        : Number(!!b.guarantor) - Number(!!a.guarantor),
    );
  return (
    <Sheet visible fullHeight title="Familias y avales" onClose={close} pageKey={tab}>
      {!!error ? (
        <>
          <FormError text={error} />
          <GhostButton
            label="Reintentar"
            onPress={() => {
              fail("");
              retry((n) => n + 1);
            }}
          />
        </>
      ) : !data ? (
        <ActivityIndicator />
      ) : (
        <>
          <Chips
            items={[
              { key: "home", label: "Avisos" },
              { key: "all", label: "Avales" },
              ...(missing.length || tab === "missing"
                ? [{ key: "missing", label: "Nuevos sin aval · " + missing.length }]
                : []),
            ]}
            selected={tab}
            onPick={(key) => {
              pick(key);
              expand("");
              search("");
              tell("");
            }}
          />
          <Text style={s.small}>
            {family
              ? "Busca al socio cuyos avisos quieres revisar. El responsable recibe mensajes, el aval responde por deudas."
              : "Busca a un socio para ver quién lo respalda o a quién avala."}
          </Text>
          <TextBox
            value={query}
            onChangeText={search}
            placeholder={family ? "Socio o responsable" : "Socio o aval"}
          />
          {!!notice && <Note>{notice}</Note>}
          {!rows.length ? (
            <Note>Sin coincidencias.</Note>
          ) : (
            <Card>
              {rows.map((p, i) => {
                const selected = active === p.id;
                const head = names.get(p.head ?? "") || p.headName;
                const suggestion = names.get(p.suggestion ?? "");
                const linked = people.filter((x) => (family ? x.head === p.id : x.guarantor === p.id));
                const action = (label: string, key: Action) => (
                  <GhostButton label={label} onPress={() => open({ p, action: key })} />
                );
                return (
                  <View key={p.id} style={{ gap: 8 }}>
                    {i > 0 && <Divider />}
                    <Tap
                      disabled={!admin && !linked.length}
                      onPress={() => expand(selected ? "" : p.id)}
                      style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 8 }}
                    >
                      <Ionicons
                        name={family ? "people-outline" : "shield-checkmark-outline"}
                        size={21}
                        color={brand.forest}
                      />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={s.label}>{p.name}</Text>
                        <Text style={s.small}>
                          {family
                            ? head
                              ? (p.extra || p.soma
                                  ? "Responsable"
                                  : p.mode === "own"
                                    ? "Solo el socio · Responsable"
                                    : modes[p.mode as keyof typeof modes] || "Avisos") +
                                " · " +
                                head
                              : suggestion
                                ? "Sugerencia · " + suggestion
                                : p.hasPhone
                                  ? "Solo el socio"
                                  : "Sin teléfono"
                            : p.guarantor
                              ? "Aval · " + (names.get(p.guarantor) || "Asignado")
                              : "Sin aval"}
                        </Text>
                        {!!linked.length && (
                          <Text style={s.small}>
                            {family ? "Responsable de " : "Aval de "}
                            {linked.length}
                          </Text>
                        )}
                      </View>
                      {(admin || !!linked.length) && (
                        <Ionicons name={selected ? "chevron-up" : "chevron-down"} size={18} color={brand.muted} />
                      )}
                    </Tap>
                    {selected && (
                      <>
                        {linked.map((x) => (
                          <Text style={s.small} key={x.id}>
                            {x.name}
                          </Text>
                        ))}
                        {admin &&
                          family &&
                          !p.extra &&
                          action(head ? "Cambiar responsable" : "Elegir responsable", p.soma ? "soma" : "family")}
                        {admin &&
                          family &&
                          !!p.head &&
                          !p.extra &&
                          !p.soma &&
                          action("Quién recibe los avisos", "alerts")}
                        {admin &&
                          !family &&
                          action(p.guarantor ? "Cambiar o quitar aval" : "Elegir aval", "guarantee")}
                        {p.extra && (
                          <Text style={s.small}>Los avisos de la cuenta adicional van a su titular.</Text>
                        )}
                      </>
                    )}
                  </View>
                );
              })}
            </Card>
          )}
        </>
      )}
    </Sheet>
  );
}
