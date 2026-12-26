"use client";

import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { ActionButton, InlineNotice, fieldClass } from '@/components/ui/BrandForm';
import { somaConfirm } from '@/components/ui/SomaDialog';
import { Sheet } from '@/components/user/panel/ui';
import { catalogMedia, uploadCatalogImage } from './businessApi';
import { catalogImageBase64 } from './catalogImage';
import { Chips, Field, Ghost, Small } from './CatalogFields';

// Biblioteca de imágenes de la tienda, como mobile/src/business/MediaLibrary.tsx: privadas del
// negocio (hasta 128), con nombre, favoritas y filtros; una imagen en uso no se puede borrar.

const labels = { photo: 'Productos', cover: 'Portadas', logo: 'Logos', promo: 'Promociones' };
type Kind = keyof typeof labels;
export type MediaTarget = { kind: 'photo' | 'cover' | 'mobileCover' | 'cardImage' | 'logo' | 'promo'; apply: (id: string) => void };
export type Asset = { id: string; thumb: string; title: string; kind: Kind; used: boolean; favorite: boolean };
export type MediaPage = { items: Asset[]; total: number; count: number };
const filters = (values: Record<string, string>) => Object.entries(values).map(([key, label]) => ({ key, label }));
const destinations = { promo: 'imagen de la sección', photo: 'foto del producto', logo: 'logotipo', cover: 'portada de computadora', mobileCover: 'portada móvil', cardImage: 'foto de la tarjeta' };

function Picture({ asset, large = false }: { asset: Asset; large?: boolean }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`data:image/webp;base64,${asset.thumb}`} alt={asset.title} className="w-full rounded-[14px] bg-[#F6F5F0] object-contain" style={{ aspectRatio: large ? 2 : 1.3 }} />;
}

export function MediaLibrary({ target, close, selected, protectedIds }: { target?: MediaTarget; close: () => void; selected: (id: string, thumb: string) => void; protectedIds: Set<string> }) {
    const [page, setPage] = useState<MediaPage>();
    const [query, search] = useState('');
    const [filter, choose] = useState('all');
    const [offset, move] = useState(0);
    const [reload, refresh] = useState(0);
    const [active, view] = useState<Asset>();
    const [adding, add] = useState(false);
    const [title, rename] = useState('');
    const [kind, category] = useState<Kind>(target?.kind === 'mobileCover' || target?.kind === 'cardImage' ? 'cover' : (target?.kind ?? 'photo'));
    const [busy, working] = useState(false);
    const [error, report] = useState('');
    useEffect(() => {
        let live = true;
        const timer = setTimeout(() => {
            setPage(undefined);
            report('');
            catalogMedia<MediaPage>({ action: 'list', search: query, filter, offset })
                .then((data) => {
                    if (!live) return;
                    if (!Array.isArray(data?.items) || !Number.isInteger(data.count) || !Number.isInteger(data.total)) return report('No se pudo cargar la biblioteca. Vuelve a intentarlo.');
                    if (!data.items.length && offset > 0) move(0);
                    else setPage(data);
                })
                .catch((e: Error) => { if (live) report(e.message); });
        }, query ? 250 : 0);
        return () => { live = false; clearTimeout(timer); };
    }, [query, filter, offset, reload]);
    function back() { view(undefined); add(false); rename(''); report(''); }
    function reset() { back(); search(''); choose('all'); move(0); refresh((x) => x + 1); }
    async function perform(fn: () => Promise<void>) {
        working(true);
        report('');
        try { await fn(); } catch (e) { report((e as Error).message); } finally { working(false); }
    }
    function edit(action: 'favorite' | 'rename' | 'delete') {
        if (!active) return;
        void perform(async () => {
            await catalogMedia({ action, id: active.id, ...(action === 'rename' ? { title: title.trim() } : action === 'favorite' ? { favorite: !active.favorite } : {}) });
            back();
            refresh((x) => x + 1);
        });
    }
    function upload(file: File | undefined) {
        if (!file) return;
        void perform(async () => {
            const image = await catalogImageBase64(file, kind === 'logo');
            const result = await uploadCatalogImage({ image, kind, title: title.trim() });
            if (target) selected(result.id, result.thumb);
            else reset();
        });
    }
    const blocked = !!active && (active.used || protectedIds.has(active.id));
    const destination = target && destinations[target.kind];
    const title0 = active ? 'Detalle de imagen' : adding ? 'Añadir imagen' : 'Biblioteca multimedia';
    return (
        <Sheet title={title0} onClose={() => { if (busy) return; if (active || adding) back(); else close(); }}>
            <div className="space-y-4">
                <Small>{destination ? `Elige ${destination}` : page ? `${page.count} de 128 imágenes · Privadas del negocio` : 'Privadas del negocio'}</Small>
                {active ? (
                    <>
                        <Picture asset={active} large />
                        <Small>{labels[active.kind]} · {active.used ? 'En el catálogo guardado' : blocked ? 'En el borrador' : 'Disponible'}</Small>
                        {target && <ActionButton label={`Usar como ${destination}`} disabled={busy} onClick={() => selected(active.id, active.thumb)} className="w-full" />}
                        <Field label="Nombre" htmlFor="media-title">
                            <input id="media-title" className={fieldClass} maxLength={64} disabled={busy} value={title} onChange={(e) => rename(e.target.value)} />
                        </Field>
                        {title.trim() !== active.title && <ActionButton label="Guardar nombre" disabled={busy || !title.trim()} onClick={() => edit('rename')} className="w-full" />}
                        <Ghost label={active.favorite ? 'Quitar de favoritas' : 'Añadir a favoritas'} disabled={busy} onClick={() => edit('favorite')} />
                        {blocked
                            ? <Small>Para eliminarla, retírala del borrador y del catálogo guardado.</Small>
                            : <ActionButton label="Eliminar imagen" variant="text" tone="danger" disabled={busy} className="w-full"
                                onClick={async () => { if (await somaConfirm({ title: 'Eliminar imagen', message: `«${active.title}» se eliminará de la biblioteca de este negocio. Esta acción es permanente.`, confirmText: 'Eliminar', cancelText: 'Cancelar', danger: true })) edit('delete'); }} />}
                    </>
                ) : adding ? (
                    <>
                        <Field label="Categoría">
                            <Chips label="Categoría" items={filters(labels) as { key: Kind; label: string }[]} selected={kind} disabled={busy} pick={category} />
                        </Field>
                        <Field label="Nombre para buscarla después" htmlFor="media-new-title">
                            <input id="media-new-title" className={fieldClass} maxLength={64} disabled={busy} placeholder="Ej. Caja de regalo de diciembre" value={title} onChange={(e) => rename(e.target.value)} />
                        </Field>
                        <Small>{kind === 'logo' ? 'PNG o JPEG sin recorte de hasta 675 kB.' : 'JPEG o PNG. SOMA ajusta la copia a 675 kB como máximo.'} La imagen queda en la biblioteca aunque descartes los cambios de la tienda.</Small>
                        <label className={`press flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#1E4D2B] px-4 text-[15px] font-bold text-white ${busy ? 'pointer-events-none opacity-60' : ''}`}>
                            {busy ? 'Subiendo…' : target ? 'Subir y usar en el borrador' : 'Subir desde el equipo'}
                            <input type="file" accept="image/jpeg,image/png" className="sr-only" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>
                    </>
                ) : (
                    <>
                        <ActionButton label="Añadir imagen" disabled={busy || (page?.count ?? 0) >= 128} onClick={() => { add(true); report(''); }} className="w-full" />
                        {page?.count === 128 && <Small>Biblioteca llena. Elimina una imagen sin uso para añadir otra.</Small>}
                        <input aria-label="Buscar imágenes" className={fieldClass} placeholder="Buscar por nombre" maxLength={64} value={query} onChange={(e) => { move(0); search(e.target.value); }} />
                        <Chips label="Filtrar imágenes" items={filters({ all: 'Todas', favorites: 'Favoritas', ...labels, unused: 'Sin usar' })} selected={filter} pick={(key) => { move(0); choose(key); }} />
                        {!page && !error && <div role="status" className="grid grid-cols-2 gap-3"><span className="sr-only">Cargando imágenes</span>{[0, 1, 2, 3].map((i) => <div key={i} aria-hidden="true" className="skeleton aspect-[1.3] rounded-[14px]" />)}</div>}
                        {page && !page.total && <p className="text-[15px] text-[#4B5A50]">{page.count ? 'Prueba otro nombre o filtro.' : 'Sube tu primera imagen para reutilizarla en la tienda.'}</p>}
                        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                            {page?.items.map((asset) => (
                                <button key={asset.id} type="button" onClick={() => { view(asset); rename(asset.title); }} className="press space-y-1 text-left">
                                    <Picture asset={asset} />
                                    <span className="flex items-center gap-1 text-[15px] font-bold text-[#13251A]">
                                        {asset.favorite && <Star className="h-4 w-4 shrink-0 fill-[#C9A24A] text-[#C9A24A]" aria-label="Favorita" />}
                                        <span className="line-clamp-2">{asset.title}</span>
                                    </span>
                                    <span className="block text-sm text-[#4B5A50]">{asset.used ? 'En catálogo' : protectedIds.has(asset.id) ? 'En borrador' : labels[asset.kind]}</span>
                                </button>
                            ))}
                        </div>
                        {page && page.total > 12 && (
                            <div className="space-y-2">
                                <Small>{offset + 1}–{offset + page.items.length} de {page.total}</Small>
                                <div className="flex gap-2 [&>*]:flex-1">
                                    {offset > 0 && <Ghost label="Anterior" onClick={() => move(offset - 12)} />}
                                    {offset + 12 < page.total && <Ghost label="Siguiente" onClick={() => move(offset + 12)} />}
                                </div>
                            </div>
                        )}
                    </>
                )}
                {error && <InlineNotice error>{error}</InlineNotice>}
                {!!error && !active && !adding && <Ghost label="Reintentar" onClick={reset} />}
                {(active || adding) && <Ghost label="Volver a la biblioteca" disabled={busy} onClick={back} />}
            </div>
        </Sheet>
    );
}
