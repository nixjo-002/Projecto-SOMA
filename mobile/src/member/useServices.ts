import { writeText } from "../offline/files";
import { nextServiceCheck } from "./subscriptionSchedule";
import { currentRevision } from "../offline/freshness";
import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { api, type Session } from "../api";
import { isConnectionError, readCopy, saveCopy } from "../offline/store";
import { todayEcuador } from "./finance/input";
import { personalRequest } from "./personalRequest";
import { availableModules, type ServiceCatalog } from "./serviceNavigation";

export function useServices(session: Session | null, groups: number, managed: number) {
  const [ready, markReady] = useState(false);
  const [data, set] = useState<ServiceCatalog>();
  const [disconnected, disconnect] = useState(false);
  const [failed, fail] = useState(false);
  const [savedFinance, remember] = useState(false);
  const generation = useRef(0);
  const revision = useRef<number | null>(null);
  const reload = useCallback(async () => {
    if (!session) return;
    revision.current = currentRevision();
    const request = ++generation.current;
    const current = () => generation.current === request;
    const user = session.user.id;
    async function offlineFinance() {
      const permission = await readCopy<{ enabled: boolean; until: string | null }>(user, "finance-access");
      const month = await readCopy(user, personalRequest(todayEcuador().slice(0, 7)).key);
      if (current())
        remember(
          !!month &&
            (!permission ||
              (permission.data.enabled &&
                (!permission.data.until || permission.data.until > todayEcuador()))),
        );
    }
    try {
      if (session.offline) return await offlineFinance();
      const catalog = await api<ServiceCatalog>("renewals", session);
      if (!current()) return;
      set(catalog);
      const modules = availableModules(catalog, 0, 0, false, false);
      void writeText(user, "notice-shop", modules.negocio ? (catalog.shopId ?? null) : null).catch(() => {});
      void writeText(user, "notice-finance", modules.finanzas ? "on" : "off").catch(() => {});
      disconnect(false);
      fail(false);
      const plan = catalog.plans.find((p) => p.plan === "personal");
      void saveCopy(user, "finance-access", {
        enabled: modules.finanzas,
        until: plan?.accessUntil ?? plan?.ends ?? null,
      });
    } catch (error) {
      if (current() && isConnectionError(error)) await offlineFinance();
      if (current()) {
        disconnect(isConnectionError(error));
        fail(true);
      }
    } finally {
      if (current()) markReady(true);
    }
  }, [session]);
  const pending =
    !!data &&
    (data.plans.some((p) => p.pending || (p.autoRenew && p.days <= 0)) ||
      !!data.offers?.some((p) => p.pending));
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let live = true;
      function schedule() {
        if (timer) clearTimeout(timer);
        if (!live || AppState.currentState !== "active") return;
        timer = setTimeout(
          async () => {
            if (!live || AppState.currentState !== "active") return;
            await reload();
            schedule();
          },
          nextServiceCheck(Date.now(), pending && !session?.offline),
        );
      }
      schedule();
      const listener = AppState.addEventListener("change", schedule);
      return () => {
        live = false;
        listener.remove();
        if (timer) clearTimeout(timer);
      };
    }, [session, pending, reload]),
  );
  const refreshIfChanged = useCallback(() => {
    if (revision.current !== currentRevision()) void reload();
  }, [reload]);
  useFocusEffect(
    useCallback(() => {
      refreshIfChanged();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void reload();
      });
      return () => {
        revision.current = null;
        generation.current++;
        sub.remove();
      };
    }, [refreshIfChanged, reload]),
  );
  return {
    ready,
    data,
    failed,
    reload,
    refreshIfChanged,
    modules: availableModules(data, groups, managed, !!session?.offline || disconnected || (failed && !data), savedFinance),
  };
}
