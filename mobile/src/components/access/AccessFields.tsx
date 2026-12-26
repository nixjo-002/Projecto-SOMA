import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, type TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand } from "../../brand";
import { countdown } from "../../access/model";
import { passwordChecks, PASSWORD_MIN_LENGTH } from "../../passwordRules";
import { FieldInput } from "../FieldInput";
import Tap from "../Tap";
import { LinkButton } from "./kit";
import { NO_AUTOFILL } from "./noAutofill";

export function PasswordInput({ value, onChange, onSubmit, label = "Contraseña", placeholder = "Tu contraseña", inputRef, next }: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  label?: string;
  placeholder?: string;
  inputRef?: React.Ref<TextInput>;
  next?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <View>
      <FieldInput
        {...NO_AUTOFILL}
        ref={inputRef}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        style={s.secret}
        placeholder={placeholder}
        returnKeyType={next ? "next" : "done"}
        submitBehavior={next ? "submit" : "blurAndSubmit"}
        onSubmitEditing={onSubmit}
      />
      <Tap accessibilityRole="button" accessibilityLabel={`${show ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`} onPress={() => setShow(!show)} style={s.eye}>
        <Ionicons name={show ? "eye-off-outline" : "eye-outline"} size={22} color={show ? brand.forest : brand.muted} />
      </Tap>
    </View>
  );
}

export function NewPasswordFields({ cedula, password, confirm, setPassword, setConfirm, onSubmit }: {
  cedula: string;
  password: string;
  confirm: string;
  setPassword: (v: string) => void;
  setConfirm: (v: string) => void;
  onSubmit: () => void;
}) {
  const repeat = useRef<TextInput>(null);
  return (
    <View style={s.fields}>
      <View style={s.group}>
        <Text style={s.label}>Contraseña nueva</Text>
        <PasswordInput label="Contraseña nueva" placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`} value={password} onChange={setPassword} next onSubmit={() => repeat.current?.focus()} />
      </View>
      <View style={s.group}>
        <Text style={s.label}>Confirma tu contraseña</Text>
        <PasswordInput inputRef={repeat} label="Confirmación de contraseña" placeholder="Escríbela otra vez" value={confirm} onChange={setConfirm} onSubmit={onSubmit} />
      </View>
      <View style={s.group}>
        {passwordChecks(password, confirm, cedula).map(({ id, ok, label }) => (
          <View key={id} accessible accessibilityLabel={`${ok ? "Cumplido" : "Pendiente"}. ${label}`} style={s.check}>
            <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={18} color={ok ? brand.forest : brand.muted} />
            <Text style={[s.rule, ok && s.done]}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function CodeInput({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  return (
    <View style={s.group}>
      <Text style={s.label}>Código de 6 números</Text>
      <FieldInput
        {...NO_AUTOFILL}
        accessibilityLabel="Código de 6 números"
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        maxLength={6}
        autoFocus
        invalid={invalid}
        style={s.code}
      />
    </View>
  );
}

export function ResendCode({ at, onResend, busy }: { at: number; onResend: () => void; busy: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (now >= at) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(at - now, 1000));
    return () => clearTimeout(timer);
  }, [at, now]);
  if (now < at) return <Text style={s.wait}>Podrás pedir otro código en {countdown((at - now) / 1000)}</Text>;
  return busy ? null : <LinkButton label="Enviarme otro código" icon="refresh" onPress={onResend} />;
}

const s = StyleSheet.create({
  fields: { gap: 16 },
  group: { gap: 7 },
  label: { color: brand.ink, fontSize: 14, fontWeight: "700" },
  secret: { paddingRight: 52 },
  eye: { position: "absolute", right: 0, top: 0, bottom: 0, width: 48, alignItems: "center", justifyContent: "center" },
  check: { flexDirection: "row", alignItems: "center", gap: 8 },
  rule: { flex: 1, fontSize: 14, lineHeight: 20, color: brand.muted },
  done: { color: brand.forest },
  code: { minHeight: 56, fontSize: 22, fontWeight: "700", letterSpacing: 6, textAlign: "center" },
  wait: { color: brand.muted, fontSize: 14, fontWeight: "600", textAlign: "center", fontVariant: ["tabular-nums"] },
});
