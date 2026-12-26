import { expect, it, vi } from "vitest";
import { pickImage } from "./pickImage";

const launch = vi.hoisted(() => vi.fn());
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: launch }));

it("no expone detalles internos si Android pierde el selector", async () => {
  launch.mockRejectedValueOnce(new Error("Attempting to launch an unregistered ActivityResultLauncher with contract ..."));
  await expect(pickImage("photo")).rejects.toThrow(/^La galería no está disponible\. Guarda tus cambios y vuelve a abrir SOMA\.$/);
});

it("permite cancelar y conserva el recorte cuadrado del logotipo", async () => {
  launch.mockResolvedValueOnce({ canceled: true });
  expect(await pickImage("logo")).toBeUndefined();
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ allowsEditing: true, aspect: [1, 1], quality: 0.65 }));
});

it("mantiene el comprobante completo y respeta el límite de tamaño", async () => {
  launch.mockResolvedValueOnce({ canceled: false, assets: [{ base64: "foto" }] });
  expect(await pickImage("proof")).toBe("foto");
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ allowsEditing: false, quality: 0.55 }));
  launch.mockResolvedValueOnce({ canceled: false, assets: [{ base64: "x".repeat(900001) }] });
  await expect(pickImage("proof")).rejects.toThrow("675 kB");
});
