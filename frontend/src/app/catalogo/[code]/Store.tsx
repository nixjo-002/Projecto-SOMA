"use client";
import { catalogCards, variantLabel } from "@/lib/catalogVariants";
import TrackingLink from "./TrackingLink";
import { useCatalogVisit } from "./useCatalogVisit";
import {
  Minus,
  Search,
  Trash2,
  CheckCircle2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ShoppingBag,
  Plus,
  ArrowUpRight,
} from "lucide-react";
import { catalogColor } from "@/lib/catalogColor";
import { priceOffer, type Offer } from "@/lib/catalogOffer";
import Image from "next/image";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import styles from "./store.module.css";

import type { Theme } from "@/lib/localCatalog";
const titles: Record<Theme, string> = {
  costa: "La tienda",
  tinta: "Ediciones",
  miel: "Nuestro catálogo",
  bosque: "El catálogo",
  ebano: "La colección",
  lino: "Colección",
  brasa: "La carta",
  estudio: "Servicios",
};
type Product = {
  variantGroup?: string;
  gallery?: string[];
  image?: string;
  description?: string;
  id: string;
  name: string;
  price: number;
  category: string;
  pictured: boolean;
};
export type Shop = {
  offer?: Offer;
  profile?: {
    sections?: StoreSection[];
    logoStyle?: string;
    logoBackground?: string;
    announcement?: string;
    titleFont?: string;
    infoPosition?: string;
    cover?: string;
    mobileCover?: string;
    cardImage?: string;
    tagline?: string;
    location?: string;
    hours?: string;
    story?: string;
    whatsapp?: string;
    instagram?: string;
    mobile?: string;
    desktop?: string;
  };
  logo: string;
  accent: string;
  closed: string[];
  name: string;
  intro: string;
  version: number;
  theme: Theme;
  items: Product[];
};
const money = (n: number) => "$" + (n / 100).toFixed(2);

function Seal({ theme }: { theme: Theme }) {
  if (theme === "bosque")
    return (
      <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <path d="M16 89 Q41 40 85 14 M22 78 Q-5 18 89 8 Q84 104 22 78Z" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            d={`M${24 + 12 * i} ${70 - 12 * i} l-1 ${-30 + 4 * i} M${24 + 12 * i} ${76 - 12 * i} l${32 - 3 * i} -4`}
          />
        ))}
      </svg>
    );
  if (theme === "ebano")
    return (
      <svg viewBox="0 0 100 100" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path key={i} d="M50 2 69 50 50 98 31 50Z" transform={`rotate(${i * 22.5} 50 50)`} />
        ))}
      </svg>
    );
  if (theme === "brasa")
    return (
      <svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
        <path d="M45 98C-11 80 39 39 24 24Q44 33 42 47Q62 24 50 1Q84 22 69 54Q81 49 84 31C109 89 67 96 57 98Q75 80 56 56Q54 66 46 72Q35 81 45 98" />
      </svg>
    );
  if (theme === "estudio")
    return (
      <svg viewBox="0 0 100 100" stroke="currentColor" strokeWidth="10" aria-hidden="true">
        {[0, 30, 60, 90, 120, 150].map((i) => (
          <path key={i} d="M50 1V99" transform={`rotate(${i} 50 50)`} />
        ))}
      </svg>
    );
  if (theme === "lino")
    return (
      <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse key={i} cx="50" cy="50" rx="24" ry="48" transform={`rotate(${i * 10 - 30} 50 50)`} />
        ))}
      </svg>
    );

  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse key={i} cx="60" cy="34" rx="11" ry="29" transform={`rotate(${i * 22.5} 60 60)`} />
      ))}
      <circle cx="60" cy="60" r="12" fill="currentColor" />
    </svg>
  );
}
type StoreSection = {
  kind: "gallery" | "carousel" | "banner" | "featured";
  refs: string[];
  title: string;
  text: string;
};
function Showcase({
  index,
  block,
  products,
  source,
  media,
  visit,
}: {
  index: number;
  block: StoreSection;
  products: Product[];
  source: (item: Product) => string;
  media: (id: string) => string;
  visit: (id: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const carousel = block.kind === "carousel";
  function slide(step: number) {
    const el = track.current;
    if (!el) return;
    const width = el.children[1]?.getBoundingClientRect().left - el.children[0]?.getBoundingClientRect().left;
    if (!width) return;
    const index = (Math.round(el.scrollLeft / width) + step + el.children.length) % el.children.length;
    el.scrollTo({
      left: width * index,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }
  const label =
    block.title.trim() ||
    { banner: "Promoción", carousel: "Carrusel", gallery: "Galería", featured: "Destacados" }[block.kind];
  return (
    <section id={"section-" + index} className={styles.showcase} data-kind={block.kind} aria-label={label}>
      <div className={styles.sectionCopy}>
        <div>
          {block.title.trim() && <h2>{block.title}</h2>}
          {block.text.trim() && <p>{block.text}</p>}
          {block.kind === "banner" && (
            <a href="#catalogo">
              Ver catálogo <ArrowDown size={16} />
            </a>
          )}
        </div>
        {carousel && (
          <div className={styles.arrows}>
            <button type="button" aria-label="Imagen anterior" onClick={() => slide(-1)}>
              <ChevronLeft />
            </button>
            <button type="button" aria-label="Siguiente imagen" onClick={() => slide(1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className={styles.tiles} ref={track} tabIndex={carousel ? 0 : undefined}>
        {block.refs.map((id, i) => {
          if (block.kind !== "featured")
            return (
              <div key={id} className={styles.frame}>
                {media(id) && (
                  <Image
                    fill
                    unoptimized
                    src={media(id)}
                    alt={label + " · " + (i + 1) + " de " + block.refs.length}
                  />
                )}
              </div>
            );
          const p = products.find((product) => product.id === id);
          return (
            p && (
              <button type="button" key={id} onClick={() => visit(id)}>
                <span className={styles.frame}>
                  {p.pictured ? <Image unoptimized fill alt="" src={source(p)} /> : p.name.slice(0, 1)}
                </span>
                <span>{variantLabel(p)}</span>
                <strong>{money(p.price)} ↗</strong>
              </button>
            )
          );
        })}
      </div>
    </section>
  );
}
// On local HTTP previews a phone may expose getRandomValues but not randomUUID.
function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (n, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0"),
  ).join("");
}
function normalized(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function Quantity({
  label,
  value,
  max,
  change,
}: {
  label: string;
  value: number;
  max: number;
  change: (value: number) => void;
}) {
  return (
    <div className={styles.quantity}>
      <button
        type="button"
        disabled={value <= 1}
        aria-label={"Restar una unidad de " + label}
        onClick={() => change(value - 1)}
      >
        <Minus size={17} aria-hidden />
      </button>
      <input
        aria-label={"Cantidad de " + label}
        type="number"
        inputMode="numeric"
        required
        min={1}
        max={max}
        value={value || ""}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= 0 && n <= max) change(n);
        }}
        onBlur={() => {
          if (!value) change(1);
        }}
      />
      <button
        type="button"
        disabled={value >= max}
        aria-label={"Sumar una unidad de " + label}
        onClick={() => change(value + 1)}
      >
        <Plus size={17} aria-hidden />
      </button>
    </div>
  );
}

export default function Store({
  code,
  shop,
  preview = false,
  draftImages,
  edit,
}: {
  code: string;
  shop: Shop;
  preview?: boolean;
  draftImages?: Record<string, string>;
  edit?: (target: "cover" | "logo" | "text" | "product", id?: string) => void;
}) {
  const visit = useCatalogVisit(code, shop.version, preview);
  const profile = shop.profile ?? {};
  const [cart, setCart] = useState<Record<string, number>>({});
  const [instructions, setInstructions] = useState<Record<string, string>>({});
  const [selected, select] = useState("");
  const [view, setView] = useState(0);
  const detail = useRef<HTMLDialogElement>(null);
  const [coupon, setCoupon] = useState("");
  const [entered, typeCoupon] = useState("");
  const offer = shop.offer;
  const items = priceOffer(shop.items, offer, cart, !!coupon);
  const applies = offer?.products.some((id) => cart[id] > 0);
  const names = items
    .filter((p) => offer?.products.includes(p.id))
    .map((p) => variantLabel(p))
    .join(" · ");

  const media = (id: string) => (draftImages ? draftImages[id] : "/api/catalogo/" + code + "/" + id);
  const feature = items.find((p) => p.pictured) ?? items[0];
  const source = (p: Product) =>
    draftImages
      ? media(p.image ?? p.id)
      : preview && !code
        ? "/catalog-demo/" + p.id + ".webp"
        : "/api/catalogo/" + code + "/" + p.id;
  const card = (p: Product) =>
    draftImages || (preview && !code) || p === feature ? source(p) : source(p) + "?size=card";
  const [category, setCategory] = useState("");
  const [query, search] = useState("");
  const term = normalized(query);
  const bakery = ["miel", "lino", "ebano"].includes(shop.theme);
  const editing = preview && draftImages && edit;
  const inferPresentations = bakery && !editing;
  const allCards = catalogCards(items, "", inferPresentations);
  const cards = (category ? catalogCards(items, category, inferPresentations) : allCards).filter(
    (entry) =>
      !term ||
      entry.options.some((p) =>
        normalized([variantLabel(p), p.description, p.category].join(" ")).includes(term),
      ),
  );
  const [quantity, setQuantity] = useState(1);
  const current = items.find((p) => p.id === selected);
  const additionPrice = current
    ? priceOffer(
        shop.items,
        offer,
        { ...cart, [current.id]: (cart[current.id] ?? 0) + quantity },
        !!coupon,
      ).find((p) => p.id === current.id)!.price
    : 0;
  const [checkout, setCheckout] = useState(false);
  const [requested, setRequested] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  function step(delivery: boolean) {
    setCheckout(delivery);
    setError("");
    requestAnimationFrame(() => {
      dialog.current?.scrollTo(0, 0);
      title.current?.focus({ preventScroll: true });
    });
  }
  const activeCard = cards.find((entry) => entry.options.some((item) => item.id === selected));
  const views = current
    ? [current.pictured && source(current), ...(current.gallery ?? []).map(media)].filter(
        (url): url is string => !!url,
      )
    : [];
  const seal = <Seal theme={shop.theme} />;
  function showProduct(id: string) {
    setQuantity(1);
    select(id);
    setView(0);
    detail.current?.showModal();
    detail.current?.scrollTo(0, 0);
  }
  const jump = (id: string) => {
    setCategory("");
    search("");
    showProduct(id);
  };

  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef("");
  const lines = items.filter((p) => cart[p.id] !== undefined);
  const units = lines.reduce((n, p) => n + cart[p.id], 0);
  const amount = lines.reduce((sum, p) => sum + p.price * cart[p.id], 0);
  const total = money(amount);
  const savings = lines.reduce((sum, p) => sum + (p.listPrice - p.price) * cart[p.id], 0);
  async function validateCoupon() {
    setError("");
    if (preview) {
      setCoupon("preview");
      return;
    }
    const value = entered.trim().toUpperCase();
    setBusy(true);
    try {
      const response = await fetch("/api/catalogo/" + code, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkCoupon: value, version: shop.version }),
      });
      if (!response.ok || !(await response.json()).received) {
        setError(
          response.status === 429
            ? "Espera un minuto para volver a intentar."
            : "Revisa el cupón y su vigencia.",
        );
        return;
      }
      setCoupon(value);
    } catch {
      setError("No se pudo comprobar el cupón.");
    } finally {
      setBusy(false);
    }
  }

  const filters = Array.from(new Set(items.map((p) => p.category).filter(Boolean)));
  function change(id: string, n: number) {
    if (n > 0) visit.current?.add(id);
    setCart((old) => ({ ...old, [id]: n }));
  }
  function remove(id: string) {
    const next = { ...cart };
    delete next[id];
    setInstructions((old) => ({ ...old, [id]: "" }));
    setCart(next);
    if (!Object.keys(next).length) dialog.current?.close();
  }
  function open() {
    step(false);
    if (!preview && !key.current) key.current = requestId();
    dialog.current?.showModal();
  }
  function close() {
    if (tracking) {
      setCart({});
      setInstructions({});
      setCoupon("");
      typeCoupon("");
      setTracking("");
      key.current = "";
    }
    dialog.current?.close();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview || busy || !lines.length) return;
    if (applies && offer?.kind === "coupon" && entered.trim() && !coupon) {
      setError("Aplica el cupón o borra el código antes de enviar.");
      return;
    }
    if (!checkout) {
      step(true);
      return;
    }
    const fields = new FormData(e.currentTarget);
    const notes = String(fields.get("notes")).trim();
    const tooLong = lines.find(
      (p) => [instructions[p.id]?.trim(), notes].filter(Boolean).join("\n").length > 500,
    );
    if (tooLong) {
      setError(
        "Las indicaciones de " + variantLabel(tooLong) + " y las generales juntas admiten 500 caracteres.",
      );
      return;
    }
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
          items: lines.map((p) => ({
            product: p.id,
            quantity: cart[p.id],
            instruction: instructions[p.id]?.trim() || undefined,
          })),
          expectedTotal: amount,
          visit: visit.current?.visit,
          coupon: coupon && applies ? coupon : undefined,
          id: key.current,
          version: shop.version,

          name: String(fields.get("name")).trim(),
          phone: String(fields.get("phone")).trim(),
          delivery,
          notes,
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
      setRequested(delivery.slice(0, 10).split("-").reverse().join("/") + " · " + delivery.slice(11, 16));
      setTracking(result.tracking);
      title.current?.focus({ preventScroll: true });
      dialog.current?.scrollTo(0, 0);
    } catch {
      setError("No pudimos confirmar el envío. Reintenta aquí.");
    } finally {
      setBusy(false);
    }
  }
  const information = (profile.story ||
    profile.location ||
    profile.hours ||
    profile.instagram ||
    profile.whatsapp) && (
    <section
      aria-label="Información del negocio"
      data-draft={draftImages ? "info" : undefined}
      className={styles.identity}
    >
      {profile.location && <span>{profile.location}</span>}
      {profile.hours && <span>{profile.hours}</span>}
      {profile.whatsapp && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={draftImages ? undefined : "https://wa.me/" + profile.whatsapp}
        >
          WhatsApp ↗
        </a>
      )}
      {profile.instagram && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={draftImages ? undefined : "https://www.instagram.com/" + profile.instagram + "/"}
        >
          Instagram ↗
        </a>
      )}
      {profile.story && (
        <details>
          <summary>Nuestra historia</summary>
          <p>{profile.story}</p>
        </details>
      )}
    </section>
  );
  const pencil = (
    <i className={styles.editMark} aria-hidden>
      <Pencil size={16} />
    </i>
  );
  const shortcut = (target: "logo" | "cover" | "text", label: string) =>
    editing && (
      <button type="button" className={styles.shortcut} aria-label={label} onClick={() => editing(target)}>
        {pencil}
      </button>
    );
  const banner =
    profile.cover || profile.mobileCover ? (
      <picture data-draft={draftImages ? "cover" : undefined} className={editing ? undefined : styles.banner}>
        {profile.mobileCover && <source media="(max-width: 650px)" srcSet={media(profile.mobileCover)} />}
        <Image fill unoptimized loading="eager" alt="" src={media(profile.cover || profile.mobileCover!)} />
      </picture>
    ) : null;
  const wide = !!shop.logo && profile.logoStyle === "wide";
  return (
    <main
      className={styles.store}
      data-theme={shop.theme}
      data-bakery={bakery || undefined}
      data-editing={!!editing || undefined}
      data-font={profile.titleFont}
      data-mobile={profile.mobile}
      data-desktop={profile.desktop}
      data-demo={(preview && !code && !draftImages) || undefined}
      style={catalogColor(shop.accent) as CSSProperties}
    >
      <div className={styles.wrap}>
        {offer && (
          <div id="oferta" className={styles.deal}>
            <b>
              {offer.percent} %{" "}
              {offer.kind === "coupon" ? "con cupón" : offer.kind === "combo" ? "en combo" : "de descuento"}
            </b>
            <span>{names}</span>
            <small>
              {offer.kind === "combo"
                ? "Añade la misma cantidad de cada producto. "
                : offer.kind === "coupon"
                  ? "Aplica tu código en el carrito. "
                  : ""}
              Hasta el {offer.end.split("-").reverse().join("/")} · Ecuador continental
            </small>
          </div>
        )}
        {profile.announcement?.trim() && (
          <div className={styles.announcement}>{profile.announcement.trim()}</div>
        )}
        <div data-draft={draftImages ? "mast" : undefined} className={styles.mast}>
          <div
            className={styles.signature}
            data-wide={wide || undefined}
            data-backdrop={profile.logoBackground}
          >
            {shop.logo ? (
              <Image
                unoptimized
                alt={wide ? shop.name : ""}
                width={50}
                height={50}
                src={draftImages ? shop.logo : "data:image/webp;base64," + shop.logo}
              />
            ) : (
              seal
            )}
            {!wide && <span>{bakery ? profile.tagline || "Pedidos por encargo" : shop.name}</span>}
          </div>
          {editing
            ? shortcut("logo", shop.logo ? "Editar logo" : "Añadir logo")
            : preview && <small>Vista previa</small>}
          {!editing && (
            <button type="button" onClick={open} disabled={!lines.length} aria-label={"Carrito · " + total}>
              <ShoppingBag size={19} aria-hidden />
              {units}
            </button>
          )}
        </div>
        <header className={styles.hero} data-compact={(bakery && !banner) || undefined}>
          <div data-draft={draftImages ? "copy" : undefined} className={styles.copy}>
            {!bakery && <span>
              {profile.tagline ||
                (shop.theme === "estudio" ? "Proyectos por encargo" : "Pedidos por encargo")}
            </span>}
            {bakery && wide && profile.tagline && <span>{profile.tagline}</span>}
            <h1>{shop.name}</h1>
            <p>{shop.intro || "Elige tus favoritos y solicita una fecha de entrega."}</p>
            {shortcut("text", "Editar textos")}
            {(!bakery || banner || information || !!profile.sections?.length) && <a data-draft={draftImages ? "action" : undefined} href="#catalogo">
              Ver {shop.theme === "brasa" ? "la carta" : shop.theme === "estudio" ? "servicios" : "catálogo"}{" "}
              <ArrowDown size={17} aria-hidden />
            </a>}
          </div>
          {banner ? (
            editing ? (
              <div className={styles.banner}>
                {banner}
                {shortcut("cover", "Editar portada")}
              </div>
            ) : (
              banner
            )
          ) : feature && !bakery ? (
            <button
              data-draft={draftImages ? "cover" : undefined}
              className={styles.feature}
              onClick={() => (editing ? editing("cover") : jump(feature.id))}
              aria-label={editing ? "Editar portada" : "Ver " + variantLabel(feature)}
            >
              <div className={styles.art}>{seal}</div>
              <div className={styles.cover}>
                {feature.pictured ? (
                  <Image unoptimized fill loading="eager" alt="" src={source(feature)} />
                ) : (
                  seal
                )}
              </div>
              {editing ? (
                pencil
              ) : (
                <div className={styles.caption}>
                  {variantLabel(feature)} · {money(feature.price)} <ArrowUpRight size={16} aria-hidden />
                </div>
              )}
            </button>
          ) : (
            editing && (
              <button type="button" className={styles.emptyCover} onClick={() => editing("cover")}>
                <Pencil size={16} aria-hidden /> Añadir portada
              </button>
            )
          )}
        </header>
        {profile.infoPosition !== "bottom" && information}
        {profile.sections?.map((block, i) => (
          <Showcase
            index={i}
            key={i + "-" + block.kind}
            block={block}
            products={items}
            media={media}
            visit={jump}
            source={card}
          />
        ))}
        <div className={styles.heading}>
          <h2 id="catalogo">{bakery ? "Menú" : titles[shop.theme]}</h2>
          <span>{bakery ? "Precios en USD" : "USD · " + cards.length}</span>
        </div>
        {!editing && (bakery ? allCards : items).length > 6 && (
          <label className={styles.search}>
            <Search size={19} aria-hidden />
            <input
              aria-label="Buscar en el catálogo"
              type="search"
              placeholder="Buscar en el catálogo"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        {!cards.length && !!term && (
          <div className={styles.emptySearch} role="status">
            <p>No encontramos coincidencias{category ? " en " + category : ""}.</p>
            <button
              type="button"
              onClick={() => {
                search("");
                setCategory("");
              }}
            >
              Ver todo el catálogo
            </button>
          </div>
        )}
        {!!filters.length && (
          <nav className={styles.filters} aria-label="Categorías">
            {["", ...filters].map((label) => (
              <button key={label} aria-pressed={category === label} onClick={() => setCategory(label)}>
                {label || "Todo"}
              </button>
            ))}
          </nav>
        )}
        <section data-catalog-items="" className={styles.items}>
          {cards.map(({ product: p, options, grouped, title, minimum, labels }) => (
            <article data-text={(bakery && !p.pictured && !editing) || undefined} data-product={p.id} key={p.id} id={"item-" + p.id} tabIndex={-1}>
              {options
                .filter((item) => item.id !== p.id)
                .map((item) => (
                  <span aria-hidden key={item.id} id={"item-" + item.id} className={styles.variantAnchor} />
                ))}
              {(!bakery || p.pictured || editing) && <div className={styles.photo}>
                <button
                  type="button"
                  className={styles.openPhoto}
                  aria-label={(editing ? "Editar foto de " : "Abrir foto de ") + title}
                  aria-haspopup="dialog"
                  onClick={() => (editing ? editing("product", p.id) : showProduct(p.id))}
                />
                {!!p.gallery?.length && (
                  <span className={styles.viewCount}>{p.gallery.length + 1} fotos</span>
                )}
                {p.pictured ? (
                  <Image unoptimized fill alt={variantLabel(p)} src={card(p)}
                    onLoad={bakery ? ({ currentTarget: image }) => {
                      image.toggleAttribute("data-thumbnail", image.naturalWidth <= 240);
                    } : undefined}
                  />
                ) : (
                  <>
                    {seal}
                    <b>{p.name.slice(0, 1)}</b>
                  </>
                )}
              </div>}
              <div className={styles.detail} data-draft="product-details">
                <div>
                  {p.category && <small>{p.category}</small>}
                  <h3>
                    <button
                      type="button"
                      className={styles.showProduct}
                      aria-label={(editing ? "Editar " : "Ver detalles de ") + title}
                      aria-haspopup="dialog"
                      onClick={() => (editing ? editing("product", p.id) : showProduct(p.id))}
                    >
                      {title}{!bakery && <ArrowUpRight size={16} aria-hidden />}
                    </button>
                  </h3>
                  {grouped ? (
                    <p className={styles.description}>{bakery && labels.join(" · ").length <= 36 ? labels.join(" · ") : options.length + " opciones"}</p>
                  ) : (
                    p.description && <p className={styles.description}>{p.description}</p>
                  )}
                </div>
                <strong>
                  {grouped ? (
                    <>
                      <small>Desde</small>
                      {money(minimum)}
                    </>
                  ) : (
                    <>
                      {p.listPrice > p.price && <del className={styles.before}>{money(p.listPrice)}</del>}
                      {money(p.price)}
                    </>
                  )}
                </strong>
              </div>
              {editing ? (
                <button type="button" onClick={() => editing("product", p.id)}>
                  {grouped ? "Editar variantes" : "Editar ficha"}
                </button>
              ) : grouped ? (
                <button
                  type="button"
                  onClick={() => showProduct(p.id)}
                  aria-haspopup="dialog"
                  aria-label={"Elegir variante de " + title}
                >
                  Elegir opción <ChevronRight size={18} aria-hidden />
                </button>
              ) : (
                <button
                  disabled={cart[p.id] >= 10000}
                  onClick={() => change(p.id, (cart[p.id] ?? 0) + 1)}
                  aria-label={"Agregar " + variantLabel(p)}
                >
                  {cart[p.id] ? "En carrito · " + cart[p.id] : "Agregar"}
                  <Plus size={18} aria-hidden />
                </button>
              )}
            </article>
          ))}
        </section>
        {!editing && !!lines.length && (
          <div className={styles.basket}>
            <button onClick={open}>
              <span>
                Ver carrito · {units} {units === 1 ? "ud." : "uds."}
              </span>
              <strong aria-live="polite">{total} →</strong>
            </button>
          </div>
        )}
        {profile.infoPosition === "bottom" && information}
        <footer>
          Gestionado con <b>SOMA</b> · Catálogo local de prueba
        </footer>
      </div>
      <dialog
        className={styles.productSheet}
        ref={detail}
        aria-labelledby="product-title"
        onClose={() => select("")}
      >
        <div className={styles.heading}>
          <span>{current?.category || shop.name}</span>
          <button type="button" aria-label="Cerrar ficha" onClick={() => detail.current?.close()}>
            ×
          </button>
        </div>
        {current && (
          <div className={styles.productBody}>
            {views.length > 0 && (
              <div>
                <div className={styles.largePhoto}>
                  <Image
                    unoptimized
                    fill
                    src={views[view] ?? views[0]}
                    alt={variantLabel(current) + " · Vista " + (view + 1)}
                  />
                </div>
                {views.length > 1 && (
                  <div className={styles.angles} aria-label="Fotos del producto" role="group">
                    {views.map((uri, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={"Ver foto " + (i + 1) + " de " + views.length}
                        aria-pressed={view === i}
                        onClick={() => setView(i)}
                      >
                        <Image unoptimized fill src={preview || !code ? uri : uri + "?size=thumb"} alt="" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className={styles.productInfo}>
              <h2 id="product-title">{activeCard?.title ?? variantLabel(current)}</h2>
              {activeCard?.grouped && (
                <div className={styles.variants} role="group" aria-label="Elige una variante">
                  {activeCard.options.map((option, index) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={current.id === option.id}
                      onClick={() => {
                        setView(0);
                        setQuantity(1);
                        select(option.id);
                      }}
                    >
                      <span>{activeCard.labels[index]}</span>
                      <strong>
                        {option.listPrice > option.price && <del>{money(option.listPrice)} </del>}
                        {money(option.price)}
                      </strong>
                    </button>
                  ))}
                </div>
              )}
              {!activeCard?.grouped && (
                <strong>
                  {current.listPrice > current.price && <del>{money(current.listPrice)} </del>}
                  {money(current.price)}
                </strong>
              )}
              {current.description && <p>{current.description}</p>}
              {(cart[current.id] ?? 0) < 10000 && (
                <div className={styles.quantityRow}>
                  Cantidad
                  <Quantity
                    label={variantLabel(current)}
                    value={quantity}
                    max={10000 - (cart[current.id] ?? 0)}
                    change={setQuantity}
                  />
                </div>
              )}
              <button
                type="button"
                disabled={!quantity || cart[current.id] >= 10000}
                onClick={() => {
                  change(current.id, (cart[current.id] ?? 0) + quantity);
                  detail.current?.close();
                  open();
                }}
              >
                {cart[current.id] >= 10000
                  ? "Límite de unidades alcanzado"
                  : "Agregar al carrito · " + money(quantity * additionPrice)}
              </button>
              {!!cart[current.id] && (
                <button
                  type="button"
                  className={styles.reviewCart}
                  onClick={() => {
                    detail.current?.close();
                    open();
                  }}
                >
                  Ver carrito · {cart[current.id]} de este producto
                </button>
              )}
            </div>
          </div>
        )}
      </dialog>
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
        {!tracking && !preview && (
          <div className={styles.progress}>
            <span>{checkout ? "Paso 2 de 2" : "Paso 1 de 2"}</span>
            <i />
            <i data-active={checkout} />
          </div>
        )}
        <h2 id="title" ref={title} tabIndex={-1}>
          {tracking ? "Solicitud recibida" : checkout ? "Entrega y contacto" : "Tu carrito"}
        </h2>
        {tracking ? (
          <div role="status">
            <div className={styles.requestSummary}>
              <CheckCircle2 size={26} aria-hidden />
              <div>
                <strong>
                  {units} {units === 1 ? "unidad" : "unidades"} · {total}
                </strong>
                <p>
                  Entrega solicitada
                  <br />
                  {requested}
                </p>
              </div>
            </div>
            <p>
              Guarda el enlace privado para consultar el estado de cada producto. El negocio aún debe
              confirmar la entrega. No se ha cobrado nada.
            </p>
            <a className={styles.track} href={"/catalogo/" + code + "/seguimiento/" + tracking}>
              Seguir mi pedido →
            </a>
            <TrackingLink path={"/catalogo/" + code + "/seguimiento/" + tracking} />
            <button onClick={close}>Volver al catálogo</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <fieldset disabled={busy || checkout} hidden={checkout}>
              {lines.map((p) => (
                <div key={p.id} className={styles.lineGroup}>
                  <div className={styles.cartItem}>
                    <div className={styles.itemName}>
                      {p.pictured && (
                        <span>
                          <Image unoptimized fill alt="" src={card(p)} />
                        </span>
                      )}
                      <div>
                        <b>{variantLabel(p)}</b>
                        <small>{money(p.price)} por unidad</small>
                      </div>
                      <button
                        type="button"
                        aria-label={"Quitar " + variantLabel(p)}
                        onClick={() => remove(p.id)}
                      >
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </div>
                    <div className={styles.quantityRow}>
                      <Quantity
                        label={variantLabel(p)}
                        value={cart[p.id]}
                        max={10000}
                        change={(n) => change(p.id, n)}
                      />
                      <strong>{money(p.price * cart[p.id])}</strong>
                    </div>
                  </div>
                  <details>
                    <summary>
                      Añadir indicaciones
                      {instructions[p.id]?.trim() ? " ✓" : ""}
                    </summary>
                    <textarea
                      rows={2}
                      maxLength={160}
                      aria-label={"Indicaciones para " + variantLabel(p)}
                      placeholder="Color, presentación o mensaje especial"
                      value={instructions[p.id] ?? ""}
                      onChange={(e) => setInstructions({ ...instructions, [p.id]: e.target.value })}
                    />
                    <small>Se aplican a todas sus unidades. El negocio confirmará si es posible.</small>
                  </details>
                </div>
              ))}
              {offer?.kind === "coupon" &&
                applies &&
                (coupon ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCoupon("");
                      typeCoupon("");
                      setError("");
                    }}
                  >
                    Quitar cupón
                  </button>
                ) : (
                  <div className={styles.coupon}>
                    {!preview && (
                      <label>
                        Cupón
                        <input
                          maxLength={20}
                          autoComplete="off"
                          value={entered}
                          onChange={(e) => {
                            typeCoupon(e.target.value);
                            setError("");
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void validateCoupon();
                            }
                          }}
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={busy || (!preview && !entered.trim())}
                      onClick={() => void validateCoupon()}
                    >
                      {preview ? "Simular cupón" : "Aplicar"}
                    </button>
                  </div>
                ))}
              {offer?.kind === "combo" && applies && !savings && (
                <p>Para activar el combo, añade cantidades iguales de {names}.</p>
              )}
              {error && !checkout && <p role="alert">{error}</p>}
              <div className={styles.totals} role="status">
                {savings > 0 && (
                  <>
                    <span>
                      Subtotal <b>{money(amount + savings)}</b>
                    </span>
                    <span>
                      Descuento <b>−{money(savings)}</b>
                    </span>
                  </>
                )}
                <span>
                  Total <strong>{total}</strong>
                </span>
              </div>
              {preview ? (
                <p>Vista previa. Aquí puedes probar el carrito sin enviar solicitudes.</p>
              ) : (
                <button type="submit">Continuar con la entrega</button>
              )}
              <button type="button" className={styles.secondary} onClick={close}>
                Seguir comprando
              </button>
            </fieldset>
            {!preview && (
              <fieldset disabled={!checkout || busy} hidden={!checkout}>
                <div className={styles.summary}>
                  <strong>
                    {units} {units === 1 ? "unidad" : "unidades"} · {total}
                  </strong>
                  <button type="button" onClick={() => step(false)}>
                    Editar carrito
                  </button>
                </div>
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
                    min={checkout ? new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 16) : undefined}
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
                  Indicaciones generales del pedido
                  <textarea name="notes" rows={2} maxLength={500} />
                </label>
                <p>
                  Usaremos tus datos para coordinar este pedido. La entrega queda pendiente de confirmación.
                </p>
                {error && <p role="alert">{error}</p>}
                <button type="submit">{busy ? "Enviando…" : "Enviar solicitud · " + total}</button>
              </fieldset>
            )}
          </form>
        )}
      </dialog>
    </main>
  );
}
