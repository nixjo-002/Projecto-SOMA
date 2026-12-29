import { useState } from "react";
import { Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Tap from "../components/Tap";
import { money } from "./format";
import { Row, s } from "./ui";

export function FineReceipt({ fine, base = 0, pending = false, preview = false }: {
  fine: number;
  base?: number;
  pending?: boolean;
  preview?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!(fine > 0)) return null;
  const tone = pending ? "#87450F" : "#226043";
  return (
    <View style={{ marginTop: 4, paddingHorizontal: 10, backgroundColor: pending ? "#FFF4DF" : "#ECF5EE", borderRadius: 12 }}>
      <Tap accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen(value => !value)}>
        <Row style={{ minHeight: 44 }}>
          <Text style={[s.label, { color: tone, flex: 1 }]}>
            {preview ? "Multa por aplicar" : pending ? "Multa pendiente" : "Multa pagada"} · {money(fine)}
          </Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} color={tone} size={16} />
        </Row>
      </Tap>
      {open && <View style={{ gap: 5, paddingBottom: 10 }}>
        {base > 0 ? <>
          <Row><Text style={[s.small, { flex: 1 }]}>{pending ? "Saldo sin multa" : "Abono sin multa"}</Text><Text style={s.text}>{money(base)}</Text></Row>
          <Row><Text style={[s.small, { flex: 1 }]}>Multa</Text><Text style={s.text}>{money(fine)}</Text></Row>
          <Row><Text style={[s.label, { flex: 1 }]}>{pending ? "Total pendiente" : preview ? "Total por aplicar" : "Total aplicado"}</Text><Text style={s.label}>{money((Math.round(base * 100) + Math.round(fine * 100)) / 100)}</Text></Row>
        </> : <Text style={s.small}>{pending ? "Importe registrado. No genera más recargos diarios." : preview ? "Se aplicará solo a la multa." : "Este importe se aplicó por completo a la multa."}</Text>}
      </View>}
    </View>
  );
}
