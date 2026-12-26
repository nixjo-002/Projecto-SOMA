"use client";

import { useState } from "react";
import styles from "./store.module.css";

export default function TrackingLink({ path }: { path: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const [url, setUrl] = useState("");
  async function copy() {
    const href = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(href);
      setStatus("copied");
    } catch {
      setUrl(href);
      setStatus("manual");
    }
  }
  return (
    <div className={styles.privateLink}>
      <button type="button" onClick={copy}>
        Copiar enlace privado
      </button>
      <span role="status">{status === "copied" ? "Enlace copiado" : ""}</span>
      {status === "manual" && (
        <label>
          Selecciona y copia el enlace
          <input value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
    </div>
  );
}
