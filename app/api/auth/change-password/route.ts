import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, requireApiAuth, verifyPassword } from "@/lib/auth/session";
import { changePasswordSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data password tidak valid." },
      { status: 400 }
    );
  }

  const dbUser = await prisma.user.findUnique({ where: { id: auth.user.id } });
  if (!dbUser) {
    return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
  }

  const valid = await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash);
  if (!valid) {
    return NextResponse.json(
      { error: "Password saat ini tidak sesuai." },
      { status: 400 }
    );
  }

  const nextHash = await hashPassword(parsed.data.newPassword);
  await prisma.user.update({
    where: { id: dbUser.id },
    data: { passwordHash: nextHash, mustChangePassword: false },
  });

  await writeAuditLog({
    userId: dbUser.id,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: dbUser.id,
    summary: `${dbUser.fullName} memperbarui password akun`,
  });

  return NextResponse.json({ ok: true });
}
