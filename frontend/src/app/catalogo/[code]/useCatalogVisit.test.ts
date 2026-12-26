// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCatalogVisit } from "./useCatalogVisit";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("excluye el borrador, las plantillas y la prueba de una tienda activa", () => {
  vi.useFakeTimers();
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  for (const code of ["", "store"]) {
    const { result, unmount } = renderHook(() => useCatalogVisit(code, 1, true));
    expect(result.current.current).toBeNull();
    vi.advanceTimersByTime(1000);
    unmount();
  }
  expect(request).not.toHaveBeenCalled();
});

it("agrupa fichas, ignora repeticiones y conserva la visita al cambiar filtros", () => {
  vi.useFakeTimers();
  const request = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", request);
  let notify: (entries: unknown[]) => void = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: typeof notify) {
        notify = cb;
      }
      disconnect() {}
      observe() {}
    },
  );
  const { result, unmount } = renderHook(() => useCatalogVisit("store", 2, false));
  const current = result.current.current!;
  expect(current.visit).toBeTruthy();
  const entry = { target: { dataset: { product: "a" } }, isIntersecting: true };
  notify([{ ...entry, intersectionRatio: 0.1 }]);
  vi.advanceTimersByTime(500);
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
    version: 2,
    visit: current.visit,
    seen: [],
    added: [],
  });
  notify([{ ...entry, intersectionRatio: 0.5 }]);
  current.add("b");
  current.add("b");
  window.dispatchEvent(new Event("pagehide"));
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    version: 2,
    visit: current.visit,
    seen: ["a", "b"],
    added: ["b"],
  });
  notify([{ ...entry, intersectionRatio: 1 }]);
  vi.advanceTimersByTime(1000);
  unmount();
  expect(request).toHaveBeenCalledTimes(2);
});
