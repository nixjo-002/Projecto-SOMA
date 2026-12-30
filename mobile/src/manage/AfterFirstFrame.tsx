import { startTransition, useEffect, useState, type ReactNode } from "react";

// Las secciones inferiores se agregan al final, sin mover el contenido visible.
export function AfterFirstFrame({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => startTransition(() => setReady(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  return ready ? children : null;
}
