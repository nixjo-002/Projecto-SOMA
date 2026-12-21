// «Por revisar» de la Caja (igual que la cola de la Caja nativa de la app,
// mobile/src/manage/PendingQueue.tsx): comprobantes de WhatsApp sin resolver, agrupados por
// socio, y solicitudes de préstamo pendientes. Solo arma las filas; cada una abre la pantalla
// que ya resuelve ese caso (panel de pago del socio o Préstamos → Solicitudes).

export type QueueReceipt = { userId: string; intakeId: string; parsedAmount: number | null };
export type QueueLoanRequest = { id: string; status: string; amount: number | string; term_months: number; created_at?: string };

export type QueueRow =
    | { kind: 'receipt'; key: string; memberId: string; name: string; known: boolean; count: number; amount: number | null; label: string }
    | { kind: 'loan'; key: string; requestId: string; name: string; amount: number; label: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildReviewQueue(
    receipts: QueueReceipt[],
    requests: QueueLoanRequest[],
    nameOf: (memberId: string) => string | null,
    requestName: (request: QueueLoanRequest) => string,
): QueueRow[] {
    const byMember = new Map<string, QueueReceipt[]>();
    for (const r of receipts) byMember.set(r.userId, [...(byMember.get(r.userId) ?? []), r]);
    const receiptRows: QueueRow[] = Array.from(byMember, ([memberId, items]) => {
        const name = nameOf(memberId);
        const single = items.length === 1 ? items[0].parsedAmount : null;
        return {
            kind: 'receipt' as const,
            key: `receipt:${memberId}`,
            memberId,
            name: name ?? 'Socio por verificar',
            known: name !== null,
            count: items.length,
            amount: single,
            label: plural(items.length, 'comprobante', 'comprobantes') + (items.length === 1 && single === null ? ' · monto por verificar' : ''),
        };
    });
    const loanRows: QueueRow[] = requests
        .filter((r) => r.status === 'pending')
        .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
        .map((r) => ({
            kind: 'loan' as const,
            key: `loan:${r.id}`,
            requestId: r.id,
            name: requestName(r),
            amount: Number(r.amount) || 0,
            label: `Préstamo · ${plural(Number(r.term_months) || 0, 'mes', 'meses')}`,
        }));
    return [...receiptRows, ...loanRows];
}
