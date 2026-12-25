import React from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../brand";
import Tap from "../components/Tap";
import { money } from "./format";
import { Bar, BigMoney, Card, Dot, Eyebrow, Hero, Row, s } from "./ui";
import type { MemberCloseout } from "./types";

const methods: Record<string, string> = {
  cash: "En efectivo", transfer: "Por transferencia", fund: "Pagó valores pendientes", other: "Otro medio",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, toggle] = React.useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Tap accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => toggle(!open)}
        style={[s.row, { minHeight: 48 }]}>
        <Text style={[s.label, { flex: 1, color: brand.forest }]}>{title}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={brand.forest} />
      </Tap>
      {open && children}
    </View>
  );
}

export function CloseoutReceipt({ closeout: c }: { closeout: MemberCloseout }) {
  const receipt = c.receipt;
  return (
    <>
      <Hero>
        <Eyebrow light>Tu cierre del año {c.year}</Eyebrow>
        <Text style={s.heroText}>Te corresponden</Text>
        <BigMoney value={c.entitlement} light size={44} />
        <Bar pct={c.deliveredPct} />
        <Row><Text style={[s.heroText, { flex: 1 }]}>Entregado</Text><Text style={s.heroText}>{money(c.paid)}</Text></Row>
        <Row><Text style={[s.heroText, { flex: 1 }]}>Por recibir</Text><Text style={s.heroText}>{money(c.remaining)}</Text></Row>
      </Hero>
      <Card style={{ gap: 4, paddingVertical: 8 }}>
        <Section title="Desglose del cierre">
          {c.lines.map(line => (
            <Row key={line.key}>
              <Dot color={line.color} />
              <Text style={[s.text, { flex: 1 }]}>{line.label}</Text>
              <Text style={s.amount}>{money(line.amount)}</Text>
            </Row>
          ))}
          {!!c.note && <Text style={s.text}>{c.note}</Text>}
        </Section>
        {receipt && <Section title="De dónde sale cada dólar">
          {receipt.steps.map(step => (
            <View key={step.key} style={{ gap: 5 }}>
              <Row>
                <Text style={[s.label, { flex: 1 }]}>{step.label}</Text>
                <Text style={[s.amount, step.delta < 0 && { color: "#9F1239" }]}>
                  {step.delta < 0 ? "−" : "+"}{money(Math.abs(step.delta))}
                </Text>
              </Row>
              <View style={{ height: 10, borderRadius: 5, backgroundColor: brand.paper, overflow: "hidden" }}>
                <View style={{ height: 10, borderRadius: 5, left: `${step.left}%`, width: `${step.width}%`,
                  backgroundColor: step.delta < 0 ? "#E11D48" : step.color }} />
              </View>
              {!!step.note && <Text style={s.small}>{step.note}</Text>}
            </View>
          ))}
          <View style={s.divider} />
          <Row><Text style={[s.label, { flex: 1 }]}>Total</Text><Text style={s.amount}>{money(receipt.total)}</Text></Row>
          {receipt.buckets.map(b => (
            <Row key={b.key}>
              <Dot color={b.color} />
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{b.label}</Text>
                <Text style={s.small}>{b.key === "extra" ? "Se entrega completo" : "Pasa por las normas"}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={s.amount}>{money(b.contributed)}</Text>
                <Text style={s.small}>Ganó {money(b.earned)}</Text>
              </View>
            </Row>
          ))}
        </Section>}
        {!!c.interestLines.length && <Section title="¿Por qué recibes ese interés?">
          {c.interestLines.map((line, i) => <Text key={i} style={s.text}>{line}</Text>)}
        </Section>}
      </Card>
      {!!c.payouts?.length && <Card>
        <Eyebrow>Lo que ya recibiste</Eyebrow>
        {c.payouts.map((payment, i) => (
          <Row key={i}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{methods[payment.method] ?? methods.other}</Text>
              <Text style={s.small}>{new Date(payment.paidAt).toLocaleDateString("es-EC", {
                timeZone: "America/Guayaquil", day: "numeric", month: "long", year: "numeric",
              })}</Text>
            </View>
            <Text style={s.amount}>{money(payment.amount)}</Text>
          </Row>
        ))}
      </Card>}
    </>
  );
}
