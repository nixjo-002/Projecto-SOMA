import { Text } from "react-native";
import type { Session } from "../src/api";
import { usePanel } from "../src/member/MemberPanel";
import { ReminderSettings } from "../src/member/ReminderSettings";
import { canScheduleServices } from "../src/member/reminders";
import { showRenewal } from "../src/member/renewals";
import { Card, Eyebrow, s } from "../src/member/ui";
import { GhostButton } from "../src/member/finance/kit";

// Play ofrece acceso a los servicios existentes. Las cuotas de los grupos
// siguen su flujo propio y no forman parte de la suscripción a SOMA.
export function Renewals({ session, home = false }: { session: Session; home?: boolean }) {
  const { services: { data, failed, reload } } = usePanel();
  if (failed) return home ? null : <GhostButton label="Actualizar mis servicios" onPress={reload} />;
  if (!data) return null;
  const plans = [...data.plans, ...(data.offers ?? []).filter(p => p.pending || p.reason)]
    .filter(p => !home || showRenewal(p));
  if (!plans.length) return null;
  return (
    <>
      <Eyebrow>Mis servicios</Eyebrow>
      {plans.map(p => (
        <Card key={p.plan}>
          <Text style={s.label}>{p.title}</Text>
          <Text style={s.text}>
            {p.paused ? "Servicio suspendido" : p.pending ? "En revisión" :
              p.previous === "0" ? "Solicitud no aprobada" :
              !p.ends ? "Sin fecha de vencimiento" :
              (p.days > 0 ? "Vigente hasta el " : "Venció el ") + p.ends.split("-").reverse().join("/")}
          </Text>
          {p.autoRenew && !p.paused && <Text style={s.small}>Cortesía con renovación automática</Text>}
        </Card>
      ))}
      {!home && canScheduleServices && data.plans.length > 0 && (
        <ReminderSettings user={session.user.id} groups={[]} offline={false} plans={data.plans} />
      )}
    </>
  );
}
