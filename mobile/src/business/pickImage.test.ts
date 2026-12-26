import { expect, it, vi } from "vitest";
import { pickImage } from "./pickImage";

const launch = vi.hoisted(() => vi.fn());
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: launch }));

it("no expone detalles internos si Android pierde el selector", async () => {
  launch.mockRejectedValueOnce(
    new Error("Attempting to launch an unregistered ActivityResultLauncher with contract ..."),
  );
  await expect(pickImage("photo")).rejects.toThrow(
    /^La galería no está disponible\. Guarda tus cambios y vuelve a abrir SOMA\.$/,
  );
});

it("permite cancelar sin imponer recorte al logotipo", async () => {
  launch.mockResolvedValueOnce({ canceled: true });
  expect(await pickImage("logo")).toBeUndefined();
  expect(launch).toHaveBeenLastCalledWith(
    expect.objectContaining({ allowsEditing: false, base64: false, quality: 1 }),
  );
});

it("mantiene el comprobante completo y respeta el límite de tamaño", async () => {
  launch.mockResolvedValueOnce({ canceled: false, assets: [{ base64: "foto" }] });
  expect(await pickImage("proof")).toBe("foto");
  expect(launch).toHaveBeenLastCalledWith(expect.objectContaining({ allowsEditing: false, quality: 0.55 }));
  launch.mockResolvedValueOnce({ canceled: false, assets: [{ base64: "x".repeat(900001) }] });
  await expect(pickImage("proof")).rejects.toThrow("675 kB");
});

const file = vi.hoisted(() => ({ size: 130, base64: vi.fn() }));
vi.mock("expo-file-system", () => ({
  File: class {
    size = file.size;
    base64 = file.base64;
  },
}));

it("lee el PNG original y descarta formatos no admitidos", async () => {
  const selection = { canceled: false, assets: [{ uri: "file:///logo.png", base64: "comprimido" }] };
  launch.mockResolvedValueOnce(selection).mockResolvedValueOnce(selection);
  file.base64.mockResolvedValueOnce("iVBORw0KGgoXYZ").mockResolvedValueOnce("incorrecto");
  expect(await pickImage("logo")).toBe("iVBORw0KGgoXYZ");
  await expect(pickImage("logo")).rejects.toThrow("PNG o JPEG");
});
