import React, { useState } from "react";
import { passwordReady } from "../passwordRules";
import { NewPasswordFields } from "./access/AccessFields";
import { AccessShell, ErrorText, LinkButton, PrimaryButton } from "./access/kit";

// Nuevo acceso (docs/activacion-de-cuentas.md, dic 2026): la primera vez —o después de que la
// administración la restablece— la contraseña es la cédula. El login responde
// ACTIVATION_REQUIRED y aquí el socio crea la suya; luego la app entra sola.
export default function CreatePasswordScreen({ cedula, busy, error, onSubmit, onCancel, submitLabel = "Guardar y entrar", cancelLabel = "Volver al ingreso" }: {
  cedula: string;
  busy: boolean;
  error: string;
  onSubmit: (newPassword: string) => void;
  onCancel: () => void;
  submitLabel?: string;
  cancelLabel?: string;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const ready = passwordReady(password, confirm, cedula) && !busy;
  return (
    <AccessShell icon="shield-checkmark-outline" title="Crea tu contraseña" subtitle="Entraste con tu cédula. Elige una contraseña que solo tú sepas.">
      <NewPasswordFields
        cedula={cedula}
        password={password}
        confirm={confirm}
        setPassword={setPassword}
        setConfirm={setConfirm}
        onSubmit={() => ready && onSubmit(password)}
      />
      <ErrorText text={error} />
      <PrimaryButton label={submitLabel} disabled={!ready} busy={busy} onPress={() => onSubmit(password)} />
      <LinkButton label={cancelLabel} onPress={onCancel} />
    </AccessShell>
  );
}
