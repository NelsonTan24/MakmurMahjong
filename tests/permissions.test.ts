import { describe, expect, it } from "vitest";
import { can, getDefaultRoute } from "@/lib/auth/permissions";

describe("RBAC Permission Matrix", () => {
  it("grants OWNER full operational access including Buku Kas and Users", () => {
    expect(can("OWNER", "cashbook:read")).toBe(true);
    expect(can("OWNER", "cashbook:write")).toBe(true);
    expect(can("OWNER", "user:manage")).toBe(true);
    expect(can("OWNER", "reservation:cancel")).toBe(true);
    expect(can("OWNER", "transaction:void")).toBe(true);
  });

  it("allows CASHIER to cancel reservations while restricting Buku Kas, Users, and Void/Discount", () => {
    expect(can("CASHIER", "dashboard:read")).toBe(true);
    expect(can("CASHIER", "reservation:write")).toBe(true);
    expect(can("CASHIER", "reservation:cancel")).toBe(true);
    expect(can("CASHIER", "transaction:pay")).toBe(true);
    expect(can("CASHIER", "customer:write")).toBe(true);

    expect(can("CASHIER", "cashbook:read")).toBe(false);
    expect(can("CASHIER", "user:manage")).toBe(false);
    expect(can("CASHIER", "transaction:discount")).toBe(false);
    expect(can("CASHIER", "transaction:void")).toBe(false);
  });

  it("restricts GAME_MASTER to floor table visibility and maintenance toggle only", () => {
    expect(can("GAME_MASTER", "dashboard:read")).toBe(true);
    expect(can("GAME_MASTER", "table:status")).toBe(true);
    expect(can("GAME_MASTER", "reservation:cancel")).toBe(false);
    expect(can("GAME_MASTER", "transaction:read")).toBe(false);
    expect(can("GAME_MASTER", "cashbook:read")).toBe(false);
    expect(can("GAME_MASTER", "reservation:write")).toBe(false);
  });

  it("allows MANAGER discount and void without user/cashbook access", () => {
    expect(can("MANAGER", "reservation:cancel")).toBe(true);
    expect(can("MANAGER", "transaction:discount")).toBe(true);
    expect(can("MANAGER", "transaction:void")).toBe(true);
    expect(can("MANAGER", "user:manage")).toBe(false);
    expect(can("MANAGER", "cashbook:read")).toBe(false);
    expect(getDefaultRoute()).toBe("/dashboard");
  });
});
