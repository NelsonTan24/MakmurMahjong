import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { can, type Permission, type RoleType } from "@/lib/auth/permissions";

export const SESSION_COOKIE_NAME = "makmur_session";
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 jam
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit

export interface AuthenticatedUser {
  id: string;
  code: string;
  fullName: string;
  username: string;
  role: RoleType;
  isActive: boolean;
  mustChangePassword: boolean;
  sessionId: string;
}

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function createSession(
  userId: string,
  isHttps = false
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      lastActivityAt: now,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps || process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      lastActivityAt: true,
      user: {
        select: {
          id: true,
          code: true,
          fullName: true,
          username: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
        },
      },
    },
  });

  if (!session) return null;

  const now = new Date();
  if (
    session.expiresAt < now ||
    now.getTime() - session.lastActivityAt.getTime() > IDLE_TIMEOUT_MS ||
    !session.user.isActive
  ) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  // Refresh activity timestamp throttled & non-blocking (only write if > 60s old)
  if (now.getTime() - session.lastActivityAt.getTime() > 60_000) {
    void prisma.session
      .update({
        where: { id: session.id },
        data: { lastActivityAt: now },
      })
      .catch(() => {});
  }

  return {
    id: session.user.id,
    code: session.user.code,
    fullName: session.user.fullName,
    username: session.user.username,
    role: session.user.role as RoleType,
    isActive: session.user.isActive,
    mustChangePassword: session.user.mustChangePassword,
    sessionId: session.id,
  };
}

export async function requirePageAuth(requiredPermission?: Permission): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?expired=1");
  }
  if (requiredPermission && !can(user.role, requiredPermission)) {
    redirect("/403");
  }
  return user;
}

export async function requireApiAuth(
  requiredPermission?: Permission
): Promise<
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sesi berakhir. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }
  if (requiredPermission && !can(user.role, requiredPermission)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Anda tidak memiliki izin untuk aksi ini." },
        { status: 403 }
      ),
    };
  }
  return { ok: true, user };
}

// Simple in-memory rate limit for login by IP/key (5 attempts -> 15 min cooldown)
const loginAttemptStore = new Map<string, { count: number; lockedUntil: number }>();

export function checkIpRateLimit(key: string): { allowed: boolean; retryMinutes?: number } {
  const now = Date.now();
  const entry = loginAttemptStore.get(key);
  if (!entry) return { allowed: true };
  if (entry.lockedUntil > now) {
    const mins = Math.ceil((entry.lockedUntil - now) / 60_000);
    return { allowed: false, retryMinutes: mins };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    loginAttemptStore.delete(key);
  }
  return { allowed: true };
}

export function recordIpFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttemptStore.get(key) ?? { count: 0, lockedUntil: 0 };
  const nextCount = entry.count + 1;
  if (nextCount >= 5) {
    loginAttemptStore.set(key, { count: nextCount, lockedUntil: now + 15 * 60_000 });
  } else {
    loginAttemptStore.set(key, { count: nextCount, lockedUntil: 0 });
  }
}

export function clearIpFailures(key: string): void {
  loginAttemptStore.delete(key);
}
