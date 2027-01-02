import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";

export function productionFirebase(env = process.env) {
  const file = env.SOMA_GOOGLE_SERVICES ?? join(homedir(), ".config/soma/firebase-prod/google-services.json");
  if (!isAbsolute(file)) throw Error("SOMA_GOOGLE_SERVICES debe ser una ruta absoluta.");
  let config;
  try {
    config = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw Error("Falta el cliente Firebase de producción o es ilegible. Revisa SOMA_GOOGLE_SERVICES.");
  }
  const client = config?.client?.find(c => c.client_info?.android_client_info?.package_name === "site.bancasoma.app");
  const appId = client?.client_info?.mobilesdk_app_id;
  const sender = config?.project_info?.project_number;
  if (!sender || !config.project_info.project_id || !appId?.startsWith(`1:${sender}:android:`) ||
      !client.api_key?.some(key => key.current_key) || config.private_key) {
    throw Error("Se requiere el cliente Android de Firebase para site.bancasoma.app.");
  }
  env.SOMA_GOOGLE_SERVICES = file;
  return { appId, sender };
}

export function verifyFirebase(file, { appId, sender }) {
  const bundle = file.endsWith(".aab");
  const extract = entry => execFileSync("unzip", ["-p", file, entry], { maxBuffer: 32 * 1024 * 1024 });
  const config = JSON.parse(extract(bundle ? "base/assets/app.config" : "assets/app.config"));
  if (config.extra?.groupPush !== true || config.android?.package !== "site.bancasoma.app") {
    throw Error("El paquete no habilita las notificaciones push de producción.");
  }
  const resources = extract(bundle ? "base/resources.pb" : "resources.arsc");
  for (const value of ["google_app_id", "gcm_defaultSenderId", appId, sender]) {
    if (!resources.includes(value) && !resources.includes(Buffer.from(value, "utf16le"))) {
      throw Error("Los recursos Firebase del paquete no coinciden con el cliente de producción.");
    }
  }
  console.log("Firebase de producción verificado en el paquete Android.");
}
