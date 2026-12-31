import { notifyGroupDenial } from "./manage/groupAccess";
import { invalidateRecentReads } from "./offline/freshness";
export type Session = {
  token: string;
  role: "admin" | "user";
  sessionId: string;
  expiresAt: number;
  /** firstName = cómo saludarlo: su apodo si lo puso en el perfil (docs/perfil.md). */
  user: { id: string; name: string; firstName?: string; nickname?: string | null; avatar?: string | null };
  /** Entró sin internet (docs/app-sin-internet.md): no hay token y solo se ve lo guardado. */
  offline?: boolean;
  managedBusinessOwner?: string;
};
export type Group = {
  id: string;
  name: string;
  slug: string;
  cycleYear: number;
  memberCount: number;
  /** El socio administra este grupo (docs/admin-de-grupo.md). */
  canManage?: boolean;
  loansEnabled?: boolean;
};
export type Member = { id: string; name: string; status: string };
export type Charge = {
  id: string;
  type: string;
  period: string;
  due_date: string;
  paid_at?: string;
  amountNum: number;
  paidNum: number;
  pendingBase: number;
  fine: number;
  fine_amount?: number | string;
  totalPending: number;
  daysOverdue: number;
  liveStatus: string;
};
export type Installment = {
  period: string;
  label: string;
  totalAmt: number;
  totalPending: number;
  status: string;
  due_date: string;
};
export type Loan = {
  id: string;
  original: number;
  rate: number;
  term: number;
  status: string;
  capitalPaid: number;
  interestPaid: number;
  interestTotal: number;
  remaining: number;
  progress: number;
  installments: Installment[];
};
export type Summary = {
  group: Group;
  members?: Member[];
  member?: Member;
  asOf?: string;
  kpis?: {
    ahorroTotal: number;
    ahorroCuotas: number;
    ahorroAgasajo: number;
    deudaPendiente: number;
    deudaBase: number;
    deudaMulta: number;
    saldoPrestamo: number;
    enMora: number;
  };
  charges?: Charge[];
  loans?: Loan[];
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export const apiOrigin = process.env.EXPO_PUBLIC_API_URL || "https://bancasoma.online";
if (!apiOrigin.startsWith("https://") && !__DEV__)
  throw new Error("SOMA requires HTTPS");

export type ReadValidation<T> = {
  previous?: { tag: string; data: T };
  tag?: string;
  unchanged?: boolean;
};

export function changesData(path: string, body: unknown, method?: string) {
  if (!method && body === undefined) return false;
  if ((method ?? "POST") !== "POST") return true;
  // Solo operaciones de consulta conocidas. Una ruta nueva invalida por defecto.
  if (/^manage\/groups\/[^/]+\/(closing\/(annual|member)|settings\/read)$/.test(path)) return false;
  if (/^member\/requests\/[^/]+\/(preview|impact)$/.test(path)) return false;
  if (["business/supplier", "business/recipes/preview"].includes(path)) return false;
  if (body && typeof body === "object") {
    if (path === "business/preview" && !("uses" in body)) return false;
    if (path === "business/catalog-media" && "action" in body && body.action === "list") return false;
    if (path === "business/quotes" && "save" in body && body.save === false) return false;
  }
  return true;
}

export async function api<T>(
  path: string,
  session: Session | null,
  body?: unknown,
  method?: "POST" | "PUT" | "DELETE",
  validation?: ReadValidation<T>,
): Promise<T> {
  // Sin internet no se llama al servidor (no hay token): se usa la copia guardada.
  if (session?.offline) throw new ApiError("Estás sin internet: esto se puede hacer cuando vuelvas a tener conexión.", 0, "OFFLINE");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const check = !method && body === undefined ? validation : undefined;
    const target = session?.managedBusinessOwner && session.role === "admin" && /^business(?:\/|$)/.test(path)
      ? "manage/business/" + session.managedBusinessOwner + path.slice("business".length)
      : path;
    const response = await fetch(`${apiOrigin}/api/mobile/${target}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: {
        "Content-Type": "application/json",
        ...(check ? { "X-Soma-Revalidate": "1" } : {}),
        ...(check?.previous ? { "If-None-Match": check.previous.tag } : {}),
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (check && response.status === 304) {
      if (!check.previous || response.headers.get("etag") !== check.previous.tag) {
        throw new ApiError("No se pudo validar la copia. Actualiza nuevamente.", 502);
      }
      check.tag = check.previous.tag;
      check.unchanged = true;
      return check.previous.data;
    }
    if (check && response.ok) check.tag = response.headers.get("etag") ?? undefined;
    if (response.status === 403 && session) notifyGroupDenial(session, path);
    const data = await response.json().catch((error: unknown) => {
      if (response.ok) throw error;
      return {};
    });
    if (!response.ok) {
      const message = Array.isArray(data.message)
        ? data.message.join(" ")
        : data.message || data.error || "No se pudo completar la consulta.";
      throw new ApiError(message, response.status, data.code);
    }
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "No se pudo conectar con SOMA. Revisa tu conexión e intenta nuevamente.",
      0,
    );
  } finally {
    // Un conflicto o una respuesta perdida también obliga a consultar de nuevo antes de reutilizar saldos.
    if (changesData(path, body, method)) invalidateRecentReads();
    clearTimeout(timeout);
  }
}
