import { describe, expect, it } from "vitest";
import { teamChange, views, teamDate, type Staff } from "./team";

describe("Mi equipo", () => {
  it("abre únicamente las agendas del perfil", () => {
    expect(views("operator")).toEqual(["production"]);
    expect(views("seller")).toEqual(["orders"]);
    expect(views("manager")).toEqual(["orders", "production"]);
  });
  it("protege al titular y usa la revisión que se mostró antes de confirmar", () => {
    const member: Staff = { userId: "persona", name: "Paz - Ana", revision: "actual", role: "seller" };
    expect(teamChange(member, "seller")).toBeNull();
    expect(teamChange({ ...member, role: "owner" }, "revoke")).toBeNull();
    expect(teamChange(member, "operator")).toEqual({ userId: "persona", revision: "actual", action: "operator" });
    expect(teamChange(member, "revoke")).toEqual({ userId: "persona", revision: "actual", action: "revoke" });
  });
  it("muestra entregas en hora de Ecuador continental incluso si cambia el día", () => {
    expect(teamDate("2026-12-28T03:30:00Z")).toMatch(/27.*22:30/);
  });
});
