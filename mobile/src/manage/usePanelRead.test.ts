import { expect, it } from "vitest";
import { ApiError } from "../api";
import { beginRead, failRead, panelVerified } from "./usePanelRead";

const first = { scope: "usuario-1/diciembre", revision: 1, data: { balance: 120 } };

it("mantiene la misma lectura durante un gesto de actualización", () => {
  const next = beginRead(first, first.scope, "pull");
  expect(next.data).toBe(first.data);
  expect(next.revision).toBe(2);
  expect(next.unconfirmed).toBeFalsy();
});

it("conserva el panel tras guardar y no habilita operaciones si falla la consulta", () => {
  const saving = beginRead(first, first.scope, "saved");
  expect(saving.data).toBe(first.data);
  expect(saving.unconfirmed).toBe(true);
  const failed = failRead(saving, new ApiError("Sin conexión", 0));
  expect(failed.data).toBe(first.data);
  expect(failed.denied).toBe(false);
  expect(failed.error).toBe("Sin conexión");
  for (const mode of ["pull", "background"] as const) {
    expect(beginRead(failed, first.scope, mode).unconfirmed).toBe(true);
  }
});

it.each(["usuario-2/diciembre", "usuario-1/enero"])("descarta el saldo al pasar a %s", scope => {
  expect(beginRead(first, scope, "initial").data).toBeUndefined();
});

it.each([401, 403, 404])("oculta la lectura si el servidor devuelve %i", status => {
  const denied = failRead(first, new ApiError("Sin acceso", status));
  expect(denied.data).toBeUndefined();
  expect(denied.denied).toBe(true);
});

it("solo habilita operaciones con la versión confirmada del panel y su saldo", () => {
  const current = { ...first, confirmed: 0 };
  expect(panelVerified(current, 0, true)).toBe(true);
  expect(panelVerified(current, 0, false)).toBe(false);
  expect(panelVerified(current, 1, true)).toBe(false);
  expect(panelVerified(beginRead(current, first.scope, "background"), 0, true)).toBe(false);
  expect(panelVerified(failRead(current, new ApiError("Sin red", 0)), 0, true)).toBe(false);
});

it("una vista previa permanece bloqueada al reintentar y desaparece al perder permiso", () => {
  const preview = { ...first, preview: true, confirmed: 0 };
  expect(panelVerified(preview, 0, true)).toBe(false);
  const retry = beginRead(failRead(preview, new ApiError("Sin red", 0)), first.scope, "pull");
  expect(retry.preview).toBe(true);
  expect(retry.data).toBe(first.data);
  expect(failRead(retry, new ApiError("Sin permiso", 403)).data).toBeUndefined();
});
