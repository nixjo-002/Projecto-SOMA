import { useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import Tap from "../components/Tap";
import { brand } from "../brand";
import { Card, s, Row, Eyebrow } from "../member/ui";
import { Field, TextBox, Sheet, Note, PrimaryButton, GhostButton } from "../member/finance/kit";
import { groupPath } from "../management";
import { type Group } from "../api";
import { match, toggle, type Candidate } from "./roster";
import { type Access, useDirectory, useDecision, Option } from "./DirectoryKit";
const icons = {
  PiggyBank: "wallet",
  Wallet: "wallet-outline",
  Vault: "lock-closed-outline",
  Banknote: "cash-outline",
  Home: "home-outline",
  Car: "car-outline",
  Building2: "business-outline",
  Landmark: "library-outline",
  Briefcase: "briefcase-outline",
  TrendingUp: "trending-up-outline",
  PieChart: "pie-chart-outline",
  Target: "locate-outline",
  Diamond: "diamond-outline",
  Crown: "trophy-outline",
  Award: "ribbon-outline",
  ShieldCheck: "shield-checkmark-outline",
} as const;
export function groupIcon(group: Group & { icon?: string }) {
  return icons[group.icon as keyof typeof icons] ?? "wallet-outline";
}
type Managed = Group & { code: string; version: string; icon: keyof typeof icons };
export function GroupEditor(
  props: Access & { group?: Group; close: () => void; refresh: () => void; open: (path: string) => void },
) {
  const { group, close, refresh, open } = props;
  const [step, go] = useState(group ? "group" : "name");
  const [name, write] = useState("");
  const [year, cycle] = useState("");
  const [icon, choose] = useState("PiggyBank");
  const [members, pick] = useState<string[]>([]);
  const [query, search] = useState("");
  const [copied, copy] = useState(false);
  const [limit, more] = useState(15);
  const groups = useDirectory<Managed[]>(props, group ? "groups" : "");
  const candidates = useDirectory<Candidate[]>(props, !group ? "candidates" : "");
  const g = groups.data?.find((x) => x.id === group?.id);
  const { decide, busy, feedback, ask } = useDecision(props, (_, slug) => {
    close();
    if (slug) open(groupPath(slug, "config"));
    else refresh();
  });
  const rows = (candidates.data ?? []).filter((x) => match(x.name + " " + x.suffix, query));
  const selected = (candidates.data ?? []).filter((x) => members.includes(x.id));
  const back = step === "members" ? () => go("name") : step === "delete" ? () => go("group") : undefined;
  const leave = () => {
    if (group || (!name && !year && !members.length)) return close();
    ask({
      title: "¿Descartar el grupo en preparación?",
      actions: [
        { label: "Descartar", tone: "danger", onPress: close },
        { label: "Continuar editando", tone: "cancel" },
      ],
    });
  };
  return (
    <Sheet
      visible
      fullHeight
      pageKey={step}
      onClose={leave}
      onBack={back}
      busy={busy}
      title={group ? group.name : step === "name" ? "Crear grupo" : "Socios iniciales"}
      subtitle={group ? "Ciclo " + group.cycleYear : step === "members" ? name + " · " + year : undefined}
      footer={
        <>
          {feedback}
          {step === "name" && (
            <PrimaryButton
              label="Continuar"
              disabled={!name.trim() || !/^\d{4}$/.test(year) || +year < 2000 || +year > 2100}
              onPress={() => go("members")}
            />
          )}
          {step === "members" && !!candidates.data && (
            <PrimaryButton
              busy={busy}
              label={
                members.length
                  ? "Crear con " + members.length + (members.length === 1 ? " socio" : " socios")
                  : "Crear sin socios"
              }
              onPress={() =>
                decide(
                  "Crear grupo",
                  name.trim() +
                    " · Enero a diciembre de " +
                    year +
                    "\n" +
                    (selected.length
                      ? selected.map((x) => x.name + " · •••• " + x.suffix).join("\n")
                      : "Puedes añadir socios después.") +
                    "\nDespués podrás configurar los aportes.",
                  "Crear grupo",
                  "create",
                  { name, cycleYear: +year, icon, members },
                )
              }
            />
          )}
        </>
      }
    >
      {step === "name" && (
        <>
          <Card>
            <Field label="Nombre del grupo">
              <TextBox placeholder="Ej. Ahorro familiar" value={name} onChangeText={write} />
            </Field>
            <Field label="Año del ciclo" hint="El grupo funcionará de enero a diciembre de ese año.">
              <TextBox
                value={year}
                placeholder="AAAA"
                maxLength={4}
                keyboardType="number-pad"
                onChangeText={cycle}
              />
            </Field>
          </Card>
          <Card>
            <Eyebrow>Ícono del grupo</Eyebrow>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {Object.entries(icons).map(([key, value]) => (
                <Tap
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: key === icon }}
                  onPress={() => choose(key)}
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: key === icon ? brand.forest : "#EEF2ED",
                  }}
                >
                  <Ionicons name={value} size={22} color={key === icon ? "white" : brand.forest} />
                </Tap>
              ))}
            </View>
          </Card>
        </>
      )}
      {step === "members" && (
        <>
          <Text style={s.small}>
            Elige cuentas activas o añade socios más tarde. Crear el grupo no genera cobros.
          </Text>
          <TextBox value={query} onChangeText={search} placeholder="Nombre o últimos 4 dígitos de cédula" />
          {candidates.loading}
          {!!candidates.data &&
            (!rows.length ? (
              <Note>Sin coincidencias.</Note>
            ) : (
              <Card>
                {rows.slice(0, limit).map((x) => (
                  <Option
                    key={x.id}
                    title={x.name}
                    sub={"•••• " + x.suffix}
                    checked={members.includes(x.id)}
                    onPress={() => pick(toggle(members, x.id))}
                  />
                ))}
                {rows.length > limit && <GhostButton label="Ver más" onPress={() => more((n) => n + 20)} />}
              </Card>
            ))}
        </>
      )}
      {group && groups.loading}
      {group && groups.data && !g && <Note>El grupo ya no está disponible.</Note>}
      {g && step === "group" && (
        <>
          <Card>
            <Row>
              <Ionicons name={icons[g.icon] ?? "wallet-outline"} size={28} color={brand.forest} />
              <Text style={s.title}>{g.memberCount} socios</Text>
            </Row>
            <Option
              title="Miembros y permisos"
              icon="people-outline"
              onPress={() => open(groupPath(g.slug, "overview"))}
            />
            <Option
              title="Configurar grupo"
              icon="settings-outline"
              onPress={() => open(groupPath(g.slug, "config"))}
            />
          </Card>
          {!!g.code && (
            <Card>
              <Eyebrow>Vincular grupo de WhatsApp</Eyebrow>
              <Text style={s.small}>Envía este código en el chat del grupo desde el número de SOMA.</Text>
              <Option
                title={copied ? "Código copiado" : g.code}
                icon="copy-outline"
                onPress={() => void Clipboard.setStringAsync(g.code).then(() => copy(true))}
              />
            </Card>
          )}
          <Option
            title="Eliminar grupo"
            danger
            icon="trash-outline"
            sub="Solo grupos sin movimientos de dinero"
            onPress={() => go("delete")}
          />
        </>
      )}
      {g && step === "delete" && (
        <>
          <Note>
            Se perderán los ajustes, los vínculos con los socios y los cargos sin pagar. Esta acción es
            irreversible.
          </Note>
          <Field label="Escribe el nombre del grupo">
            <TextBox value={name} onChangeText={write} placeholder={g.name} />
          </Field>
          <PrimaryButton
            tone="danger"
            label="Eliminar grupo"
            disabled={name !== g.name}
            busy={busy}
            onPress={() =>
              decide(
                "¿Eliminar el grupo?",
                g.name + " · " + g.cycleYear,
                "Eliminar definitivamente",
                "remove-group",
                { id: g.id, name, version: g.version },
                true,
              )
            }
          />
        </>
      )}
    </Sheet>
  );
}
