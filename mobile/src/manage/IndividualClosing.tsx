import { useState } from "react";
import { Text } from "react-native";
import { Card, Eyebrow, s } from "../member/ui";
import { money, longDay, periodName } from "../member/format";
import { Note, Field, DateField, TextBox, PrimaryButton, GhostButton } from "../member/finance/kit";
import { Option } from "./DirectoryKit";
import { match, toggle } from "./roster";
import { Amount, type Flow } from "./ClosingKit";
import { availableActions, total, type Individual } from "./closing";
type Simulation = {
  revision: string;
  applied: number;
  favorBefore: number;
  debtBefore: number;
  lentSavings: number;
  bySourceUser: Record<string, number>;
  touchedTargets: { id: string; covered: number; fine: number }[];
};
type Guarantee = {
  revision: string;
  plan: {
    guarantorName: string;
    debt: number;
    fromMember: number;
    fromGuarantor: number;
    stillOwed: number;
    lentSavings: number;
  };
};
const actions: Record<string, string> = {
  delete_pending_fees: "Omisión de cargos",
  waive_interest: "Interés perdonado",
  settle_savings: "Pago con ahorros",
  consolidate_loan_capital: "Capital consolidado",
};
export function IndividualClosing({
  data: d,
  flow: f,
  id,
  changeDay,
}: {
  data: Individual;
  flow: Flow;
  id: string;
  changeDay: (v: string) => void;
}) {
  const [charges, pick] = useState<string[]>([]);
  const [today] = useState(() => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10));
  const [people, add] = useState<string[]>([]);
  const [query, search] = useState("");
  const [plan, show] = useState<Simulation>();
  const [aval, review] = useState<Guarantee>();
  const { page, go, call, confirm } = f;
  const { day } = d;
  const selected = d.charges.filter((c) => charges.includes(c.id));
  const due = d.charges.filter((c) => c.day && c.day < day);
  const body = { day, charges, people };
  const choices = availableActions(selected);
  const who = (uid: string) => (uid === id ? d.name : (d.people.find((p) => p.id === uid)?.name ?? "Otro socio"));
  if (page === "history")
    return (
      <>
        <Eyebrow>Historial de ajustes</Eyebrow>
        {d.history.map((h) => (
          <Card key={h.id}>
            <Text style={s.label}>{actions[h.type] || "Ajuste"}</Text>
            <Text style={s.small}>
              {longDay(h.at.slice(0, 10))}
              {h.undone ? " · Deshecho" : ""}
            </Text>
            {!h.undone && actions[h.type] && (
              <GhostButton
                label="Deshacer ajuste"
                onPress={() =>
                  confirm(
                    "¿Deshacer este ajuste?",
                    d.name +
                      " · " +
                      actions[h.type] +
                      ". Se restaurarán los cargos afectados si siguen sin cambios.",
                    "undo",
                    { day, action: h.id },
                    "Deshacer",
                  )
                }
              />
            )}
          </Card>
        ))}
      </>
    );
  if (page === "aval" && aval) {
    const a = aval.plan;
    return (
      <>
        <Eyebrow>Aval · {a.guarantorName}</Eyebrow>
        <Card>
          <Amount label="Deuda actual" value={a.debt} />
          <Amount label={d.name} value={a.fromMember} />
          <Amount label={a.guarantorName} value={a.fromGuarantor} />
          <Amount label="Sin cubrir" value={a.stillOwed} />
        </Card>
        <PrimaryButton
          disabled={!a.fromGuarantor}
          label="Aplicar con aval"
          onPress={() =>
            confirm(
              "¿Usar el ahorro del aval?",
              money(a.fromMember) +
                " de " +
                d.name +
                " y " +
                money(a.fromGuarantor) +
                " de " +
                a.guarantorName +
                ". Se solicitará el aviso al aval.",
              "aval",
              { revision: aval.revision },
              "Aplicar",
            )
          }
        />
      </>
    );
  }
  if (page === "people")
    return (
      <>
        <Note>
          Marca únicamente a quienes hayan autorizado usar sus ahorros. Se revisará el aporte de cada uno antes de
          aplicar.
        </Note>
        <TextBox placeholder="Buscar socio" value={query} onChangeText={search} />
        <PrimaryButton label={"Volver a cargos · " + people.length + " adicionales"} onPress={() => go("back")} />
        {d.people
          .filter((p) => match(p.name, query))
          .map((p) => (
            <Option
              key={p.id}
              title={p.name}
              checked={people.includes(p.id)}
              onPress={() => add(toggle(people, p.id))}
            />
          ))}
      </>
    );
  if (page === "preview" && plan)
    return (
      <>
        <Eyebrow>Ahorro que se usará</Eyebrow>
        <Card>
          <Amount label="Disponible" value={plan.favorBefore} />
          {!!plan.lentSavings && <Amount label="Excluido por estar prestado" value={plan.lentSavings} />}
          {Object.entries(plan.bySourceUser).map(([uid, v]) => (
            <Amount key={uid} label={who(uid)} value={v} />
          ))}
          <Amount label="Disponible después" value={plan.favorBefore - plan.applied} />
        </Card>
        <Eyebrow>Cargos cubiertos</Eyebrow>
        <Card>
          {plan.touchedTargets.map((t) => {
            const c = selected.find((r) => r.id === t.id);
            return (
              <Amount
                key={t.id}
                label={[
                  c?.label,
                  c?.period,
                  t.fine ? "incluye " + money(t.fine) + " de multa" : "",
                  c && c.amount > t.covered ? "parcial" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                value={t.covered}
              />
            );
          })}
          <Amount label="Pendiente de la selección" value={plan.debtBefore - plan.applied} />
        </Card>
        {plan.applied > 0 ? (
          <PrimaryButton
            label={"Usar " + money(plan.applied)}
            onPress={() =>
              confirm(
                "¿Aplicar " + money(plan.applied) + "?",
                d.name +
                  " · Se descontará el ahorro indicado para pagar estos cargos. El estado del socio no cambia.",
                "settle",
                { ...body, revision: plan.revision },
                "Aplicar ahorro",
              )
            }
          />
        ) : (
          <Note>No hay ahorro disponible para estos cargos.</Note>
        )}
      </>
    );
  if (page === "charges")
    return (
      <>
        <Eyebrow>Elige en orden de pago · {longDay(day)}</Eyebrow>
        <Card>
          {d.charges.map((c) => (
            <Option
              key={c.id}
              title={c.label + " · " + money(c.amount)}
              sub={[
                c.period,
                c.day && c.day < day ? "Vencido" : c.day && longDay(c.day),
                c.fine ? "Incluye multa de " + money(c.fine) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              checked={charges.includes(c.id)}
              onPress={() => pick(toggle(charges, c.id))}
            />
          ))}
        </Card>
        {!!d.people.length && (
          <Option
            title={people.length ? "Ahorros adicionales · " + people.length : "Incluir ahorro de otro socio"}
            sub={people.map(who).join(", ") || "Opcional"}
            onPress={() => go("people")}
          />
        )}
        <PrimaryButton
          disabled={!charges.length || f.busy}
          label={"Revisar selección · " + money(total(selected))}
          onPress={() =>
            call<Simulation>("settle-preview", body, (r) => {
              show(r);
              go("preview");
            })
          }
        />
        {!people.length && choices.omit && (
          <GhostButton
            label="Omitir cargos sin pagar"
            onPress={() =>
              confirm(
                "¿Omitir los cargos seleccionados?",
                d.name + " · Se conservan los abonos y las multas acumuladas. No se usará ahorro.",
                "omit",
                { day, charges },
                "Omitir",
              )
            }
          />
        )}
        {!people.length && choices.waive && (
          <GhostButton
            label="Perdonar interés"
            onPress={() =>
              confirm(
                "¿Perdonar interés?",
                d.name + " · Se condonará el interés pendiente de los cargos elegidos.",
                "waive",
                { day, charges, loan: selected[0].loan },
                "Perdonar",
              )
            }
          />
        )}
        {!people.length && choices.consolidate && (
          <GhostButton
            label="Unir todo el capital futuro del préstamo"
            onPress={() =>
              confirm(
                "¿Consolidar todo el capital futuro?",
                d.name +
                  " · Se unirá todo el capital futuro pendiente del préstamo en un cargo al " +
                  longDay(day) +
                  ", incluso las cuotas sin marcar.",
                "consolidate",
                { day, charges, loan: selected[0].loan },
                "Consolidar",
              )
            }
          />
        )}
      </>
    );
  return (
    <>
      <Field label="Fecha de corte">
        <DateField
          today={today}
          value={day}
          onChange={changeDay}
        />
      </Field>
      <Card>
        <Eyebrow>Ahorro registrado</Eyebrow>
        <Amount label="Cuotas" value={d.fee} />
        {!!d.agasajo && <Amount label="Agasajo" value={d.agasajo} />}
        <Text style={s.small}>Solo se usan cuotas pagadas y libres. Se aplica primero el ahorro del socio.</Text>
      </Card>
      {d.charges.length ? (
        <>
          <Card>
            <Eyebrow>Por pagar</Eyebrow>
            <Amount label="Vencido" value={total(due)} />
            <Amount label="Por vencer o sin fecha" value={total(d.charges) - total(due)} />
            {!!d.charges.some((c) => c.fine > 0) && (
              <Amount label="Multas ya incluidas" value={d.charges.reduce((n, c) => n + c.fine, 0)} />
            )}
          </Card>
          <PrimaryButton label="Elegir cargos" onPress={() => go("charges")} />
        </>
      ) : (
        <Note>Sin cargos pendientes al corte.</Note>
      )}
      {!!d.months.length && (
        <Text style={s.small}>
          Meses con atraso según el grupo al día de hoy · {d.months.map((m) => periodName(m.period)).join(", ")}
        </Text>
      )}
      {!!d.history.length && (
        <Option title="Historial de ajustes" icon="time-outline" onPress={() => go("history")} />
      )}
      {f.admin && !!d.charges.length && (
        <Option
          title="Consultar aval"
          sub="Usa el saldo actual del grupo"
          onPress={() =>
            call<Guarantee>("aval-preview", {}, (r) => {
              if (!r.plan) return f.fail("Sin aval disponible.");
              review(r);
              go("aval");
            })
          }
        />
      )}
      {f.admin && d.status === "suspended" && (
        <Option
          title="Enviar informe al socio"
          onPress={() =>
            confirm("¿Enviar el informe?", d.name + " recibirá el resumen por WhatsApp.", "report", {}, "Enviar")
          }
        />
      )}
    </>
  );
}
