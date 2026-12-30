import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";

// Lo que la app guarda en el celular para funcionar sin internet (docs/app-sin-internet.md): la
// última copia de lo que trajo el servidor y los movimientos que esperan ser enviados. Va en la
// carpeta privada de la app (Android no deja que otra app la lea), una carpeta por cuenta. La
// vista previa web lo guarda solo en memoria.
const memory = new Map<string, string>();
const web = Platform.OS === "web";

/** Nombre de carpeta seguro a partir del id de la cuenta (un UUID, o «admin»). */
export const folderName = (userId: string) => userId.replace(/[^a-zA-Z0-9-]/g, "_").slice(0, 64) || "_";
/** Nombre de archivo seguro: «personal-2026-12», «group-soma-2026»… */
export const fileName = (name: string) => `${name.replace(/[^a-zA-Z0-9-]/g, "_").slice(0, name.startsWith("cash-") ? 180 : 100)}.json`;

function folder(userId: string) {
  const dir = new Directory(Paths.document, "soma-offline", folderName(userId));
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export async function readText(userId: string, name: string, strict = false): Promise<string | null> {
  if (web) return memory.get(`${folderName(userId)}/${fileName(name)}`) ?? null;
  try {
    const file = new File(folder(userId), fileName(name));
    return file.exists ? await file.text() : null;
  } catch {
    if (strict) throw new Error("No se pudo leer el registro local. Vuelve a intentarlo.");
    return null;
  }
}

export async function writeText(userId: string, name: string, value: string | null): Promise<void> {
  if (web) {
    const key = `${folderName(userId)}/${fileName(name)}`;
    if (value === null) memory.delete(key);
    else memory.set(key, value);
    return;
  }
  const file = new File(folder(userId), fileName(name));
  if (value === null) {
    if (file.exists) file.delete();
    return;
  }
  if (!file.exists) file.create({ intermediates: true });
  file.write(value);
}

/** Incluye borradores privados guardados en una sesión anterior. */
export function localFiles(userId: string, startsWith: string): string[] {
  const prefix = `${folderName(userId)}/`;
  const names = web
    ? [...memory.keys()].filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length))
    : folder(userId).list().map(entry => entry.name);
  return names.filter(name => name.startsWith(startsWith) && name.endsWith(".json")).map(name => name.slice(0, -5));
}

export function cashFiles(userId: string): string[] {
  return localFiles(userId, "cash-");
}

/** Al desvincular la cuenta: se borra todo lo que el celular guardó de ella. */
export async function clearUser(userId: string): Promise<void> {
  if (web) {
    const prefix = `${folderName(userId)}/`;
    for (const key of [...memory.keys()]) if (key.startsWith(prefix)) memory.delete(key);
    return;
  }
  try {
    const dir = new Directory(Paths.document, "soma-offline", folderName(userId));
    if (dir.exists) dir.delete();
  } catch {
    // Nada que borrar.
  }
}

// Solo para las preferencias pequeñas necesarias antes del primer dibujo.
export function readPreference(userId: string, name: string): string | null {
  if (web) return memory.get(`${folderName(userId)}/${fileName(name)}`) ?? null;
  try {
    const file = new File(Paths.document, "soma-offline", folderName(userId), fileName(name));
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
}
