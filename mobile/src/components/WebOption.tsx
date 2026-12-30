import { useState } from "react";
import { Image, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { money } from "../business/model";
import { pickImage } from "../business/pickImage";
import { brand } from "../brand";
import { s } from "../member/ui";
import { Field, FormError, GhostButton, PrimaryButton } from "../member/finance/kit";
import { webRequest, type WebQuote } from "../businessPricing";
import { FieldInput } from "./FieldInput";
import Tap from "./Tap";

export function WebOption({
  quote: q,
  previous,
  admin,
  instructions,
  instructionRevision,
  busy,
  confirm,
}: {
  quote: WebQuote;
  previous: string;
  admin?: string;
  instructions?: string;
  instructionRevision?: number;
  busy: boolean;
  confirm: (title: string, message: string, body: object, danger: boolean) => void;
}) {
  const [open, expand] = useState(false);
  const [reference, edit] = useState("");
  const [proof, attach] = useState("");
  const [error, fail] = useState("");
  const date = q.ends.split("-").reverse().join("/");
  const upgrade = q.kind === "upgrade",
    cancel = q.kind === "cancel";
  const label = upgrade ? "Añadir Web" : cancel ? "Retirar Web al vencer" : "Mantener Web";
  const details = upgrade
    ? money(q.cents) +
      " por " +
      q.days +
      (q.days === 1 ? " día" : " días") +
      " hasta el " +
      date +
      ". Gestión ya está cubierta."
    : cancel
      ? "La página seguirá disponible hasta el vencimiento del " +
        date +
        ". Después quedará oculta y conservarás su configuración."
      : "La página seguirá activa al renovar. No hay otro cobro hoy.";
  const next =
    "Próxima renovación de " +
    (cancel ? "Gestión" : "Gestión + Web") +
    " · " +
    money(q.renewal) +
    " por " +
    q.months +
    (q.months === 1 ? " mes" : " meses");
  const unavailable = upgrade && !admin && (!instructions?.trim() || !instructionRevision);
  function review() {
    const body = webRequest(q, previous, reference, admin);
    confirm(
      upgrade ? (admin ? "Registrar pago de Web" : "Enviar comprobante de Web") : label,
      details + "\n" + next + (upgrade ? "\nRef. " + reference.trim() : ""),
      upgrade && !admin ? { ...body, proof, instructionRevision } : body,
      cancel,
    );
  }
  return (
    <View style={{ borderRadius: 16, backgroundColor: "#F0ECF7", paddingHorizontal: 14 }}>
      <Tap
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        disabled={busy}
        onPress={() => expand(!open)}
        style={{ flexDirection: "row", gap: 9, alignItems: "center", minHeight: 54 }}
      >
        <Ionicons name="globe-outline" color="#684A88" size={22} />
        <Text style={[s.label, { flex: 1 }]}>{label}</Text>
        {upgrade && <Text style={s.label}>{money(q.cents)}</Text>}
        <Ionicons name={open ? "chevron-up" : "chevron-down"} color={brand.muted} size={17} />
      </Tap>
      {open && (
        <View style={{ gap: 12, paddingBottom: 14 }}>
          <Text style={s.text}>{details}</Text>
          <Text style={s.label}>{next}</Text>
          {unavailable ? (
            <Text style={s.text}>Pide a SOMA las instrucciones de pago antes de activar Web.</Text>
          ) : (
            <>
              {upgrade && (
                <>
                  {!admin && (
                    <Text selectable style={s.text}>
                      {instructions}
                    </Text>
                  )}
                  <Field label="Referencia del pago de Web">
                    <FieldInput
                      value={reference}
                      editable={!busy}
                      maxLength={100}
                      onChangeText={edit}
                      placeholder="Número del comprobante"
                    />
                  </Field>
                  {!admin && (
                    <>
                      {!!proof && (
                        <Image
                          resizeMode="contain"
                          style={{ width: "100%", height: 135 }}
                          source={{ uri: "data:image/jpeg;base64," + proof }}
                        />
                      )}
                      <GhostButton
                        label={proof ? "Cambiar comprobante" : "Adjuntar comprobante"}
                        disabled={busy}
                        onPress={async () => {
                          try {
                            fail("");
                            const photo = await pickImage("proof");
                            if (photo) attach(photo);
                          } catch {
                            fail("No se pudo abrir la imagen.");
                          }
                        }}
                      />
                      <FormError text={error} />
                    </>
                  )}
                </>
              )}
              <PrimaryButton
                busy={busy}
                disabled={upgrade && (!reference.trim() || (!admin && !proof))}
                label={upgrade ? "Revisar pago de Web" : label}
                onPress={review}
              />
            </>
          )}
        </View>
      )}
    </View>
  );
}
