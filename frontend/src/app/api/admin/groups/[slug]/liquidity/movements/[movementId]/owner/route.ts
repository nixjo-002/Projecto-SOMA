import { proxyJsonToBackend } from '@/lib/backendFetch';

export async function POST(request: Request, context: { params: Promise<{ slug: string; movementId: string }> }) {
  const { slug, movementId } = await context.params;
  return proxyJsonToBackend(`/groups/${encodeURIComponent(slug)}/liquidity/movements/${encodeURIComponent(movementId)}/owner`, 'POST', await request.json());
}
