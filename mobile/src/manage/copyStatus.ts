// Una copia sirve para la primera apertura. Al refrescar se mantiene la lectura
// visible hasta que el servidor responda o se confirme el fallo de conexión.
export function copyStatus(
  savedAt: number | null | undefined,
  current: boolean,
  refreshing: boolean,
  offline: boolean,
  error: string,
) {
  const checking = !offline && (refreshing || (!error && !current));
  return {
    checking,
    verified: current && !refreshing && !error && savedAt === null && !offline,
    bannerAt: checking ? null : savedAt ?? null,
  };
}
