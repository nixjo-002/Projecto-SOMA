import { accessLost } from "./usePanelRead";
import { useGroupTab } from "./GroupTab";
import { TabReads } from "./tabReads";
import { useContext, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { Avatar } from "../member/Avatar";
import { Row, s } from "../member/ui";
import { Chips, FormError, GhostButton, Note, TextBox } from "../member/finance/kit";
import { forgetCash } from "../offline/store";
import { groupPath } from "../management";
import { MemberSheet } from "./NativeCash";
import { ManualPayment } from "./ManualPayment";
import { initials } from "./types";
import { filterPeople, statusName, type Directory, type Person } from "./roster";
import { RosterSheet } from "./RosterSheet";

type Props = {
  target: { slug: string; profile: string | null };
  session: Session;
  end: () => void;
  navigate: (path: string) => void;
};
export function NativeRoster({ target, session, end, navigate }: Props) {
  const { read, peek, preview } = useContext(TabReads);
  const { slug, profile } = target;
  const path = "manage/groups/" + slug + "/roster/";
  const [finish] = useState(() => end);
  const [data, set] = useState<Directory | undefined>(() => preview<Directory>(path + "list", session));
  const [pulling, pull] = useState(false);
  const [checkedVisit, confirm] = useState(-1);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [version, reload] = useState(0);
  const [filter, pick] = useState("all");
  const [query, search] = useState("");
  const [sheet, show] = useState<{ id?: string; add?: boolean; fees?: string[] }>();
  const [financial, open] = useState<string | null>(profile);
  const [paying, pay] = useState("");
  const admin = session.role === "admin";
  function refresh(msg = "") {
    pull(!msg);
    notify(msg);
    fail("");
    confirm(-1);
    reload((x) => x + 1);
  }
  function changed(msg: string, fees?: string[]) {
    show(fees?.length ? { id: fees[0], fees } : undefined);
    open(null);
    pay("");
    refresh(msg);
    void forgetCash(session.user.id, slug).catch(() => undefined);
  }
  const visit = useGroupTab(!sheet && !financial && !paying && !profile);
  const busy = checkedVisit !== visit.number && (version > 0 || !peek(path + "list", session));
  useEffect(() => {
    let live = true;
    read<Directory>(path + "list", session)
      .then((r) => {
        if (live) { set(r); fail(""); }
      })
      .catch((e) => {
        if (!live) return;
        if (accessLost(e)) set(undefined);
        if (e instanceof ApiError && e.status === 401) finish();
        else fail(e.message || "No se pudo abrir Miembros.");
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
    return (
      <View style={[s.content, { flex: 1, justifyContent: "center" }]}>
        {busy ? (
          <ActivityIndicator color={brand.forest} />
        ) : (
          <>
            <FormError text={error} />
            <GhostButton label="Reintentar" onPress={() => refresh()} />
          </>
        )}
      </View>
    );
  const rows = data.people;
  const selected = rows.find((p) => p.id === sheet?.id);
  const account = rows.find((p) => p.id === financial);
  const visible = filterPeople(rows, filter, query);
  const filters = [
    { key: "all", label: "Todos · " + rows.length },
    ...["suspended", "settled", "manager"].flatMap((key) => {
      const count = filterPeople(rows, key, "").length;
      return count || filter === key
        ? [
            {
              key,
              label:
                (key === "suspended" ? "Suspendidos" : key === "settled" ? "Liquidados" : "Administradores") +
                " · " +
                count,
            },
          ]
        : [];
    }),
  ];
  const root = groupPath(slug, "overview");
  const returnToList = () => {
    open(null);
    if (profile) navigate(root);
  };
  function card(p: Person) {
    const detail = [
      p.extra
        ? "Cuenta de " + (p.headName || "socio")
        : p.soma
          ? "SOMA · " + (p.headName || "Sin responsable")
          : p.headName
            ? "A cargo de " + p.headName
            : "",
      p.manager ? "Administrador" : "",
      p.status !== "active" ? statusName(p) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <Tap
        accessibilityRole="button"
        disabled={busy || !!error} onPress={() => show({ id: p.id })}
        style={{
          flexDirection: "row",
          gap: 12,
          alignItems: "center",
          backgroundColor: "white",
          marginLeft: p.extra ? 20 : 0,
          borderRadius: 18,
          padding: 14,
        }}
      >
        <Avatar avatar={p.avatar} initials={p.soma ? "S" : initials(p.short || p.name)} size={42} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.label}>{p.short || p.name}</Text>
          {!!detail && (
            <Text style={[s.small, p.status === "suspended" && { color: brand.danger }]}>{detail}</Text>
          )}
        </View>
        <Ionicons name="chevron-forward" color={brand.muted} size={18} />
      </Tap>
    );
  }
  return (
    <View style={s.screen}>
      <View style={{ padding: 16, paddingBottom: 6, gap: 10 }}>
        <Row>
          <Text style={[s.title, { flex: 1 }]}>Miembros · {data.year}</Text>
          {admin && (
            <Tap
              accessibilityRole="button"
              disabled={busy || !!error} onPress={() => show({ add: true })}
              style={{
                flexDirection: "row",
                backgroundColor: brand.forest,
                borderRadius: 22,
                gap: 6,
                paddingHorizontal: 16,
                minHeight: 44,
                alignItems: "center",
              }}
            >
              <Ionicons name="person-add-outline" color="white" size={18} />
              <Text style={[s.label, { color: "white" }]}>Añadir</Text>
            </Tap>
          )}
        </Row>
        <TextBox
          value={query}
          onChangeText={search}
          placeholder={admin ? "Nombre, cédula o teléfono" : "Buscar por nombre"}
          autoCorrect={false}
        />
        {filters.length > 1 && <Chips items={filters} selected={filter} onPick={pick} />}
        {!!error && <>
          <FormError text={"Miembros sin actualizar. " + error} />
          <GhostButton label="Reintentar" onPress={() => refresh()} />
        </>}
        {!!notice && <Note>{notice}</Note>}
        {financial && !account && <Note>Esta cuenta no pertenece al grupo.</Note>}
      </View>
      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        initialNumToRender={12}
        keyboardShouldPersistTaps="handled"
        refreshing={pulling}
        onRefresh={() => refresh()}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        renderItem={({ item }) => card(item)}
        ListEmptyComponent={
          <Text style={s.small}>{rows.length ? "No hay coincidencias." : "El grupo aún no tiene miembros."}</Text>
        }
      />
      {sheet && !busy && !error && (sheet.add || selected) && (
        <RosterSheet
          key={selected?.id || "add"}
          person={selected}
          queue={sheet.fees}
          data={data}
          path={path}
          session={session}
          end={finish}
          close={() => show(undefined)}
          done={changed}
          detail={() => {
            show(undefined);
            open(selected!.id);
          }}
          advanced={() => {
            show(undefined);
            navigate(root + "&member=" + selected!.id);
          }}
        />
      )}
      {account && !paying && (
        <MemberSheet
          session={session}
          slug={slug}
          row={account}
          refreshKey={version}
          onSessionEnd={finish}
          backLabel="Volver a Miembros"
          onClose={returnToList}
          onReversed={() => changed("Historial actualizado")}
          onPay={pay}
        />
      )}
      {!!paying && (
        <ManualPayment
          session={session}
          slug={slug}
          member={paying}
          onSessionEnd={finish}
          onClose={() => pay("")}
          onDone={() => changed("Pago registrado")}
          onSavingsDone={() => changed("Ahorro aplicado")}
        />
      )}
    </View>
  );
}
