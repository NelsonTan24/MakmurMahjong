import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, requireApiAuth, revokeUserSessions } from "@/lib/auth/session";
import { resetPasswordSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("user:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  const body: unknown = await req.json();
  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Password baru tidak valid." },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await prisma.user.update({
    where: { id },
    data: {
      passwordHash,
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });

  await revokeUserSessions(id);

  await writeAuditLog({
    userId: auth.user.id,
    action: "USER_PASSWORD_RESET",
    entityType: "User",
    entityId: target.id,
    summary: `Mereset password akun ${target.code} (${target.fullName})`,
  });

  return NextResponse.json({ ok: true });
}
