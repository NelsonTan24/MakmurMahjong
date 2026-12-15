import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth/session";
import { generateNextCode } from "@/lib/db/helpers";
import { createUserSchema } from "@/lib/validators/schemas";
import { writeAuditLog } from "@/lib/audit";

export async function GET() {
  const auth = await requireApiAuth("user:manage");
  if (!auth.ok) return auth.response;

  const users = await prisma.user.findMany({
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      fullName: true,
      username: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      _count: {
        select: {
          cashierTransactions: { where: { status: "PAID" } },
        },
      },
    },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      paidTransactionCount: u._count.cashierTransactions,
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("user:manage");
  if (!auth.ok) return auth.response;

  const body: unknown = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data akun tidak valid." },
      { status: 400 }
    );
  }

  const username = parsed.data.username.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    return NextResponse.json(
      { error: `Username "${username}" sudah digunakan.` },
      { status: 409 }
    );
  }

  const code = await generateNextCode("user");
  const passwordHash = await hashPassword(parsed.data.password);

  const created = await prisma.user.create({
    data: {
      code,
      fullName: parsed.data.fullName,
      username,
      passwordHash,
      role: parsed.data.role,
      isActive: true,
      mustChangePassword: parsed.data.mustChangePassword,
    },
    select: {
      id: true,
      code: true,
      fullName: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  await writeAuditLog({
    userId: auth.user.id,
    action: "USER_CREATED",
    entityType: "User",
    entityId: created.id,
    summary: `Membuat akun baru ${created.code} (${created.fullName} — @${created.username}, role ${created.role})`,
  });

  return NextResponse.json({ user: created }, { status: 201 });
}
