import TrackingLink from "../../TrackingLink";
import { notFound } from "next/navigation";
import { backendFetch } from "@/lib/backendFetch";
import { catalogId, localCatalog } from "@/lib/localCatalog";
import styles from "../../store.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Seguimiento de pedido",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
const states = {
  pending: "Por confirmar",
  declined: "No aceptado",
  confirmed: "Confirmado",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};
type Line = {
  status: keyof typeof states;
  delivery: string;
  quantity: number;
  discount: number;
  price: number;
  name: string;
};
export default async function Page({ params }: { params: Promise<{ code: string; tracking: string }> }) {
  const { code, tracking } = await params;
  if (!localCatalog(code) || !catalogId.test(tracking)) notFound();
  const response = await backendFetch("/catalog/" + code + "/track/" + tracking, { cache: "no-store" }, "");
  if (response.status === 404) notFound();
  if (!response.ok) throw Error("No se pudo consultar el pedido.");
  const { items }: { items: Line[] } = await response.json();
  const active = items.filter((i) => i.status !== "declined" && i.status !== "cancelled");
  const discount = active.reduce((s, i) => s + i.discount, 0);
  const net = active.reduce((s, i) => s + i.quantity * i.price, 0) - discount;
  return (
    <main className={styles.store} data-theme="bosque">
      <div className={styles.receipt}>
        <header>
          <div>
            <span>Seguimiento privado</span>
            <h2>Tu pedido</h2>
            <p>
              Guarda esta dirección. Cualquier persona con el enlace puede consultar estos productos y su
              estado.
            </p>
          </div>
        </header>
        {items.map((i, n) => (
          <section key={n}>
            <strong>{states[i.status]}</strong>
            <h3>
              {i.quantity} × {i.name}
            </h3>
            <p>${((i.quantity * i.price - i.discount) / 100).toFixed(2)}</p>
            {i.status !== "declined" && i.status !== "cancelled" && (
              <p>
                {i.status === "pending" ? "Entrega solicitada" : "Entrega acordada"} ·{" "}
                {i.delivery.slice(0, 10).split("-").reverse().join("/")} · {i.delivery.slice(11)}
              </p>
            )}
          </section>
        ))}
        {!!active.length && (
          <section>
            {discount > 0 && <p>Descuento aplicado · ${(discount / 100).toFixed(2)}</p>}
            <h3>
              {active.some((i) => i.status === "pending")
                ? "Total con productos pendientes"
                : "Total de la venta"}{" "}
              · ${(net / 100).toFixed(2)}
            </h3>
          </section>
        )}
        <p>Horarios de Ecuador continental</p>
        <TrackingLink path={"/catalogo/" + code + "/seguimiento/" + tracking} />
        <a className={styles.track} href={"/catalogo/" + code + "/seguimiento/" + tracking}>
          Actualizar estado
        </a>
      </div>
    </main>
  );
}
