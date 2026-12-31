import { accessLost } from "./usePanelRead";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api, ApiError, type Session } from "../api";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { money } from "../member/format";
import { Divider, Row, s } from "../member/ui";
import { Allocation, Photo, type Line } from "./MemberHistory";
import { cashMemberRequest } from "./types";

type Detail = {
  total: number; unassigned: number; bank?: string; reference?: string; photoMember?: string;
  people: { memberId?: string; name: string; total: number; lines: Line[] }[];
};
export type MemberLink = (id: string, tab: "loans" | "history") => void;
export type MovementContext = { version?: string; session: Session; slug: string; onSessionEnd: () => void; onMember: MemberLink };

export function OpenMember({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap accessibilityRole="button" onPress={onPress} style={[s.row, { minHeight: 44 }]}>
      <Ionicons name="person-circle-outline" color={brand.forest} size={22} />
      <Text style={[s.label, { flex: 1, color: brand.forest }]}>{label}</Text>
      <Ionicons name="chevron-forward" color={brand.forest} size={16} />
    </Tap>
  );
}

export function usePaymentDetail(voucher: string, amount: number, session: Session, slug: string, onSessionEnd: () => void, version?: string) {
  const [data, show] = useState<Detail>();
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    api<Detail>("manage/groups/" + encodeURIComponent(slug) + "/movements/" + voucher, session).then(result => {
      if (!active) return;
      fail("");
      if (result.total !== amount) fail("El pago cambió. Actualiza los movimientos.");
      else show(result);
    }).catch(e => {
      if (!active) return;
      if (accessLost(e)) show(undefined);
      if (e instanceof ApiError && e.status === 401) onSessionEnd();
      else fail(e instanceof Error ? e.message : "No se pudo consultar el reparto.");
    });
    return () => { active = false; };
  }, [amount, voucher, slug, session, onSessionEnd, version]);
  return { data: data?.total === amount ? data : undefined, error };
}

export function MovementPayment({ id, amount, context }: { id: string; amount: number; context: MovementContext }) {
  const { session, slug, onSessionEnd, onMember } = context;
  const voucher = id.slice(2);
  const { data, error } = usePaymentDetail(voucher, amount, session, slug, onSessionEnd, context.version);
  if (error && !data) return <Text style={s.fine}>{error}</Text>;
  if (!data) return <ActivityIndicator accessibilityLabel="Consultando reparto" color={brand.forest} />;
  return (
    <>
      {!!error && <Text style={s.fine}>Reparto sin actualizar.</Text>}
      {(data.bank || data.reference) && <Text selectable style={s.small}>
        {[data.bank, data.reference && "Ref. " + data.reference].filter(Boolean).join(" · ")}
      </Text>}
      {data.people.map(({ memberId, name, total, lines }) => (
        <View key={lines[0].id} style={{ gap: 8 }}>
          {data.people.length > 1 && <Row>
            <Text style={[s.label, { flex: 1 }]}>{name}</Text>
            <Text style={s.label}>{money(total)}</Text>
          </Row>}
          {lines.map(line => <Allocation key={line.id} line={line} />)}
          {memberId && <OpenMember label="Ver ficha del socio" onPress={() => onMember(memberId, "history")} />}
          <Divider />
        </View>
      ))}
      {data.unassigned > 0 && <Text style={s.small}>Sin asignar · {money(data.unassigned)}</Text>}
      {data.photoMember
        ? <Photo session={session} path={cashMemberRequest(slug, data.photoMember).path + "/history/" + voucher} />
        : <Text style={s.small}>Sin foto disponible</Text>}
    </>
  );
}
