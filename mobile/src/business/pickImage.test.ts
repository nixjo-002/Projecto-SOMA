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

const file = vi.hoisted(() => ({ size: 130, delete: vi.fn(), base64: vi.fn() }));
vi.mock("expo-file-system", () => ({
  File: class {
    size = file.size;
    delete = file.delete;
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

const studio = vi.hoisted(() => ({ available: false, choose: vi.fn() }));
vi.mock("expo-modules-core", () => ({ requireOptionalNativeModule: () => studio }));

it("lee solo la copia elegida y limpia la caché incluso ante un fallo", async () => {
  studio.available = true;
  const uri = "file:///cache/soma-photo-12345678-1234-1234-1234-123456789abc.jpg";
  studio.choose.mockResolvedValue(uri);
  file.base64.mockResolvedValueOnce("/9j/abc").mockRejectedValueOnce(new Error("error de lectura"));
  expect(await pickImage("photo")).toBe("/9j/abc");
  await expect(pickImage("promo")).rejects.toThrow("error de lectura");
  expect(file.delete).toHaveBeenCalledTimes(2);
  studio.choose.mockResolvedValueOnce(null);
  launch.mockClear();
  expect(await pickImage("photo")).toBeUndefined();
  expect(launch).not.toHaveBeenCalled();
  launch.mockResolvedValueOnce({ canceled: true });
  await pickImage("proof");
  expect(launch).toHaveBeenCalledOnce();
  studio.available = false;
});
