import { createContext } from "react";
import { api, type Session } from "../api";
import type { createTabReads } from "./tabReads";

export const TabReads = createContext<Pick<ReturnType<typeof createTabReads>, "read" | "take" | "warm" | "onWarm" | "ready" | "peek" | "preview" | "query">>({
  read: api,
  query: <T,>(path: string, session: Session) => api<T>(path, session),
  warm: () => undefined,
  onWarm: () => () => {},
  ready: () => false,
  peek: () => undefined,
  preview: () => undefined,
  take: () => undefined,
});
