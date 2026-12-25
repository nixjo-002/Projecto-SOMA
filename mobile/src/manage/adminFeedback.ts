import { AppState } from "react-native";
import { feedback } from "../components/SomaMascot";

// Espera que el diálogo devuelva el foco a la actividad de Android.
export function adminFeedback(action: "apply" | "approve") {
  if (AppState.currentState !== "active") return;
  setTimeout(() => {
    if (AppState.currentState === "active") feedback(action === "apply" ? "payment" : "receipt");
  }, 360);
}
