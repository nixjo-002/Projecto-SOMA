// Copia de mobile/src/business/catalogPosts.ts (Mi negocio de la app): la web dibuja lo mismo con la misma lógica.
// Si la app cambia este archivo, se copia otra vez (solo cambian las importaciones).
export type Publication = {
  key: string;
  pictured?: boolean;
  kind: "product" | "offer" | "news";
  title: string;
  lead: string;
  detail: string;
  path: string;
};
export async function loadPosts(link: string, version: number, signal?: AbortSignal): Promise<Publication[]> {
  const response = await fetch(link + "/publicaciones", {
    signal,
    credentials: "omit",
    headers: { "Cache-Control": "no-cache" },
  });
  if (!response.ok) throw Error("Catálogo no disponible");
  const data = await response.json();
  if (data.version !== version || !Array.isArray(data.posts)) throw Error("Actualiza el catálogo");
  return data.posts;
}
export function matchesPost(old: Publication, posts: Publication[]) {
  return posts.some(
    (p) =>
      p.key === old.key &&
      p.pictured === old.pictured &&
      p.kind === old.kind &&
      p.title === old.title &&
      p.lead === old.lead &&
      p.detail === old.detail &&
      p.path === old.path,
  );
}

export function publicationPath(path: string, template: string) {
  if (template === "general") return path;
  const [query, anchor] = path.split("#");
  return query + "&template=" + encodeURIComponent(template) + (anchor ? "#" + anchor : "");
}
