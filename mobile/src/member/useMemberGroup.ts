import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ApiError } from "../api";
import { loadWithCopy, peekCopy } from "../offline/store";
import { useSession } from "../sessionContext";
import { type MemberGroupView } from "./types";

// Los datos aparecen al instante con la última copia (en memoria o en el celular) y se refrescan
// por detrás (offline/store.ts) al entrar al grupo. Sin internet se queda la copia
// (docs/app-sin-internet.md) y `savedAt` dice de cuándo es.
type Loaded = { data: MemberGroupView; savedAt: number | null };

/** Ruta y nombre de la copia de un grupo: independientes de la tarjeta de Inicio. */
export const groupRequest = (slug: string) => ({ path: `member/groups/${encodeURIComponent(slug)}`, key: `group-${slug}` });

export function sessionEndMessage(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 401) return null;
  return error.code === "SESSION_REPLACED"
    ? "Se inició sesión en otro dispositivo. Vuelve a ingresar para continuar aquí."
    : "Tu sesión terminó. Vuelve a ingresar.";
}

// El grupo abierto lo fija app/socio/[slug]/_layout.tsx: dentro de las pestañas (js-tabs)
// useLocalSearchParams no trae el [slug] del padre.
export const MemberGroupSlug = createContext("");

export function useMemberGroup() {
  const slug = useContext(MemberGroupSlug);
  const { session, signOut } = useSession();
  const userId = session?.user.id;
  const fresh = useCallback(() => {
    const copy = peekCopy<MemberGroupView>(userId, groupRequest(slug).key);
    return copy ? { data: copy.data, savedAt: null } : null;
  }, [userId, slug]);
  const [loaded, setLoaded] = useState<Loaded | null>(fresh);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    const requests = generation;
    return () => {
      requests.current++;
    };
  }, [fresh]);
  const load = useCallback(
    async (manual = false) => {
      if (!session || !slug) return;
      const id = ++generation.current;
      const active = () => id === generation.current;
      setRefreshing(manual);
      try {
        const { path, key } = groupRequest(slug);
        const value = await loadWithCopy<MemberGroupView>(path, session, key, (copy) => {
          if (active()) setLoaded((current) => current ?? { data: copy.data, savedAt: null });
        }, !manual);
        if (active()) {
          setLoaded((current) =>
            current?.data === value.data && current.savedAt === value.savedAt ? current : value,
          );
          setError("");
        }
      } catch (err) {
        if (!active()) return;
        if (err instanceof ApiError && err.status === 403) setLoaded(null);
        const ended = sessionEndMessage(err);
        if (ended) void signOut(ended);
        else setError(err instanceof Error ? err.message : "No se pudo cargar tu información.");
      } finally {
        if (active()) setRefreshing(false);
      }
    },
    [session, slug, signOut],
  );
  // Cada vez que la pestaña vuelve a verse, datos frescos (los de la caché se ven mientras tanto).
  useFocusEffect(
    useCallback(() => {
      const copy = fresh();
      setLoaded((current) => (current?.data === copy?.data ? current : copy));
      void load();
    }, [load, fresh]),
  );
  return { data: loaded?.data ?? null, savedAt: loaded?.savedAt ?? null, error, refreshing, refresh: () => load(true) };
}
