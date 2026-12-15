import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { updateUserSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("user:manage");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  const body: unknown = await req.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data akun tidak valid." },
      { status: 400 }
    );
  }

  if (existing.id === auth.user.id && parsed.data.role !== "OWNER") {
    return NextResponse.json(
      { error: "Owner tidak dapat menurunkan role dirinya sendiri." },
      { status: 400 }
    );
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      fullName: parsed.data.fullName,
      role: parsed.data.role,
    },
    select: {
      id: true,
      code: true,
      fullName: true,
      username: true,
      role: true,
      isActive: true,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "USER_UPDATED",
    entityType: "User",
    entityId: updated.id,
    summary: `Memperbarui profil ${updated.code} (${updated.fullName}, role ${updated.role})`,
  });

  return NextResponse.json({ user: updated });
}
