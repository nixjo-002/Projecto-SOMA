// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Draft from "./Draft";
import type { Shop } from "../[code]/Store";

const shop: Shop = {
  name: "Dulce Canela",
  intro: "",
  logo: "",
  accent: "",
  version: 0,
  theme: "miel",
  closed: [],
  items: [{ id: "pan", name: "Pan", category: "", price: 150, pictured: false }],
};

afterEach(() => vi.unstubAllGlobals());

it("separa la edición privada de la simulación del carrito", () => {
  const postMessage = vi.fn();
  vi.stubGlobal("ReactNativeWebView", { postMessage });
  vi.stubGlobal("scrollTo", vi.fn());
  const host = window as Window & {
    somaDraft?: (snapshot: { shop: Shop; editing: boolean; desktop: boolean; focus: string }) => void;
  };
  const send = (editing: boolean) =>
    act(() => host.somaDraft?.({ shop, editing, desktop: false, focus: "" }));
  const { unmount } = render(<Draft />);
  expect(postMessage).toHaveBeenCalledWith("draft-ready");
  postMessage.mockClear();
  send(true);
  for (const name of ["Añadir logo", "Editar textos", "Editar portada", "Editar ficha"]) {
    fireEvent.click(screen.getByRole("button", { name }));
  }
  expect(postMessage.mock.calls.map(([message]) => JSON.parse(message))).toEqual([
    { target: "logo" },
    { target: "text" },
    { target: "cover" },
    { target: "product", id: "pan" },
  ]);
  send(false);
  expect(screen.queryByText("Editar ficha")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Agregar Pan" }));
  expect(postMessage).toHaveBeenCalledTimes(4);
  unmount();
  expect(host.somaDraft).toBeUndefined();
});
