import { proxyToBackend } from '@/lib/backendFetch';

// Los comprobantes de un motivo del tablero (docs/tablero-de-comprobantes.md).
export async function GET(req: Request) {
    const params = new URL(req.url).searchParams;
    const code = params.get('code') || '';
    const weeks = params.get('weeks') || '12';
    return proxyToBackend(`/receipt-review/dashboard/cases?code=${encodeURIComponent(code)}&weeks=${encodeURIComponent(weeks)}`, { cache: 'no-store' });
}
