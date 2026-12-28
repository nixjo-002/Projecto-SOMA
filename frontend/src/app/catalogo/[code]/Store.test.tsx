// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import Store, { type Shop } from "./Store";
vi.mock("./useCatalogVisit", () => ({ useCatalogVisit: () => ({ current: null }) }));
const item = { id: "p1", name: "Café", price: 250, pictured: false, category: "Bebidas" };
const shop: Shop = {
  name: "Canela",
  theme: "miel",
  items: [item],
  intro: "",
  logo: "",
  accent: "",
  version: 3,
  closed: ["2099-02-01"],
};
const request = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", request.mockReset());
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  HTMLDialogElement.prototype.scrollTo = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());
function click(name: RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function fill(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function basket() {
  click(/Agregar Café/);
  click(/Ver carrito/);
}
it("conserva el contacto al editar y vuelve a intentar una sola solicitud con el total actualizado", async () => {
  render(<Store code="local" shop={shop} />);
  click(/Ver detalles de Café/);
  click(/Sumar una unidad/);
  click(/Agregar al carrito.*5.00/);
  click(/Continuar con la entrega/);
  fill(/Nombre/, "Cliente");
  fill(/Teléfono/, "0990000000");
  fill(/Entrega deseada/, "2099-02-01T14:00");
  click(/Enviar solicitud/);
  expect(screen.getByRole("alert")).toHaveTextContent(/ese día/);
  expect(request).not.toHaveBeenCalled();
  fill(/Entrega deseada/, "2099-02-02T14:00");
  click(/Editar carrito/);
  click(/Sumar una unidad/);
  click(/Continuar con la entrega/);
  expect(screen.getByLabelText(/Nombre/)).toHaveValue("Cliente");
  request
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ ok: true, json: async () => ({ tracking: "ticket" }) });
  click(/Enviar solicitud.*7.50/);
  expect(await screen.findByRole("alert")).toHaveTextContent(/Reintenta/);
  click(/Enviar solicitud/);
  expect(await screen.findByRole("link", { name: /Seguir mi pedido/ })).toHaveAttribute(
    "href",
    "/catalogo/local/seguimiento/ticket",
  );
  const bodies = request.mock.calls.map(([, options]) => JSON.parse(options.body));
  expect(bodies).toHaveLength(2);
  expect(bodies[0]).toEqual(bodies[1]);
  expect(bodies[0]).toMatchObject({
    items: [{ product: "p1", quantity: 3 }],
    expectedTotal: 750,
    name: "Cliente",
  });
});
it("quita el código y el descuento sin impedir el paso a entrega", async () => {
  render(
    <Store
      code="local"
      shop={{ ...shop, offer: { kind: "coupon", percent: 10, end: "2099-02-02", products: ["p1"] } }}
    />,
  );
  basket();
  fill(/Cupón/, "CAFE");
  click(/Continuar con la entrega/);
  expect(screen.getByRole("alert")).toHaveTextContent(/Aplica el cupón/);
  request.mockResolvedValueOnce({ ok: true, json: async () => ({ received: true }) });
  click(/^Aplicar$/);
  await waitFor(() => expect(screen.getAllByText("$2.25", { selector: "strong" })[0]).toBeInTheDocument());
  click(/Quitar cupón/);
  expect(screen.getByLabelText(/Cupón/)).toHaveValue("");
  click(/Continuar con la entrega/);
  expect(screen.getByLabelText(/Nombre/)).toBeVisible();
});
it("busca sin tildes, recupera filtros y mantiene el borrador sin envíos", () => {
  render(
    <Store
      preview
      code=""
      shop={{
        ...shop,
        items: [item, ...Array.from({ length: 6 }, (_, i) => ({ ...item, name: "Pan " + i, id: String(i) }))],
      }}
    />,
  );
  fill(/Buscar en el catálogo/, "cafe");
  expect(screen.queryByText("Pan 1")).not.toBeInTheDocument();
  fill(/Buscar en el catálogo/, "pastel");
  click(/Ver todo el catálogo/);
  expect(screen.getByText("Pan 1")).toBeInTheDocument();
  basket();
  expect(screen.queryByRole("button", { name: /Continuar con la entrega/ })).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

it("permite abrir el carrito por HTTP local y escoger otra variante sin sumar unidades ajenas", () => {
  vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(8) });
  const sizes = ["Pequeño", "Grande"].map((name, i) => ({
    ...item,
    id: "size" + i,
    variantGroup: "Café",
    name,
  }));
  render(<Store code="local" shop={{ ...shop, items: sizes }} />);
  click(/Elegir variante/);
  click(/Sumar una unidad/);
  click(/Grande/);
  click(/Agregar al carrito.*2.50/);
  expect(screen.getByRole("spinbutton", { name: /Cantidad de Café · Grande/ })).toHaveValue(1);
  click(/Quitar Café/);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("abre la ficha desde la foto y conserva el precio en el carrito de prueba", () => {
  render(<Store code="local" shop={{ ...shop, items: [{ ...item, pictured: true }] }} preview />);
  click(/Abrir foto de Café/);
  click(/Sumar una unidad/);
  click(/Agregar al carrito.*5.00/);
  expect(screen.getByText(/sin enviar solicitudes/)).toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

it.each(["miel", "lino", "ebano"] as const)("conserva el precio de la caja sin foto en %s", (theme) => {
  const items = [
    { ...item, name: "Brownies · unidad" },
    { ...item, id: "box", name: "Brownies · caja de 4", price: 900 },
  ];
  render(<Store code="local" shop={{ ...shop, theme, items }} />);
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /Abrir foto/ })).toBeNull();
  click(/Elegir variante de Brownies/);
  click(/caja de 4/);
  click(/Agregar al carrito.*9.00/);
  expect(screen.getByRole("spinbutton", { name: /Cantidad de Brownies · caja de 4/ })).toHaveValue(1);
});
