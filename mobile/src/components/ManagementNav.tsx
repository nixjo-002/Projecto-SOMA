import { ModuleBar } from "./ModuleBar";
import { ModuleHeader } from "./ModuleHeader";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import { brand, control } from "../brand";
import Tap from "./Tap";

export function ManagementHeader({ title, section, back, members, inbox, menu, top = 0 }: {
  title: string;
  section: string;
  back?: { label: string; onPress: () => void };
  members?: () => void;
  inbox?: React.ReactNode;
  menu?: () => void;
  top?: number;
}) {
  return (
    <ModuleHeader title={title} section={section} top={top} back={back} icon="shield-checkmark-outline" actions={<>
      {members && (
        <Tap accessibilityRole="button" accessibilityLabel="Miembros del grupo" onPress={members} style={styles.control}>
          <Ionicons name="people-outline" size={23} color={brand.surface} />
        </Tap>
      )}
      {inbox}
      {menu && (
        <Tap accessibilityRole="button" accessibilityLabel="Abrir menú de gestión" onPress={menu} style={styles.control}>
          <Ionicons name="menu-outline" size={26} color={brand.surface} />
        </Tap>
      )}
    </>} />
  );
}

type Tab = { id: string; label: string; icon: ComponentProps<typeof Ionicons>["name"]; path: string };

export function ManagementNav({ bar, tabs, active, open, bottom = 0 }: {
  bar: "admin" | "manage";
  tabs: readonly Tab[];
  active?: string;
  open: (path: string) => void;
  bottom?: number;
}) {
  return (
    <ModuleBar bar={bar} active={active ?? ""} bottom={bottom}
      items={tabs.map(({ id, label, icon }) => [id, label, icon, icon] as const)}
      select={id => {
        const tab = tabs.find(item => item.id === id);
        if (tab) open(tab.path);
      }} />
  );
}

const styles = StyleSheet.create({
  control: { width: control.target, minHeight: control.target, alignItems: "center", justifyContent: "center" },
});
