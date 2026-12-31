import { createContext } from "react";
import { api } from "../api";
import type { createTabReads } from "./tabReads";

export const TabReads = createContext<Pick<ReturnType<typeof createTabReads>, "read" | "take">>({
  read: api,
  take: () => undefined,
});
