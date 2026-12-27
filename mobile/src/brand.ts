// Paleta de marca de SOMA (la misma de la web del socio, diciembre 2026).
export const brand = {
  forest: "#1E4D2B",
  finance: "#195369",
  forestDeep: "#10301B",
  gold: "#C9A24A",
  goldSoft: "#E9D9AE",
  goldWash: "#F5ECD3",
  paper: "#F6F5F0",
  ink: "#13251A",
  muted: "#4B5A50",
  line: "#E4E1D6",
  surface: "#FFFFFF",
  fieldLine: "#7B887D",
  danger: "#B42318",
  inactive: "#E3E9E3",
  scrim: "rgba(16,48,27,0.45)",
} as const;

/** Bricolage Grotesque 800, la letra de los títulos y cifras de la web (cargada en SomaApp). */
export const display = "BricolageGrotesque-ExtraBold";

export const space = { tight: 4, small: 8, medium: 12, page: 16, sheet: 20, large: 24 } as const;
export const radius = { field: 14, action: 16, card: 18, hero: 26, sheet: 28 } as const;
export const control = { target: 48, input: 52, primary: 56 } as const;

export const typography = {
  heading: { fontFamily: display, fontSize: 24, color: brand.ink },
  title: { fontFamily: display, fontSize: 22, color: brand.ink },
  body: { fontSize: 15, lineHeight: 21, color: brand.muted },
  label: { fontSize: 15, fontWeight: "700", color: brand.ink },
  caption: { fontSize: 14, lineHeight: 20, color: brand.muted },
  small: { fontSize: 13, lineHeight: 18, color: brand.muted },
  action: { fontFamily: display, fontSize: 18, color: brand.surface },
} as const;
