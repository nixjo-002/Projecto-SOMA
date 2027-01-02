import { ActionButton } from "../../components/ActionButton";
import { field } from "../../components/FieldInput";
import { InlineNotice } from "../../components/InlineNotice";
import React, { useState } from "react";
import { useWindowDimensions, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { brand, display, radius, space, typography } from "../../brand";
import { longDay, monthLong } from "../format";
import { monthGrid, shiftMonth } from "./input";
import Tap from "../../components/Tap";

// Piezas de los formularios de «Mis finanzas»: hoja que sube desde abajo, campos grandes
// (≥ 48 dp, letra 17) y un calendario propio para no sumar dependencias nativas.

export const FinanceOwner = React.createContext("");
type SheetProps = { listBody?: boolean; pinned?: React.ReactNode; footer?: React.ReactNode; scrollRef?: React.Ref<ScrollView>; onResize?: () => void; page?: string; pageKey?:string; viewport?: (top: number, height: number) => void; fullHeight?: boolean; visible: boolean; title: string; subtitle?: string; busy?: boolean; onBack?: () => void; onClose: () => void; children: React.ReactNode };

export function Sheet(props: SheetProps) {
  const { visible, busy, onBack, onClose } = props;
  if (!visible && Platform.OS === "android") return null;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!busy) (onBack ?? onClose)(); }} statusBarTranslucent navigationBarTranslucent>
      <SheetPanel {...props} />
    </Modal>
  );
}

export function SheetPanel({ listBody, pinned, scrollRef, onResize, page, pageKey, viewport, fullHeight, title, subtitle, busy, onBack, onClose, footer, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  const owner = React.useContext(FinanceOwner);
  const close = () => {
    if (!busy) onClose();
  };
  return (
      <KeyboardAvoidingView style={k.fill} behavior="padding">
        <Tap style={k.backdrop} onPress={close} disabled={busy} accessible={false} importantForAccessibility="no" />
        <View style={[k.sheet, fullHeight && { height: "92%" }, { paddingBottom: insets.bottom + 16 }]}>
          <View style={k.handle} />
          <View style={k.head}>
            {onBack && (
              <Tap disabled={busy} accessibilityState={{ disabled: !!busy }} onPress={onBack}
                accessibilityRole="button" accessibilityLabel="Volver al paso anterior"
                hitSlop={4} style={[k.close, busy && { opacity: 0.4 }]}>
                <Ionicons name="arrow-back" size={22} color={brand.forest} />
              </Tap>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <Text accessibilityRole="header" style={k.title}>{title}</Text>
              {!!owner && <Text style={k.subtitle}>{owner}</Text>}
              {subtitle ? <Text numberOfLines={pinned ? 1 : undefined} style={k.subtitle}>{subtitle}</Text> : null}
            </View>
            <Tap disabled={busy} accessibilityState={{ disabled: !!busy }} onPress={close} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={10} style={[k.close, busy && { opacity: 0.4 }]}>
              <Ionicons name="close" size={22} color={brand.muted} />
            </Tap>
          </View>
          {pinned}
          {listBody ? children : <ScrollView ref={scrollRef} key={pageKey ?? page} keyboardShouldPersistTaps="handled" contentContainerStyle={k.body}
            onLayout={e => { viewport?.(0, e.nativeEvent.layout.height); onResize?.(); }}
            scrollEventThrottle={80}
            onScroll={viewport && (({nativeEvent:e}) => viewport(e.contentOffset.y, e.layoutMeasurement.height))}>
            {children}
          </ScrollView>}
          {footer ? <View style={{ paddingHorizontal: space.sheet, paddingTop: space.small }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
  );
}


export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={k.label}>{label}</Text>
      {children}
      {error ? <InlineNotice error>{error}</InlineNotice> : hint ? <Text style={k.hint}>{hint}</Text> : null}
    </View>
  );
}

export { FieldInput as TextBox } from "../../components/FieldInput";

export function MoneyBox({ value, onChange, autoFocus, invalid, selectTextOnFocus, label }: { selectTextOnFocus?: boolean; label?: string; invalid?: boolean; value: string; onChange: (text: string) => void; autoFocus?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[field.frame, k.money, focused && field.active, invalid && field.invalid]}>
      <Text style={k.moneySign}>$</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        returnKeyType="done"
        autoCorrect={false}
        spellCheck={false}
        placeholder="0.00"
        placeholderTextColor={brand.muted}
        selectionColor={brand.forest}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        selectTextOnFocus={selectTextOnFocus}
        accessibilityLabel={label ?? "Monto en dólares"}
        style={k.moneyInput}
      />
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange, adaptive }: { adaptive?: boolean; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = adaptive && (width - 52) / fontScale < options.length * Math.max(84, Math.max(...options.map(o => o.label.length)) * 8.5 + 10);
  const pair = options.length === 4 && (width - 52) / fontScale >= 180;
  return (
    <View style={[k.segment, (!adaptive || compact) && { flexWrap: "wrap" }]} accessibilityRole="tablist">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Tap key={option.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(option.value)} style={[k.segmentItem, adaptive && { flexBasis: 0, minHeight: 48 }, compact && { flexBasis: pair ? "46%" : "100%", paddingVertical: 6 }, on && k.segmentOn]}>
            <Text style={[k.segmentText, on && k.segmentTextOn]}>{option.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** Sugerencias tocables (descripciones usadas antes, categorías, ideas de metas). */
export function Chips({ items, selected, onPick }: { items: { key: string; label: string }[]; selected?: string; onPick: (key: string) => void }) {
  if (!items.length) return null;
  return (
    <View style={k.chips}>
      {items.map((item) => {
        const on = item.key === selected;
        return (
          <Tap key={item.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onPick(item.key)} style={[k.chip, on && k.chipOn]}>
            <Text style={[k.chipText, on && k.chipTextOn]}>{item.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

const WEEK = ["L", "M", "M", "J", "V", "S", "D"];

/** Fecha con calendario desplegable. `value` AAAA-MM-DD; `min`/`max` opcionales. */
export function DateField({ value, onChange, today, min, max, optional, cycleStart }: { cycleStart?: string; value: string; onChange: (day: string) => void; today: string; min?: string; max?: string; optional?: boolean }) {
  const [open, setOpen] = useState(false);
  const base = value || cycleStart || today;
  const [view, setView] = useState(() => ({ year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) }));
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);
  return (
    <View style={{ gap: 8 }}>
      <Tap accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={value ? `Fecha: ${longDay(value, today)}. Cambiar` : "Elegir fecha"} onPress={() => setOpen(!open)} style={[field.frame, k.dateButton, open && field.active]}>
        <Ionicons name="calendar-outline" size={20} color={brand.forest} />
        <Text style={[k.dateText, !value && { color: brand.muted }]}>{value ? longDay(value, today) : "Sin fecha"}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={brand.muted} />
      </Tap>
      {open ? (
        <View style={k.calendar}>
          <View style={k.calHead}>
            {cycleStart && view.month === 1 ? <View style={k.calArrow} /> : <Tap accessibilityRole="button" accessibilityLabel="Mes anterior" hitSlop={8} onPress={() => setView(shiftMonth(view.year, view.month, -1))} style={k.calArrow}>
              <Ionicons name="chevron-back" size={20} color={brand.forest} />
            </Tap>}
            <Text style={k.calTitle}>{`${monthLong(view.month - 1)} ${view.year}`}</Text>
            {cycleStart && view.month === 12 ? <View style={k.calArrow} /> : <Tap accessibilityRole="button" accessibilityLabel="Mes siguiente" hitSlop={8} onPress={() => setView(shiftMonth(view.year, view.month, 1))} style={k.calArrow}>
              <Ionicons name="chevron-forward" size={20} color={brand.forest} />
            </Tap>}
          </View>
          <View style={k.calRow}>
            {WEEK.map((d, i) => (
              <Text key={i} style={k.calWeek}>{d}</Text>
            ))}
          </View>
          {monthGrid(view.year, view.month).map((week, w) => (
            <View key={w} style={k.calRow}>
              {week.map((day, i) => {
                if (!day) return <View key={i} style={k.calCell} />;
                const on = day === value;
                const ok = allowed(day);
                return (
                  <Tap
                    key={day}
                    disabled={!ok}
                    accessibilityRole="button"
                    accessibilityLabel={longDay(day)}
                    accessibilityState={{ selected: on, disabled: !ok }}
                    onPress={() => {
                      onChange(day);
                      setOpen(false);
                    }}
                    style={k.calCell}
                  >
                    <View style={[k.calDay, day === today && k.calToday, on && k.calOn]}>
                      <Text maxFontSizeMultiplier={1.3} style={[k.calDayText, !ok && { color: "#C5C9C2" }, on && { color: "#FFFFFF" }]}>{Number(day.slice(8))}</Text>
                    </View>
                  </Tap>
                );
              })}
            </View>
          ))}
          <View style={[k.calRow, { justifyContent: "space-between", marginTop: 4 }]}>
            {allowed(today) ? (
              <Tap accessibilityRole="button" onPress={() => { onChange(today); setOpen(false); }} style={k.calLink}>
                <Text style={k.linkText}>Hoy</Text>
              </Tap>
            ) : <View />}
            {optional && value ? (
              <Tap accessibilityRole="button" onPress={() => { onChange(""); setOpen(false); }} style={k.calLink}>
                <Text style={[k.linkText, { color: brand.muted }]}>Quitar fecha</Text>
              </Tap>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function PrimaryButton({ label, onPress, busy, disabled, tone = "forest" }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; tone?: "forest" | "danger" }) {
  return <ActionButton label={label} onPress={onPress} busy={busy} disabled={disabled} tone={tone} />;
}

export function GhostButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <ActionButton variant="text" label={label} onPress={onPress} disabled={disabled} />;
}

export function FormError({ text }: { text: string }) {
  return text ? <InlineNotice error>{text}</InlineNotice> : null;
}

export function Note({ children }: { children: React.ReactNode }) {
  return <InlineNotice>{children}</InlineNotice>;
}

export const k = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: brand.scrim },
  sheet: { backgroundColor: brand.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, maxHeight: "92%" },
  handle: { alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: brand.line, marginTop: 10 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: space.sheet, paddingTop: 12, paddingBottom: 6 },
  title: typography.heading,
  subtitle: typography.body,
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  body: { paddingHorizontal: space.sheet, paddingTop: 10, paddingBottom: space.small, gap: space.page },
  label: typography.label,
  hint: typography.small,
  money: { flexDirection: "row", alignItems: "center", minHeight: 60, paddingHorizontal: 12, gap: 6 },
  moneySign: { fontFamily: display, fontSize: 26, color: brand.muted },
  moneyInput: { flex: 1, fontFamily: display, fontSize: 28, color: brand.ink, paddingVertical: 8 },
  segment: { flexDirection: "row", backgroundColor: "#EBE8DE", borderRadius: 16, padding: 4, gap: 4 },
  segmentItem: { flexGrow: 1, minHeight: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  segmentOn: { backgroundColor: "#FFFFFF", shadowColor: brand.forestDeep, shadowOpacity: 0.08, shadowRadius: 6, elevation: 1 },
  segmentText: { fontSize: 16, fontWeight: "700", color: brand.muted, textAlign: "center" },
  segmentTextOn: { color: brand.forest },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { maxWidth: "100%", minWidth: 48, alignItems: "center", paddingVertical: 6, minHeight: 48, borderRadius: 999, paddingHorizontal: 14, justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: brand.line },
  chipOn: { backgroundColor: brand.forest, borderColor: brand.forest },
  chipText: { textAlign: "center", fontSize: 14, fontWeight: "600", color: brand.forest },
  chipTextOn: { color: "#FFFFFF" },
  dateButton: { paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  dateText: { flex: 1, fontSize: 17, color: brand.ink },
  calendar: { backgroundColor: "#FFFFFF", borderRadius: 20, padding: 12, borderWidth: 1, borderColor: brand.line },
  calHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  calArrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  calTitle: { flexShrink: 1, textAlign: "center", fontFamily: display, fontSize: 18, color: brand.ink, textTransform: "capitalize" },
  calRow: { flexDirection: "row" },
  calWeek: { flex: 1, textAlign: "center", fontSize: 13, fontWeight: "700", color: brand.muted, paddingVertical: 4 },
  calCell: { flex: 1, alignItems: "center", paddingVertical: 2 },
  calDay: { width: "100%", maxWidth: 40, minHeight: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  calToday: { borderWidth: 1.5, borderColor: brand.gold },
  calOn: { backgroundColor: brand.forest, borderColor: brand.forest },
  calDayText: { fontSize: 16, color: brand.ink, fontWeight: "600" },
  calLink: { minHeight: 40, justifyContent: "center", paddingHorizontal: 10 },
  linkText: { fontSize: 15, fontWeight: "700", color: brand.forest },
});
