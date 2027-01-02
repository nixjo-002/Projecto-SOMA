import { afterAll, afterEach, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { productionFirebase, verifyFirebase } from "./firebase-release.mjs";

const directory = mkdtempSync(join(tmpdir(), "soma-firebase-test-"));
const file = join(directory, "google-services.json");
const env = { SOMA_GOOGLE_SERVICES: file };
afterAll(() => rmSync(directory, { recursive: true }));
afterEach(() => rmSync(file, { force: true }));

function fixture(name, id = "1:123:android:abc") {
  writeFileSync(file, JSON.stringify({
    project_info: { project_number: "123", project_id: "test" },
    client: [{
      client_info: { android_client_info: { package_name: name }, mobilesdk_app_id: id },
      api_key: [{ current_key: "dummy" }],
    }],
  }));
}

it("acepta el cliente Android de SOMA", () => {
  fixture("site.bancasoma.app");
  expect(productionFirebase(env)).toEqual({ appId: "1:123:android:abc", sender: "123" });
});

it("bloquea un cliente local o de otro remitente", () => {
  fixture("site.bancasoma.app.local");
  expect(() => productionFirebase(env)).toThrow();
  fixture("site.bancasoma.app", "1:456:android:abc");
  expect(() => productionFirebase(env)).toThrow();
});

it("no acepta una ruta ausente ni credenciales del servidor", () => {
  expect(() => productionFirebase(env)).toThrow();
  writeFileSync(file, JSON.stringify({ type: "service_account", private_key: "dummy" }));
  expect(() => productionFirebase(env)).toThrow();
});

it.each(["apk", "aab"])("verifica tanto la bandera push como los recursos en el %s terminado", extension => {
  const root = extension === "aab" ? "base/" : "";
  const path = join(directory, "release." + extension);
  const config = root + "assets/app.config";
  const resources = root ? "base/resources.pb" : "resources.arsc";
  const firebase = { sender: "123", appId: "1:123:android:abc" };
  mkdirSync(join(directory, root, "assets"), { recursive: true });
  function pack(groupPush, appId) {
    writeFileSync(join(directory, config), JSON.stringify({
      android: { package: "site.bancasoma.app" }, extra: { groupPush },
    }));
    writeFileSync(join(directory, resources), "google_app_id gcm_defaultSenderId " + appId);
    execFileSync("zip", ["-q", path, config, resources], { cwd: directory });
  }
  pack(false, firebase.appId);
  expect(() => verifyFirebase(path, firebase)).toThrow(/push/);
  pack(true, "1:123:android:other");
  expect(() => verifyFirebase(path, firebase)).toThrow(/recursos/);
  pack(true, firebase.appId);
  expect(() => verifyFirebase(path, firebase)).not.toThrow();
});
