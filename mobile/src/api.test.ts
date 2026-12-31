import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, type Session } from "./api";
const session: Session = {
  token: "native-token",
  role: "user",
  sessionId: "sid",
  expiresAt: Date.now() + 60000,
  user: { id: "member", name: "Vera - Ana" },
};
afterEach(() => vi.unstubAllGlobals());
describe("native API client", () => {
  it("sends the secure session token and never puts it in a URL", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetch);
    expect(await api("groups", session)).toEqual([]);
    expect(fetch.mock.calls[0][0]).toBe(
      "https://bancasoma.online/api/mobile/groups",
    );
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer native-token",
    );
  });
  it("preserves single-session replacement codes", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { message: "Replaced", code: "SESSION_REPLACED" },
            { status: 401 },
          ),
        ),
    );
    await expect(api("auth/session", session)).rejects.toMatchObject({
      status: 401,
      code: "SESSION_REPLACED",
    });
  });
  it("distinguishes connectivity problems from invalid credentials", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    await expect(api("groups", session)).rejects.toMatchObject({ status: 0 });
  });
  it("does not silently convert service failures to empty financial records", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ message: "Unavailable" }, { status: 503 }),
        ),
    );
    await expect(api("groups/group", session)).rejects.toBeInstanceOf(ApiError);
  });
  it("submits credentials only in the login body", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(session));
    vi.stubGlobal("fetch", fetch);
    await api("auth/login", null, { identifier: "123", password: "password" });
    expect(fetch.mock.calls[0][1].method).toBe("POST");
    expect(fetch.mock.calls[0][1].headers).not.toHaveProperty("Authorization");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      identifier: "123",
      password: "password",
    });
  });
});

it("gestiona el negocio elegido con la sesión administrativa sin redirigir otras consultas", async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({}));
  vi.stubGlobal("fetch", fetch);
  const admin = { ...session, role: "admin" as const, managedBusinessOwner: "owner" };
  await api("business", admin);
  await api("business/catalog", admin, { title: "Tienda" });
  await api("manage/personal", admin);
  await api("business", { ...session, managedBusinessOwner: "other" });
  expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    "/api/mobile/manage/business/owner",
    "/api/mobile/manage/business/owner/catalog",
    "/api/mobile/manage/personal",
    "/api/mobile/business",
  ]);
  expect(fetch.mock.calls[1][1].headers.Authorization).toBe("Bearer native-token");
});

it("keeps recent reads for closing previews and invalidates them on a confirmed change", async () => {
  const { currentRevision } = await import("./offline/freshness");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
  const start = currentRevision();
  const path = "manage/groups/sol/closing/";
  await api(path + "annual", session, { day: "2026-12-31" });
  await api(path + "member", session, { id: "m" });
  expect(currentRevision()).toBe(start);
  await api(path + "confirm", session, { version: "v1" });
  expect(currentRevision()).toBe(start + 1);
  await api(path + "annual", session, {}, "PUT");
  expect(currentRevision()).toBe(start + 2);
});

describe("navigation after read-only POST operations", () => {
  it.each([
    ["manage/groups/sol/settings/read", { key: "capital" }],
    ["member/requests/g/preview", { amount: 200 }],
    ["member/requests/g/impact", { amount: 200 }],
    ["business/supplier", { offer: "har" }],
    ["business/preview", { quote: "q" }],
    ["business/recipes/preview", {}],
    ["business/catalog-media", { action: "list" }],
    ["business/quotes", { save: false }],
  ] as const)("preserves the previous visit for %s", async (path, body) => {
    const { createVisitCache } = await import("./offline/visitCache");
    const cache = createVisitCache();
    await cache.read("groups", session, true, async () => ["sol"]);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
    await api(path, session, body);
    expect(cache.peek("groups", session)).toEqual(["sol"]);
  });

  it.each([
    ["business/catalog-media", { action: "delete" }],
    ["business/sale-preview", { cart: "c" }],
    ["business/preview", { quote: "q", uses: [] }],
    ["business/catalog-media", { action: "favorite" }],
    ["business/quotes", { save: true }],
    ["business/quotes", {}],
    ["member/requests/g", { amount: 200 }],
    ["manage/groups/sol/settings/save", {}],
    ["business/recipes", {}],
  ] as const)("invalidates on an uncertain write to %s", async (path, body) => {
    const { currentRevision } = await import("./offline/freshness");
    const revision = currentRevision();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 409 })));
    await expect(api(path, session, body)).rejects.toMatchObject({ status: 409 });
    expect(currentRevision()).toBe(revision + 1);
  });
});
