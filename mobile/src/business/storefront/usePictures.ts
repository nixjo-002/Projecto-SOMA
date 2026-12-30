import { requireOptionalNativeModule } from "expo-modules-core";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import type { PreviewProps } from "../CatalogPreview";
import { coverScore } from "./coverScore";
import { logoPalette } from "./logoPalette";
import { rgba, type Shop } from "./design";
const photo = requireOptionalNativeModule<{
  sample: (uri: string, side: number) => Promise<{ pixels: number[]; aspect: number }>;
}>("SomaPhoto");
export function usePictures(input: PreviewProps, shop: Shop) {
  const { logo, session, live, images, onPalette, onScore } = input;
  const [photos, show] = useState<Record<string, string>>({});
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const cache = useRef(new Map<string, string>());
  const scores = useRef(new Map<string, string>());
  const callbacks = useRef({ onPalette, onScore });
  useEffect(() => {
    callbacks.current = { onPalette, onScore };
  }, [onPalette, onScore]);
  const wantsLogo = !!onPalette;
  useEffect(() => {
    if (!logo || !wantsLogo || !photo) return;
    let active = true;
    photo
      .sample(logo, 48)
      .then(({ pixels }) => {
        if (!active) return;
        const { colors, background } = logoPalette(rgba(pixels));
        callbacks.current.onPalette?.({ colors, background: background === "dark" ? "dark" : "light" });
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [logo, wantsLogo, attempt]);
  const ids = JSON.stringify(shop.items.filter((p) => p.pictured).map((p) => [p.id, p.image]));
  const analyze = !!onScore;
  useEffect(() => {
    let active = true;
    async function load() {
      for (const [id, image] of JSON.parse(ids) as [string, string | null][]) {
        if (!active) return;
        const key = image || id;
        try {
          let uri = image ? images[image] && "data:image/webp;base64," + images[image] : cache.current.get(id);
          if (!image && !uri) {
            const r = await api<{ photo: string }>(
              "business/products/" + id + (live ? "/thumbnail" : "/photo"),
              session,
            );
            if (!active) return;
            uri = "data:image/jpeg;base64," + r.photo;
            cache.current.set(id, uri);
            show((old) => ({ ...old, [id]: uri! }));
          }
          if (!uri) throw Error("missing");
          if (analyze && photo && scores.current.get(key) !== uri) {
            const result = await photo.sample(uri, 64);
            if (!active) return;
            scores.current.set(key, uri);
            callbacks.current.onScore?.(key, coverScore(rgba(result.pixels), 64, result.aspect));
          }
        } catch {
          if (!active) return;
          fail(true);
          if (analyze) callbacks.current.onScore?.(key, 0);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [session, images, ids, live, analyze, attempt]);
  return {
    error,
    reload: () => {
      fail(false);
      retry((v) => v + 1);
    },
    uri: (id?: string) => (id ? (images[id] ? "data:image/webp;base64," + images[id] : photos[id]) : undefined),
  };
}
