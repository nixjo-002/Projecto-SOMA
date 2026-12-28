import React, { createContext, useContext, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from "expo-network";
import { useSession } from "./sessionContext";

const MovementContext = createContext<((editing: boolean) => void) | null>(null);
const PauseContext = createContext(false);

export function useMovementDraft(editing: boolean) {
  const setEditing = useContext(MovementContext);
  useEffect(() => {
    if (!editing || !setEditing) return;
    setEditing(true);
    return () => setEditing(false);
  }, [editing, setEditing]);
}

export function useUpdatePaused() {
  return useContext(PauseContext);
}

export function UpdateAccess({ children }: { children: React.ReactNode }) {
  const { session, syncNow } = useSession();
  const [offline, setOffline] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    let revision = 0;
    function apply(state: NetworkState) {
      revision++;
      setOffline(state.isConnected === false || state.isInternetReachable === false);
    }
    function refresh() {
      const id = ++revision;
      void getNetworkStateAsync().then(state => {
        if (id === revision) apply(state);
      }).catch(() => { /* Keep the last network event. */ });
    }
    const network = addNetworkStateListener(apply);
    const foreground = AppState.addEventListener("change", status => {
      if (status === "active") refresh();
    });
    refresh();
    return () => { revision++; network.remove(); foreground.remove(); };
  }, []);
  const unavailable = Platform.OS === "android" && (offline || !!session?.offline);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    let live = true;
    async function recover() {
      if (unavailable || editing) return;
      if (session?.role === "user") await syncNow();
      if (live) setRecovering(false);
    }
    if (unavailable) {
      const timer = setTimeout(() => setRecovering(true), 0);
      return () => clearTimeout(timer);
    }
    if (recovering) void recover();
    return () => { live = false; };
  }, [unavailable, recovering, editing, session, syncNow]);
  const paused = unavailable || recovering || (Platform.OS === "android" && editing);
  return <MovementContext.Provider value={setEditing}>
    <PauseContext.Provider value={paused}>{children}</PauseContext.Provider>
  </MovementContext.Provider>;
}
