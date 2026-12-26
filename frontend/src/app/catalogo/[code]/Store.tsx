"use client";
import Image from "next/image";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import styles from "./store.module.css";

type Product = { id: string; name: string; price: number; category: string; pictured: boolean };
type Shop = {
  logo: string;
  accent: string;
  closed: string[];
  name: string;
  intro: string;
  version: number;
  theme: "miel" | "bosque";
  items: Product[];
};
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
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef("");
  const lines = shop.items.filter((p) => cart[p.id] !== undefined);
  const total = money(lines.reduce((sum, p) => sum + p.price * cart[p.id], 0));
  const filters = Array.from(new Set(shop.items.map((p) => p.category).filter(Boolean)));
  function change(id: string, n: number) {
    setCart((old) => ({ ...old, [id]: n }));
  }
  function remove(id: string) {
    const next = { ...cart };
    delete next[id];
    setCart(next);
    if (!Object.keys(next).length) dialog.current?.close();
  }
  function open() {
    setError("");
    if (!key.current) key.current = crypto.randomUUID();
    dialog.current?.showModal();
  }
  function close() {
    if (tracking) {
      setCart({});
      setTracking("");
      key.current = "";
    }
    dialog.current?.close();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !lines.length) return;
    const fields = new FormData(e.currentTarget);
    const delivery = String(fields.get("delivery"));
    if (
      !Number.isFinite(Date.parse(delivery + ":00-05:00")) ||
      Date.parse(delivery + ":00-05:00") <= Date.now()
    ) {
      setError("Elige una fecha y hora futuras en Ecuador continental.");
      return;
    }
    if (shop.closed.includes(delivery.slice(0, 10))) {
      setError("El negocio no entrega ese día. Elige otra fecha.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/catalogo/" + code, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((p) => ({ product: p.id, quantity: cart[p.id] })),
          id: key.current,
          version: shop.version,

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
      const result = await response.json();
      if (!result.tracking) throw Error();
      setTracking(result.tracking);
      dialog.current?.scrollTo(0, 0);
    } catch {
      setError("No pudimos confirmar el envío. Reintenta aquí.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      className={styles.store}
      data-theme={shop.theme}
      style={shop.accent ? ({ "--ink": shop.accent, "--accent": shop.accent } as CSSProperties) : undefined}
    >
      <div className={styles.wrap}>
        <header>
          <div>
            <span>Catálogo por encargo</span>
            <h1>{shop.name}</h1>
            <p>{shop.intro || "Elige tu producto y solicita una fecha de entrega."}</p>
          </div>
          {shop.logo ? (
            <Image
              className={styles.logo}
              alt={"Logotipo de " + shop.name}
              width={144}
              height={144}
              unoptimized
              src={"data:image/webp;base64," + shop.logo}
            />
          ) : (
            <Seal />
          )}
        </header>
        <div className={styles.heading}>
          <h2>Productos</h2>
          <span>Precios en USD</span>
        </div>
        {!!filters.length && (
          <nav className={styles.filters} aria-label="Categorías">
            {["", ...filters].map((label) => (
              <button key={label} aria-pressed={category === label} onClick={() => setCategory(label)}>
                {label || "Todo"}
              </button>
            ))}
          </nav>
        )}
        <section className={styles.items}>
          {shop.items
            .filter((p) => !category || p.category === category)
            .map((p) => (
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
                <button
                  disabled={cart[p.id] >= 10000}
                  onClick={() => change(p.id, (cart[p.id] ?? 0) + 1)}
                  aria-label={"Agregar " + p.name}
                >
                  {cart[p.id] ? "En carrito · " + cart[p.id] : "Agregar"}
                  <span aria-hidden>＋</span>
                </button>
              </article>
            ))}
        </section>
        {!!lines.length && (
          <div className={styles.basket}>
            <button onClick={open}>
              <span>Ver carrito · {lines.reduce((n, p) => n + cart[p.id], 0)} uds.</span>
              <strong aria-live="polite">{total} →</strong>
            </button>
          </div>
        )}
        <footer>
          Gestionado con <b>SOMA</b> · Catálogo local de prueba
        </footer>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        <div className={styles.heading}>
          <span>{shop.name}</span>
          <button type="button" disabled={busy} aria-label="Cerrar" onClick={close}>
            ×
          </button>
        </div>
        <h2 id="title">{tracking ? "Solicitud recibida" : "Tu carrito"}</h2>
        {tracking ? (
          <div role="status">
            <p>Total solicitado · {total}</p>
            <p>
              Guarda el enlace privado para consultar el estado de cada producto. El negocio aún debe
              confirmar la entrega. No se ha cobrado nada.
            </p>
            <a className={styles.track} href={"/catalogo/" + code + "/seguimiento/" + tracking}>
              Seguir mi pedido →
            </a>
            <button onClick={close}>Volver al catálogo</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              {lines.map((p) => (
                <div className={styles.line} key={p.id}>
                  <label>
                    {p.name} · {money(p.price)} c/u
                    <input
                      aria-label={"Cantidad de " + p.name}
                      type="number"
                      required
                      min="1"
                      max="10000"
                      value={cart[p.id] || ""}
                      onChange={(e) => change(p.id, Number(e.target.value))}
                    />
                  </label>
                  <div>
                    <strong>{money(p.price * cart[p.id])}</strong>
                    <button type="button" aria-label={"Quitar " + p.name} onClick={() => remove(p.id)}>
                      Quitar
                    </button>
                  </div>
                </div>
              ))}
              {!!shop.closed.length && (
                <details>
                  <summary>Fechas sin entrega ({shop.closed.length})</summary>
                  {shop.closed.map((d) => d.split("-").reverse().join("/")).join(" · ")}
                </details>
              )}
              <label>
                Entrega deseada · Ecuador continental
                <input
                  required
                  name="delivery"
                  type="datetime-local"
                  onChange={(e) =>
                    setError(
                      shop.closed.includes(e.target.value.slice(0, 10))
                        ? "Sin entregas ese día. Elige otra fecha."
                        : "",
                    )
                  }
                />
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
