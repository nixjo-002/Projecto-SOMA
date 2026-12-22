import { proxyToBackend } from '@/lib/backendFetch';

// Tablero de comprobantes (docs/tablero-de-comprobantes.md).
export async function GET(req: Request) {
    const weeks = new URL(req.url).searchParams.get('weeks') || '12';
    return proxyToBackend(`/receipt-review/dashboard?weeks=${encodeURIComponent(weeks)}`, { cache: 'no-store' });
}
