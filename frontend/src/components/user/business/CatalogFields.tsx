"use client";

import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { ActionButton, fieldClass, textareaClass } from '@/components/ui/BrandForm';
import { Eyebrow } from '@/components/user/panel/ui';
import type { Layout, Line, Profile } from '@/lib/business/catalog';
import { money, type Product } from '@/lib/business/model';
import { useItemPhoto } from './recipePhoto';

// Campos de la tienda, como mobile/src/business/CatalogFields.tsx: información pública, portadas,
// ficha web de cada producto y logotipo. Las imágenes salen de la biblioteca (MediaLibrary.tsx).

export type Upload = (kind: 'cover' | 'mobileCover' | 'photo', apply: (id: string) => void) => void;
type Media = { busy: boolean; images: Record<string, string>; upload: Upload };
type Brand = { profile: Profile; change: (patch: Partial<Profile>) => void };

export const Small = ({ children, className = '' }: { children: ReactNode; className?: string }) => <p className={`text-sm text-[#4B5A50] ${className}`}>{children}</p>;

export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
    return (
        <div className="space-y-2">
            {htmlFor ? <label htmlFor={htmlFor} className="block text-[15px] font-bold text-[#13251A]">{label}</label> : <p className="text-[15px] font-bold text-[#13251A]">{label}</p>}
            {children}
        </div>
    );
}

/** Opciones en fila, como Chips de la app: la elegida en verde. */
export function Chips<T extends string>({ items, selected, pick, label, disabled }: { items: { key: T; label: string }[]; selected?: T; pick: (key: T) => void; label: string; disabled?: boolean }) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {items.map((i) => (
                <button key={i.key} type="button" aria-pressed={selected === undefined ? undefined : selected === i.key} disabled={disabled} onClick={() => pick(i.key)}
                    className={`press flex min-h-11 items-center gap-1.5 rounded-2xl px-3.5 text-[15px] font-bold disabled:opacity-50 ${selected === i.key ? 'border border-[#1E4D2B] bg-[#1E4D2B] text-white' : 'border border-[#E4E1D6] bg-white text-[#13251A]'}`}>
                    {selected === i.key && <Check className="h-4 w-4" aria-hidden="true" />}{i.label}
                </button>
            ))}
        </div>
    );
}

export const Ghost = ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) => (
    <ActionButton label={label} variant="text" disabled={disabled} onClick={onClick} className="w-full rounded-2xl bg-[#F6F5F0]" />
);

export function Thumb({ value, ratio = 1, alt = 'Vista previa de la foto web' }: { value: string; ratio?: number; alt?: string }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`data:image/webp;base64,${value}`} alt={alt} className={`rounded-2xl bg-[#F6F5F0] object-cover ${ratio === 1 ? 'h-[98px] w-[98px]' : 'w-full'}`} style={{ aspectRatio: ratio }} />;
}

const PUBLIC = [
    ['name', 'Nombre público', 90, ''],
    ['tagline', 'Frase de portada', 64, 'Hecho a mano en Cuenca'],
    ['story', 'Nuestra historia', 500, '¿Cómo empezó tu negocio?'],
    ['location', 'Zona de atención', 120, 'Ciudad o sector'],
    ['hours', 'Horario', 140, 'Lunes a sábado de 9 a 18 h'],
    ['whatsapp', 'WhatsApp con código de país', 15, '593…'],
    ['instagram', 'Usuario de Instagram', 30, 'Sin @'],
] as const;

export function PublicInfo({ profile, change, busy, name }: { busy: boolean; name: string } & Brand) {
    return (
        <div className="space-y-4">
            {PUBLIC.map(([key, label, max, hint]) => {
                const id = `catalog-${key}`;
                const value = profile[key];
                const set = (v: string) => change({ [key]: key === 'whatsapp' ? v.replace(/\D/g, '') : key === 'instagram' ? v.replace(/^@/, '') : v });
                return (
                    <Field key={key} label={label} htmlFor={id}>
                        {key === 'story'
                            ? <textarea id={id} className={textareaClass} maxLength={max} placeholder={hint} disabled={busy} value={value} onChange={(e) => set(e.target.value)} />
                            : <input id={id} className={fieldClass} maxLength={max} placeholder={hint || name} disabled={busy} value={value} inputMode={key === 'whatsapp' ? 'numeric' : undefined} autoCapitalize={key === 'instagram' ? 'none' : undefined} onChange={(e) => set(e.target.value)} />}
                    </Field>
                );
            })}
        </div>
    );
}

const LAYOUTS: { key: Layout; label: string }[] = [{ key: 'auto', label: 'Plantilla' }, { key: 'grid', label: 'Tarjetas' }, { key: 'list', label: 'Lista' }];

export function Devices({ profile, change, images, busy, upload }: Brand & Media) {
    return (
        <div className="space-y-4">
            <Eyebrow>Portada y catálogo</Eyebrow>
            <Small>Si eliges una sola portada se usará en ambas pantallas. Sin portada se muestra la primera foto visible del catálogo.</Small>
            {(['mobile', 'desktop'] as const).map((device) => {
                const mobile = device === 'mobile';
                const key = mobile ? 'mobileCover' : 'cover';
                const id = profile[key];
                const title = mobile ? 'Móvil' : 'Computadora';
                return (
                    <div key={device} className="space-y-2 border-t border-[#E4E1D6] pt-3">
                        <p className="text-[15px] font-bold text-[#13251A]">{title} · {mobile ? '4:3' : '16:9'}</p>
                        {id && images[id] && <Thumb value={images[id]} ratio={mobile ? 4 / 3 : 16 / 9} alt={`Portada para ${title.toLowerCase()}`} />}
                        <Ghost disabled={busy} label={`${id ? 'Cambiar' : 'Elegir'} portada para ${title.toLowerCase()}`} onClick={() => upload(key, (image) => change({ [key]: image }))} />
                        {id && <Ghost label="Quitar portada" disabled={busy} onClick={() => change({ [key]: undefined })} />}
                        <Chips label={`Catálogo en ${title.toLowerCase()}`} items={LAYOUTS} selected={profile[device]} disabled={busy} pick={(value) => change({ [device]: value })} />
                    </div>
                );
            })}
        </div>
    );
}

function ProductPhoto({ item }: { item: Product }) {
    const src = useItemPhoto('products', item.id, item.pictured);
    // eslint-disable-next-line @next/next/no-img-element
    return src ? <img src={src} alt={`Foto de ${item.name}`} className="h-[98px] w-[98px] rounded-2xl object-cover" /> : <div className="skeleton h-[98px] w-[98px] rounded-2xl" aria-hidden="true" />;
}

export function ProductFields({ item, line, change, images, busy, upload }: { item: Product; line: Line; change: (patch: Partial<Line>) => void } & Media) {
    const gallery = line.gallery ?? [];
    const [duplicate, warn] = useState(false);
    const primary = (image: string) => change({ image, hiddenPhoto: false, gallery: gallery.filter((id) => id !== image) });
    const shown = !line.hiddenPhoto && (item.pictured || line.image);
    return (
        <div className="space-y-4">
            <Field label="Precio web" htmlFor={`web-price-${item.id}`}>
                <div className="flex min-h-[52px] items-center rounded-[14px] border border-[#7B887D] bg-white pl-3.5 focus-within:border-[#1E4D2B] focus-within:shadow-[0_0_0_1px_#1E4D2B]">
                    <span aria-hidden="true" className="text-[17px] font-bold text-[#4B5A50]">$</span>
                    <input id={`web-price-${item.id}`} inputMode="decimal" disabled={busy} placeholder={(item.price / 100).toFixed(2)} value={line.price} onChange={(e) => change({ price: e.target.value })} className="min-w-0 flex-1 bg-transparent px-2 py-3 text-[17px] text-[#13251A] outline-none" />
                </div>
                <Small>Déjalo vacío para usar {money(item.price)}. Solo afecta a nuevas solicitudes web.</Small>
            </Field>
            <Field label="Descripción pública" htmlFor={`web-description-${item.id}`}>
                <textarea id={`web-description-${item.id}`} className={textareaClass} maxLength={280} disabled={busy} placeholder="Tamaño, materiales o presentación" value={line.description} onChange={(e) => change({ description: e.target.value })} />
            </Field>
            <div className="space-y-2">
                <Eyebrow>{line.hiddenPhoto ? 'Sin foto en la web' : line.image ? 'Foto exclusiva de la web' : item.pictured ? 'Foto del producto' : 'Sin foto'}</Eyebrow>
                {!line.hiddenPhoto && (line.image ? images[line.image] && <Thumb value={images[line.image]} alt={`Foto web de ${item.name}`} /> : item.pictured && <ProductPhoto item={item} />)}
                <Ghost label="Elegir foto para la web" disabled={busy} onClick={() => upload('photo', primary)} />
                {shown && <Ghost label="Mostrar sin foto" disabled={busy} onClick={() => change({ image: undefined, gallery: [], hiddenPhoto: true })} />}
                {(line.hiddenPhoto || line.image) && item.pictured && <Ghost label="Usar foto original" disabled={busy} onClick={() => change({ hiddenPhoto: false, image: undefined })} />}
            </div>
            {shown && (
                <div className="space-y-2">
                    <Eyebrow>Galería · {gallery.length} de 4</Eyebrow>
                    <Small>Muestra el producto por dentro, su tamaño o el empaque. Estas fotos aparecen al abrir la ficha.</Small>
                    {gallery.map((id, index) => (
                        <div key={id} className="flex items-center gap-3">
                            {images[id] && <Thumb value={images[id]} alt={`Vista ${index + 1} de ${item.name}`} />}
                            <div className="flex-1 space-y-2">
                                {index > 0 && <Ghost label="Mover al inicio" disabled={busy} onClick={() => change({ gallery: [id, ...gallery.filter((x) => x !== id)] })} />}
                                <Ghost label={`Quitar foto ${index + 1}`} disabled={busy} onClick={() => change({ gallery: gallery.filter((x) => x !== id) })} />
                            </div>
                        </div>
                    ))}
                    {duplicate && <p aria-live="polite" className="text-sm text-[#B42318]">Esta foto ya está en la ficha. Elige otra vista.</p>}
                    {gallery.length < 4 && (
                        <Ghost label="Añadir otra vista" disabled={busy} onClick={() => {
                            warn(false);
                            upload('photo', (id) => {
                                if (id === line.image || gallery.includes(id)) warn(true);
                                else change({ gallery: [...gallery, id] });
                            });
                        }} />
                    )}
                </div>
            )}
        </div>
    );
}

export function LogoSettings({ profile, change, name, uri, busy, choose, remove }: Brand & { name: string; uri: string; busy: boolean; choose: () => void; remove: () => void }) {
    const wide = profile.logoStyle === 'wide';
    const background = profile.logoBackground === 'dark' ? '#16211b' : profile.logoBackground === 'light' ? '#fff' : 'transparent';
    return (
        <div className="space-y-3">
            {uri ? (
                <div className={`flex items-center gap-3 ${wide ? 'justify-center' : ''}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={uri} alt={`Logotipo de ${name}`} className={`rounded-[10px] object-contain ${wide ? 'h-20 w-[90%]' : 'h-14 w-14'}`} style={{ background }} />
                    {!wide && <p className="flex-1 font-display text-lg font-extrabold text-[#13251A]">{name}</p>}
                </div>
            ) : (
                <p className="font-display text-lg font-extrabold text-[#13251A]">{name}</p>
            )}
            <Small>PNG transparente o JPEG de hasta 675 kB. Conservamos las proporciones del logo.</Small>
            <Ghost disabled={busy} label={uri ? 'Cambiar logotipo' : 'Agregar logotipo'} onClick={choose} />
            {!!uri && (
                <>
                    <Field label="Encabezado">
                        <Chips label="Encabezado" items={[{ key: 'symbol', label: 'Logo y nombre' }, { key: 'wide', label: 'Solo logo' }]} selected={profile.logoStyle ?? 'symbol'} disabled={busy} pick={(logoStyle) => change({ logoStyle })} />
                    </Field>
                    <Field label="Fondo del logo">
                        <Chips label="Fondo del logo" items={[{ key: 'plain', label: 'Sin fondo' }, { key: 'light', label: 'Blanco' }, { key: 'dark', label: 'Oscuro' }]} selected={profile.logoBackground ?? 'plain'} disabled={busy} pick={(logoBackground) => change({ logoBackground })} />
                    </Field>
                    <Ghost disabled={busy} label="Quitar logotipo" onClick={remove} />
                </>
            )}
        </div>
    );
}
