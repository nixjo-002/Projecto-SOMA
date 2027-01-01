import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPanelIdle } from "./panelIdle";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestIdleCallback", (fn: () => void) => setTimeout(fn, 1));
  vi.stubGlobal("cancelIdleCallback", clearTimeout);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("espera a que acaben el toque y el desplazamiento y separa las dos listas", () => {
  const idle = createPanelIdle();
  const render = vi.fn();
  idle.start();
  idle.schedule(400, render);
  idle.schedule(1100, render);
  vi.advanceTimersByTime(1500);
  expect(render).not.toHaveBeenCalled();
  idle.end();
  vi.advanceTimersByTime(300);
  idle.pause();
  vi.advanceTimersByTime(449);
  expect(render).not.toHaveBeenCalled();
  vi.advanceTimersByTime(150);
  expect(render).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(500);
  expect(render).toHaveBeenCalledTimes(2);
});

it("cancela tanto el temporizador como el turno de renderizado al salir", () => {
  const idle = createPanelIdle();
  const render = vi.fn();
  const stop = idle.schedule(400, render);
  const cancel = idle.schedule(1100, render);
  vi.advanceTimersByTime(400);
  stop();
  cancel();
  vi.runAllTimers();
  expect(render).not.toHaveBeenCalled();
});
