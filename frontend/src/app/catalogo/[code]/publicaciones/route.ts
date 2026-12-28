import { publicShop } from "../publicShop";
import { posts, postPath } from "./posts";

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const data = await publicShop((await params).code);
  const headers = { "Cache-Control": "private, no-store" };
  if (!data) return new Response(null, { status: 404, headers });
  const { shop } = data;
  return Response.json(
    {
      version: shop.version,
      posts: posts(shop).map(({ key, kind, title, lead, detail, anchor, photo }) => ({
        key,
        pictured: !!photo,
        kind,
        title,
        lead,
        detail,
        path: postPath({ key, anchor }),
      })),
    },
    { headers },
  );
}
