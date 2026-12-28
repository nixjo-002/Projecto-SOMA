import { useState } from "react";
import { View, Text } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { brand, typography, radius } from "../brand";
import { Card, s } from "../member/ui";
import { PrimaryButton, GhostButton, FormError } from "../member/finance/kit";
import { BusinessInput } from "./BusinessInput";
import { type Inquiry, inquiryLabel, type groupRequests } from "./catalog";
import { money, type Workshop } from "./model";
import { palette, initials } from "./panelIdentity";
import { Details } from "./Details";
import { ItemAction } from "./ItemAction";
import { deliveryHint } from "./requestPlan";
import Tap from "../components/Tap";

export function RequestInbox({
  groups,
  data,
  today,
  busy,
  dirty,
  enabled,
  error,
  notice,
  refresh,
  review,
  archive,
  call,
  design,
}: {
  groups: ReturnType<typeof groupRequests>;
  data: Workshop;
  today: string;
  busy: boolean;
  dirty: boolean;
  enabled: boolean;
  error: string;
  notice: string;
  refresh: () => void;
  review: (items: Inquiry[], together: boolean) => void;
  archive: (item: Inquiry) => void;
  call: (phone: string) => void;
  design: () => void;
}) {
  const [query, search] = useState("");
  const colors = palette(data.identity?.theme);
  const label = (item: Inquiry) => inquiryLabel(item, data.products);
  const normalized = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s/g, "");
  const term = groups.length >= 4 ? normalized(query) : "";
  const ordered = groups
    .map((group) => ({ ...group, hint: deliveryHint(group.items[0].delivery, data.closedDays ?? [], today) }))
    .sort((a, b) => a.items[0].delivery.localeCompare(b.items[0].delivery));
  const filtered = ordered.filter(
    ({ items }) =>
      !term ||
      [items[0].name, items[0].phone, ...items.map(label)].some((value) => normalized(value).includes(term)),
  );
  const due = ordered.filter((g) => g.items[0].delivery.startsWith(today)).length;
  return (
    <>
      <View style={{ backgroundColor: colors.deep, borderRadius: radius.card, padding: 16, gap: 8 }}>
        <View style={[s.row, { gap: 10 }]}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[typography.title, { color: brand.surface }]}>
              {groups.length === 1 ? "1 solicitud" : groups.length + " solicitudes"}
            </Text>
            <Text style={[s.small, { color: colors.wash }]}>
              {groups.length
                ? due
                  ? due + " para hoy · Por fecha de entrega"
                  : "Por fecha de entrega"
                : "Todo al día"}
            </Text>
          </View>
          <Tap
            accessibilityRole="button"
            accessibilityLabel="Actualizar bandeja"
            disabled={busy}
            onPress={refresh}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: colors.wash,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="refresh" size={23} color={colors.deep} />
          </Tap>
        </View>
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={[s.small, { color: brand.surface }]}>
            {notice}
          </Text>
        )}
      </View>
      <FormError text={error} />
      {dirty && (
        <Text style={s.small}>Guarda o descarta los cambios de tu página antes de revisar un pedido.</Text>
      )}
      {!groups.length && (
        <Card>
          <Text style={s.label}>Sin solicitudes pendientes</Text>
          <Text style={s.text}>
            {enabled ? "Aquí verás los pedidos de tu página." : "Activa tu página para recibir pedidos."}
          </Text>
          <GhostButton label="Ir a mi página" onPress={design} />
        </Card>
      )}
      {groups.length >= 4 && (
        <BusinessInput
          accessibilityLabel="Buscar solicitudes"
          placeholder="Cliente, teléfono o producto"
          value={query}
          onChangeText={search}
        />
      )}
      {!!term && !filtered.length && (
        <GhostButton label="Sin coincidencias · Ver todas" onPress={() => search("")} />
      )}
      {filtered.map(({ id, items, total, hint }) => {
        const first = items[0];
        const shared = items.every((item) => item.notes === first.notes);
        const resume = items.every((item) => item.quote);
        return (
          <Card key={id}>
            <View style={[s.row, { gap: 10 }]}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.wash,
                }}
              >
                <Text style={[s.label, { color: colors.deep }]}>{initials(first.name)}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={typography.title}>{first.name}</Text>
                <Text style={[s.label, { color: hint.warning ? brand.danger : colors.color }]}>
                  {hint.label}
                </Text>
              </View>
            </View>
            {!!hint.warning && <Text style={[s.small, { color: brand.danger }]}>{hint.warning}</Text>}
            <View style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 12, gap: 10 }}>
              {items.map((item) => (
                <View key={item.id} style={{ gap: 4 }}>
                  <View style={[s.row, { gap: 8 }]}>
                    <Text style={[s.label, { flex: 1 }]}>
                      {item.quantity} × {label(item)}
                    </Text>
                    <Text style={s.text}>{money(item.quantity * item.price)}</Text>
                  </View>
                  {!shared && !!item.notes && <Text style={s.small}>{item.notes}</Text>}
                </View>
              ))}
              {shared && !!first.notes && (
                <Text style={[s.text, { borderLeftWidth: 3, borderColor: colors.color, paddingLeft: 10 }]}>
                  {first.notes}
                </Text>
              )}
              {items.length > 1 && (
                <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
                  <Text style={s.label}>Total solicitado</Text>
                  <Text style={typography.title}>{money(total)}</Text>
                </View>
              )}
            </View>
            <PrimaryButton
              disabled={dirty}
              busy={busy}
              label={resume ? "Retomar pedido" : "Revisar pedido"}
              onPress={() => review(items, !!first.cart)}
            />
            <Text style={s.small}>Revisa costos y horarios. Solo al confirmar se reserva tiempo.</Text>
            <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
              <ItemAction
                icon="call-outline"
                item={first.name}
                label={first.phone}
                disabled={busy}
                onPress={() => call(first.phone)}
              />
              {(!first.cart || items.length === 1) && (
                <ItemAction
                  icon="close-circle-outline"
                  item={label(first)}
                  label="Rechazar"
                  disabled={busy}
                  onPress={() => archive(first)}
                />
              )}
            </View>
            {first.cart && items.length > 1 && (
              <Details label="Gestionar por producto">
                {items.map((item) => (
                  <View key={item.id} style={{ borderTopWidth: 1, borderColor: brand.line, paddingTop: 10 }}>
                    <Text style={s.label}>{label(item)}</Text>
                    <View style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}>
                      <ItemAction
                        icon="document-text-outline"
                        item={label(item)}
                        label="Revisar solo este"
                        disabled={busy || dirty}
                        onPress={() => review([item], false)}
                      />
                      <ItemAction
                        icon="close-circle-outline"
                        item={label(item)}
                        label="Rechazar"
                        disabled={busy}
                        onPress={() => archive(item)}
                      />
                    </View>
                  </View>
                ))}
              </Details>
            )}
          </Card>
        );
      })}
    </>
  );
}
