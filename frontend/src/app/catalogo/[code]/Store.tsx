"use client";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";
import styles from "./store.module.css";

type Product = { id: string; name: string; price: number; pictured: boolean };
type Shop = { name: string; intro: string; version: number; theme: "miel" | "bosque"; items: Product[] };
const money = (n: number) => "$" + (n / 100).toFixed(2);

function Seal() {
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse key={i} cx="60" cy="34" rx="11" ry="29" transform={`rotate(${i * 22.5} 60 60)`} />
      ))}
      <circle cx="60" cy="60" r="12" fill="currentColor" />
    </svg>
  );
}
export default function Store({ code, shop }: { code: string; shop: Shop }) {
  const [item, choose] = useState(shop.items[0]);
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef("");
  const total = money(item.price * Number(quantity));
  function open(product: Product) {
    choose(product);
    setQuantity("1");
    setError("");
    setSent(false);
    key.current = crypto.randomUUID();
    dialog.current?.showModal();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    const delivery = String(fields.get("delivery"));
    if (
      !Number.isFinite(Date.parse(delivery + ":00-05:00")) ||
      Date.parse(delivery + ":00-05:00") <= Date.now()
    ) {
      setError("Elige una fecha y hora futuras en Ecuador continental.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/catalogo/" + code, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: item.id,
          id: key.current,
          version: shop.version,
          quantity: Number(quantity),
          name: String(fields.get("name")).trim(),
          phone: String(fields.get("phone")).trim(),
          delivery,
          notes: String(fields.get("notes")).trim(),
        }),
      });
      if (!response.ok) {
        setError(
          response.status === 409
            ? "La selección cambió. Recarga el catálogo antes de continuar."
            : response.status === 429
              ? "Espera un minuto antes de volver a enviar."
              : response.status === 400
                ? "Revisa el nombre, teléfono y hora de entrega."
                : "No pudimos confirmar el envío. Reintenta aquí.",
        );
        return;
      }
      setSent(true);
    } catch {
      setError("No pudimos confirmar el envío. Reintenta aquí.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={styles.store} data-theme={shop.theme}>
      <div className={styles.wrap}>
        <header>
          <div>
            <span>Catálogo por encargo</span>
            <h1>{shop.name}</h1>
            <p>{shop.intro || "Elige tu producto y solicita una fecha de entrega."}</p>
          </div>
          <Seal />
        </header>
        <div className={styles.heading}>
          <h2>Productos</h2>
          <span>Precios en USD</span>
        </div>
        <section className={styles.items}>
          {shop.items.map((p) => (
            <article key={p.id}>
              <div className={styles.photo}>
                {p.pictured ? (
                  <Image unoptimized fill alt={p.name} src={"/api/catalogo/" + code + "/" + p.id} />
                ) : (
                  <>
                    <Seal />
                    <b>{p.name.slice(0, 1)}</b>
                  </>
                )}
              </div>
              <div className={styles.detail}>
                <h3>{p.name}</h3>
                <strong>{money(p.price)}</strong>
              </div>
              <button onClick={() => open(p)} aria-label={"Solicitar " + p.name}>
                Solicitar <span aria-hidden>↗</span>
              </button>
            </article>
          ))}
        </section>
        <footer>
          Gestionado con <b>SOMA</b> · Catálogo local de prueba
        </footer>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className={styles.heading}>
          <span>{shop.name}</span>
          <button type="button" disabled={busy} aria-label="Cerrar" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        <h2 id="title">{sent ? "Solicitud recibida" : item.name}</h2>
        {sent ? (
          <div role="status">
            <p>
              {quantity} × {item.name} · {total}
            </p>
            <p>
              El negocio debe confirmar la disponibilidad y la hora contigo. No se ha realizado ningún cobro.
            </p>
            <button onClick={() => dialog.current?.close()}>Volver al catálogo</button>
          </div>
        ) : (
          <form onSubmit={submit} key={item.id}>
            <fieldset disabled={busy}>
              <label>
                Cantidad
                <input
                  required
                  type="number"
                  min={1}
                  max={10000}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </label>
              <label>
                Entrega deseada · Ecuador continental
                <input required name="delivery" type="datetime-local" />
              </label>
              <label>
                Nombre
                <input name="name" autoComplete="name" required maxLength={90} pattern=".*\S.*" />
              </label>
              <label>
                Teléfono de contacto
                <input
                  name="phone"
                  autoComplete="tel"
                  type="tel"
                  required
                  pattern="[+]?[0-9]{7,15}"
                  placeholder="0991234567"
                  title="Entre 7 y 15 dígitos sin espacios"
                />
              </label>
              <label>
                Indicaciones opcionales
                <textarea name="notes" rows={2} maxLength={500} />
              </label>
              <p>
                Usaremos tus datos para coordinar este pedido. La entrega queda pendiente de confirmación.
              </p>
              {error && <p role="alert">{error}</p>}
              <button type="submit">{busy ? "Enviando…" : "Enviar solicitud · " + total}</button>
            </fieldset>
          </form>
        )}
      </dialog>
    </main>
  );
}
