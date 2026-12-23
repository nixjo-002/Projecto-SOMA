// El mensaje solo transporta el PDF ya emitido. Nunca acepta rutas de archivo ni URLs de descarga.
export function statementPdf(data: unknown) {
  if (typeof data !== "string" || data.length > 8 * 1024 * 1024 ||
      !/^JVBERi0[xy]/.test(data)) return null;
  if (data.length % 4 || /[^a-zA-Z0-9+/]/.test(data.replace(/={1,2}$/, ""))) return null;
  return data;
}
