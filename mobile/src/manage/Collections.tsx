import { useMemo, useState } from "react";
import { View, Text } from "react-native";
import { Browse, Choice } from "../business/Browse";
import { money } from "../business/model";
import { Card, Hero, Eyebrow, s } from "../member/ui";
import { periodName } from "../member/format";
import { GhostButton, Sheet } from "../member/finance/kit";
import { Row } from "./ServiceRow";
import { orderTransfers, reconciliation } from "./collections";
import type { Services, Transfer } from "./services";

const date = (d: string) => d.split("-").reverse().join("/");

export default function Collections({
  data,
  open,
  onGroup,
}: {
  data: Services;
  open: (id: string) => void;
  onGroup: (slug: string) => void;
}) {
  const [month, choose] = useState(data.today.slice(0, 7));
  const [filter, filterBy] = useState("all");
  const [selected, select] = useState<string>();
  const months = data.collections;
  const current =
    months?.find((m) => m.month === month) ?? months?.find((m) => m.month === data.today.slice(0, 7));
  const users = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const groups = useMemo(() => new Map(data.groups.map((g) => [g.id, g])), [data.groups]);
  const events = useMemo(() => new Map(data.events.map((e) => [e.id, e])), [data.events]);
  if (!current)
    return (
      <Card>
        <Text style={s.text}>Actualiza para consultar la recaudación.</Text>
      </Card>
    );
  const name = (id: string) => users.get(id)?.name || "Titular sin ficha";
  const title = (id: string) => data.plans.find((p) => p.code === id)?.title ?? id;
  const group = (t: Transfer) => groups.get(t.groupId)?.name ?? "Grupo";
  const entry = current.transfers.find((p) => p.id === selected);
  const slug = entry && groups.get(entry.groupId)?.slug;
  const payments = current.payments
    .flatMap((id) => events.get(id) ?? [])
    .filter((e) => filter === "all" || filter === e.plan);
  const transfers = orderTransfers(current, filter === "issues");
  const options = [
    { key: "all", label: "Todos los movimientos" },
    { key: "group", label: "Transferencias de grupos" },
    { key: "issues", label: "Diferencias por revisar" },
    ...data.plans.map((p) => ({ key: p.code, label: p.title })),
  ];
  return (
    <>
      <Card>
        <Eyebrow>Centro de recaudación</Eyebrow>
        <Choice
          selected={current.month}
          onPick={(key) => {
            choose(key);
            filterBy("all");
          }}
          hint="Buscar mes o año"
          items={months.map((m) => ({
            key: m.month,
            label: periodName(m.month) + (m.flagged ? " · Revisar" : ""),
          }))}
        />
        <Hero>
          <Eyebrow light>Total registrado</Eyebrow>
          <Text style={s.heroTitle}>{money(current.total)}</Text>
          <Text style={s.heroText}>
            Planes {money(current.individual)} · Grupos {money(current.groups)}
          </Text>
        </Hero>
        {data.plans.map((p) => (
          <Row key={p.code} title={p.title} value={money(current.amounts[p.code] ?? 0)} />
        ))}
        <View style={s.divider} />
        <Row title="Grupos conciliados" value={money(current.matched)} />
        {current.flagged > 0 ? (
          <>
            <Text style={s.fine}>Del total registrado, {money(current.flagged)} requieren revisión.</Text>
            <GhostButton label="Ver diferencias" onPress={() => filterBy("issues")} />
          </>
        ) : current.transfers.length > 0 ? (
          <Text style={s.small}>Todas las transferencias coinciden con los ingresos personales de SOMA.</Text>
        ) : null}
      </Card>
      <Card>
        <Eyebrow>Movimientos del mes</Eyebrow>
        <Choice selected={filter} onPick={filterBy} items={options} hint="Buscar servicio" />
        {["all", "group", "issues"].includes(filter) && current.transfers.length > 0 && (
          <>
            <Text style={s.title}>Transferencias · {transfers.length}</Text>
            {!transfers.length && <Text style={s.text}>Sin diferencias.</Text>}
            <Browse
              key={current.month + filter}
              items={transfers}
              label={(t) => group(t) + " " + t.name + " " + t.period}
              hint="Grupo o destinatario"
            >
              {(t) => (
                <Row
                  key={t.id}
                  title={group(t)}
                  detail={date(t.day) + " · " + t.name + "\n" + reconciliation[t.reconciliation]}
                  value={money(t.cents)}
                  open={() => select(t.id)}
                />
              )}
            </Browse>
          </>
        )}
        {!current.transfers.length && ["group", "issues"].includes(filter) && (
          <Text style={s.small}>Sin transferencias.</Text>
        )}
        {!["group", "issues"].includes(filter) && (
          <>
            <Text style={s.title}>Pagos · {payments.length}</Text>
            {!payments.length && <Text style={s.small}>Sin pagos para esta selección.</Text>}
            <Browse
              key={filter + current.month}
              items={payments}
              label={(e) => name(e.target) + " " + title(e.plan) + " " + e.reference}
              hint="Nombre, plan o referencia"
            >
              {(e) => (
                <Row
                  key={e.id}
                  title={name(e.target)}
                  detail={
                    title(e.plan) +
                    " · " +
                    date(e.recordedOn) +
                    "\nRef. " +
                    e.reference +
                    (e.discount ? " · Descuento " + money(e.discount) : "")
                  }
                  value={money(e.cents * (e.units ?? 1))}
                  open={users.has(e.target) ? () => open(e.target) : undefined}
                />
              )}
            </Browse>
          </>
        )}
      </Card>
      {entry && (
        <Sheet
          visible
          title={group(entry)}
          subtitle={"Gestión de " + periodName(entry.period)}
          onClose={() => select(undefined)}
        >
          <Hero>
            <Eyebrow light>Entrega del {date(entry.day)}</Eyebrow>
            <Text style={s.heroTitle}>{money(entry.cents)}</Text>
            <Text style={s.heroText}>{entry.name}</Text>
          </Hero>
          <Text style={entry.reconciliation === "matched" ? s.label : s.fine}>
            {reconciliation[entry.reconciliation]}
          </Text>
          <Text style={s.small}>Comparación con el ingreso personal vinculado en SOMA.</Text>
          <View style={s.divider} />
          <Eyebrow>Origen al cierre</Eyebrow>
          <Row title="Pagado por socios" value={money(entry.paid)} />
          <Row title="Anticipo de ahorros" value={money(entry.coveredSavings)} />
          <Row title="Anticipo del fondo" value={money(entry.coveredFund)} />
          <View style={s.divider} />
          <Row title="Pendiente de recuperar hoy" value={money(entry.outstanding)} />
          <Text style={s.small}>
            Los pagos posteriores reducen el anticipo pendiente. La entrega original se contabiliza una sola
            vez.
          </Text>
          {slug && <GhostButton label="Abrir configuración del grupo" onPress={() => onGroup(slug)} />}
        </Sheet>
      )}
    </>
  );
}
