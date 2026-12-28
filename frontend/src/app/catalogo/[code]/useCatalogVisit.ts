import { useEffect, useRef } from "react";

export function useCatalogVisit(code: string, version: number, preview: boolean) {
  const current = useRef<{ visit: string; add: (product: string) => void } | null>(null);
  useEffect(() => {
    if (preview || !code || !globalThis.crypto?.randomUUID) return;
    const visit = crypto.randomUUID();
    const seen = new Set<string>(),
      added = new Set<string>();
    let timer: number | undefined;
    let dirty = true;
    function send() {
      window.clearTimeout(timer);
      if (!dirty) return;
      dirty = false;
      void fetch("/api/catalogo/" + code + "/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({ version, visit, seen: [...seen], added: [...added] }),
      }).catch(() => {
        dirty = true;
      });
    }
    function mark(product: string, cart = false) {
      if (!product || (cart ? added : seen).has(product)) return;
      seen.add(product);
      if (cart) added.add(product);
      dirty = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(send, 400);
    }
    current.current = { visit, add: (id) => mark(id, true) };
    timer = window.setTimeout(send, 500);
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              for (const e of entries)
                if (e.isIntersecting && e.intersectionRatio >= 0.3)
                  mark((e.target as HTMLElement).dataset.product ?? "");
            },
            { threshold: 0.3 },
          )
        : null;
    const root = document.querySelector("[data-catalog-items]");
    const watch = () => {
      observer?.disconnect();
      root?.querySelectorAll("[data-product]").forEach((el) => observer?.observe(el));
    };
    watch();
    const changes = new MutationObserver(watch);
    if (root) changes.observe(root, { childList: true });
    window.addEventListener("pagehide", send);
    return () => {
      current.current = null;
      changes.disconnect();
      observer?.disconnect();
      window.removeEventListener("pagehide", send);
      window.clearTimeout(timer);
      if (seen.size) send();
    };
  }, [code, version, preview]);
  return current;
}
