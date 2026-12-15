import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  checkIpRateLimit,
  clearIpFailures,
  createSession,
  recordIpFailure,
  verifyPassword,
} from "@/lib/auth/session";
import { loginSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const ipLimit = checkIpRateLimit(ip);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${ipLimit.retryMinutes ?? 15} menit.`,
        },
        { status: 429 }
      );
    }

    const body: unknown = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data login tidak valid." },
        { status: 400 }
      );
    }

    const username = parsed.data.username.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { username } });

    const now = new Date();

    if (!user) {
      recordIpFailure(ip);
      return NextResponse.json(
        { error: "Username atau password tidak sesuai." },
        { status: 401 }
      );
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      const mins = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
      return NextResponse.json(
        { error: `Akun terkunci sementara. Coba lagi dalam ${mins} menit.` },
        { status: 429 }
      );
    }

    const validPw = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!validPw) {
      recordIpFailure(ip);
      const nextAttempts = user.failedLoginAttempts + 1;
      const lockedUntil =
        nextAttempts >= 5 ? new Date(now.getTime() + 15 * 60_000) : null;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });
      return NextResponse.json(
        { error: "Username atau password tidak sesuai." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Akun Anda berstatus Nonaktif. Hubungi Owner untuk mengaktifkan kembali." },
        { status: 403 }
      );
    }

    clearIpFailures(ip);
    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.nextUrl.protocol === "https:";

    await Promise.all([
      prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
      }),
      createSession(user.id, isHttps),
    ]);

    void writeAuditLog({
      userId: user.id,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      summary: `${user.fullName} masuk ke sistem (${user.role})`,
    }).catch(() => {});

    return NextResponse.json({
      user: {
        id: user.id,
        code: user.code,
        fullName: user.fullName,
        username: user.username,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
      redirectTo: "/dashboard",
    });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses login." },
      { status: 500 }
    );
  }
}
