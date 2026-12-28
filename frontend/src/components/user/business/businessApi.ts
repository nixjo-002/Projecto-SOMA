import type { Kind } from '@/lib/business/cash';
import type { Catalog, Inbox } from '@/lib/business/catalog';
import type { Outcome, Run } from '@/lib/business/inventory';
import type { Product, Quote, Workshop } from '@/lib/business/model';

// «Mi negocio» del propio socio: todo pasa por `/api/user/business/*` (lista cerrada en
// lib/businessProxy.ts) y el backend resuelve el negocio con la sesión.

export type Dashboard = Workshop | { shop: null };

export const businessKey = (userId: string) => `business:${userId}`;

function messageOf(body: unknown, fallback: string) {
    const message = (body as { message?: unknown } | null)?.message;
    if (Array.isArray(message)) return String(message[0] ?? fallback);
    return typeof message === 'string' && message ? message : fallback;
}

async function call<T>(path: string, body?: object): Promise<T> {
    const res = await fetch('/api/user/business' + (path ? '/' + path : ''), body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }
        : { cache: 'no-store' });
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) throw new Error(messageOf(json, 'No pudimos completar la operación. Intenta de nuevo.'));
    return json as T;
}

export const fetchDashboard = () => call<Dashboard>('');
export const createBusiness = (name: string) => call<{ id: string; name: string }>('', { name, activity: 'preparations' });
export const changeStatus = (quote: string, status: 'ready' | 'delivered' | 'cancelled') => call<{ status: string }>('status', { quote, status });
export const recordCollection = (body: { quote: string; sequence: number; cents: number; method: 'cash' | 'transfer' }) =>
    call<{ sequence: number; repeated: boolean }>('collections', { quote: body.quote, sequence: body.sequence, cents: body.cents, method: body.method });

// Preparación con inventario (mobile/src/business/RunSheet.tsx). `version` es la del inventario
// que se leyó: si otro aparato lo cambió, el backend rechaza y hay que recargar.
type Stock = { quote: string; version: number };
export type Use = { recipe: string; offer: string; amount: number };
export type Yield = { recipe: string; produced: number; keep: number; active: number; extras: number };

export const previewRun = (b: Stock & { reuse: string[] }) =>
    call<Run>('preview', { quote: b.quote, version: b.version, reuse: b.reuse });
export const startRun = (b: Stock & { reuse: string[]; uses: Use[] }) =>
    call<unknown>('produce', { quote: b.quote, version: b.version, reuse: b.reuse, uses: b.uses.map((u) => ({ recipe: u.recipe, offer: u.offer, amount: u.amount })) });
export const finishRun = (b: Stock & { packaging: number; yields: Yield[]; confirm: boolean }) =>
    call<Outcome>('finish', {
        quote: b.quote, version: b.version, packaging: b.packaging, confirm: b.confirm,
        yields: b.yields.map((y) => ({ recipe: y.recipe, produced: y.produced, keep: y.keep, active: y.active, extras: y.extras })),
    });

// Venta de varios productos (mobile/src/business/SaleSheet.tsx): se cobra y se entrega entera.
// `sequence` y `payments` son lo que la pantalla vio: si otro aparato registró algo, el backend
// rechaza en vez de duplicar o cerrar con datos viejos.
export type SalePaymentInput = { cents: number; method: 'cash' | 'transfer'; reference: string; proof?: string };

export const salePayment = (cart: string, sequence: number, p: SalePaymentInput) =>
    call<unknown>('sale-payment', {
        cart, sequence,
        payment: { cents: p.cents, method: p.method, reference: p.reference, ...(p.proof ? { proof: p.proof } : {}) },
    });
export const saleStatus = (cart: string, status: 'delivered' | 'cancelled', payments: number) =>
    call<{ status: string }>('sale-status', { cart, status, payments });
export const saleProof = (cart: string, sequence: number) =>
    call<{ photo: string }>('sale-receipt', { cart, sequence });

// Inventario (mobile/src/business/InventoryPanel.tsx). Compra y baja llevan la versión del
// inventario que se leyó; el mínimo lleva el valor anterior: si cambió, el backend rechaza.
// `replace`: el lote sustituye a otra presentación en las recetas (el socio confirma que es equivalente).
export const purchaseStock = (b: { version: number; offer: string; packs: number; cents: number; expiry?: string; replace?: string; paid?: number; due?: string }) =>
    call<{ version: number }>('purchase', { version: b.version, offer: b.offer, packs: b.packs, cents: b.cents, ...(b.due ? { paid: b.paid, due: b.due } : {}), ...(b.expiry ? { expiry: b.expiry } : {}), ...(b.replace ? { replace: b.replace, equivalent: true } : {}) });
export const discardLot = (b: { version: number; lot: string; amount: number; reason: string }) =>
    call<{ version: number }>('discard', { version: b.version, lot: b.lot, amount: b.amount, reason: b.reason });
export const setMinimum = (b: { offer: string; previous: number; minimum: number }) =>
    call<unknown>('minimum', { offer: b.offer, previous: b.previous, minimum: b.minimum });

// Insumos y recetas (mobile/src/business/Editor.tsx y RecipeEditor.tsx). Cada guardado crea una
// versión nueva: el precio anterior y la receta anterior quedan en el historial.
export const saveOffer = (b: { name: string; icon?: string; supplier: string; unit: string; size: number; cents: number }) =>
    call<{ id: string }>('offers', { name: b.name, ...(b.icon ? { icon: b.icon } : {}), supplier: b.supplier, unit: b.unit, size: b.size, cents: b.cents });
type RecipeBody = ReturnType<typeof import('@/lib/business/recipeDraft').recipeBody>;
export const saveRecipe = (b: RecipeBody & { photo?: string; removePhoto?: boolean }) =>
    call<{ id: string }>('recipes', {
        ...(b.previous ? { previous: b.previous } : {}),
        name: b.name,
        portions: b.portions,
        ingredients: b.ingredients.map((i) => ({ offer: i.offer, quantity: i.quantity, waste: i.waste })),
        components: b.components.map((c) => ({ recipe: c.recipe, quantity: c.quantity })),
        active: b.active,
        waiting: b.waiting,
        ...(b.stages ? { stages: b.stages.map((s) => ({ kind: s.kind, minutes: s.minutes, instruction: s.instruction })) } : {}),
        hourly: b.hourly,
        extras: b.extras,
        steps: b.steps,
        ...(b.photo ? { photo: b.photo } : {}),
        ...(b.removePhoto ? { removePhoto: true } : {}),
    });
export type RecipeCosts = { cost: number; active: number; waiting: number; labor: number; materials: number; extras: number };
/** Costo de las tandas que cubren `first` porciones (sin `first`, una tanda). */
export const recipeCost = (id: string, first?: number) => call<RecipeCosts>(`recipes/${id}/cost${first && first > 1 ? '/' + first : ''}`);
export const itemPhoto = (kind: 'recipes' | 'products', id: string) => call<{ photo: string }>(`${kind}/${id}/photo`);

// Productos y cotizaciones (mobile/src/business/Editor.tsx y SimulationQuote.tsx). Un producto
// se guarda como versión nueva; una cotización con `save: false` solo calcula.
export const saveProduct = (b: { previous?: string; removePhoto?: boolean; name: string; icon?: string; recipe?: string; portions: number; packaging: number; price: number; photo?: string }) =>
    call<Pick<Product, 'id' | 'family' | 'revision'>>('products', {
        ...(b.previous ? { previous: b.previous } : {}),
        ...(b.removePhoto ? { removePhoto: true } : {}),
        name: b.name,
        ...(b.icon ? { icon: b.icon } : {}),
        ...(b.recipe ? { recipe: b.recipe } : {}),
        portions: b.portions,
        packaging: b.packaging,
        price: b.price,
        ...(b.photo ? { photo: b.photo } : {}),
    });
export const linkRecipe = (product: string, recipe: string) => call<{ id: string }>(`products/${product}/link`, { recipe });
export type QuoteRequest = { product: string; quantity: number; price: number; goal: number; offers: string[]; simulation?: { recipe: string; list: number; discount: number } };
export const quote = (b: QuoteRequest, save: boolean) =>
    call<Quote & { id?: string; created_at?: string }>('quotes', {
        product: b.product,
        quantity: b.quantity,
        price: b.price,
        goal: b.goal,
        offers: [...b.offers],
        ...(b.simulation ? { simulation: { recipe: b.simulation.recipe, list: b.simulation.list, discount: b.simulation.discount } } : {}),
        save,
    });

// Pedidos desde una cotización (mobile/src/business/OrderSheet.tsx): cliente, entrega y franja de
// producción. El backend vuelve a comprobar que la franja esté libre.
export const saveCustomer = (b: { name: string; phone: string }) => call<{ id: string }>('customers', { name: b.name, phone: b.phone });
export const createOrder = (b: { quote: string; customer: string; delivery: string; buffer: number; notes: string; inquiry?: string }) =>
    call<{ quote: string }>('orders', { quote: b.quote, customer: b.customer, delivery: b.delivery, buffer: b.buffer, notes: b.notes, ...(b.inquiry ? { inquiry: b.inquiry } : {}) });
export const moveOrder = (b: { quote: string; delivery: string; buffer: number; previous: string; previousBuffer: number }) =>
    call<{ quote: string }>('reschedule', { quote: b.quote, delivery: b.delivery, buffer: b.buffer, previous: b.previous, previousBuffer: b.previousBuffer });

// Proveedores y órdenes de compra (mobile/src/business/Suppliers.tsx y SupplyOrdersPanel.tsx).
// Una orden no mueve caja ni inventario; recibirla crea el lote y la salida de caja (o la deuda).
export type SupplierProfile = { revision: number; contact: string; phone: string; notes: string };
export type SupplierRecord = {
    profile: SupplierProfile;
    more: boolean;
    totals?: { purchased: number; remaining: number };
    history: { version: number; created: string; detail: { name: string; size: number; unit: string; packs: number; cents: number; paid?: number; supply?: number } }[];
};
// Movimiento de caja (gasto, cuenta, abono, aporte, retiro o cierre); `sequence` es el número del próximo movimiento.
// `extraQuote`: el pago de un adicional de ese pedido (no vuelve a contar como gasto general).
export const recordCash = (b: { sequence: number; kind: Kind; label: string; cents: number; bill?: number; due?: string; extraQuote?: string }) =>
    call<unknown>('cash', { sequence: b.sequence, kind: b.kind, label: b.label, cents: b.cents, ...(b.bill ? { bill: b.bill } : {}), ...(b.due ? { due: b.due } : {}), ...(b.extraQuote ? { extraQuote: b.extraQuote } : {}) });
// Vincula un gasto ya anotado con el adicional de un pedido, sin mover dinero otra vez.
export const linkExpense = (b: { sequence: number; cents: number; quote: string }) => call<unknown>('link-expense', { sequence: b.sequence, cents: b.cents, quote: b.quote });
// Presencia digital (piloto local): la tienda, su biblioteca de imágenes y sus métricas.
export const fetchCatalog = () => call<Inbox>('catalog');
export const saveCatalog = (body: object) => call<Catalog>('catalog', body);
export const catalogMedia = <T = unknown>(body: object) => call<T>('catalog-media', body);
export const uploadCatalogImage = (b: { image: string; kind: string; title: string }) => call<{ id: string; thumb: string }>('catalog-image', b);
export const catalogStats = <T>(days: number) => call<T>('catalog-stats', { days });
// Rentabilidad de una promoción del borrador (no guarda nada).
export const catalogOffer = <T>(body: object) => call<T>('catalog-offer', body);
// Bandeja: cotizar una solicitud (devuelve su cotización, la misma si ya tenía) o archivarla;
// preparar y confirmar una venta conjunta (todas las solicitudes de un carrito).
export const reviewRequest = (id: string, action: 'quote' | 'archive') => call<Workshop['quotes'][number]>('review', { id, action });
export const salePreview = (cart: string) => call<{ lines: Workshop['quotes'] }>('sale-preview', { cart });
export const saleBook = (b: { cart: string; customer: string; delivery: string; buffer: number; discount: number; quotes: string[]; advance?: SalePaymentInput }) =>
    call<unknown>('sale-book', {
        cart: b.cart, customer: b.customer, delivery: b.delivery, buffer: b.buffer, discount: b.discount, quotes: b.quotes,
        ...(b.advance ? { advance: { cents: b.advance.cents, method: b.advance.method, reference: b.advance.reference, ...(b.advance.proof ? { proof: b.advance.proof } : {}) } } : {}),
    });
// Fecha de pago acordada de un pedido (`grouped: false`, id = cotización) o de una venta (`true`, id = carrito).
export const setPaymentDue = (b: { id: string; grouped: boolean; previous: string; day: string; balance: number }) =>
    call<unknown>('payment-due', { id: b.id, grouped: b.grouped, previous: b.previous, day: b.day, balance: b.balance });
export const supplierRecord = (offer: string, before: number) => call<SupplierRecord>('supplier', { offer, before });
export const saveSupplierContact = (b: { offer: string } & SupplierProfile) =>
    call<{ revision: number }>('contact', { offer: b.offer, revision: b.revision, contact: b.contact, phone: b.phone, notes: b.notes });
export const createSupplyOrder = (b: { version: number; number: number; offer: string; packs: number; expected: string }) =>
    call<unknown>('supply', { version: b.version, number: b.number, offer: b.offer, packs: b.packs, expected: b.expected });
export type ReceiveBody = { version: number; number: number; cancel: true } | { version: number; number: number; cancel: false; packs: number; cents: number; paid: number; expiry?: string; due?: string };
export const receiveSupplyOrder = (b: ReceiveBody) => call<unknown>('receive', b.cancel
    ? { version: b.version, number: b.number, cancel: true }
    : { version: b.version, number: b.number, cancel: false, packs: b.packs, cents: b.cents, paid: b.paid, expiry: b.expiry, due: b.due });
// Venta de mostrador (counter-cart): sin `confirm` devuelve el costo y la ganancia; con `confirm` y el
// mismo costo, registra la venta cobrada y entregada y devuelve su cotización.
export type CounterReview = { sale: number; prepared: number; packaging: number; cost: number; profit: number; quote?: string };
type CounterItem = { product: string; quantity: number; price: number; source: string; unitCost?: number; separate?: boolean };
export const counterCart = (b: { items: CounterItem[]; method: 'cash' | 'transfer'; version: number; confirm: boolean; expectedCost?: number }) =>
    call<CounterReview>('counter-cart', {
        items: b.items.map((i) => ({ product: i.product, quantity: i.quantity, price: i.price, source: i.source, ...(i.unitCost !== undefined ? { unitCost: i.unitCost } : {}), ...(i.separate ? { separate: true } : {}) })),
        method: b.method, version: b.version, confirm: b.confirm, ...(b.expectedCost !== undefined ? { expectedCost: b.expectedCost } : {}),
    });
// Preparar sin pedido (stock-batch): igual, primero revisa ingredientes y costo, luego guarda la tanda.
export type BatchReview = { supplies: { name: string; supplier: string; amount: number; unit: string; missing: number }[] } & (
    | { missing: true }
    | { missing: false; total: number; materials: number; labor: number; extras: number; output: { name: string; amount: number; cents: number; recipe: string }[] }
);
export const stockBatch = (b: { recipe: string; version: number; batches: number; produced: number; expiry?: string; confirm: boolean; expectedCost?: number }) =>
    call<BatchReview>('stock-batch', {
        recipe: b.recipe, version: b.version, batches: b.batches, produced: b.produced, ...(b.expiry ? { expiry: b.expiry } : {}),
        confirm: b.confirm, ...(b.expectedCost !== undefined ? { expectedCost: b.expectedCost } : {}),
    });
