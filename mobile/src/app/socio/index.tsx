import React, { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, type Group } from "../../api";
import { brand, display } from "../../brand";
import { useSession } from "../../sessionContext";
import { type PersonalData } from "../../components/PersonalView";
import { groupRequest, sessionEndMessage } from "../../member/useMemberGroup";
import { personalRequest } from "../../member/personalRequest";
import { OfflineBanner } from "../../member/parts";
import { loadWithCopy, peekCopy, prefetch, readCopy } from "../../offline/store";
import { money, weekdayLong } from "../../member/format";
import { Screen, s as ui } from "../../member/ui";
import { Avatar } from "../../member/Avatar";
import { GroupSummary } from "../../member/GroupSummary";
import type { MemberGroupView } from "../../member/types";
import Tap from "../../components/Tap";

function todayEcuador() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

// «Mis grupos»: el saludo, sus finanzas personales (si las tiene) y cada grupo.
export default function MemberHome() {
  const insets = useSafeAreaInsets();
  const { session, signOut, syncVersion } = useSession();
  const month = todayEcuador().slice(0, 7);
  // Lo último que se vio aparece al instante; la respuesta nueva lo reemplaza (offline/store.ts).
  const [groups, setGroups] = useState<Group[] | null>(() => peekCopy<Group[]>(session?.user.id, "groups")?.data ?? null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [personalSavedAt, setPersonalSavedAt] = useState<number | null>(null);
  const [personal, setPersonal] = useState<PersonalData | null>(() => peekCopy<PersonalData>(session?.user.id, personalRequest(month).key)?.data ?? null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  type Summary = { data: MemberGroupView; savedAt: number | null };
  const [summaries, setSummaries] = useState<Record<string, Summary | null>>({});
  const generation = useRef(0);
  const load = useCallback(async (manual = false) => {
    if (!session) return;
    const id = ++generation.current;
    const active = () => id === generation.current;
    setRefreshing(manual);
    function handleError(err: unknown) {
      if (!active()) return;
      const ended = sessionEndMessage(err);
      if (ended) void signOut(ended);
      else setError(err instanceof Error ? err.message : "No se pudo actualizar la información.");
    }
    setError("");
    const own = personalRequest(month);
    // Las finanzas personales son opcionales y no bloquean la lista ni los saldos.
    void loadWithCopy<PersonalData | null>(own.path, session, own.key, (copy) => {
      if (active()) {
        setPersonal(copy.data);
        setPersonalSavedAt(copy.savedAt);
      }
    }).then((mine) => {
      if (active()) {
        setPersonal(mine.data);
        setPersonalSavedAt(mine.savedAt);
      }
    }).catch((err) => {
      if (!active()) return;
      if (err instanceof ApiError && err.status === 404) setPersonal(null);
      else handleError(err);
    });
    let listReady = false;
    try {
      const list = await loadWithCopy<Group[]>("groups", session, "groups", (copy) => {
        if (active()) {
          setGroups(copy.data);
          // Leer el disco mientras responde la red sin anunciar un fallo de conexión.
          for (const group of copy.data) {
            const { key } = groupRequest(group.slug);
            void readCopy<MemberGroupView>(session.user.id, key).then((cached) => {
              if (cached && active() && !listReady) {
                setSummaries((previous) => ({ ...previous, [group.id]: cached }));
              }
            }).catch(() => undefined);
          }
        }
      });
      if (!active()) return;
      listReady = true;
      setGroups(list.data);
      setSavedAt(list.savedAt);
      if (!list.savedAt) prefetch("profile", session, "profile");
      // La misma petición que precargaba cada grupo ahora alimenta también su tarjeta.
      await Promise.all(list.data.map(async (group) => {
        const { key, path } = groupRequest(group.slug);
        const update = (value: Summary | null) => {
          if (active()) setSummaries((previous) => ({ ...previous, [group.id]: value }));
        };
        try {
          update(await loadWithCopy<MemberGroupView>(path, session, key, update));
        } catch (err) {
          update(null);
          if (sessionEndMessage(err)) handleError(err);
        }
      }));
    } catch (err) {
      handleError(err);
    } finally {
      if (active()) setRefreshing(false);
    }
  }, [session, signOut, month]);
  useFocusEffect(useCallback(() => {
    void load();
    return () => { generation.current++; };
    // Al sincronizar movimientos sin conexión también se actualiza el resumen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, syncVersion]));
  const first = session?.user.firstName?.trim().split(/\s+/)[0] || "";
  const name = first ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "";
  const initials = (session?.user.name ?? "").split(" - ").reverse().map((part) => part.trim()[0] ?? "").join("").slice(0, 2).toUpperCase();
  return (
    <View style={{ flex: 1, backgroundColor: brand.paper }}>
      <StatusBar style="light" />
      <View style={[st.top, { paddingTop: insets.top + 8 }]}>
        <Text style={st.brandText}>SOMA</Text>
        {/* El avatar abre el perfil (docs/perfil.md); «Salir» está ahí. */}
        <Tap accessibilityRole="button" accessibilityLabel="Mi perfil" onPress={() => router.push("/socio/perfil")} style={st.logout} hitSlop={8}>
          <Text style={st.logoutText}>Mi perfil</Text>
          <View style={st.avatar}><Avatar avatar={session?.user.avatar} initials={initials} size={36} /></View>
        </Tap>
      </View>
      <Screen refreshing={refreshing} onRefresh={() => void load(true)}>
        {savedAt !== null ? <OfflineBanner savedAt={savedAt} /> : null}
        <View>
          <Text style={ui.small}>{weekdayLong(todayEcuador())}</Text>
          <Text style={st.hello}>{name ? `Hola, ${name}` : "Mis grupos"}</Text>
        </View>
        {error ? <Text style={st.error}>{error}</Text> : null}
        {!groups && !error ? <Text style={ui.text}>Consultando tus grupos…</Text> : null}
        {groups?.length === 0 ? <Text style={ui.text}>Todavía no estás en ningún grupo.</Text> : null}
        {groups?.map((group) => {
          const summary = summaries[group.id] === undefined
            ? peekCopy<MemberGroupView>(session?.user.id, groupRequest(group.slug).key)
            : summaries[group.id];
          return (
            <GroupSummary key={group.id} group={group} data={summary?.data} savedAt={summary?.savedAt}
              unavailable={summaries[group.id] === null} offline={!!session?.offline || !!savedAt} />
          );
        })}
        {personal ? (
          <Tap accessibilityRole="button" onPress={() => router.push("/socio/finanzas")} style={({ pressed }) => [st.finance, pressed && { opacity: 0.85 }]}>
            <View style={st.financeIcon}><Ionicons name="wallet" size={26} color="#FFFFFF" /></View>
            <View style={{ flex: 1 }}>
              <Text style={st.financeEyebrow}>Mis finanzas</Text>
              {personalSavedAt ? <Text style={ui.small}>Copia del {new Date(personalSavedAt).toLocaleString("es-EC")}</Text> : null}
              {/* Con grupos vinculados, el total bajo gestión, como el héroe de «Mis finanzas». */}
              <Text style={st.financeMoney}>{money(Number(personal.linked_groups?.length ? personal.summary.balance : personal.summary.personal_balance) || 0)}</Text>
              <Text style={ui.small}>{personal.linked_groups?.length ? "Total bajo gestión, con tus grupos" : "Anota gastos, planes y metas"}</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={brand.forest} />
          </Tap>
        ) : null}
      </Screen>
    </View>
  );
}

const st = StyleSheet.create({
  top: { backgroundColor: brand.forest, paddingHorizontal: 18, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brandText: { fontFamily: display, fontSize: 22, color: "#FFFFFF", letterSpacing: 1 },
  logout: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 4 },
  avatar: { borderRadius: 20, borderWidth: 2, borderColor: "rgba(201,162,74,0.6)" },
  logoutText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  hello: { fontFamily: display, fontSize: 30, color: brand.ink },
  finance: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "#FFFFFF", borderRadius: 22, padding: 18 },
  financeIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: brand.gold, alignItems: "center", justifyContent: "center" },
  financeEyebrow: { fontSize: 15, fontWeight: "700", color: "#7A5B14" },
  financeMoney: { fontFamily: display, fontSize: 26, color: brand.ink },
  error: { color: "#B42318", fontSize: 15, fontWeight: "600" },
});
