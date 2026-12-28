import { useState } from "react";
import { Text, View } from "react-native";
import { api, type Session } from "../api";
import { Card, Eyebrow, s } from "../member/ui";
import { Chips, DateField, Field, FormError, GhostButton, PrimaryButton } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { type Campaign, type editor, webSettings } from "./catalog";
import { money, type Product } from "./model";

type Result = { name: string; cost: number; price: number; sale: number; minimum: number; valid: boolean };
type Props = {
  draft: ReturnType<typeof editor>;
  products: Product[];
  ids: string[];
  change: (value?: Campaign) => void;
  busy: boolean;
  today: string;
  session: Session;
};
export function CampaignEditor({ draft, products, ids, change, busy, today, session }: Props) {
  const [report, show] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [checking, wait] = useState(false);
  const c = draft.profile.campaign;
  const disabled = busy || checking;
  function update(value?: Campaign) {
    show([]);
    setError("");
    change(value);
  }
  if (!c)
    return (
      <Card>
        <Eyebrow>Promociones</Eyebrow>
        <Text style={s.title}>Una oferta para tu tienda</Text>
        <Text style={s.text}>
          Programa un descuento, ofrece un cupón o combina productos. Solo se admite una campaña a la vez.
        </Text>
        <PrimaryButton
          label="Crear promoción"
          disabled={disabled || !ids.length}
          onPress={() =>
            update({
              kind: "auto",
              percent: 10,
              margin: 20,
              products: [],
              code: "",
              start: today,
              end: today,
            })
          }
        />
        {!ids.length && <Text style={s.small}>Incluye al menos una ficha en Productos.</Text>}
      </Card>
    );
  const patch = (values: Partial<Campaign>) => update({ ...c, ...values });
  async function review() {
    wait(true);
    setError("");
    show([]);
    try {
      const { listings } = webSettings(draft, ids, products);
      show(await api<Result[]>("business/catalog-offer", session, { campaign: c, listings }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Card>
        <Eyebrow>
          Promociones · {today > c.end ? "Finalizada" : today < c.start ? "Programada" : "Vigente al guardar"}
        </Eyebrow>
        <Chips
          items={[
            { key: "auto", label: "Automática" },
            { key: "coupon", label: "Cupón" },
            { key: "combo", label: "Combo" },
          ]}
          selected={c.kind}
          onPick={(kind) => {
            if (!disabled && kind !== c.kind) patch({ kind: kind as Campaign["kind"], code: "" });
          }}
        />
        <Text style={s.small}>
          {c.kind === "coupon"
            ? "Comparte el código con tus clientes. No aparece en la tienda."
            : c.kind === "combo"
              ? "Se aplica al llevar la misma cantidad de cada producto elegido. Si falta uno, se cobra el precio habitual."
              : "La tienda muestra el precio rebajado durante la vigencia."}
        </Text>
        {c.kind === "coupon" && (
          <Field label="Código de 4 a 20 caracteres">
            <BusinessInput
              accessibilityLabel="Cupón"
              editable={!disabled}
              autoCapitalize="characters"
              autoCorrect={false}
              value={c.code}
              maxLength={20}
              placeholder="CASA20"
              onChangeText={(code) => patch({ code: code.toUpperCase().trim() })}
            />
          </Field>
        )}
        {(["percent", "margin"] as const).map((key) => {
          const label = key === "percent" ? "Descuento · 1 a 90 %" : "Margen mínimo · 0 a 99 %";
          return (
            <Field key={key} label={label}>
              <BusinessInput
                editable={!disabled}
                accessibilityLabel={label}
                keyboardType="number-pad"
                maxLength={2}
                value={c[key] < 0 ? "" : String(c[key])}
                onChangeText={(value) => patch({ [key]: /^\d+$/.test(value) ? Number(value) : -1 })}
              />
            </Field>
          );
        })}
        <Text style={s.label}>Productos incluidos · {c.products.length}</Text>
        <View pointerEvents={disabled ? "none" : "auto"} style={{ gap: 8 }}>
          {ids.map((id) => (
            <Chips
              key={id}
              items={[{ key: id, label: products.find((p) => p.id === id)?.name ?? "Producto" }]}
              selected={c.products.includes(id) ? id : undefined}
              onPick={() =>
                patch({
                  products: c.products.includes(id)
                    ? c.products.filter((x) => x !== id)
                    : [...c.products, id],
                })
              }
            />
          ))}
          {c.products.some((id) => !ids.includes(id)) && (
            <GhostButton
              label="Retirar fichas fuera del catálogo"
              onPress={() => patch({ products: c.products.filter((id) => ids.includes(id)) })}
            />
          )}
        </View>
      </Card>
      <Card>
        <Eyebrow>Vigencia · Ecuador continental</Eyebrow>
        <Text style={s.small}>
          Cuenta el día en que se solicita el pedido, incluidos el primer y último día de la campaña. La vista
          previa simula la oferta aunque sea futura.
        </Text>
        <View pointerEvents={disabled ? "none" : "auto"} style={{ gap: 8 }}>
          <Text style={s.label}>Desde</Text>
          <DateField
            value={c.start}
            today={today}
            onChange={(start) => patch({ start, end: c.end < start ? start : c.end })}
          />
          <Text style={s.label}>Hasta</Text>
          <DateField value={c.end} today={today} min={c.start} onChange={(end) => patch({ end })} />
        </View>
      </Card>
      <Card>
        <Eyebrow>Rentabilidad por unidad</Eyebrow>
        <Text style={s.small}>
          Para una unidad contamos las tandas completas y el empaque. Usamos el último precio registrado para
          el mismo proveedor y tamaño de paquete. Revisamos el margen de nuevo al recibir el pedido.
        </Text>
        <PrimaryButton
          label="Comprobar margen"
          busy={checking}
          disabled={busy}
          onPress={() => void review()}
        />
        <FormError text={error} />
        {report.map((r, i) => (
          <View key={i} style={{ gap: 4 }}>
            <Text style={s.label}>
              {r.name} · {r.valid ? "Cumple" : "Revisar"}
            </Text>
            <Text style={s.text}>
              {money(r.price)} → {money(r.sale)} · Costo {money(r.cost)}
            </Text>
            <Text style={s.small}>
              Mínimo {money(r.minimum)} ·{" "}
              {r.sale
                ? "Margen " + (((r.sale - r.cost) * 100) / r.sale).toFixed(1) + " %"
                : "Precio inválido"}
            </Text>
          </View>
        ))}
        <GhostButton label="Retirar promoción del borrador" disabled={disabled} onPress={() => update()} />
      </Card>
    </>
  );
}
