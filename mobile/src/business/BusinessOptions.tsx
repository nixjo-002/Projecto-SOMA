import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { api, type Session } from "../api";
import { Sheet, PrimaryButton, FormError } from "../member/finance/kit";
import { s } from "../member/ui";
import type { Stock } from "./inventory";

export function Option({
  title,
  hint,
  value,
  change,
  busy,
}: {
  title: string;
  hint: string;
  value: boolean;
  change: (next: boolean) => void;
  busy: boolean;
}) {
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.label}>{title}</Text>
        <Text style={s.small}>{hint}</Text>
      </View>
      <Switch accessibilityLabel={title} disabled={busy} value={value} onValueChange={change} />
    </View>
  );
}

export function BusinessOptions({
  session,
  stock,
  close,
  saved,
}: {
  session: Session;
  stock: Stock;
  close: () => void;
  saved: (review: boolean) => void;
}) {
  const [initial] = useState(stock);
  const [enabled, enable] = useState(initial.inventoryMode !== "off");
  const [flexible, choose] = useState(
    initial.inventoryMode === "off" ? !initial.inventoryStrict : initial.inventoryMode !== "strict",
  );
  const [manualProducts, manual] = useState(!!initial.manualProducts);
  const [busy, saving] = useState(false);
  const [error, fail] = useState("");
  const inventoryMode = enabled ? (flexible ? "flexible" : "strict") : "off";
  async function save() {
    if (initial.inventoryMode === inventoryMode && !!initial.manualProducts === manualProducts)
      return close();
    saving(true);
    try {
      await api("business/options", session, { version: initial.version, inventoryMode, manualProducts });
      saved(enabled && initial.inventoryMode === "off");
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo guardar.");
      saving(false);
    }
  }
  return (
    <Sheet
      visible
      busy={busy}
      title="Cómo trabajo"
      subtitle="Estos ajustes se aplican a todo tu negocio."
      onClose={close}
    >
      <Option
        title="Controlar inventario"
        value={enabled}
        change={enable}
        busy={busy}
        hint={
          enabled
            ? "Las compras suman ingredientes y las preparaciones los descuentan."
            : "Oculta las existencias y pausa los movimientos. Las compras y ventas siguen en caja. Al volver, revisa las cantidades guardadas."
        }
      />
      {enabled && (
        <Option
          title="Elegir en cada preparación"
          value={flexible}
          change={choose}
          busy={busy}
          hint={
            flexible
              ? "Puedes iniciar un pedido con el costo de la receta aunque no hayas registrado la compra."
              : "Para empezar un pedido debes tener suficientes ingredientes registrados."
          }
        />
      )}
      {enabled && initial.inventoryMode === "off" && (
        <Text style={s.small}>
          Al reactivar podrás revisar las cantidades
          {initial.pausedAt ? " guardadas el " + initial.pausedAt : ""}. Las compras y ventas de la pausa no
          se sumarán ni descontarán.
        </Text>
      )}
      <View style={s.divider} />
      <Option
        title="Crear productos sin receta"
        value={manualProducts}
        change={manual}
        busy={busy}
        hint="Para venta directa. Indicas el costo al vender. Los productos ya creados se conservan."
      />
      <FormError text={error} />
      <PrimaryButton label="Guardar ajustes" busy={busy} onPress={save} />
    </Sheet>
  );
}
