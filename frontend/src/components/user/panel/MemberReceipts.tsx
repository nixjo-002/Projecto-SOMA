"use client";

import { InlineNotice } from '@/components/ui/BrandForm';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Clock3, Copy, ImageUp, TriangleAlert, XCircle } from 'lucide-react';
import { Card, Eyebrow, Sheet } from './ui';
import { SomaMascot } from '@/components/ui/SomaMascot';
import { fmtMoney2 } from '@/lib/memberFinance';
import {
    fitWithin, needsReencode, receiptChanges, receiptItems, receiptStatus, stillProcessing,
    type MemberReceipt, type ReceiptTone,
} from '@/lib/memberReceipts';

// «Enviar comprobante» en la web, igual que en la app (docs/app-nativa.md): el socio sube la
// foto o captura de su transferencia y SOMA la procesa como si llegara por su WhatsApp
// (`POST /member-receipts/:group`, mismo OCR, compuertas y revisión). Debajo, el estado de
// sus envíos. Nunca dice cuánto se registró de otra persona.

const WHEN = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const TONES: Record<ReceiptTone, { icon: typeof Clock3; className: string }> = {
    wait: { icon: Clock3, className: 'bg-[#F5ECD3] text-[#7A5B12]' },
    good: { icon: CheckCircle2, className: 'bg-[#E7EFE6] text-[#1E4D2B]' },
    warn: { icon: TriangleAlert, className: 'bg-[#F5ECD3] text-[#7A5B12]' },
    bad: { icon: XCircle, className: 'bg-[#FBE7E3] text-[#9F2F1F]' },
};

function readAsBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

/** JPG, PNG o WebP de hasta 5 MB; si no, se vuelve a dibujar como JPG (la foto sigue legible). */
async function prepare(file: File): Promise<Blob> {
    if (!needsReencode(file.type, file.size)) return file;
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error('No se pudo preparar la imagen.');
    return blob;
}

function ReceiptRow({ receipt }: { receipt: MemberReceipt }) {
    const status = receiptStatus(receipt);
    const tone = TONES[status.tone];
    const Icon = tone.icon;
    const items = receiptItems(receipt);
    return (
        <li className="py-3">
            <div className="flex items-start gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone.className}`} aria-hidden="true"><Icon className="h-[18px] w-[18px]" /></span>
                <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-bold text-[#13251A]">{status.title}</p>
                    <p className="text-[13px] text-[#4B5A50]">{WHEN.format(new Date(receipt.received_at))}{receipt.detected ? ` · leímos ${fmtMoney2(receipt.detected)}` : ''}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#4B5A50]">{status.detail}</p>
                    {items.length > 0 && (
                        <ul className="mt-2 space-y-1">
                            {items.map((item) => (
                                <li key={item.label} className="flex items-center gap-2 text-[13px] text-[#13251A]">
                                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }} aria-hidden="true" />
                                    <span className="flex-1">{item.label}{item.fine > 0 ? ` (incluye multa ${fmtMoney2(item.fine)})` : ''}</span>
                                    <span className="font-bold tabular-nums">{fmtMoney2(item.amount)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                {receipt.status === 'applied' && receipt.personal ? <p className="shrink-0 font-display text-base font-extrabold tabular-nums text-[#1E4D2B]">{fmtMoney2(receipt.personal)}</p> : null}
            </div>
        </li>
    );
}

export default function MemberReceipts({ groupId, groupName, destination, onApplied, closed = false }: {
    groupId: string;
    groupName: string;
    destination?: { account: string; name: string };
    /** Un envío quedó registrado: hay que volver a leer los cargos. */
    onApplied: () => void;
    /** Cierre del ciclo aprobado: ya no se reciben comprobantes (como la app, 0.9.1). */
    closed?: boolean;
}) {
    const [history, setHistory] = useState<MemberReceipt[]>([]);
    const [limit, setLimit] = useState(3);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null);
    const [sendError, setSendError] = useState('');
    const [busy, setBusy] = useState(false);
    const [checks, setChecks] = useState(0);
    // «¿Por quién pagas?»: su familia en el grupo (la que el comprobante ya considera suya).
    const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
    const [forIds, setForIds] = useState<string[]>([]);
    const previous = useRef<MemberReceipt[]>([]);
    const applied = useRef(onApplied);
    useEffect(() => { applied.current = onApplied; });
    const gallery = useRef<HTMLInputElement>(null);
    const camera = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/user/groups/${groupId}/receipts`, { cache: 'no-store' });
            if (!res.ok) throw new Error();
            const next = (await res.json()) as MemberReceipt[];
            const changes = receiptChanges(previous.current, next);
            previous.current = next;
            setHistory(next);
            setError('');
            if (changes.notice) setMessage(receiptStatus(changes.notice).title);
            if (changes.refresh) applied.current();
        } catch {
            setError('No se pudo actualizar el estado de tus comprobantes.');
        }
    }, [groupId]);

    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        let alive = true;
        fetch(`/api/user/groups/${groupId}/receipts/people`, { cache: 'no-store' })
            .then((res) => (res.ok ? res.json() : []))
            .then((rows) => { if (alive) setPeople(Array.isArray(rows) ? rows : []); })
            .catch(() => { if (alive) setPeople([]); });
        return () => { alive = false; };
    }, [groupId]);
    // Mientras la lectura automática trabaja, se vuelve a mirar cada 6 s (máximo 5 veces).
    useEffect(() => {
        if (checks >= 5 || !stillProcessing(history)) return;
        const timer = window.setTimeout(() => { setChecks((n) => n + 1); void load(); }, 6000);
        return () => window.clearTimeout(timer);
    }, [history, checks, load]);

    useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

    async function choose(picked: File | undefined) {
        setMessage('');
        setSendError('');
        if (!picked) return;
        try {
            const blob = await prepare(picked);
            if (blob.size > 5 * 1024 * 1024) throw new Error();
            setFile({ blob, url: URL.createObjectURL(blob) });
            setForIds([]);
        } catch {
            setMessage('Elige una foto o captura del comprobante (JPG, PNG o WebP).');
        }
    }

    async function send() {
        if (!file || busy) return;
        setBusy(true);
        setSendError('');
        try {
            const imageBase64 = await readAsBase64(file.blob);
            const res = await fetch(`/api/user/groups/${groupId}/receipts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ imageBase64, ...(forIds.length ? { forUserIds: forIds } : {}) }),
            });
            const data = await res.json().catch(() => null) as { duplicate?: boolean; message?: string | string[] } | null;
            if (!res.ok) {
                const text = Array.isArray(data?.message) ? data?.message[0] : data?.message;
                throw new Error(text || 'No se pudo enviar el comprobante.');
            }
            setFile(null);
            setMessage(data?.duplicate
                ? 'Ya recibimos esta imagen. No se creó otro envío: revisa tus pagos antes de volver a enviarla.'
                : `Recibido en ${groupName}. El abono se confirmará aquí y en Pagados.`);
            setChecks(0);
            await load();
        } catch (e) {
            setSendError(e instanceof Error ? e.message : 'No se pudo enviar el comprobante.');
        } finally {
            setBusy(false);
        }
    }

    async function copyAccount() {
        if (!destination) return;
        try {
            await navigator.clipboard.writeText(destination.account);
            setMessage('Número de cuenta copiado.');
        } catch {
            setMessage('Selecciona el número para copiarlo.');
        }
    }

    return (
        <Card>
            <Eyebrow>{closed ? 'Ciclo cerrado' : 'Transferencias'}</Eyebrow>
            {closed ? (
                <p className="mt-1 text-sm leading-relaxed text-[#4B5A50]">Puedes consultar los pagos de este ciclo. Ya no se reciben comprobantes.</p>
            ) : (<>
            <h2 className="mt-1 font-display text-xl font-extrabold text-[#13251A]">¿Ya transferiste?</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#4B5A50]">Sube la foto o captura del comprobante y SOMA lo registra, igual que si lo enviaras por WhatsApp.</p>

            {destination && (
                <div className="mt-3 flex items-center gap-3 rounded-2xl bg-[#F6F5F0] px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#4B5A50]">Cuenta para pagar</p>
                        <p className="select-all font-display text-lg font-extrabold tabular-nums text-[#13251A]">{destination.account}</p>
                        {destination.name && <p className="text-[13px] text-[#4B5A50]">A nombre de {destination.name}</p>}
                    </div>
                    <button type="button" onClick={copyAccount} aria-label="Copiar número de cuenta" className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#1E4D2B] shadow-sm">
                        <Copy className="h-5 w-5" />
                    </button>
                </div>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => gallery.current?.click()} className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#1E4D2B] px-3 text-sm font-extrabold text-white">
                    <ImageUp className="h-5 w-5" aria-hidden="true" /> Subir comprobante
                </button>
                <button type="button" onClick={() => camera.current?.click()} className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#EFEDE6] px-3 text-sm font-extrabold text-[#13251A]">
                    <Camera className="h-5 w-5" aria-hidden="true" /> Tomar foto
                </button>
            </div>
            <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
            <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
            </>)}

            {message && (
                <p role="status" className="mt-3 flex items-center gap-3 rounded-2xl bg-[#E7EFE6] px-4 py-3 text-sm font-semibold text-[#1E4D2B]">
                    {message.startsWith('Recibido en ') && <SomaMascot pose="review" size={64} />}
                    <span className="min-w-0 flex-1">{message}</span>
                </p>
            )}
            {error && <InlineNotice error>{error}</InlineNotice>}

            {history.length > 0 && (
                <div className="mt-4 border-t border-[#EFEDE6] pt-2">
                    <div className="flex items-center justify-between">
                        <Eyebrow>Tus envíos</Eyebrow>
                        <button type="button" onClick={() => { setChecks(0); void load(); onApplied(); }} className="press min-h-11 rounded-xl px-2 text-sm font-bold text-[#1E4D2B]">Actualizar</button>
                    </div>
                    <ul className="divide-y divide-[#EFEDE6]">
                        {history.slice(0, limit).map((r) => <ReceiptRow key={r.id} receipt={r} />)}
                    </ul>
                    {history.length > 3 && (
                        <button type="button" onClick={() => setLimit(limit >= history.length ? 3 : limit + 5)} className="press mt-1 min-h-11 w-full rounded-2xl bg-[#F6F5F0] text-sm font-bold text-[#13251A]">
                            {limit >= history.length ? 'Mostrar menos' : 'Ver más envíos'}
                        </button>
                    )}
                </div>
            )}

            {file && (
                <Sheet title="Revisar comprobante" onClose={() => { if (!busy) setFile(null); }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no pasa por el optimizador */}
                    <img src={file.url} alt="Vista previa del comprobante" className="max-h-[50dvh] w-full rounded-2xl bg-[#F6F5F0] object-contain" />
                    <p className="mt-3 text-sm font-bold text-[#13251A]">{groupName}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#4B5A50]">Al enviarlo, SOMA leerá el comprobante y registrará el pago. No se hace ningún débito.</p>
                    {people.length > 0 && (
                        <fieldset className="mt-4 rounded-2xl bg-[#F6F5F0] p-3">
                            <legend className="px-1 text-sm font-extrabold text-[#13251A]">¿También pagas por alguien?</legend>
                            <p className="px-1 text-xs leading-relaxed text-[#4B5A50]">Marca a quién más cubre este pago. Si es solo tuyo, no marques a nadie.</p>
                            <div className="mt-2 space-y-1">
                                {people.map((person) => {
                                    const checked = forIds.includes(person.id);
                                    return (
                                        <label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-white">
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                disabled={busy}
                                                onChange={() => setForIds((ids) => (checked ? ids.filter((id) => id !== person.id) : [...ids, person.id]))}
                                                className="h-5 w-5 accent-[#1E4D2B]"
                                            />
                                            <span className="text-sm font-semibold capitalize text-[#13251A]">{person.name.toLowerCase()}</span>
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    )}
                    {sendError && <p className="mt-3 text-sm font-semibold text-[#C2412D]">{sendError}</p>}
                    <button type="button" onClick={send} disabled={busy} className="press mt-4 min-h-12 w-full rounded-2xl bg-[#1E4D2B] text-sm font-extrabold text-white disabled:opacity-60">
                        {busy ? 'Enviando…' : 'Confirmar y enviar'}
                    </button>
                    <button type="button" onClick={() => setFile(null)} disabled={busy} className="press mt-2 min-h-12 w-full rounded-2xl bg-[#EFEDE6] text-sm font-extrabold text-[#13251A] disabled:opacity-60">Elegir otra imagen</button>
                </Sheet>
            )}
        </Card>
    );
}
