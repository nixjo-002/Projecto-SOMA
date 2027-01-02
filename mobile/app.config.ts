import type { ConfigContext, ExpoConfig } from "expo/config";

// app.json es la configuración de verdad. Con SOMA_VARIANT=local (copia local, docs/copia-local.md)
// la app se instala aparte como «SOMA local» (otro paquete), así convive en el emulador con la
// versión que habla con producción sin reemplazarla ni borrar sus cuentas vinculadas.
export default ({ config }: ConfigContext): ExpoConfig => {
  const local = process.env.SOMA_VARIANT === "local";
  const file = local ? process.env.SOMA_LOCAL_GOOGLE_SERVICES : process.env.SOMA_GOOGLE_SERVICES;
  if (process.env.EAS_BUILD_PROFILE === "production" && (local || !file))
    throw Error("El perfil de producción necesita SOMA_GOOGLE_SERVICES y la variante de producción.");
  if (file)
    config = {
      ...config,
      android: { ...config.android, googleServicesFile: file },
      // A local Firebase client can receive console tests before a sender is configured.
      extra: { ...config.extra, groupPush: !local || process.env.SOMA_LOCAL_GROUP_PUSH === "1" },
    };
  if (!local) return config as ExpoConfig;
  return {
    ...config,
    name: "SOMA local",
    // Su propio esquema de enlaces: con «soma» Android preguntaba con cuál de las dos abrir.
    scheme: "soma-local",
    ios: { ...config.ios, bundleIdentifier: "site.bancasoma.app.local" },
    android: { ...config.android, package: "site.bancasoma.app.local" },
  } as ExpoConfig;
};
