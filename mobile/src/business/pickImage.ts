import { requireOptionalNativeModule } from "expo-modules-core";
import { File } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";

const settings = {
  photo: { quality: 0.48, allowsEditing: true },
  promo: { quality: 0.65, allowsEditing: false },
  cover: { quality: 0.52, allowsEditing: true },
  mobileCover: { quality: 0.52, allowsEditing: true },
  logo: { quality: 1, allowsEditing: false },
  proof: { quality: 0.55, allowsEditing: false },
} as const;

const studio = requireOptionalNativeModule<{
  available: boolean;
  choose(): Promise<string | null>;
}>("SomaPhoto");

export function canImprove(kind: keyof typeof settings) {
  return (kind === "photo" || kind === "promo") && studio?.available === true;
}

async function choosePhoto() {
  const uri = await studio?.choose().catch(() => {
    throw new Error("No se pudo abrir el editor. Vuelve a intentarlo.");
  });
  if (!uri) return;
  if (!/^file:\/\/.*\/soma-photo-[a-f0-9-]{36}\.jpg$/.test(uri))
    throw new Error("No se pudo recuperar la foto.");
  const file = new File(uri);
  try {
    if (!file.size || file.size > 675000) throw new Error("Elige una foto de hasta 675 kB.");
    const bytes = await file.base64();
    if (!bytes.startsWith("/9j/")) throw new Error("Vuelve a elegir la foto.");
    return bytes;
  } finally {
    try {
      file.delete();
    } catch {
      // Android may already have reclaimed the cache entry.
    }
  }
}

export async function pickImage(kind: keyof typeof settings) {
  if (canImprove(kind)) return choosePhoto();
  const options = settings[kind];
  let result;
  try {
    result = await launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: kind !== "logo",
      ...options,
      ...(options.allowsEditing
        ? {
            aspect: (kind === "cover" ? [16, 9] : kind === "mobileCover" ? [4, 3] : [1, 1]) as [
              number,
              number,
            ],
          }
        : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("unregistered ActivityResultLauncher")) {
      throw new Error("La galería no está disponible. Guarda tus cambios y vuelve a abrir SOMA.");
    }
    throw new Error("No se pudo abrir la galería. Vuelve a intentarlo.");
  }
  if (result.canceled) return;
  if (kind === "logo") {
    const file = new File(result.assets[0].uri);
    if (file.size > 675000) throw new Error("Elige un logotipo PNG o JPEG de hasta 675 kB.");
    const bytes = await file.base64();
    if (!bytes.startsWith("iVBORw0KGgo") && !bytes.startsWith("/9j/"))
      throw new Error("Elige un logotipo PNG o JPEG.");
    return bytes;
  }
  const image = result.assets[0]?.base64;
  if (!image) throw new Error("No se pudo leer la imagen. Elige otra foto.");
  if (image.length > 900000)
    throw new Error(
      options.allowsEditing
        ? "Recorta la imagen o elige una más pequeña (hasta 675 kB)."
        : "Elige una foto de hasta 675 kB.",
    );
  return image;
}
