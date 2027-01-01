import { expect, it, vi } from "vitest";
import { invalidateRecentReads, readAcrossWrites } from "./freshness";

it("descarta una consulta anterior al guardado y conserva el resultado nuevo", async () => {
  const read = vi.fn(async () => 95).mockImplementationOnce(async () => {
    invalidateRecentReads();
    return 120;
  });
  expect(await readAcrossWrites(read, () => true)).toBe(95);
  expect(read).toHaveBeenCalledTimes(2);
});

it("no repite una lectura abandonada ni entra en bucle con cambios consecutivos", async () => {
  const read = vi.fn(async () => { invalidateRecentReads(); return 120; });
  expect(await readAcrossWrites(read, () => false)).toBeUndefined();
  expect(read).toHaveBeenCalledOnce();
  read.mockClear();
  await expect(readAcrossWrites(read, () => true)).rejects.toThrow("cambiaron");
  expect(read).toHaveBeenCalledTimes(2);
});
