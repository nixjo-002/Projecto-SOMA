import React, { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { FieldInput } from "../FieldInput";
import { api } from "../../api";
import { brand } from "../../brand";
import { onlyDigits } from "../../access/model";
import { passwordReady } from "../../passwordRules";
import { AccessShell, ErrorText, Notice, PrimaryButton } from "./kit";
import { NO_AUTOFILL } from "./noAutofill";
import { CodeInput, NewPasswordFields, ResendCode } from "./AccessFields";

// «¿Olvidaste tu contraseña?» en la app: lo mismo que /recuperar en la web
// (docs/activacion-de-cuentas.md). La cédula pide un código de 6 números por WhatsApp
// (auth/recover-request); con el código se elige la contraseña nueva (auth/recover-verify).
// El backend pone los límites (1 por minuto, 5 al día, 5 intentos) y valida la contraseña.
// Cambiarla no desvincula el celular: la huella o el PIN siguen sirviendo.

type Sent = { phoneHint: string; resendAt: number };

export default function RecoverPassword({ initialCedula, onDone, onBack }: { initialCedula: string; onDone: (cedula: string) => void; onBack: () => void }) {
  const [cedula, setCedula] = useState(/^\d{10}$/.test(initialCedula.trim()) ? initialCedula.trim() : "");
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function request() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ phoneHint?: string }>("auth/recover-request", null, { cedula });
      setSent({ phoneHint: result.phoneHint || "", resendAt: Date.now() + 60_000 });
      if (sent) setNotice("Te enviamos un código nuevo.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos enviar el código.");
    } finally {
      setBusy(false);
    }
  }

  async function reset(code: string, password: string) {
    setBusy(true);
    setError("");
    try {
      await api("auth/recover-verify", null, { cedula, otp: code, newPassword: password });
      onDone(cedula);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cambiar tu contraseña.");
      setBusy(false);
    }
  }

  if (!sent) {
    const ready = /^\d{10}$/.test(cedula) && !busy;
    return (
      <AccessShell icon="key-outline" title="Recupera tu contraseña" subtitle="Te enviamos un código por WhatsApp al número de tu cuenta." onBack={onBack}>
        <Text style={st.label}>Cédula</Text>
        <FieldInput
          {...NO_AUTOFILL}
          accessibilityLabel="Cédula"
          value={cedula}
          onChangeText={(v) => setCedula(onlyDigits(v, 10))}
          keyboardType="number-pad"
          maxLength={10}
          editable={!busy}
          placeholder="Tu número de cédula"
          onSubmitEditing={() => ready && void request()}
        />
        <ErrorText text={error} />
        <PrimaryButton label="Enviarme el código" icon="logo-whatsapp" busy={busy} disabled={!ready} onPress={() => void request()} />
        <Text style={st.hint}>¿Nunca cambiaste tu contraseña? Entonces es tu número de cédula.</Text>
      </AccessShell>
    );
  }

  return <ResetStep key={sent.resendAt} sent={sent} cedula={cedula} busy={busy} error={error} notice={notice} onResend={() => void request()} onReset={(code, password) => void reset(code, password)} onBack={() => { setError(""); setSent(null); }} />;
}

function ResetStep({ sent, cedula, busy, error, notice, onResend, onReset, onBack }: {
  sent: Sent;
  cedula: string;
  busy: boolean;
  error: string;
  notice: string;
  onResend: () => void;
  onReset: (code: string, password: string) => void;
  onBack: () => void;
}) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const ready = code.length === 6 && passwordReady(password, confirm, cedula) && !busy;
  return (
    <AccessShell
      icon="logo-whatsapp"
      title="Revisa tu WhatsApp"
      subtitle={`Te enviamos un código de 6 números${sent.phoneHint ? ` al WhatsApp terminado en ${sent.phoneHint}` : ""}. Vence en 15 minutos.`}
      onBack={onBack}
    >
      <Notice text={notice} />
      <CodeInput value={code} onChange={(v) => setCode(onlyDigits(v))} />
      <NewPasswordFields
        cedula={cedula}
        password={password}
        confirm={confirm}
        setPassword={setPassword}
        setConfirm={setConfirm}
        onSubmit={() => ready && onReset(code, password)}
      />
      <ErrorText text={error} />
      <PrimaryButton label="Cambiar mi contraseña" icon="checkmark" busy={busy} disabled={!ready} onPress={() => onReset(code, password)} />
      <Text style={st.hint}>Nadie de SOMA te pedirá este código.</Text>
      <ResendCode at={sent.resendAt} busy={busy} onResend={onResend} />
    </AccessShell>
  );
}

const st = StyleSheet.create({
  label: { color: brand.ink, fontSize: 14, fontWeight: "700", marginTop: 4 },
  hint: { color: brand.muted, fontSize: 14, lineHeight: 20, textAlign: "center" },
});
