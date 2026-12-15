import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("customer:read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      reservations: {
        orderBy: { startTime: "desc" },
        take: 25,
        include: {
          table: { select: { name: true } },
          transaction: {
            select: { code: true, status: true, totalAmount: true, paymentMethod: true },
          },
        },
      },
      transactions: {
        where: { status: "PAID" },
        select: { totalAmount: true },
      },
    },
  });

  if (!customer || customer.isDeleted) {
    return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
  }

  const totalSpend = customer.transactions.reduce((sum, t) => sum + t.totalAmount, 0);

  return NextResponse.json({
    customer: {
      id: customer.id,
      code: customer.code,
      fullName: customer.fullName,
      phone: customer.phone,
      phoneNormalized: customer.phoneNormalized,
      address: customer.address,
      notes: customer.notes,
      totalVisits: customer.reservations.filter((r) => r.status !== "CANCELLED").length,
      totalSpend,
      reservations: customer.reservations,
    },
  });
}
