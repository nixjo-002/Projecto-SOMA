import { productionFirebase, verifyFirebase } from "./firebase-release.mjs";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const json = file => JSON.parse(readFileSync(file, "utf8"));
const config = json(join(root, "app.json")).expo;
const env = process.env;
if (env.SOMA_VARIANT || env.EXPO_PUBLIC_API_URL) throw Error("Play requiere la configuración de producción.");
for (const key of ["ANDROID_HOME", "JAVA_HOME", "SOMA_ANDROID_KEYSTORE", "SOMA_ANDROID_STORE_PASSWORD",
  "SOMA_ANDROID_KEY_PASSWORD", "SOMA_ANDROID_KEY_ALIAS", "BUNDLETOOL_JAR"]) {
  if (!env[key]) throw Error("Falta " + key);
}
const firebase = productionFirebase(env);
const work = mkdtempSync(join(tmpdir(), "soma-play-"));
// Solo Gradle necesita las credenciales de firma. No exponerlas a scripts de npm.
const unsigned = Object.fromEntries(Object.entries(env).filter(([key]) =>
  !key.startsWith("SOMA_ANDROID_") || key === "SOMA_ANDROID_KEYSTORE"));
const run = (command, args, cwd = work, capture = false) => {
  const result = spawnSync(command, args, {
    cwd, encoding: "utf8", stdio: capture ? "pipe" : "inherit",
    env: { ...(command === "./gradlew" ? env : unsigned), CI: "1", PATH: join(env.JAVA_HOME, "bin") + ":" + env.PATH },
  });
  if (result.status !== 0) throw Error(command + " falló " + (result.stderr || result.error || ""));
  return result.stdout;
};
const copy = (from, to = from) => cpSync(join(root, from), join(work, to), { recursive: true });
try {
  // Lista explícita para excluir el instalador y las carpetas nativas de builds anteriores.
  for (const item of ["index.js", "metro.config.js", "app.json", "app.config.ts", "package.json", "package-lock.json", "tsconfig.json",
    "assets", "plugins", "src", "play"]) copy(item);
  // El paquete de Play admite rotación y ventanas de tamaño variable.
  writeFileSync(join(work, "app.json"), JSON.stringify({
    expo: { ...config, orientation: "default" },
  }));
  writeFileSync(join(work, "src/member/Renewals.tsx"), 'export { Renewals } from "../../play/Services";\n');
  for (const file of ["package.json", "expo-module.config.json", "android/build.gradle", "android/src/main"]) {
    copy("modules/soma-photo/" + file);
  }
  const moduleDir = "modules/soma-updater";
  const kotlin = moduleDir + "/android/src/main/java/site/bancasoma/updater/";
  for (const file of ["ReceiptFileModule.kt", "SomaRemindersModule.kt", "SomaFeedbackModule.kt", "SomaGreetingView.kt"]) copy(kotlin + file);
  for (const dir of ["drawable", "drawable-nodpi", "values", "raw"]) copy(moduleDir + "/android/src/main/res/" + dir);
  for (const file of ["package.json", "android/build.gradle"]) copy(moduleDir + "/" + file);
  copy("play/AndroidManifest.xml", moduleDir + "/android/src/main/AndroidManifest.xml");
  copy("play/PlayVersionModule.kt", kotlin + "PlayVersionModule.kt");
  const gradle = join(work, moduleDir, "android/build.gradle");
  writeFileSync(gradle, readFileSync(gradle, "utf8") + "\ndependencies { implementation 'com.google.android.play:app-update:2.1.0' }\n");
  const registry = moduleDir + "/expo-module.config.json";
  const modules = json(join(root, registry));
  modules.android.modules = modules.android.modules.filter(name => !name.endsWith(".SomaUpdaterModule"));
  modules.android.modules.push("site.bancasoma.updater.PlayVersionModule");
  writeFileSync(join(work, registry), JSON.stringify(modules));
  writeFileSync(join(work, "src/components/UpdateProvider.tsx"), 'export { UpdateProvider, useUpdates } from "../../play/UpdateProvider";\n');
  for (const file of ["updates.ts", "updates.test.ts", "updateDownload.ts", "updateDownload.native.ts", "updateDownload.test.ts"]) {
    rmSync(join(work, "src", file));
  }
  run("npm", ["ci", "--include=dev", "--prefer-offline", "--no-audit", "--no-fund"]);
  // Las pruebas cruzadas con la web corren en el monorepo. Esta copia aislada
  // solo contiene la aplicación y sus módulos nativos para Play.
  const tsconfig = join(work, "tsconfig.json");
  writeFileSync(tsconfig, JSON.stringify({ ...json(tsconfig), exclude: ["node_modules", "**/*.test.ts", "**/*.test.tsx"] }));
  run("npm", ["run", "typecheck"]);
  run("npx", ["expo", "prebuild", "--platform", "android", "--no-install"]);
  const appGradle = join(work, "android/app/build.gradle");
  const template = readFileSync(appGradle, "utf8");
  const optimized = template.replace("proguard-android.txt", "proguard-android-optimize.txt");
  if (!optimized.includes("proguard-android-optimize.txt")) throw Error("Revisar plantilla de optimización");
  writeFileSync(appGradle, optimized);
  run("./gradlew", [":app:bundleRelease", "--no-daemon", "--max-workers=2",
    "-Pandroid.enableMinifyInReleaseBuilds=true",
    "-Pandroid.enableShrinkResourcesInReleaseBuilds=true",
    "-Dorg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m",
    "-Pandroid.builder.sdkDownload=false"], join(work, "android"));
  const bundle = join(work, "android/app/build/outputs/bundle/release/app-release.aab");
  verifyFirebase(bundle, firebase);
  const tool = ["-jar", env.BUNDLETOOL_JAR];
  run("java", [...tool, "validate", "--bundle=" + bundle]);
  const manifest = run("java", [...tool, "dump", "manifest", "--bundle=" + bundle], work, true);
  for (const value of [config.android.package, "ReminderReceiver", "expo.modules.notifications.default_notification_icon", 'android:versionCode="' + config.android.versionCode + '"']) {
    if (!manifest.includes(value)) throw Error("Falta " + value);
  }
  if (/REQUEST_INSTALL_PACKAGES|soma_update_paths|\.soma\.updater|debuggable="true"/.test(manifest)) throw Error("Manifiesto no apto para Play");
  if (/android:resizeableActivity="false"|android:screenOrientation="(?:portrait|landscape|sensorPortrait|sensorLandscape|reversePortrait|reverseLandscape)"/.test(manifest)) {
    throw Error("El manifiesto restringe las pantallas grandes");
  }
  const mapping = join(work, "android/app/build/outputs/mapping/release/mapping.txt");
  const mapped = readFileSync(mapping, "utf8");
  if (!/^\S+ -> [a-zA-Z]{1,3}\.[a-zA-Z]{1,3}:$/m.test(mapped)) throw Error("Falta la ofuscación de R8");
  const signed = run("jarsigner", ["-J-Duser.language=en", "-verify", bundle], work, true);
  if (!signed.includes("jar verified.") || signed.includes("unsigned entries")) throw Error("Firma inválida");
  const cert = run("keytool", ["-J-Duser.language=en", "-printcert", "-jarfile", bundle], work, true);
  const fingerprint = "6bfc639fed647242fb9f0098819dd16e3c3a390832d96cdc8e5df8664394acb4";
  if (!cert.toLowerCase().replaceAll(":", "").includes(fingerprint)) throw Error("Certificado de firma inesperado");
  const js = spawnSync("unzip", ["-p", bundle, "base/assets/index.android.bundle"], { maxBuffer: 32 * 1024 * 1024 });
  if (js.status !== 0 || !js.stdout.includes("play.google.com/store/apps/details") ||
    js.stdout.includes("/api/mobile-release") || js.stdout.includes("SomaUpdater") || js.stdout.includes("Tienda de servicios")) {
    throw Error("El paquete JavaScript no corresponde a Play");
  }
  const output = join(root, "release/play");
  mkdirSync(output, { recursive: true });
  cpSync(bundle, join(output, "SOMA-" + config.version + "-" + config.android.versionCode + ".aab"));
  cpSync(mapping, join(output, "mapping-" + config.android.versionCode + ".txt"));
  writeFileSync(join(output, "AndroidManifest.xml"), manifest);
  console.log("Bundle verificado en", output);
} finally {
  rmSync(work, { recursive: true, force: true });
}
