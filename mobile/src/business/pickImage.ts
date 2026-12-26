import { launchImageLibraryAsync } from "expo-image-picker";

const settings = {
  photo: { quality: 0.48, allowsEditing: true },
  cover: { quality: 0.52, allowsEditing: true },
  mobileCover: { quality: 0.52, allowsEditing: true },
  logo: { quality: 0.65, allowsEditing: true },
  proof: { quality: 0.55, allowsEditing: false },
} as const;

export async function pickImage(kind: keyof typeof settings) {
  const options = settings[kind];
  let result;
  try {
    result = await launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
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
