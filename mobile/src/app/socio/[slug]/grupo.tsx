import { LoanRequests } from "../../../member/LoanRequests";
import { GroupResults } from "../../../member/GroupResults";
import { Segmented } from "../../../member/finance/kit";
import React from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../../../components/Tap";
import { money } from "../../../member/format";
import { brand, display } from "../../../brand";
import { useMemberGroup } from "../../../member/useMemberGroup";
import { Card, Eyebrow, Row, Screen, useGroupPage, s as ui } from "../../../member/ui";
import { ErrorBanner, OfflineBanner, Loading } from "../../../member/parts";

const RULE_COLOR: Record<string, string> = {
  fees: "#2E7D4F",
  agasajo: "#9A6FC0",
  adminFee: "#0F8FA6",
  loans: "#2F5FA8",
  failedMonths: "#C2412D",
};
const AVATAR = ["#2E7D4F", "#2F5FA8", "#9A6FC0", "#B8892B", "#0F8FA6", "#A3466E"];

function initials(name: string) {
  // «Apellidos - Nombres»: una inicial del primer apellido y una del primer nombre.
  const [last = "", first = ""] = name.split(" - ");
  return `${last.trim()[0] ?? ""}${first.trim()[0] ?? ""}`.toUpperCase();
}

// Grupo: las reglas del grupo en palabras simples y quiénes son los socios (sin datos personales).
export default function MemberGroupInfo() {
  const { data, savedAt, error, refreshing, refresh } = useMemberGroup();
  const { page, setPage, select, scrollRef } = useGroupPage();
  const [version, bump] = React.useState(0);
  const [section, setSection] = React.useState("");
  const [search, setSearch] = React.useState("");
  const normalize = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  if (!data) return <Loading error={error} onRetry={refresh} />;
  return (
    <Screen
      scrollRef={scrollRef}
      refreshing={refreshing}
      onRefresh={() => {
        bump((n) => n + 1);
        refresh();
      }}
    >
      <ErrorBanner text={error} />
      <OfflineBanner savedAt={savedAt} />
      <View style={ui.row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Eyebrow>
            {data.group.cycleYear} · {data.group.memberCount} socios
          </Eyebrow>
          <Text style={ui.title}>{data.group.name}</Text>
        </View>
        <Tap
          accessibilityRole="button"
          style={{ padding: 10 }}
          onPress={() => setPage(page === "info" ? "results" : "info")}
        >
          <Text style={ui.label}>{page === "info" ? "Volver" : "Ficha"}</Text>
        </Tap>
      </View>
      {page !== "info" ? (
        <>
          <Segmented
            value={page}
            onChange={select}
            options={[
              { value: "results", label: "Resumen" },
              { value: "participation", label: "Mi dinero" },
              { value: "projection", label: "Mi cierre" },
            ]}
          />
          <GroupResults data={data} page={page} refresh={version} onPage={setPage} />
          {page === "projection" && !data.closeout && <LoanRequests key={data.group.id} data={data} closing />}
        </>
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {data.rules.map((rule) => (
              <Tap
                key={rule.key}
                accessibilityRole="button"
                onPress={() => setSection("rules")}
                style={{
                  flexBasis: "46%",
                  flexGrow: 1,
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor: "white",
                  gap: 4,
                }}
              >
                <Text style={ui.text}>{rule.title}</Text>
                <Text style={[ui.title, { color: brand.forest }]}>{rule.badge}</Text>
              </Tap>
            ))}
          </View>
          {data.january && (
            <Card style={{ backgroundColor: brand.goldWash }}>
              <Text style={ui.label}>Enero · {money(data.january.total)}</Text>
              <Text style={ui.text}>
                Incluye la cuota adelantada de diciembre. Consulta lo que falta en Pagos.
              </Text>
            </Card>
          )}
          {data.rules.length > 0 && (
            <Card>
              <Tap
                accessibilityRole="button"
                accessibilityState={{ expanded: section === "rules" }}
                style={[ui.row, { minHeight: 48 }]}
                onPress={() => setSection(section === "rules" ? "" : "rules")}
              >
                <Ionicons name="book-outline" color={brand.forest} size={23} />
                <Text style={[ui.label, { flex: 1 }]}>Reglas del grupo</Text>
                <Ionicons name={section === "rules" ? "chevron-up" : "chevron-down"} size={20} />
              </Tap>
              {section === "rules" && (
                <>
                  {data.rules.map((rule) => (
                    <Row key={rule.key} style={{ alignItems: "flex-start", gap: 12 }}>
                      <View style={[st.badge, { backgroundColor: RULE_COLOR[rule.key] ?? brand.forest }]}>
                        <Text style={st.badgeText} numberOfLines={1} adjustsFontSizeToFit>
                          {rule.badge}
                        </Text>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[ui.label, { fontWeight: "800" }]}>{rule.title}</Text>
                        <Text style={ui.text}>{rule.text}</Text>
                      </View>
                    </Row>
                  ))}
                </>
              )}
            </Card>
          )}
          <Card>
            <Tap
              accessibilityRole="button"
              accessibilityState={{ expanded: section === "members" }}
              style={[ui.row, { minHeight: 48 }]}
              onPress={() => setSection(section === "members" ? "" : "members")}
            >
              <Ionicons name="people-outline" color={brand.forest} size={23} />
              <Text style={[ui.label, { flex: 1 }]}>Integrantes ({data.roster.length})</Text>
              <Ionicons name={section === "members" ? "chevron-up" : "chevron-down"} size={20} />
            </Tap>
            {section === "members" && (
              <>
                <TextInput
                  accessibilityLabel="Buscar integrante"
                  placeholder="Buscar por nombre o apellido"
                  value={search}
                  onChangeText={setSearch}
                  style={[ui.text, { backgroundColor: brand.paper, padding: 14, borderRadius: 14 }]}
                />
                {!data.roster.some((m) => normalize(m.name).includes(normalize(search.trim()))) && (
                  <Text style={ui.text}>Sin coincidencias</Text>
                )}
                {data.roster
                  .filter((m) => normalize(m.name).includes(normalize(search.trim())))
                  .map((member, index) => (
                    <Row key={member.id} style={{ gap: 12 }}>
                      <View style={[st.avatar, { backgroundColor: AVATAR[index % AVATAR.length] }]}>
                        <Text style={st.avatarText}>{initials(member.name)}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 4, alignItems: "flex-start" }}>
                        <Text style={ui.label}>{member.name}</Text>
                        {member.status !== "active" ? (
                          <View style={st.statusPill}>
                            <Text style={st.status}>
                              {member.status === "suspended" ? "Suspendido" : "Retirado"}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </Row>
                  ))}
              </>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  badge: {
    minWidth: 52,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { fontFamily: display, color: "#FFFFFF", fontSize: 16 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  statusPill: { backgroundColor: "#FDECEA", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  status: { fontSize: 12, color: "#B42318", fontWeight: "700" },
});
