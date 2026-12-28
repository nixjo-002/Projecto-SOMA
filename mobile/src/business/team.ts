export const profiles = {
  seller: { title: "Vendedor", hint: "Consulta pedidos, clientes y entregas.", icon: "bag-handle-outline" },
  operator: {
    title: "Operador",
    hint: "Ve cantidades y horarios de preparación, sin datos del cliente.",
    icon: "time-outline",
  },
  manager: {
    title: "Administrador",
    hint: "Consulta las dos agendas. Solo el titular gestiona el equipo.",
    icon: "layers-outline",
  },
} as const;
export type StaffRole = keyof typeof profiles;
export type Staff = { userId: string; name: string; role: StaffRole | "owner"; revision: string };
export type Pending = { id: string; email: string; role: StaffRole; expires: string };
export type Workspace = { id: string; name: string; role: StaffRole; ownerName: string };
export type Invitation = Workspace & { expires: string };
export type Inbox = { workspaces: Workspace[]; invitations: Invitation[] };
export type AgendaView = "orders" | "production";
export type AgendaEntry = {
  quote: string;
  product: string;
  quantity: number;
  status: "confirmed" | "preparing" | "ready";
  delivery: string;
  starts?: string;
  finishes?: string;
  customer?: string;
};

export function views(role: StaffRole): AgendaView[] {
  return role === "manager" ? ["orders", "production"] : role === "operator" ? ["production"] : ["orders"];
}
export function teamDate(iso: string) {
  return new Date(iso).toLocaleString("es-EC", {
    timeZone: "America/Guayaquil",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
export function teamChange(person: Staff, action: StaffRole | "revoke") {
  if (person.role === "owner" || person.role === action) return null;
  return { userId: person.userId, revision: person.revision, action };
}
