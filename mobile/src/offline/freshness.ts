// Un cambio en una cuenta puede afectar a otros socios del mismo grupo.
let revision = 0;
export const currentRevision = () => revision;
export function invalidateRecentReads() {
  revision++;
}

// Para vistas que también reciben cambios locales sin recargar el panel.
// Reintentar solo lecturas y solo si el usuario sigue esperando esa misma vista.
export async function readAcrossWrites<T>(read: () => Promise<T>, active: () => boolean) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const start = currentRevision();
    const result = await read();
    if (!active()) return;
    if (start === currentRevision()) return result;
  }
  throw new Error("Los datos cambiaron durante la consulta. Desliza para actualizar.");
}
