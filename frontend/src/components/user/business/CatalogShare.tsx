"use client";

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronRight, Minus, Plus } from 'lucide-react';
import { ActionButton, InlineNotice, fieldClass } from '@/components/ui/BrandForm';
import { Segmented, Sheet } from '@/components/user/panel/ui';
import type { Catalog } from '@/lib/business/catalog';
import { loadPosts, matchesPost, publicationPath, type Publication } from '@/lib/business/catalogPosts';
import { looks, originalPhoto, photoQuery, type PhotoEdit } from '@/lib/business/photoEdit';
import { Ghost, Small } from './CatalogFields';

// Compartir la tienda guardada, como mobile/src/business/CatalogShare.tsx, PublicationStudio.tsx,
// PosterPicker.tsx y PhotoEditor.tsx: la imagen la dibuja el servidor (/catalogo/<tienda>/tarjeta) y
// las publicaciones salen de /catalogo/<tienda>/publicaciones; la web solo arma la dirección. En el
// equipo, «Compartir» usa el menú del sistema cuando existe y, si no, descarga la imagen o copia el
// mensaje.

const formats = {
    wide: { ratio: 1200 / 630, size: '1200 × 630' },
    square: { ratio: 1, size: '1080 × 1080' },
    story: { ratio: 9 / 16, size: '1080 × 1920' },
};
const posters = [
    { id: 'general', name: 'General', description: 'La tarjeta original de tu tienda.' },
    { id: 'food', name: 'Gastronomía', description: 'Foto protagonista y precio destacado.' },
    { id: 'fashion', name: 'Moda', description: 'Retrato vertical y título en cursiva.' },
    { id: 'craft', name: 'Artesanías', description: 'Marco en arco y detalles florales.' },
    { id: 'services', name: 'Servicios', description: 'Foto circular y título en negrita.' },
] as const;
type PosterId = (typeof posters)[number]['id'];

async function shareText(text: string) {
    if (typeof navigator.share === 'function') {
        try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    await navigator.clipboard.writeText(text);
    toast.success('Mensaje copiado');
}

async function shareImage(url: string, name: string) {
    const blob = await fetch(url, { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error(); return r.blob(); });
    const file = new File([blob], name, { type: 'image/png' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Adjustment({ name, value, update, min = -50, max = 50, step = 5, suffix = '' }: { name: string; value: number; update: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
    const button = (sign: number) => {
        const off = sign < 0 ? value <= min : value >= max;
        const Icon = sign < 0 ? Minus : Plus;
        return (
            <button type="button" aria-label={(sign < 0 ? 'Reducir ' : 'Aumentar ') + name} disabled={off} onClick={() => update(Math.min(max, Math.max(min, value + step * sign)))}
                className="press grid h-11 w-11 place-items-center rounded-full bg-[#F6F5F0] text-[#1E4D2B] disabled:opacity-45"><Icon className="h-5 w-5" aria-hidden="true" /></button>
        );
    };
    return (
        <div className="flex items-center gap-2.5">
            <span className="flex-1 text-[15px] font-bold text-[#13251A]">{name}</span>
            {button(-1)}
            <span aria-live="polite" className="min-w-[53px] text-center text-[15px] font-bold tabular-nums text-[#13251A]">{value}{suffix}</span>
            {button(1)}
        </div>
    );
}

function PhotoEditor({ base, ratio, initial, close, apply }: { base: string; ratio: number; initial: PhotoEdit; close: () => void; apply: (next: PhotoEdit) => void }) {
    const [draft, setDraft] = useState(initial);
    const [tab, setTab] = useState<'looks' | 'crop' | 'tone'>('looks');
    const [before, compare] = useState(false);
    const [shown, setShown] = useState(base + photoQuery(initial));
    const [loaded, setLoaded] = useState('');
    const query = photoQuery(draft);
    useEffect(() => {
        const next = base + (before ? '' : query);
        const timer = setTimeout(() => { setShown(next); }, 300);
        return () => clearTimeout(timer);
    }, [base, query, before]);
    const change = (values: Partial<PhotoEdit>) => { compare(false); setDraft((d) => ({ ...d, ...values })); };
    return (
        <Sheet title="Mejorar foto" onClose={close}>
            <div className="space-y-4">
                <Small>Se conserva la foto original.</Small>
                <div className="relative mx-auto w-full overflow-hidden rounded-2xl bg-[#F6F5F0]" style={{ aspectRatio: ratio, maxHeight: 320 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- la imagen la dibuja el servidor de la tienda */}
                    <img src={shown} alt={before || !query ? 'Foto original' : 'Vista previa'} onLoad={() => setLoaded(shown)} className="h-full w-full object-contain" />
                    {loaded !== shown && <div aria-hidden="true" className="skeleton absolute inset-0 opacity-40" />}
                </div>
                <Segmented label="Comparar" value={before ? 'before' : 'after'} onChange={(v) => compare(v === 'before')} options={[{ value: 'before', label: 'Antes' }, { value: 'after', label: 'Después' }]} />
                <Segmented label="Ajustes de la foto" value={tab} onChange={setTab} options={[{ value: 'looks', label: 'Acabado' }, { value: 'crop', label: 'Encuadre' }, { value: 'tone', label: 'Ajustes' }]} />
                {tab === 'looks' ? (
                    <>
                        <div className="grid grid-cols-2 gap-2">
                            {looks.map(({ label, ...values }) => {
                                const active = Object.entries(values).every(([key, v]) => draft[key as keyof PhotoEdit] === v);
                                return (
                                    <button key={label} type="button" aria-pressed={active} onClick={() => change(values)}
                                        className={`press min-h-12 rounded-[14px] text-[15px] font-bold ${active ? 'bg-[#1E4D2B] text-white' : 'bg-[#F6F5F0] text-[#1E4D2B]'}`}>{label}</button>
                                );
                            })}
                        </div>
                        <Small>Cada acabado adapta la luz y el contraste a la foto.</Small>
                    </>
                ) : tab === 'crop' ? (
                    <>
                        <Segmented label="Encuadre" value={draft.fit ? 'fit' : 'cover'} onChange={(v) => change({ fit: v === 'fit', zoom: 100, x: 0, y: 0 })} options={[{ value: 'cover', label: 'Rellenar' }, { value: 'fit', label: 'Fondo suave' }]} />
                        <Adjustment name="Zoom" value={draft.zoom} min={100} max={250} step={10} suffix=" %" update={(zoom) => change({ zoom })} />
                        {(!draft.fit || draft.zoom > 100) && (
                            <>
                                <Adjustment name="Horizontal" value={draft.x} min={-100} max={100} step={20} update={(x) => change({ x })} />
                                <Adjustment name="Vertical" value={draft.y} min={-100} max={100} step={20} update={(y) => change({ y })} />
                            </>
                        )}
                        <Small>Aumenta el zoom para desplazar el recorte. Fondo suave muestra la foto completa al 100 %.</Small>
                    </>
                ) : (
                    <div className="space-y-1.5">
                        <Adjustment name="Luz" value={draft.light} update={(light) => change({ light })} />
                        <Adjustment name="Color" value={draft.color} update={(color) => change({ color })} />
                        <Adjustment name="Calidez" value={draft.warmth} update={(warmth) => change({ warmth })} />
                        <Adjustment name="Detalle" value={draft.detail} min={0} update={(detail) => change({ detail })} />
                    </div>
                )}
                <ActionButton label={before ? 'Ver resultado' : 'Aplicar al anuncio'} onClick={() => (before ? compare(false) : apply(draft))} className="w-full" />
                <ActionButton label="Restaurar original" variant="text" tone="muted" disabled={!query} onClick={() => change(originalPhoto)} className="w-full" />
            </div>
        </Sheet>
    );
}

function PosterPicker({ value, close, select }: { value: PosterId; close: () => void; select: (id: PosterId) => void }) {
    return (
        <Sheet title="Plantilla del anuncio" onClose={close}>
            <div role="radiogroup" aria-label="Plantilla" className="grid grid-cols-2 gap-3">
                {posters.map((p) => (
                    <button key={p.id} type="button" role="radio" aria-checked={p.id === value} onClick={() => select(p.id)} className="press space-y-1 text-left">
                        <span className={`block overflow-hidden rounded-2xl border-2 ${p.id === value ? 'border-[#1E4D2B]' : 'border-[#E4E1D6]'}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- la imagen la dibuja el servidor de la tienda */}
                            <img src={`/catalog-posters/${p.id}.webp`} alt="" className="block aspect-square w-full object-cover" loading="lazy" />
                        </span>
                        <span className="block text-[15px] font-bold text-[#13251A]">{p.name}</span>
                        <span className="block text-sm text-[#4B5A50]">{p.description}</span>
                    </button>
                ))}
            </div>
        </Sheet>
    );
}

export function CatalogShare({ link, post, catalog, name, close }: { link: string; post?: Publication; catalog: Catalog; name: string; close: () => void }) {
    const [photo, setPhoto] = useState(originalPhoto);
    const [editing, edit] = useState(false);
    const [template, setTemplate] = useState<PosterId>('general');
    const [picking, pick] = useState(false);
    const [mode, choose] = useState<'card' | 'qr'>('card');
    const [format, resize] = useState<keyof typeof formats>(post ? 'square' : 'wide');
    const [style, restyle] = useState<'classic' | 'night' | 'studio'>('classic');
    const [reverse, flip] = useState(false);
    const [state, setState] = useState<{ uri: string; status: 'ready' | 'failed' }>();
    const [busy, setBusy] = useState(false);
    const [error, fail] = useState('');
    const [attempt, retry] = useState(0);
    const qr = mode === 'qr';
    const options = qr ? 'qr=1' : `format=${format}&style=${style}&layout=${reverse ? 'reverse' : 'normal'}`;
    const base = `${link}/tarjeta?v=${catalog.version}&${options}${post ? `&post=${encodeURIComponent(post.key)}&template=${template}` : ''}`;
    const uri = base + (qr ? '' : photoQuery(photo)) + (attempt ? `&r=${attempt}` : '');
    const ready = state?.uri === uri && state.status === 'ready';
    const failed = state?.uri === uri && state.status === 'failed';
    const destination = link + (post ? publicationPath(post.path, template) : '');
    const title = catalog.profile?.name?.trim() || name;
    const message = [title, ...(post ? [post.title, post.lead, post.detail] : [catalog.profile?.tagline?.trim() || catalog.intro]), 'Catálogo de prueba local', destination].filter(Boolean).join('\n');
    const canShareFiles = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
    const ratio = qr ? 1 : formats[format].ratio;

    async function deliver(image: boolean) {
        if (busy) return;
        setBusy(true);
        fail('');
        try {
            if (post && !matchesPost(post, await loadPosts(link, catalog.version))) return fail('La publicación cambió. Vuelve al estudio para ver la versión actual.');
            if (image) await shareImage(uri, `${(post?.title ?? title).replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}${qr ? '-qr' : ''}.png`);
            else await shareText(message);
        } catch {
            fail('No se pudo compartir. Comprueba la conexión local y vuelve a intentarlo.');
        } finally {
            setBusy(false);
        }
    }

    if (editing) return <PhotoEditor base={base} ratio={formats[format].ratio} initial={photo} close={() => edit(false)} apply={(next) => { setPhoto(next); edit(false); }} />;
    if (picking) return <PosterPicker value={template} close={() => pick(false)} select={(id) => { setTemplate(id); pick(false); }} />;
    const current = posters.find((p) => p.id === template)!;
    return (
        <Sheet title={post ? 'Editar publicación' : 'Compartir tienda'} onClose={close}>
            <fieldset disabled={busy} className="min-w-0 space-y-3">
                <Segmented label="Tipo de imagen" value={mode} onChange={choose} options={[{ value: 'card', label: post ? 'Anuncio' : 'Tarjeta' }, { value: 'qr', label: 'Código QR' }]} />
                {!qr && <Segmented label="Formato" value={format} onChange={resize} options={[{ value: 'wide', label: post ? 'Apaisado' : 'Enlace' }, { value: 'square', label: 'Cuadrado' }, { value: 'story', label: 'Historia' }]} />}
                <a href={ready ? uri : undefined} target="_blank" rel="noopener noreferrer" aria-label={`${qr ? 'Ampliar código QR de ' : 'Ampliar tarjeta de '}${title}`}
                    className="relative mx-auto block overflow-hidden rounded-2xl bg-[#F6F5F0]" style={{ aspectRatio: ratio, maxHeight: qr ? 300 : format === 'wide' ? 230 : 320 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- la imagen la dibuja el servidor de la tienda */}
                    <img key={uri} src={uri} alt={(qr ? 'Código QR de ' : 'Tarjeta de ') + title} className="h-full w-full object-contain"
                        onLoad={() => setState({ uri, status: 'ready' })} onError={() => setState({ uri, status: 'failed' })} />
                    {!ready && !failed && <div aria-hidden="true" className="skeleton absolute inset-0" />}
                </a>
                {!qr && (
                    <>
                        <Segmented label="Estilo" value={style} onChange={restyle} options={[{ value: 'classic', label: 'Clásico' }, { value: 'night', label: 'Noche' }, { value: 'studio', label: 'Estudio' }]} />
                        {post && (
                            <button type="button" onClick={() => pick(true)} aria-label={`Cambiar plantilla, ${current.name}`} className="press flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[#F6F5F0] px-3 py-2 text-left">
                                {/* eslint-disable-next-line @next/next/no-img-element -- la imagen la dibuja el servidor de la tienda */}
                                <img src={`/catalog-posters/${template}.webp`} alt="" className="h-11 w-11 rounded-lg object-cover" />
                                <span className="flex-1"><span className="block text-sm text-[#4B5A50]">Plantilla</span><span className="block text-[15px] font-bold text-[#13251A]">{current.name}</span></span>
                                <ChevronRight className="h-5 w-5 text-[#1E4D2B]" aria-hidden="true" />
                            </button>
                        )}
                        <Ghost label={reverse ? 'Restaurar posición' : 'Invertir composición'} onClick={() => flip(!reverse)} />
                        {(post ? post.pictured : catalog.profile?.cardImage) && <Ghost label={photoQuery(photo) ? 'Editar foto · Ajustada' : 'Mejorar foto'} onClick={() => edit(true)} />}
                        {!post && !catalog.profile?.cardImage && <Small>Puedes añadir una foto desde Marca → Foto de la tarjeta digital.</Small>}
                    </>
                )}
            </fieldset>
            <div className="mt-3 space-y-3">
                {(error || failed) && <InlineNotice error>{error || 'No se pudo cargar la imagen. Comprueba que el catálogo esté activo.'}</InlineNotice>}
                {failed && <Ghost label="Reintentar" onClick={() => retry((n) => n + 1)} />}
                <Small>Enlace y QR de prueba. Solo en la red local.</Small>
                <ActionButton label={`${canShareFiles ? 'Compartir' : 'Descargar'}${qr ? ' QR' : ' · ' + formats[format].size}`} busy={busy} disabled={!ready} onClick={() => void deliver(true)} className="w-full" />
                {post ? <pre className="select-text whitespace-pre-wrap rounded-2xl bg-[#F6F5F0] p-3 font-sans text-[15px] text-[#13251A]">{message}</pre>
                    : <input aria-label="Enlace de la tienda" readOnly className={fieldClass} value={link} onFocus={(e) => e.target.select()} />}
                <Ghost label="Compartir enlace con mensaje" disabled={busy} onClick={() => void deliver(false)} />
                {post && <Ghost label="Volver al estudio" disabled={busy} onClick={close} />}
            </div>
        </Sheet>
    );
}

export function PublicationStudio({ link, catalog, name, close }: { link: string; catalog: Catalog; name: string; close: () => void }) {
    const [posts, setPosts] = useState<Publication[]>();
    const [error, fail] = useState('');
    const [kind, select] = useState<Publication['kind']>('product');
    const [selected, open] = useState<Publication>();
    const [search, filter] = useState('');
    const [attempt, retry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        loadPosts(link, catalog.version, controller.signal)
            .then((rows) => { if (!controller.signal.aborted) setPosts(rows); })
            .catch(() => { if (!controller.signal.aborted) fail('No se pudo consultar la tienda. Comprueba la conexión o actualiza el catálogo.'); });
        return () => controller.abort();
    }, [link, catalog.version, attempt]);
    function refresh() { fail(''); setPosts(undefined); retry((n) => n + 1); }
    if (selected) return <CatalogShare post={selected} catalog={catalog} name={name} link={link} close={() => { open(undefined); refresh(); }} />;
    const group = posts?.filter((row) => row.kind === kind);
    const visible = group?.filter((row) => row.title.toLowerCase().includes(search.trim().toLowerCase()));
    return (
        <Sheet title="Estudio de publicaciones" onClose={close}>
            <div className="space-y-3">
                <Small>Elige qué compartir de tu tienda guardada.</Small>
                <Segmented label="Tipo de publicación" value={kind} onChange={(next) => { filter(''); select(next); }} options={[{ value: 'product', label: 'Productos' }, { value: 'offer', label: 'Ofertas' }, { value: 'news', label: 'Novedades' }]} />
                {error ? (
                    <>
                        <InlineNotice error>{error}</InlineNotice>
                        <Ghost label="Reintentar" onClick={refresh} />
                    </>
                ) : !group ? (
                    <div role="status" className="space-y-2"><span className="sr-only">Cargando publicaciones</span>{[0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="skeleton h-16 rounded-2xl" />)}</div>
                ) : !group.length ? (
                    <p className="text-[15px] text-[#13251A]">{kind === 'offer' ? 'No hay ofertas vigentes. Crea una en Promociones y guarda los cambios.' : kind === 'news' ? 'Añade un anuncio superior en Diseño o una sección de tipo banner con texto y guarda los cambios.' : 'Elige productos en tu catálogo y guarda los cambios.'}</p>
                ) : (
                    <>
                        {group.length > 5 && <input aria-label="Buscar publicación" className={fieldClass} placeholder="Buscar por nombre" value={search} onChange={(e) => filter(e.target.value)} />}
                        {!visible?.length && <p className="text-[15px] text-[#13251A]">No encontramos coincidencias.</p>}
                        <ul>
                            {visible?.map((p) => (
                                <li key={p.key}>
                                    <button type="button" onClick={() => open(p)} className="press flex min-h-16 w-full items-center gap-3 border-b border-[#E4E1D6] py-4 text-left">
                                        <span className="min-w-0 flex-1 space-y-1">
                                            <span className="block font-display text-lg font-extrabold text-[#13251A]">{p.title}</span>
                                            {kind !== 'news' && <span className="block text-[15px] font-bold text-[#1E4D2B]">{p.lead}</span>}
                                            <span className="line-clamp-2 block text-sm text-[#4B5A50]">{p.detail}</span>
                                        </span>
                                        <ChevronRight className="h-5 w-5 shrink-0 text-[#1E4D2B]" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
        </Sheet>
    );
}
