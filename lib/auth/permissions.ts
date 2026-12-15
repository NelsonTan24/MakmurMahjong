export type RoleType = "OWNER" | "MANAGER" | "CASHIER" | "GAME_MASTER";

export type Permission =
  | "dashboard:read"
  | "table:status"
  | "table:manage"
  | "reservation:read"
  | "reservation:write"
  | "reservation:cancel"
  | "transaction:read"
  | "transaction:pay"
  | "transaction:discount"
  | "transaction:void"
  | "cashbook:read"
  | "cashbook:write"
  | "customer:read"
  | "customer:write"
  | "user:manage";

const ROLE_PERMISSIONS: Record<RoleType, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>([
    "dashboard:read",
    "table:status",
    "table:manage",
    "reservation:read",
    "reservation:write",
    "reservation:cancel",
    "transaction:read",
    "transaction:pay",
    "transaction:discount",
    "transaction:void",
    "cashbook:read",
    "cashbook:write",
    "customer:read",
    "customer:write",
    "user:manage",
  ]),
  MANAGER: new Set<Permission>([
    "dashboard:read",
    "table:status",
    "reservation:read",
    "reservation:write",
    "reservation:cancel",
    "transaction:read",
    "transaction:pay",
    "transaction:discount",
    "transaction:void",
    "customer:read",
    "customer:write",
  ]),
  CASHIER: new Set<Permission>([
    "dashboard:read",
    "table:status",
    "reservation:read",
    "reservation:write",
    "reservation:cancel",
    "transaction:read",
    "transaction:pay",
    "customer:read",
    "customer:write",
  ]),
  GAME_MASTER: new Set<Permission>([
    "dashboard:read",
    "table:status",
  ]),
};

export function can(role: RoleType | string | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  const set = ROLE_PERMISSIONS[role as RoleType];
  if (!set) return false;
  return set.has(permission);
}

export function getDefaultRoute(): string {
  return "/dashboard";
}

export function getRoleLabel(role: RoleType | string): string {
  switch (role) {
    case "OWNER":
      return "Pemilik";
    case "MANAGER":
      return "Manajer";
    case "CASHIER":
      return "Kasir";
    case "GAME_MASTER":
      return "Game Master";
    default:
      return role;
  }
}

export function getInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "MM";
  if (words.length === 1) return (words[0] ?? "MM").slice(0, 2).toUpperCase();
  const first = words[0]?.[0] ?? "";
  const second = words[1]?.[0] ?? "";
  return `${first}${second}`.toUpperCase();
}
