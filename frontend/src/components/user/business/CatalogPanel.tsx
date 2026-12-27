"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BadgePercent, CheckCircle2, Circle, ExternalLink, Globe, Images, LayoutList, X } from 'lucide-react';
import { ActionButton, InlineNotice, fieldClass, textareaClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Card, Eyebrow, Segmented } from '@/components/user/panel/ui';
import { checkAccent, choices, editor, emptyLine, groupRequests, inquiryLabel, logoSource, sectionImages, suggestAddress, themes, toggleProduct, validAddress, webSettings, type Catalog, type Inbox, type Inquiry, type Profile } from '@/lib/business/catalog';
import { previewShop, type PreviewInput } from '@/lib/business/draftShop';
import { todayEcuador } from '@/lib/business/format';
import { money, type Workshop } from '@/lib/business/model';
import { when } from '@/lib/business/orders';
import { catalogStats, fetchCatalog, itemPhoto, reviewRequest, salePreview, saveCatalog } from './businessApi';
import { OrderSchedule, type SavedQuote } from './OrderCreate';
import { SaleBook } from './SaleBook';
import { CampaignEditor, SectionEditor } from './CatalogSections';
import { CatalogShare, PublicationStudio } from './CatalogShare';
import { Chips, Devices, Field, Ghost, LogoSettings, ProductFields, PublicInfo, Small, Thumb } from './CatalogFields';
import { MediaLibrary, type MediaTarget } from './MediaLibrary';

// Presencia digital, como mobile/src/business/CatalogPanel.tsx (lib/business/catalog.ts y
// draftShop.ts copiados tal cual): la página pública de la tienda con su diseño, marca, productos
// y fechas sin entrega, la biblioteca de imágenes, la vista previa en vivo del borrador
// (/catalogo/borrador) y las métricas. Es un piloto local: el backend solo lo abre con
// SOMA_LOCAL_CATALOG=1 y la tarjeta solo aparece cuando el tablero trae `localCatalog`.
// La bandeja cotiza cada solicitud (OrderSchedule con sus datos), confirma un carrito como una
// venta (SaleBook) o archiva. Secciones y promociones: CatalogSections.tsx; tarjeta, QR y estudio
// de publicaciones: CatalogShare.tsx.

export type Props = { data: Workshop; refresh: () => Promise<unknown> };
type Tab = 'design' | 'inbox' | 'stats';
type Section = 'design' | 'brand' | 'products' | 'days' | 'sections' | 'campaign';
const date = (day: string) => day.split('-').reverse().join('/');
const COLORS = [{ key: '', label: 'De plantilla' }, { key: '#1E4D2B', label: 'Verde' }, { key: '#903D22', label: 'Terracota' }, { key: '#283C70', label: 'Azul' }, { key: '#79345F', label: 'Ciruela' }];

/** El editor a pantalla completa; la tarjeta del tablero (CatalogCard.tsx) lo descarga al abrirlo. */
export default function CatalogStudio({ data, refresh, close }: Props & { close: () => void }) {
    const [loaded, setLoaded] = useState<{ inbox?: Inbox; error?: string }>();
    const [attempt, retry] = useState(0);
    const editing = useRef(false);
    useEffect(() => {
        let active = true;
        fetchCatalog().then((inbox) => { if (active) setLoaded({ inbox }); }).catch((e: Error) => { if (active) setLoaded({ error: e.message }); });
        return () => { active = false; };
    }, [attempt]);
    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, []);
    async function leave() {
        if (editing.current && !(await somaConfirm({ title: 'Descartar cambios', message: 'Se perderán los cambios de diseño que no guardaste.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', danger: true }))) return;
        close();
    }
    return (
        <div role="dialog" aria-modal="true" aria-label="Presencia digital" className="fixed inset-0 z-[60] overflow-y-auto bg-[#F6F5F0]">
            <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#E4E1D6] bg-[#1E4D2B] px-4 py-3 text-white sm:px-8">
                <Globe className="h-6 w-6 text-[#C9A24A]" aria-hidden="true" />
                <h2 className="flex-1 font-display text-xl font-extrabold">Presencia digital</h2>
                <button type="button" onClick={() => void leave()} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10"><X className="h-5 w-5" /></button>
            </header>
            <div className="mx-auto max-w-6xl px-4 py-5 pb-16 sm:px-8">
                {!loaded ? (
                    <div role="status" className="space-y-3"><span className="sr-only">Cargando tu página</span><div aria-hidden="true" className="skeleton h-14 rounded-[18px]" /><div aria-hidden="true" className="skeleton h-64 rounded-[22px]" /></div>
                ) : !loaded.inbox ? (
                    <Card><InlineNotice error>{loaded.error ?? 'No se pudo cargar tu página.'}</InlineNotice><div className="mt-3"><Ghost label="Reintentar" onClick={() => { setLoaded(undefined); retry((n) => n + 1); }} /></div></Card>
                ) : (
                    <Editor data={data} refresh={refresh} initial={loaded.inbox} onEditing={(v) => { editing.current = v; }} />
                )}
            </div>
        </div>
    );
}

function Editor({ data, refresh, initial, onEditing }: Props & { initial: Inbox; onEditing: (value: boolean) => void }) {
    const [saved, setSaved] = useState(initial.catalog);
    const [slug, setSlug] = useState(saved?.slug ?? '');
    const invalidSlug = (!!slug || !!saved?.slug) && !validAddress(slug);
    const [section, show] = useState<Section>('design');
    const [search, filterProducts] = useState('');
    const [expanded, expand] = useState('');
    const [draft, setDraft] = useState(() => editor(saved));
    const suggestion = suggestAddress(draft.profile.name.trim() || data.shop.name);
    const [images, setImages] = useState(saved?.images ?? {});
    const change = (patch: Partial<Profile>) => setDraft((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
    const [library, openLibrary] = useState<{ target?: MediaTarget }>();
    const upload = (kind: MediaTarget['kind'], apply: MediaTarget['apply']) => openLibrary({ target: { kind, apply } });
    const today = todayEcuador();
    const [day, pickDay] = useState(today);
    const [closed, setClosed] = useState(saved?.closed ?? []);
    const [accent, setAccent] = useState(saved?.accent ?? '');
    const [categories, setCategories] = useState<Record<string, string>>(saved?.categories ?? {});
    const [logo, setLogo] = useState<string>();
    const [intro, setIntro] = useState(saved?.intro ?? '');
    const [theme, setTheme] = useState<Catalog['theme']>(saved?.theme ?? 'miel');
    const [ids, setIds] = useState(saved?.products ?? []);
    const [requests, setRequests] = useState(initial.requests);
    const [task, setTask] = useState<{ quote: SavedQuote; request: Inquiry } | { cart: string; lines: Workshop['quotes']; request: Inquiry }>();
    // Tras confirmar un pedido o una venta, la solicitud sale de la bandeja: se vuelve a leer.
    async function finished(message: string) {
        setTask(undefined);
        toast.success(message);
        await refresh();
        try { setRequests((await fetchCatalog()).requests); } catch { /* la bandeja se actualiza al volver a abrir */ }
    }
    const groups = groupRequests(requests);
    const [tab, setTab] = useState<Tab>(requests.length ? 'inbox' : 'design');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sharing, setSharing] = useState<'card' | 'studio'>();
    const dirty =
        slug !== (saved?.slug ?? '') ||
        JSON.stringify(draft) !== JSON.stringify(editor(saved)) ||
        logo !== undefined ||
        accent !== (saved?.accent ?? '') ||
        closed.join() !== (saved?.closed ?? []).join() ||
        ids.some((id) => (categories[id] ?? '') !== (saved?.categories[id] ?? '')) ||
        intro !== (saved?.intro ?? '') ||
        theme !== (saved?.theme ?? 'miel') ||
        ids.join() !== (saved?.products ?? []).join();
    useEffect(() => { onEditing(dirty || busy); }, [dirty, busy, onEditing]);
    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const link = `${origin}/catalogo/${saved?.slug || saved?.code}`;
    async function send(action: () => Promise<void>) {
        setError('');
        setBusy(true);
        try { await action(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
    }
    const logoUri = draft.profile.logoId && draft.profile.logoId !== saved?.profile?.logoId ? logoSource(undefined, images[draft.profile.logoId]) : logoSource(logo, saved?.logo);
    function resetFrom(result: Catalog | null) {
        expand('');
        filterProducts('');
        setDraft(editor(result));
        setImages(result?.images ?? {});
        setIds(result?.products ?? []);
        setSlug(result?.slug ?? '');
        setIntro(result?.intro ?? '');
        setLogo(undefined);
        setClosed(result?.closed ?? []);
        setCategories(result?.categories ?? {});
        setAccent(result?.accent ?? '');
        setTheme(result?.theme ?? 'miel');
    }
    async function save(enabled: boolean) {
        const title = enabled ? (saved?.enabled ? 'Actualizar catálogo' : 'Activar catálogo local') : 'Pausar catálogo';
        let body: object;
        try {
            body = {
                ...(enabled ? webSettings(draft, ids, data.products) : {}),
                slug: enabled && slug ? slug : undefined,
                intro: enabled ? intro : (saved?.intro ?? ''),
                theme: enabled ? theme : (saved?.theme ?? theme),
                enabled,
                products: enabled ? ids : (saved?.products ?? []),
                accent: enabled ? checkAccent(accent) : saved?.accent,
                logo: enabled ? logo : undefined,
                categories: (enabled ? ids : (saved?.products ?? [])).map((product) => ({ product, label: (enabled ? categories : saved?.categories)?.[product] ?? '' })),
                closed: enabled ? closed.filter((d) => d >= today) : saved?.closed,
                version: saved?.version ?? 0,
            };
        } catch (e) {
            setError((e as Error).message);
            return;
        }
        const ok = await somaConfirm({
            title,
            message: enabled ? 'Quien tenga el enlace local podrá ver tu marca, los datos de contacto que escribiste y las fichas seleccionadas con sus precios web.' : 'El enlace dejará de aceptar solicitudes. Se conservarán las solicitudes recibidas.',
            confirmText: title,
            cancelText: 'Volver',
        });
        if (!ok) return;
        await send(async () => {
            const result = await saveCatalog(body);
            setSaved(result);
            if (enabled) resetFrom(result);
            void refresh();
            toast.success(enabled ? (saved?.enabled ? 'Catálogo actualizado' : 'Catálogo activado') : 'Catálogo pausado');
        });
    }
    async function discard() {
        if (await somaConfirm({ title: 'Descartar cambios', message: 'Se recuperará el último diseño guardado.', confirmText: 'Descartar cambios', cancelText: 'Volver', danger: true })) resetFrom(saved);
    }
    const products = useMemo(() => choices(data.products, ids).sort((a, b) => (ids.indexOf(a.id) + 1 || 31) - (ids.indexOf(b.id) + 1 || 31)), [data.products, ids]);
    const visible = useMemo(() => products.filter((p) => (expanded ? p.id === expanded : p.name.toLowerCase().includes(search.toLowerCase().trim()))), [products, expanded, search]);
    const preview: PreviewInput = { name: data.shop.name, draft, ids, products, theme, accent, intro, categories, logo: logoUri, focus: section === 'products' ? expanded : '' };
    const protectedIds = new Set(
        [...sectionImages(draft.profile), draft.profile.logoId, draft.profile.cover, draft.profile.mobileCover, draft.profile.cardImage, ...ids.flatMap((id) => [draft.lines[id]?.image, ...(draft.lines[id]?.gallery ?? [])])]
            .filter((id): id is string => !!id),
    );
    const setLine = (id: string, patch: Partial<typeof emptyLine>) => setDraft((prev) => ({ ...prev, lines: { ...prev.lines, [id]: { ...(prev.lines[id] ?? emptyLine), ...patch } } }));

    return (
        <div className="space-y-4">
            <div className="max-w-xl">
                <Segmented label="Presencia digital" value={tab} onChange={setTab} options={[{ value: 'design', label: 'Mi página' }, { value: 'inbox', label: groups.length ? `Bandeja ${groups.length}` : 'Bandeja' }, { value: 'stats', label: 'Métricas' }]} />
            </div>
            {tab === 'stats' ? (
                <div className="max-w-xl space-y-4"><CatalogStats /></div>
            ) : tab === 'inbox' ? (
                <div className="max-w-xl space-y-4">
                    <Small>Solicitudes pendientes · {groups.length}. Cotizar conserva el precio solicitado. Solo la confirmación reserva tiempo en tu agenda.</Small>
                    {!requests.length && <Card><p className="text-[15px] font-bold text-[#13251A]">Sin solicitudes pendientes</p></Card>}
                    {groups.map(({ id, items, total }) => {
                        const first = items[0];
                        const sameNotes = items.every((item) => item.notes === first.notes);
                        const notes = sameNotes ? first.notes : items.filter((item) => item.notes).map((item) => inquiryLabel(item, data.products) + ': ' + item.notes).join('\n');
                        return (
                            <Card key={id}>
                                <div className="space-y-2">
                                    <Eyebrow>Entrega solicitada · {when(first.delivery)}</Eyebrow>
                                    <p className="font-display text-xl font-extrabold text-[#13251A]">{first.name}</p>
                                    <a href={`tel:${first.phone}`} className="text-[15px] font-bold text-[#1E4D2B] underline">{first.phone}</a>
                                    {sameNotes && !!first.notes && <p className="text-[15px] text-[#13251A]">{first.notes}</p>}
                                    <p className="text-[15px] font-bold text-[#13251A]">Por revisar · {money(total)}</p>
                                    {first.cart && (
                                        <>
                                            <ActionButton label="Revisar venta completa" busy={busy} disabled={dirty} className="w-full"
                                                onClick={() => void send(async () => {
                                                    const { lines } = await salePreview(first.cart!);
                                                    setTask({ cart: first.cart!, lines, request: { ...first, notes } });
                                                })} />
                                            <Small>Puedes gestionar una sola entrega o tramitar cada producto por separado.</Small>
                                        </>
                                    )}
                                    {items.map((r) => {
                                        const name = inquiryLabel(r, data.products);
                                        const label = r.quote ? 'Retomar pedido' : 'Cotizar y revisar';
                                        const review = () => void send(async () => setTask({ quote: await reviewRequest(r.id, 'quote'), request: r }));
                                        return (
                                            <div key={r.id} className="space-y-2 border-t border-[#E4E1D6] pt-3">
                                                <p className="text-[15px] font-bold text-[#13251A]">{r.quantity} × {name} · {money(r.quantity * r.price)}</p>
                                                {!sameNotes && !!r.notes && <p className="text-[15px] text-[#13251A]">{r.notes}</p>}
                                                <div className={first.cart ? 'flex flex-wrap gap-2' : 'space-y-2'}>
                                                    {first.cart
                                                        ? <ActionButton label={label} variant="text" disabled={busy || dirty} onClick={review} aria-label={`${label} · ${name}`} />
                                                        : <ActionButton label={label} busy={busy} disabled={dirty} onClick={review} className="w-full" />}
                                                    <ActionButton label="Archivar" variant="text" tone="muted" disabled={busy} aria-label={`Archivar · ${name}`} className={first.cart ? '' : 'w-full'}
                                                        onClick={async () => {
                                                            if (!(await somaConfirm({ title: 'Archivar producto', message: 'Este producto saldrá de la bandeja. El cliente verá que no se aceptó. Las cotizaciones se conservan.', confirmText: 'Archivar', cancelText: 'Volver', danger: true }))) return;
                                                            await send(async () => {
                                                                await reviewRequest(r.id, 'archive');
                                                                setRequests((list) => list.filter((i) => i.id !== r.id));
                                                                if (r.quote) void refresh();
                                                            });
                                                        }} />
                                                </div>
                                                {dirty && <Small>Guarda o descarta tus cambios de diseño antes de abrir el pedido.</Small>}
                                            </div>
                                        );
                                    })}
                                </div>
                            </Card>
                        );
                    })}
                    {error && <InlineNotice error>{error}</InlineNotice>}
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
                    <div className="min-w-0 space-y-4">
                        <Card>
                            <div className="space-y-3">
                                <Eyebrow>{saved?.enabled ? 'Activo en local' : 'Catálogo inactivo'}</Eyebrow>
                                {saved?.enabled ? (
                                    <>
                                        <p className="break-all text-sm text-[#4B5A50]">{link}</p>
                                        <a href={link} target="_blank" rel="noopener noreferrer" className="press flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1E4D2B] px-4 text-[15px] font-bold text-white">Abrir catálogo guardado<ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
                                        <Ghost label="Compartir tarjeta, QR o enlace" disabled={busy} onClick={() => setSharing('card')} />
                                        <Ghost label="Estudio de publicaciones" disabled={busy} onClick={() => setSharing('studio')} />
                                        {dirty && <Small>El enlace y lo que compartes muestran la última versión guardada.</Small>}
                                        <Ghost label="Pausar catálogo" disabled={busy} onClick={() => void save(false)} />
                                    </>
                                ) : (
                                    <p className="text-[15px] text-[#4B5A50]">Configura tu tienda y elige qué ofrecer. Solo será visible en pruebas locales.</p>
                                )}
                            </div>
                        </Card>
                        <Segmented label="Partes de tu página" value={section} onChange={show} options={[{ value: 'design', label: 'Diseño' }, { value: 'brand', label: 'Marca' }, { value: 'products', label: `Productos · ${ids.length}` }, { value: 'days', label: 'Fechas' }]} />
                        <div className="grid grid-cols-3 gap-2">
                            {([
                                { key: 'sections', label: `Secciones · ${draft.profile.sections?.length ?? 0}`, icon: LayoutList, press: () => show('sections') },
                                { key: 'campaign', label: draft.profile.campaign ? `Promociones · ${draft.profile.campaign.percent} %` : 'Promociones', icon: BadgePercent, press: () => show('campaign') },
                                { key: 'library', label: 'Biblioteca', icon: Images, press: () => openLibrary({}) },
                            ] as const).map(({ key, label, icon: Icon, press }) => (
                                <button key={key} type="button" disabled={busy} aria-pressed={key === 'library' ? undefined : section === key} onClick={press}
                                    className={`press flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-center text-sm font-bold shadow-[0_1px_3px_rgba(19,37,26,0.12)] ${section === key ? 'bg-[#1E4D2B] text-white' : 'bg-white text-[#13251A]'}`}>
                                    <Icon className={`h-5 w-5 ${section === key ? 'text-[#C9A24A]' : 'text-[#1E4D2B]'}`} aria-hidden="true" />{label}
                                </button>
                            ))}
                        </div>
                        <div className="lg:hidden"><LivePreview input={preview} images={images} /></div>
                        <fieldset disabled={busy} className="min-w-0 space-y-4">
                            {section === 'sections' && (
                                <SectionEditor blocks={draft.profile.sections ?? []} change={(sections) => change({ sections: sections.length ? sections : undefined })}
                                    ids={ids} products={products} images={images} choose={(apply) => upload('promo', apply)} busy={busy} />
                            )}
                            {section === 'campaign' && (
                                <CampaignEditor ids={ids} products={products} draft={draft} busy={busy} today={today} change={(campaign) => change({ campaign })} />
                            )}
                            {section === 'design' && (
                                <>
                                    <Card><ThemePicker theme={theme} select={setTheme} active={!!saved?.enabled} link={link} /></Card>
                                    <Card>
                                        <div className="space-y-4">
                                            <Field label="Color principal">
                                                <Chips label="Color principal" items={COLORS} selected={accent} pick={setAccent} />
                                                <div className="flex items-center gap-3">
                                                    <span className="h-9 w-9 shrink-0 rounded-full border border-[#BBB]" style={{ background: /^#[a-f0-9]{6}$/i.test(accent) ? accent : 'transparent' }} aria-hidden="true" />
                                                    <input aria-label="Color personalizado" className={fieldClass} placeholder="#RRGGBB" maxLength={7} autoCapitalize="characters" value={accent}
                                                        onChange={(e) => { const hex = e.target.value.replace(/^#/, '').toUpperCase().slice(0, 6); setAccent(hex ? `#${hex}` : ''); }} />
                                                </div>
                                                <Small>Introduce el código de tu marca. Si es muy claro, los botones usan un tono más oscuro.</Small>
                                            </Field>
                                            <Field label="Tipografía de títulos">
                                                <Chips label="Tipografía de títulos" items={[{ key: 'auto', label: 'Plantilla' }, { key: 'serif', label: 'Clásica' }, { key: 'sans', label: 'Moderna' }]} selected={draft.profile.titleFont ?? 'auto'} pick={(titleFont) => change({ titleFont })} />
                                            </Field>
                                            <Field label="Anuncio superior" htmlFor="catalog-announcement">
                                                <input id="catalog-announcement" className={fieldClass} maxLength={120} placeholder="Envíos gratuitos los viernes" value={draft.profile.announcement ?? ''} onChange={(e) => change({ announcement: e.target.value })} />
                                            </Field>
                                            <Field label="Datos y contacto">
                                                <Chips label="Datos y contacto" items={[{ key: 'top', label: 'Tras la portada' }, { key: 'bottom', label: 'Al final' }]} selected={draft.profile.infoPosition ?? 'top'} pick={(infoPosition) => change({ infoPosition })} />
                                            </Field>
                                        </div>
                                    </Card>
                                    <Card><Devices profile={draft.profile} change={change} busy={busy} images={images} upload={upload} /></Card>
                                </>
                            )}
                            {section === 'brand' && (
                                <>
                                    <Card>
                                        <div className="space-y-4">
                                            <Eyebrow>Identidad del negocio</Eyebrow>
                                            <Field label="Dirección de tu tienda" htmlFor="catalog-slug">
                                                <input id="catalog-slug" className={fieldClass} maxLength={32} autoCapitalize="none" autoCorrect="off" placeholder={suggestion || 'mi-tienda'} aria-invalid={invalidSlug} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
                                                {invalidSlug
                                                    ? <InlineNotice error>Usa de 3 a 32 letras sin tildes, números o guiones entre palabras. Vista y borrador están reservados.</InlineNotice>
                                                    : <Small>{slug ? `/catalogo/${slug}` : 'Opcional. Puedes conservar el enlace automático.'}</Small>}
                                                {suggestion && !slug && <Ghost label={`Usar ${suggestion}`} onClick={() => setSlug(suggestion)} />}
                                                {!!slug && slug !== saved?.slug && <Small>Al guardar, esta dirección quedará asociada a tu negocio. Tus enlaces anteriores seguirán funcionando.</Small>}
                                            </Field>
                                            <LogoSettings profile={draft.profile} change={change} name={draft.profile.name.trim() || data.shop.name} uri={logoUri} busy={busy}
                                                choose={() => upload('logo', (logoId) => { setLogo(undefined); change({ logoId }); })}
                                                remove={() => { change({ logoId: undefined }); setLogo(''); }} />
                                            <Field label="Foto de la tarjeta digital">
                                                {draft.profile.cardImage && images[draft.profile.cardImage] && <Thumb ratio={2} value={images[draft.profile.cardImage]} alt="Foto de la tarjeta digital" />}
                                                <Small>Al guardar, la foto será pública en la tarjeta y la vista previa del enlace. La portada de tu página se conserva.</Small>
                                                <Ghost label={draft.profile.cardImage ? 'Cambiar foto' : 'Elegir de la biblioteca'} onClick={() => upload('cardImage', (cardImage) => change({ cardImage }))} />
                                                {draft.profile.cardImage && <Ghost label="Quitar de la tarjeta" onClick={() => change({ cardImage: undefined })} />}
                                            </Field>
                                            <Field label="Presentación" htmlFor="catalog-intro">
                                                <textarea id="catalog-intro" className={textareaClass} maxLength={180} value={intro} onChange={(e) => setIntro(e.target.value)} />
                                            </Field>
                                        </div>
                                    </Card>
                                    <Card>
                                        <div className="space-y-3">
                                            <Eyebrow>Información pública</Eyebrow>
                                            <Small>Solo se muestran los datos que completes. Si dejas el nombre vacío, se usará {data.shop.name}.</Small>
                                            <PublicInfo profile={draft.profile} change={change} busy={busy} name={data.shop.name} />
                                        </div>
                                    </Card>
                                </>
                            )}
                            {section === 'days' && (
                                <Card>
                                    <div className="space-y-3">
                                        <Eyebrow>Fechas sin entrega</Eyebrow>
                                        <Small>Las solicitudes web nuevas y los cambios de entrega deberán usar otro día. Los pedidos ya confirmados se conservan.</Small>
                                        <input aria-label="Fecha sin entrega" type="date" className={fieldClass} min={today} value={day} onChange={(e) => pickDay(e.target.value || today)} />
                                        <ActionButton label={closed.includes(day) ? 'Fecha bloqueada' : 'Bloquear fecha'} disabled={closed.includes(day) || closed.filter((d) => d >= today).length >= 365} onClick={() => setClosed([...closed, day].sort())} className="w-full" />
                                        <div className="flex flex-wrap gap-2">
                                            {closed.filter((d) => d >= today).map((d) => (
                                                <button key={d} type="button" onClick={() => setClosed(closed.filter((v) => v !== d))} className="press flex min-h-11 items-center gap-1.5 rounded-2xl bg-[#F6F5F0] px-3.5 text-[15px] font-bold text-[#13251A]">
                                                    {date(d)}<X className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Reabrir</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </Card>
                            )}
                            {section === 'products' && (
                                <>
                                    {!expanded && (
                                        <div className="space-y-2">
                                            <p className="text-[15px] font-bold text-[#13251A]">{ids.length} de 30 productos elegidos</p>
                                            <Small>Solo productos con receta. Elegir otra versión reemplaza la anterior al guardar.</Small>
                                            {products.length > 5 && <input aria-label="Buscar producto" className={fieldClass} placeholder="Buscar producto" value={search} onChange={(e) => filterProducts(e.target.value)} />}
                                            {!visible.length && <Small>{search ? 'No hay coincidencias.' : 'Vincula un producto a su receta para incluirlo aquí.'}</Small>}
                                        </div>
                                    )}
                                    {visible.map((p) => {
                                        const index = ids.indexOf(p.id);
                                        const line = draft.lines[p.id] ?? emptyLine;
                                        const isEditing = index >= 0 && expanded === p.id;
                                        const title = line.variantGroup?.trim().replace(/\s+/g, ' ') ?? '';
                                        const otherTitles = isEditing ? ids.filter((id) => id !== p.id).map((id) => draft.lines[id]?.variantGroup?.trim().replace(/\s+/g, ' ') ?? '').filter(Boolean) : [];
                                        const matching = otherTitles.filter((name) => name.normalize('NFC').toLowerCase() === title.normalize('NFC').toLowerCase()).length;
                                        const suggestions = Array.from(new Set(otherTitles));
                                        const move = (step: number) => { const order = ids.slice(); order.splice(index, 1); order.splice(index + step, 0, p.id); setIds(order); };
                                        return (
                                            <Card key={p.id}>
                                                <div className="space-y-3">
                                                    <Eyebrow>{index >= 0 ? `Posición ${index + 1} · ` : ''}Versión {p.revision}</Eyebrow>
                                                    <p className="flex items-center gap-2 text-[15px] font-bold text-[#13251A]">
                                                        {index >= 0 ? <CheckCircle2 className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-label="En el catálogo" /> : <Circle className="h-5 w-5 shrink-0 text-[#7B887D]" aria-label="Fuera del catálogo" />}
                                                        {p.name} · {index >= 0 && line.price ? `$${line.price}` : money(p.price)}
                                                    </p>
                                                    {index >= 0 && !isEditing && !!title && <Small>Ficha · {title}</Small>}
                                                    {index >= 0 && <Ghost label={isEditing ? 'Volver a productos' : 'Editar ficha web'} onClick={() => expand(isEditing ? '' : p.id)} />}
                                                    {isEditing && (
                                                        <>
                                                            <Field label="Categoría opcional" htmlFor={`category-${p.id}`}>
                                                                <input id={`category-${p.id}`} className={fieldClass} maxLength={32} value={categories[p.id] ?? ''} onChange={(e) => setCategories({ ...categories, [p.id]: e.target.value })} />
                                                            </Field>
                                                            <Field label="Ficha compartida · Opcional" htmlFor={`variant-${p.id}`}>
                                                                <input id={`variant-${p.id}`} className={fieldClass} maxLength={60} placeholder="Ej. Torta de chocolate" value={line.variantGroup ?? ''} onChange={(e) => setLine(p.id, { variantGroup: e.target.value })} />
                                                                {!title && !!suggestions.length && <Chips label="Fichas existentes" items={suggestions.map((label) => ({ key: label, label }))} pick={(variantGroup) => setLine(p.id, { variantGroup })} />}
                                                            </Field>
                                                            <Small>{matching ? `${matching + 1} variantes en esta ficha. Cada una conserva su receta y su precio.` : title ? 'Usa este título en otro producto para que aparezcan juntos en la tienda.' : 'Agrupa tamaños o sabores bajo un mismo título. Déjalo vacío para vender este producto por separado.'}</Small>
                                                            <ProductFields item={p} line={line} busy={busy} images={images} upload={upload} change={(patch) => setLine(p.id, patch)} />
                                                            {ids.length > 1 && (
                                                                <div className="flex gap-2 [&>*]:flex-1">
                                                                    <Ghost label="Subir" disabled={index === 0} onClick={() => move(-1)} />
                                                                    <Ghost label="Bajar" disabled={index === ids.length - 1} onClick={() => move(1)} />
                                                                </div>
                                                            )}
                                                        </>
                                                    )}
                                                    {(isEditing || index < 0) && (
                                                        <ActionButton label={index >= 0 ? 'Quitar del catálogo' : 'Incluir producto'} variant={index >= 0 ? 'text' : 'filled'} tone={index >= 0 ? 'danger' : 'forest'} className="w-full"
                                                            disabled={index < 0 && ids.length >= 30 && !products.some((other) => other.family === p.family && ids.includes(other.id))}
                                                            onClick={() => {
                                                                const prior = data.products.find((item) => item.family === p.family && ids.includes(item.id));
                                                                const group = prior && draft.lines[prior.id]?.variantGroup;
                                                                if (index < 0 && group && !draft.lines[p.id]) setLine(p.id, { variantGroup: group });
                                                                setIds(toggleProduct(data.products, ids, p));
                                                                expand(index >= 0 ? '' : p.id);
                                                            }} />
                                                    )}
                                                </div>
                                            </Card>
                                        );
                                    })}
                                </>
                            )}
                        </fieldset>
                        {!ids.length && <Small>En Productos, incluye al menos una ficha para activar tu página.</Small>}
                        {error && <InlineNotice error>{error}</InlineNotice>}
                        <div className="sticky bottom-3 z-[1] space-y-2 rounded-[22px] bg-white/95 p-3 shadow-[0_8px_24px_rgba(19,37,26,0.14)] backdrop-blur">
                            <ActionButton label={saved?.enabled ? 'Guardar cambios' : 'Activar catálogo local'} busy={busy} disabled={invalidSlug || !ids.length || ids.length > 30 || (!!saved?.enabled && !dirty)} onClick={() => void save(true)} className="w-full" />
                            {dirty && <ActionButton label="Descartar cambios" variant="text" tone="muted" disabled={busy} onClick={() => void discard()} className="w-full" />}
                        </div>
                    </div>
                    <div className="hidden lg:sticky lg:top-24 lg:block"><LivePreview input={preview} images={images} wide /></div>
                </div>
            )}
            {saved?.enabled && sharing === 'card' && <CatalogShare link={link} catalog={saved} name={data.shop.name} close={() => setSharing(undefined)} />}
            {saved?.enabled && sharing === 'studio' && <PublicationStudio link={link} catalog={saved} name={data.shop.name} close={() => setSharing(undefined)} />}
            {task && ('quote' in task
                ? <OrderSchedule data={data} quote={task.quote} request={task.request} close={() => setTask(undefined)} saved={() => void finished('Pedido confirmado')} />
                : <SaleBook data={data} cart={task.cart} lines={task.lines} request={task.request} close={() => setTask(undefined)} saved={() => finished('Venta confirmada')} />)}
            {library && (
                <MediaLibrary target={library.target} close={() => openLibrary(undefined)} protectedIds={protectedIds}
                    selected={(id, thumb) => { setImages((prev) => ({ ...prev, [id]: thumb })); library.target?.apply(id); openLibrary(undefined); }} />
            )}
        </div>
    );
}

function ThemePicker({ theme, select, active, link }: { theme: Catalog['theme']; select: (value: Catalog['theme']) => void; active: boolean; link: string }) {
    const description = themes.find((t) => t.id === theme)!;
    return (
        <div className="space-y-3">
            <Eyebrow>Diseño de tu página</Eyebrow>
            <div role="radiogroup" aria-label="Plantilla" className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
                {themes.map((t) => {
                    const selected = t.id === theme;
                    return (
                        <button key={t.id} type="button" role="radio" aria-checked={selected} aria-label={`${t.name} · ${t.use}`} onClick={() => select(t.id)} className="press w-[142px] shrink-0 snap-start space-y-1.5 text-left">
                            <span className={`block overflow-hidden rounded-2xl border-2 ${selected ? 'border-[#1E4D2B]' : 'border-[#E4E1D6]'}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={`/catalog-themes/${t.id}.webp`} alt="" width={138} height={226} className="block h-[226px] w-[138px] object-cover" loading="lazy" />
                            </span>
                            <span className="flex items-center justify-between text-[15px] font-bold text-[#13251A]">
                                {t.name}
                                {selected ? <CheckCircle2 className="h-5 w-5 text-[#1E4D2B]" aria-hidden="true" /> : <Circle className="h-5 w-5 text-[#7B887D]" aria-hidden="true" />}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p aria-live="polite" className="text-[15px] text-[#13251A]">{description.name} · {description.use}</p>
            {active && <a href={`${link}?vista=${theme}`} target="_blank" rel="noopener noreferrer" className="press flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1E4D2B] px-4 text-[15px] font-bold text-white">Probar con mi catálogo<ExternalLink className="h-4 w-4" aria-hidden="true" /></a>}
            <a href={`/catalogo/vista/${theme}`} target="_blank" rel="noopener noreferrer" className="press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F6F5F0] px-4 text-[15px] font-bold text-[#1E4D2B]">Explorar ejemplo de {description.name}<ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
            <Small>{active ? 'La prueba usa tu catálogo guardado con esta plantilla. Los demás cambios se verán al guardar.' : 'Los ejemplos usan productos ficticios. Puedes probar el carrito sin activar tu catálogo.'}</Small>
        </div>
    );
}

type DraftWindow = Window & { somaDraft?: (message: unknown) => void };

/** Vista previa del borrador: la página /catalogo/borrador en un marco, alimentada como en la app. */
function LivePreview({ input, images, wide = false }: { input: PreviewInput; images: Record<string, string>; wide?: boolean }) {
    const [open, toggle] = useState(wide);
    const [attempt, retry] = useState(0);
    if (!open) return <Ghost label="Ver borrador en vivo" onClick={() => toggle(true)} />;
    return (
        <div className="space-y-2">
            <Frame key={attempt} input={input} images={images} retry={() => retry((n) => n + 1)} />
            {!wide && <Ghost label="Cerrar vista previa" onClick={() => toggle(false)} />}
        </div>
    );
}

function Frame({ input, images, retry }: { input: PreviewInput; images: Record<string, string>; retry: () => void }) {
    const [device, select] = useState<'mobile' | 'desktop'>('mobile');
    const [state, status] = useState<'loading' | 'ready' | 'failed'>('loading');
    const [error, report] = useState('');
    const frame = useRef<HTMLIFrameElement>(null);
    const box = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(360);
    const sent = useRef(new Set<string>());
    const lastLogo = useRef('');
    useEffect(() => {
        const node = box.current;
        if (!node) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (state !== 'loading') return;
        const timer = setTimeout(() => status('failed'), 12000);
        return () => clearTimeout(timer);
    }, [state]);
    useEffect(() => {
        if (state !== 'ready') return;
        let live = true;
        const inject = (value: unknown) => (frame.current?.contentWindow as DraftWindow | null)?.somaDraft?.(value);
        async function refresh() {
            let shop;
            try { shop = previewShop(input); } catch (e) { report((e as Error).message); return; }
            report('');
            if (input.logo && input.logo !== lastLogo.current) inject({ id: 'logo', uri: input.logo });
            lastLogo.current = input.logo;
            const keys = [...sectionImages(shop.profile), shop.profile.cover, shop.profile.mobileCover, ...shop.items.flatMap((item) => [item.image, ...(item.gallery ?? [])])];
            for (const id of keys) {
                if (!id || !images[id] || sent.current.has(id)) continue;
                inject({ id, uri: `data:image/webp;base64,${images[id]}` });
                sent.current.add(id);
            }
            inject({ shop, desktop: device === 'desktop', focus: input.focus });
            for (const item of shop.items) {
                if (!item.pictured || item.image || sent.current.has(item.id)) continue;
                try {
                    const { photo } = await itemPhoto('products', item.id);
                    if (!live) return;
                    inject({ id: item.id, uri: `data:image/jpeg;base64,${photo}` });
                    sent.current.add(item.id);
                } catch {
                    if (!live) return;
                    report('Faltan fotos por cargar. Vuelve a abrir la vista previa.');
                }
            }
        }
        const timer = setTimeout(() => void refresh(), 250);
        return () => { live = false; clearTimeout(timer); };
    }, [device, state, images, input]);
    // El borrador avisa que está listo cuando define window.somaDraft: se revisa al cargar el marco.
    function loaded() {
        const host = frame.current?.contentWindow as DraftWindow | null;
        let tries = 0;
        const ready = () => { try { return !!host?.somaDraft; } catch { return false; } };
        const check = () => {
            if (ready()) { sent.current.clear(); lastLogo.current = ''; status('ready'); }
            else if (tries++ < 40) setTimeout(check, 100);
            else status('failed');
        };
        check();
    }
    const virtual = device === 'desktop' ? 1280 : 390;
    const scale = Math.min(1, width / virtual);
    const height = device === 'desktop' ? 760 : 700;
    if (state === 'failed') {
        return (
            <div className="space-y-2">
                <Small>No se pudo cargar la tienda local. Tus cambios siguen en el editor.</Small>
                <Ghost label="Reintentar vista previa" onClick={retry} />
            </div>
        );
    }
    return (
        <div className="space-y-2">
            <Segmented label="Pantalla de la vista previa" value={device} onChange={select} options={[{ value: 'mobile', label: 'Móvil' }, { value: 'desktop', label: 'Computadora' }]} />
            <div ref={box} className="relative overflow-hidden rounded-2xl border border-[#E4E1D6] bg-white" style={{ height: height * scale }}>
                <iframe ref={frame} src="/catalogo/borrador" title="Vista previa de tu página" onLoad={loaded}
                    className="absolute left-0 top-0 origin-top-left border-0" style={{ width: virtual, height, transform: `scale(${scale})`, left: device === 'mobile' ? Math.max(0, (width - virtual * scale) / 2) : 0 }} />
                {state === 'loading' && <div className="skeleton absolute inset-0" aria-hidden="true" />}
            </div>
            <p aria-live="polite" className={`text-sm ${error ? 'text-[#B42318]' : 'text-[#4B5A50]'}`}>
                {error ? `Vista sin actualizar. ${error}` : input.ids.length ? 'Borrador privado · Puedes probar el carrito sin enviar pedidos.' : 'Elige productos para ver sus fichas aquí.'}
            </p>
        </div>
    );
}

const modes = { auto: 'Automática', coupon: 'Cupón', combo: 'Combo' };
type Totals = { requests: number; confirmed: number; amount: number };
type Stats = Totals & { visits: number; baskets: number; converted: number; products: { name: string; views: number; adds: number }[]; campaigns: (Totals & { kind: keyof typeof modes; savings: number })[] };
const countText = (n: number, label: string) => `${n} ${label}${n === 1 ? '' : label === 'solicitud' ? 'es' : 's'}`;

function StatBar({ label, count, max, detail }: { label: string; count: number; max: number; detail?: string }) {
    return (
        <div className="space-y-1.5">
            <div className="flex items-center gap-3 text-[15px] font-bold text-[#13251A]"><span className="flex-1">{label}</span><span className="tabular-nums">{count}</span></div>
            <div className="h-[7px] overflow-hidden rounded-full bg-[#E4E1D6]" aria-hidden="true"><div className="grow-in h-full rounded-full bg-[#1E4D2B]" style={{ width: max ? `${Math.min(100, (100 * count) / max)}%` : '0%' }} /></div>
            {detail && <Small>{detail}</Small>}
        </div>
    );
}

/** Métricas de la tienda, como mobile/src/business/CatalogStats.tsx. */
function CatalogStats() {
    const [days, pick] = useState<'7' | '30' | '90'>('30');
    const [reload, retry] = useState(0);
    const [result, setResult] = useState<{ key: string; stats?: Stats; error?: string }>();
    const key = `${days}-${reload}`;
    useEffect(() => {
        let live = true;
        catalogStats<Stats>(Number(days)).then((stats) => { if (live) setResult({ key, stats }); }).catch((e: Error) => { if (live) setResult({ key, error: e.message }); });
        return () => { live = false; };
    }, [key, days]);
    const data = result?.key === key ? result.stats : undefined;
    return (
        <>
            <Chips label="Período" items={(['7', '30', '90'] as const).map((n) => ({ key: n, label: `${n} días` }))} selected={days} pick={pick} />
            {result?.key !== key ? (
                <div role="status" className="space-y-3"><span className="sr-only">Cargando métricas</span><div aria-hidden="true" className="skeleton h-36 rounded-[24px]" /><div aria-hidden="true" className="skeleton h-40 rounded-[22px]" /></div>
            ) : !data ? (
                <InlineNotice error>{result.error ?? 'No se pudieron consultar las estadísticas.'}</InlineNotice>
            ) : (
                <>
                    <div className="space-y-2 rounded-[24px] bg-[#163A21] p-5 text-white">
                        <p className="text-[15px] font-bold text-[#E9D9AE]">Visitas con solicitud</p>
                        <p aria-live="polite" className="font-display text-4xl font-extrabold">{data.visits ? `${((100 * data.converted) / data.visits).toLocaleString('es-EC', { maximumFractionDigits: 1 })} %` : 'Sin visitas'}</p>
                        <p className="text-[15px]">{data.visits ? `${data.converted} de ${countText(data.visits, 'visita')} con solicitud.` : 'Las visitas aparecerán cuando alguien abra la tienda. Las vistas previas se excluyen.'}</p>
                    </div>
                    <Card>
                        <div className="space-y-3">
                            <Eyebrow>Actividad de la tienda</Eyebrow>
                            <StatBar label="Visitas" count={data.visits} max={data.visits} />
                            <StatBar label="Con productos añadidos" count={data.baskets} max={data.visits} />
                            <StatBar label="Con solicitud" count={data.converted} max={data.visits} />
                            <Small>Cada apertura de la tienda cuenta como una visita. Una visita puede generar varias solicitudes.</Small>
                        </div>
                    </Card>
                    <Card>
                        <div className="space-y-1.5">
                            <Eyebrow>Pedidos de la web</Eyebrow>
                            <p className="font-display text-2xl font-extrabold text-[#13251A]">{money(data.amount)} confirmados</p>
                            <p className="text-[15px] text-[#13251A]">{countText(data.requests, 'solicitud')} · {data.confirmed} con pedido</p>
                            <Small>Cada carrito cuenta una vez. Se suman solo los productos confirmados, con descuentos y sin cancelaciones. El cobro se consulta en Caja.</Small>
                        </div>
                    </Card>
                    <Card>
                        <div className="space-y-3">
                            <Eyebrow>Fichas más vistas</Eyebrow>
                            {data.products.length ? data.products.map((p, i) => <StatBar key={i} label={p.name} count={p.views} max={data.products[0].views} detail={`Añadido al carrito en ${countText(p.adds, 'visita')}`} />) : <p className="text-[15px] text-[#4B5A50]">Todavía no hay fichas vistas en este período.</p>}
                            <Small>Cada barra muestra las visitas en las que se vio la ficha. Se muestran hasta diez productos.</Small>
                        </div>
                    </Card>
                    <Card>
                        <div className="space-y-3">
                            <Eyebrow>Promociones aplicadas</Eyebrow>
                            {data.campaigns.length ? data.campaigns.map((c) => (
                                <div key={c.kind} className="space-y-0.5">
                                    <p className="text-[15px] font-bold text-[#13251A]">{modes[c.kind]} · {money(c.amount)} confirmados</p>
                                    <p className="text-[15px] text-[#13251A]">{countText(c.requests, 'solicitud')} · {c.confirmed} con pedido</p>
                                    <Small>Descuento solicitado · {money(c.savings)}</Small>
                                </div>
                            )) : <p className="text-[15px] text-[#4B5A50]">Sin solicitudes con descuento en este período.</p>}
                            <Small>Agrupadas por tipo. El descuento incluye solicitudes pendientes o rechazadas. El importe confirmado solo incluye artículos en oferta.</Small>
                        </div>
                    </Card>
                    <Small>Incluye hoy en Ecuador continental. Los pedidos se agrupan por fecha de solicitud. Las visitas y promociones se miden desde que se habilitaron las estadísticas.</Small>
                </>
            )}
            <Ghost label="Actualizar estadísticas" onClick={() => retry((n) => n + 1)} />
        </>
    );
}
