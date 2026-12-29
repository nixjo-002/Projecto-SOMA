import { proxyToBackend } from '@/lib/backendFetch';

export async function GET(_: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  return proxyToBackend(`/groups/${encodeURIComponent(slug)}/liquidity/owners`, { cache: 'no-store' });
}
