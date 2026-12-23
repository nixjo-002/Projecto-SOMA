import { amountConfirmedByOcr } from './ocr.service';
import { parseReceiptText } from './receipt-parser';

// La vista previa y el registro bajo bloqueo deben interpretar la misma lectura.
// Si los importes discrepan, solo el administrador puede decidir cuánto aplicar.
export function reviewedReceipt(text: string | null, second: unknown) {
    const parsed = parseReceiptText(text || '');
    const amountReadings = parsed.amount !== undefined && typeof second === 'number'
        && !amountConfirmedByOcr(parsed.amount, second)
        ? [parsed.amount, second] : undefined;
    if (amountReadings) parsed.amount = undefined;
    return { parsed, amountReadings };
}
