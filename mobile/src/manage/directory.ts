import { match, type Profile } from "./roster";
export type Account = {
  id: string;
  name: string;
  active: boolean;
  verified: boolean;
  version: string;
  groups: string[];
  profile: Profile & { sexo?: "M" | "F" };
};
export type Petition = {
  id: string;
  userId: string;
  name: string;
  title: string;
  version: string;
  closure: boolean;
  before: string;
  after: string;
  note: string;
  blockers: string[];
};
export type Relation = { id: string; userA: string; userB: string; aRole: string; bRole: string };
export type Connections = {
  relationships: Relation[];
  kinds: { kind: string; label: string; a: string[]; b: string[] }[];
};
export function options(kinds: { a: string[]; b: string[] }[], role?: string) {
  return [
    ...new Set(
      kinds.flatMap((k) =>
        !role ? [...k.a, ...k.b] : [...(k.a.includes(role) ? k.b : []), ...(k.b.includes(role) ? k.a : [])],
      ),
    ),
  ];
}
export function filterAccounts(rows: Account[], query: string, tab: string) {
  return rows.filter(
    (u) =>
      (tab === "all" || (tab === "active" ? u.active : tab === "inactive" ? !u.active : !u.verified)) &&
      match([u.name, u.profile.telefono, u.profile.cedula, ...u.groups].join(" "), query),
  );
}
export const selection = (users: Account[]) => users.map(({ id, version }) => ({ id, version }));

export function accountLabel(user: Account) {
  return user.name + " · •••• " + user.profile.cedula.slice(-4);
}
