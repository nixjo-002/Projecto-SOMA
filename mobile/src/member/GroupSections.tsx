import { createContext, useState, type ReactNode } from "react";
import { View } from "react-native";

export const SectionActive = createContext(true);

// Las tres secciones comparten el desplazable. Se montan al visitarlas por primera vez.
export function GroupSections({ page, sections }: { page: string; sections: Record<string, ReactNode> }) {
  const [visited, remember] = useState([page]);
  if (!visited.includes(page)) remember([...visited, page]);
  return (
    <>
      {visited.map((key) => {
        const active = key === page;
        return (
          <View
            key={key}
            style={{ display: active ? "flex" : "none", gap: 14 }}
            accessibilityElementsHidden={!active}
            importantForAccessibility={active ? "auto" : "no-hide-descendants"}
          >
            <SectionActive.Provider value={active}>{sections[key]}</SectionActive.Provider>
          </View>
        );
      })}
    </>
  );
}
