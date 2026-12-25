import { afterEach, expect, it, vi } from "vitest";
import { AppState } from "react-native";
import { feedback } from "../components/SomaMascot";
import { adminFeedback } from "./adminFeedback";

vi.mock("react-native", () => ({ AppState: { currentState: "active" } }));
vi.mock("../components/SomaMascot", () => ({ feedback: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  Object.assign(AppState, { currentState: "active" });
});

it("espera al cierre del diálogo para confirmar el pago una sola vez", () => {
  vi.useFakeTimers();
  adminFeedback("apply");
  expect(feedback).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(feedback).toHaveBeenCalledExactlyOnceWith("payment");
});

it("omite el sonido si la app pasa al fondo antes de cerrar el diálogo", () => {
  vi.useFakeTimers();
  adminFeedback("approve");
  Object.assign(AppState, { currentState: "background" });
  vi.runAllTimers();
  expect(feedback).not.toHaveBeenCalled();
});
