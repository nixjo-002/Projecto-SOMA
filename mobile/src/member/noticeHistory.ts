export type HistoryLine = {
  key: string;
  title: string;
  source: string;
  at: number;
  group?: string;
  scope?: string;
};
export function history(previous: HistoryLine[], current: HistoryLine[]) {
  const known = new Set(previous.map((row) => row.key));
  const added = current.filter((row) => {
    if (known.has(row.key)) return false;
    known.add(row.key);
    return true;
  });
  return [...added, ...previous].slice(0, 120);
}
export const schedules = [
  { key: "off", label: "Sin silencio" },
  { key: "22", label: "22:00 – 07:00" },
  { key: "20", label: "20:00 – 08:00" },
];
export function silent(value: string | null, now: Date) {
  const hour = now.getHours();
  return value === "22" ? hour >= 22 || hour < 7 : value === "20" && (hour >= 20 || hour < 8);
}
export type DeviceEvent = { device: string | null; kind: "linked" | "revoked" | "blocked"; at: string };
export const eventLabels = {
  linked: "Dispositivo vinculado",
  revoked: "Dispositivo desvinculado",
  blocked: "Acceso bloqueado por intentos de PIN",
};
export const securityKey = (row: DeviceEvent) => "security/" + row.kind + "/" + row.at;
