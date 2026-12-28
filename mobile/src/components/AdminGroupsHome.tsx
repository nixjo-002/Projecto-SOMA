import { brand } from "../brand";
import { field } from "./FieldInput";
import React, { useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Group, Session } from "../api";
import { useCopy } from "../manage/useCopy";
import { OfflineBanner } from "../member/parts";
import Tap from "./Tap";

export default function AdminGroupsHome({ session, onOpen, onSessionEnd }: {
  session: Session; onOpen: (path: string) => void; onSessionEnd: () => void;
}) {
  const { data, savedAt, error, refreshing, refresh } = useCopy<Group[]>(session,
    { path: "groups", key: "admin-groups" }, 0, onSessionEnd);
  const groups = data ?? [];
  const busy = refreshing || (!data && !error);
  const [focused, setFocused] = useState(false);
  const [search, setSearch] = useState("");
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const visible = groups.filter(group => normalize(group.name).includes(normalize(search.trim())));
  return <FlatList
    data={visible}
    keyExtractor={group => group.id}
    style={s.list}
    contentContainerStyle={s.content}
    keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={brand.forest} />}
    ListHeaderComponent={<View style={s.heading}>
      <View style={s.section}>
        <View style={s.sectionCopy}>
          <Text style={s.sectionTitle}>Tus grupos</Text>
          <Text style={s.muted}>{groups.length} {groups.length === 1 ? "grupo disponible" : "grupos disponibles"}</Text>
        </View>
        <Tap accessibilityRole="button" accessibilityLabel="Administrar grupos" onPress={() => onOpen("/admin/groups?view=manage")} style={s.manage}>
          <Ionicons name="settings-outline" size={17} color={brand.forest} />
          <Text style={s.manageText}>Administrar</Text>
        </Tap>
      </View>
      <View style={[field.frame, s.search, focused && field.active]}>
        <Ionicons name="search-outline" size={20} color={brand.muted} />
        <TextInput
          accessibilityLabel="Buscar grupo"
          placeholder="Buscar por nombre"
          placeholderTextColor={brand.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={search}
          onChangeText={setSearch}
          style={s.input}
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      <OfflineBanner savedAt={savedAt} manual />
      {!!error && <View accessibilityRole="alert" style={s.error}><Text style={s.errorText}>{error}</Text><Tap accessibilityRole="button" onPress={refresh} style={s.manage}><Text style={s.manageText}>Reintentar</Text></Tap></View>}
    </View>}
    ListEmptyComponent={busy ? <ActivityIndicator color={brand.forest} style={s.loading} /> : !error ? <View style={s.empty}><Ionicons name="wallet-outline" size={34} color={brand.forest} /><Text style={s.sectionTitle}>{search ? "Sin coincidencias" : "Todavía no tienes grupos"}</Text><Text style={s.muted}>{search ? "Prueba con otro nombre." : "Crea tu primer grupo desde Administrar."}</Text></View> : null}
    renderItem={({item}) => <Tap accessibilityRole="button" accessibilityLabel={`Abrir ${item.name}`} onPress={() => onOpen(`/admin/groups/${item.slug}?tab=overview`)} style={({pressed}) => [s.card, pressed && s.pressed]}>
      <View style={s.symbol}><Ionicons name="wallet-outline" size={22} color={brand.forest} /></View>
      <View style={s.cardCopy}>
        <Text style={s.groupTitle}>{item.name}</Text>
        <Text style={s.muted}>Ciclo {item.cycleYear} · {item.memberCount} {item.memberCount === 1 ? "miembro" : "miembros"}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={brand.muted} />
    </Tap>}
  />;
}
const s = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24, gap: 10 },
  heading: { gap: 16, marginBottom: 4 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 16, color: brand.ink, paddingVertical: 10 },
  section: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  sectionCopy: { flex: 1, minWidth: 0, gap: 3 },
  sectionTitle: { fontSize: 19, fontWeight: "800", color: brand.ink },
  manage: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 9 },
  manageText: { fontSize: 14, fontWeight: "700", color: brand.forest },
  card: { backgroundColor: "white", borderRadius: 18, borderWidth: 1, borderColor: brand.line, padding: 15, minHeight: 78, flexDirection: "row", alignItems: "center", gap: 12 },
  pressed: { backgroundColor: brand.paper },
  symbol: { backgroundColor: brand.goldWash, padding: 11, borderRadius: 14 },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  groupTitle: { color: brand.ink, fontSize: 16, fontWeight: "800", lineHeight: 22 },
  muted: { color: brand.muted, fontSize: 13, lineHeight: 18 },
  empty: { alignItems: "center", gap: 12, padding: 26 },
  loading: { marginTop: 26 },
  error: { padding: 16, borderRadius: 16, backgroundColor: "#fff1f2" }, errorText: { color: "#a32c44", fontSize: 14 },
});
