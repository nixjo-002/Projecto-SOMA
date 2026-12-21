import { CONCEPTS, conceptKeyForCharge } from './memberFinance';

// Comprobantes que el socio sube desde la web o la app (`GET /member-receipts/:group`).
// Mismo texto que la app (mobile/src/member/receiptStatus.ts) para que un envío se lea
// igual en las dos; el backend nunca expone motivos libres ni montos de familiares.

export type MemberReceipt = {
    id: string;
    received_at: string;
    status: 'processing' | 'review' | 'applied' | 'dismissed';
    reason?: 'manual' | 'duplicate' | 'replaced' | 'soma_screen' | 'unreadable' | 'other' | null;
    detected?: number | null;
    personal?: number | null;
    unassigned?: number | null;
    items?: { concept: string; amount: number; fine: number }[];
};

export type ReceiptTone = 'wait' | 'good' | 'warn' | 'bad';

export function receiptStatus(r: MemberReceipt): { title: string; detail: string; tone: ReceiptTone } {
    switch (r.status) {
        case 'processing':
            return { title: 'Procesando', detail: 'Recibimos tu archivo. Espera el resultado antes de volver a enviarlo.', tone: 'wait' };
        case 'review':
            return {
                title: 'En revisión',
                detail: r.reason === 'unreadable'
                    ? 'La lectura automática no terminó. Consulta a la administración antes de reenviar.'
                    : 'La administración debe revisar la transferencia. Todavía no hay un pago confirmado.',
                tone: 'wait',
            };
        case 'applied':
            if (r.unassigned) return { title: 'Pendiente de asignación', detail: 'La administración debe revisar la parte sin asignar. No vuelvas a transferir ese importe.', tone: 'warn' };
            return r.personal === 0
                ? { title: 'Comprobante registrado', detail: 'No hay un abono a tus cargos en este grupo. Consulta a la administración.', tone: 'warn' }
                : { title: 'Pago registrado', detail: 'Revisa el saldo que queda en Por pagar.', tone: 'good' };
        case 'dismissed':
            if (r.reason === 'duplicate') return { title: 'Comprobante duplicado', detail: 'Este envío no generó otro abono. Revisa tus pagos anteriores.', tone: 'bad' };
            if (r.reason === 'replaced') return { title: 'Envío reemplazado', detail: 'Se registró otra copia del comprobante. Revisa tus pagos.', tone: 'bad' };
            if (r.reason === 'soma_screen') return { title: 'Imagen no válida', detail: 'La imagen parece una captura de SOMA. Envía el comprobante del banco.', tone: 'bad' };
            return { title: 'No se registró el pago', detail: 'Consulta el motivo con la administración antes de volver a enviar el archivo.', tone: 'bad' };
    }
}

/** Qué cambió entre dos lecturas: el aviso a mostrar y si hay que recargar los cargos. */
export function receiptChanges(before: MemberReceipt[], after: MemberReceipt[]) {
    const prior = new Map(before.map((r) => [r.id, r]));
    const changed = after.filter((r) => {
        const old = prior.get(r.id);
        return old && (old.status !== r.status || old.personal !== r.personal || old.unassigned !== r.unassigned || old.reason !== r.reason);
    });
    const applied = changed.find((r) => r.status === 'applied');
    return {
        notice: applied ?? changed[0],
        refresh: !!applied
            || changed.some((r) => prior.get(r.id)?.status === 'applied')
            || (before.length > 0 && after.some((r) => r.status === 'applied' && !prior.has(r.id))),
    };
}

/** Se vuelve a consultar solo mientras algún envío sigue en lectura automática. */
export function stillProcessing(history: MemberReceipt[]) {
    return history.some((r) => r.status === 'processing');
}

/** A qué cargos fue el pago (solo los propios), con el nombre y color del concepto. */
export function receiptItems(r: MemberReceipt) {
    return (r.items ?? []).map((item) => {
        const meta = CONCEPTS[conceptKeyForCharge(item.concept)] ?? CONCEPTS.fee;
        return { label: meta.label, color: meta.color, amount: Number(item.amount) || 0, fine: Number(item.fine) || 0 };
    });
}

const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp']);
/** El backend acepta JPG, PNG o WebP de hasta 5 MB. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

/**
 * `true` si el navegador debe volver a dibujar la imagen como JPG antes de enviarla:
 * formatos que el backend no acepta (HEIC del iPhone, GIF…) o archivos que pasan de
 * ~4,5 MB (una foto de cámara suele pasar de 5 MB).
 */
export function needsReencode(type: string, size: number) {
    return !ACCEPTED.has(type) || size > RECEIPT_MAX_BYTES * 0.9;
}

/** Lado mayor de la imagen al volver a codificarla: legible para el OCR y por debajo de 5 MB. */
export function fitWithin(width: number, height: number, max = 2400) {
    const scale = Math.min(1, max / Math.max(width, height, 1));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
