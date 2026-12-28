"use client";

import { useState } from 'react';
import { toast } from 'sonner';
import { ActionButton, InlineNotice, fieldClass } from '@/components/ui/BrandForm';
import { SomaMascot } from '@/components/ui/SomaMascot';
import { Card, Hero, PanelError, PanelLoading } from '@/components/user/panel/ui';
import { useStoredUser } from '@/components/user/profile/MemberAvatar';
import { useCachedResource } from '@/lib/memoryCache';
import type { Product, Workshop } from '@/lib/business/model';
import type { Order } from '@/lib/business/orders';
import { CashCard } from './CashPanel';
import { CounterSale } from './CounterSale';
import { StockBatch } from './StockBatch';
import { CatalogCard } from './CatalogCard';
import { CustomersCard } from './CustomersPanel';
import { businessKey, createBusiness, fetchDashboard } from './businessApi';
import { OrderDetail } from './OrderDetail';
import { InventoryCard } from './InventoryPanel';
import { OrdersPanel } from './OrdersPanel';
import { OrderStart, OrderSchedule, type SavedQuote } from './OrderCreate';
import { LinkForm, ProductForm, QuoteForm, SalesCard, type SalesView } from './ProductsPanel';
import { RecipeEditor } from './RecipeEditor';
import { OfferSheet } from './SuppliesPanel';
import { KitchenCard } from './RecipesPanel';
import { SuppliersCard } from './SuppliersPanel';
import { TodayPanel, type SetupAction } from './TodayPanel';

// «Mi negocio» en la web (docs: la app lo tiene completo en mobile/src/app/socio/negocio.tsx).
// Hoy, Pedidos y Clientes (sus saldos por fecha de pago acordada); Pedidos (crear desde una cotización, reprogramar, cobros, entregas, cancelaciones, la
// preparación con inventario y las ventas de varios productos); el inventario (compras, bajas,
// mínimos), los insumos, las recetas, los productos, las cotizaciones, los proveedores y sus
// órdenes de compra, las compras del día, la caja y los resultados, y la Presencia digital (solo
// donde el piloto está encendido: `localCatalog`, SOMA_LOCAL_CATALOG=1 en el backend).

type Flow = { kind: 'start' } | { kind: 'quote'; product: Product } | { kind: 'schedule'; quote: SavedQuote };

function CreateBusiness({ created }: { created: () => Promise<unknown> }) {
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!name.trim()) { setError('Escribe el nombre de tu negocio.'); return; }
        setBusy(true);
        setError('');
        try {
            await createBusiness(name.trim());
            await created();
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <div className="mx-auto max-w-xl space-y-4">
            <Hero>
                <SomaMascot pose="notebook" size={86} />
                <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight text-white">¿Cuánto te cuesta producir?</h1>
                <p className="mt-1 text-[15px] text-[#F6F5F0]">Compara proveedores y calcula cuánto cobrar por tu trabajo.</p>
            </Hero>
            <Card>
                <p className="text-[15px] font-bold text-[#13251A]">De la receta al precio</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[15px] text-[#4B5A50]">
                    <li>Anota cuánto cuesta cada insumo.</li>
                    <li>Define cantidades y tiempo por tanda.</li>
                    <li>Crea productos y cotiza sin afectar tus ahorros.</li>
                </ol>
                <form onSubmit={submit} className="mt-4 space-y-3">
                    <div>
                        <label htmlFor="business-name" className="mb-1.5 block text-[15px] font-bold text-[#13251A]">Nombre del negocio</label>
                        <input id="business-name" className={fieldClass} value={name} maxLength={80} aria-invalid={!!error} aria-describedby={error ? 'business-name-error' : undefined} onChange={(e) => { setName(e.target.value); setError(''); }} />
                        {error && <InlineNotice error id="business-name-error">{error}</InlineNotice>}
                    </div>
                    <ActionButton type="submit" label="Crear mi negocio" busy={busy} className="w-full" />
                </form>
            </Card>
        </div>
    );
}

export function BusinessWorkspace() {
    const user = useStoredUser();
    const resource = useCachedResource(user?.id ? businessKey(user.id) : null, fetchDashboard);
    const [order, setOrder] = useState<Order | null>(null);
    const [ordersView, setOrdersView] = useState<{ key: number; filter: 'open' | 'due' }>({ key: 0, filter: 'open' });
    const [flow, setFlow] = useState<Flow | null>(null);
    const [sales, setSales] = useState<SalesView>(null);
    // Primeros pasos: el botón abre directamente el formulario que sigue, como en la app.
    // Venta de mostrador (true o el producto elegido) y preparar sin pedido (true o la receta elegida), como la app.
    const [counter, setCounter] = useState<boolean | string>(false);
    const [batch, setBatch] = useState<boolean | string>(false);
    const [setup, setSetup] = useState<Exclude<SetupAction, { kind: 'page' | 'create' }> | null>(null);

    if (!resource.data) {
        if (resource.error) return <PanelError message={resource.error} />;
        return <PanelLoading label="Cargando tu negocio" />;
    }
    if (!resource.data.shop) return <main className="px-4 py-5 pb-12 sm:px-8 sm:py-8"><CreateBusiness created={resource.refresh} /></main>;
    const data = resource.data as Workshop;
    // El detalle se abre con el pedido tal como llegó; al guardar se vuelve a pedir todo.
    const current = order ? data.orders.find((o) => o.quote === order.quote) ?? order : null;
    // Como en la app: «En curso» abre las entregas y «Por cobrar» los saldos.
    // Toda cotización guardada para un pedido termina aquí: cliente, entrega y franja.
    const schedule = (quote: SavedQuote) => setFlow({ kind: 'schedule', quote });
    const setupAction = (action: SetupAction) => {
        if (action.kind === 'page') setSales(action.key === 'quote' ? 'quotes' : 'products');
        // «Vender» abre la venta de mostrador; «Calcular una venta» sin producto elige el producto como al crear un pedido.
        else if (action.kind === 'sell') setCounter(action.product ?? true);
        else if (action.kind === 'quote' && !('product' in action)) setFlow({ kind: 'start' });
        else if (action.kind === 'create') schedule(action.quote);
        else setSetup(action);
    };
    const showOrders = (filter: 'open' | 'due') => {
        setOrdersView((view) => ({ key: view.key + 1, filter }));
        document.getElementById('business-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const showInventory = () => document.getElementById('business-inventory')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const showPurchases = () => document.getElementById('business-purchases')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    return (
        <main className="mx-auto max-w-6xl px-4 py-5 pb-12 sm:px-8 sm:py-8">
            {/* Celular: Hoy, Pedidos, Clientes, Inventario, Insumos y recetas, Productos y cotizaciones, Compras y proveedores, Caja y resultados y, en el piloto local, Presencia digital. PC: todo eso a la izquierda y Pedidos a la derecha. */}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
                <div className="lg:col-start-1 lg:row-start-1">
                    <TodayPanel data={data} open={setOrder} showOrders={showOrders} setupAction={setupAction} startOrder={() => setFlow({ kind: 'start' })} go={(target) => (target === 'inventory' ? showInventory() : showPurchases())} />
                </div>
                <div className="lg:col-start-2 lg:row-span-8 lg:row-start-1">
                    <OrdersPanel key={ordersView.key} initialFilter={ordersView.filter} data={data} open={setOrder} start={() => setFlow({ kind: 'start' })} />
                </div>
                <div className="lg:col-start-1 lg:row-start-2">
                    <CustomersCard data={data} refresh={resource.refresh} openOrder={setOrder} />
                </div>
                <div id="business-inventory" className="scroll-mt-20 lg:col-start-1 lg:row-start-3">
                    <InventoryCard data={data} refresh={resource.refresh} prepare={() => setBatch(true)} />
                </div>
                <div className="lg:col-start-1 lg:row-start-4">
                    <KitchenCard data={data} refresh={resource.refresh} createOrder={schedule} />
                </div>
                <div className="lg:col-start-1 lg:row-start-5">
                    <SalesCard data={data} refresh={resource.refresh} openOrder={setOrder} createOrder={schedule} open={sales} setOpen={setSales} />
                </div>
                <div id="business-purchases" className="scroll-mt-20 lg:col-start-1 lg:row-start-6">
                    <SuppliersCard data={data} refresh={resource.refresh} />
                </div>
                <div className="lg:col-start-1 lg:row-start-7">
                    <CashCard data={data} refresh={resource.refresh} orders={() => showOrders('due')} openOrder={setOrder} buy={showPurchases} />
                </div>
                {data.localCatalog && (
                    <div className="lg:col-start-1 lg:row-start-8">
                        <CatalogCard data={data} refresh={resource.refresh} />
                    </div>
                )}
            </div>
            {flow?.kind === 'start' && (
                <OrderStart data={data} close={() => setFlow(null)} manage={() => { setFlow(null); setSales('products'); }}
                    selectProduct={(product) => setFlow({ kind: 'quote', product })} selectQuote={schedule} />
            )}
            {flow?.kind === 'quote' && <QuoteForm data={data} refresh={resource.refresh} product={flow.product} back={() => setFlow({ kind: 'start' })} continueOrder={schedule} />}
            {flow?.kind === 'schedule' && (
                <OrderSchedule data={data} quote={flow.quote} close={() => setFlow(null)}
                    saved={() => { setFlow(null); void resource.refresh(); toast.success('Pedido confirmado', { description: `Entrega ${flow.quote.snapshot.quantity} × ${flow.quote.snapshot.product.name}` }); showOrders('open'); }} />
            )}
            {setup?.kind === 'offer' && <OfferSheet refresh={resource.refresh} close={() => setSetup(null)} />}
            {setup?.kind === 'recipe' && <RecipeEditor data={data} refresh={resource.refresh} done={() => setSetup(null)} />}
            {setup?.kind === 'product' && <ProductForm data={data} refresh={resource.refresh} recipe={setup.recipe} done={() => setSetup(null)} />}
            {setup?.kind === 'quote' && 'product' in setup && <QuoteForm data={data} refresh={resource.refresh} product={setup.product} back={() => setSetup(null)} backLabel="Volver al inicio" saved={() => setSetup(null)} />}
            {setup?.kind === 'link' && <LinkForm data={data} refresh={resource.refresh} product={setup.product} done={() => setSetup(null)} />}
            {counter && (
                <CounterSale initialProduct={typeof counter === 'string' ? counter : undefined} data={data} close={() => setCounter(false)}
                    restock={() => { setCounter(false); showPurchases(); }}
                    prepare={(recipe) => { setCounter(false); setBatch(recipe ?? true); }}
                    schedule={() => { setCounter(false); setFlow({ kind: 'start' }); }}
                    saved={(quote) => {
                        setCounter(false);
                        toast.success('Venta registrada');
                        void resource.refresh().then((fresh) => {
                            const sold = (fresh as Workshop | undefined)?.orders?.find((o) => o.quote === quote);
                            if (sold) setOrder(sold);
                        });
                    }} />
            )}
            {batch && (
                <StockBatch initialRecipe={typeof batch === 'string' ? batch : undefined} data={data} close={() => setBatch(false)}
                    buy={() => { setBatch(false); showPurchases(); }}
                    saved={(sell, productRecipe) => {
                        setBatch(false);
                        void resource.refresh().then((fresh) => {
                            if (!fresh) return;
                            if (sell) setCounter(true);
                            else if (productRecipe) setSetup({ kind: 'product', recipe: productRecipe });
                            else showInventory();
                        });
                    }} />
            )}
            {current && <OrderDetail order={current} data={data} close={() => setOrder(null)} saved={resource.refresh} />}
        </main>
    );
}
