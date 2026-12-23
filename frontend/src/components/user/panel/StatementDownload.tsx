"use client";

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { accountQuery } from '@/lib/memberAccount';

export async function sendStatementToApp(blob: Blob) {
    const app = window as Window & { __somaStatement?: boolean; ReactNativeWebView?: { postMessage: (text: string) => void } };
    if (!app.__somaStatement || !app.ReactNativeWebView) return false;
    if (!blob.size || blob.size > 6 * 1024 * 1024) throw new Error('PDF no disponible');
    const pdf = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reader.onabort = () => reject(new Error('PDF no disponible'));
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(blob);
    });
    app.ReactNativeWebView.postMessage(JSON.stringify({ type: 'soma.statement', pdf }));
    return true;
}

/** El archivo que propone el servidor («estado-de-cuenta-<grupo>-<día>.pdf»). */
export function statementFilename(disposition: string | null): string {
    const match = /filename="([^"]+)"/.exec(disposition ?? '');
    return match?.[1] || 'estado-de-cuenta.pdf';
}

/**
 * Descarga el PDF del estado de cuenta desde `url` (socio o administración): avisa si falla en
 * vez de guardar un error como si fuera el PDF.
 */
export function useStatementDownload(url: string) {
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    const download = async () => {
        setBusy(true);
        setFailed(false);
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok || !(res.headers.get('Content-Type') || '').includes('pdf')) throw new Error(String(res.status));
            const blob = await res.blob();
            if (url.startsWith('/api/admin/') && await sendStatementToApp(blob)) return;
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = statementFilename(res.headers.get('Content-Disposition'));
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };
    return { busy, failed, download };
}

/**
 * «Descargar estado de cuenta» (docs/estado-de-cuenta.md): un PDF con lo pagado en el ciclo, cada
 * comprobante, lo que falta y los préstamos. Lo arma el servidor; aquí solo se descarga.
 */
export default function StatementDownload({ slug, account }: { slug: string; account?: string | null }) {
    const { busy, failed, download } = useStatementDownload(`/api/user/groups/${encodeURIComponent(slug)}/statement${accountQuery(account)}`);

    return (
        <div className="rounded-[26px] bg-white p-4 shadow-[0_1px_2px_rgba(19,37,26,0.06),0_8px_24px_-12px_rgba(19,37,26,0.18)] sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#1E4D2B] text-[#C9A24A]">
                    <FileDown className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-extrabold text-[#13251A]">Estado de cuenta</p>
                    <p className="text-sm text-[#4B5A50]">Todo lo que pagaste en el ciclo, cada comprobante y lo que te falta, en PDF.</p>
                </div>
                <button
                    type="button"
                    onClick={() => { void download(); }}
                    disabled={busy}
                    className="press flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#1E4D2B] px-4 text-sm font-extrabold text-white disabled:opacity-70 sm:w-auto"
                >
                    {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Preparando…</> : 'Descargar PDF'}
                </button>
            </div>
            {failed && (
                <p role="alert" className="mt-3 text-sm font-semibold text-[#B42318]">No se pudo preparar el PDF. Inténtalo de nuevo en un momento.</p>
            )}
        </div>
    );
}
