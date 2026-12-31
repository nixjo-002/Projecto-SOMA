import { expect, it } from "vitest";
import { descriptionSuggestions } from "./descriptionSuggestions";

it("conserva el orden, el texto original y hasta cinco sugerencias", () => {
  const labels = ["Café", "Café molido", "Leche", "Pan", "Taxi", "Agua"];
  const search = descriptionSuggestions(labels);
  expect(search("  ")).toEqual(labels.slice(0, 5).map((label) => ({ key: label, label })));
  expect(search(" CAFÉ ")).toEqual([{ key: "Café molido", label: "Café molido" }]);
  expect(search("electricidad")).toEqual([]);
});
