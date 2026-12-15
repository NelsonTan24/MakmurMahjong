import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { syncReservationStatuses } from "@/lib/db/helpers";
import { createReservationSchema } from "@/lib/validators/schemas";
import {
  BookingError,
  createMultiTableReservationsAtomic,
} from "@/lib/services/reservation-service";
import { parseWITAToUtc } from "@/lib/format";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth("reservation:read");
  if (!auth.ok) return auth.response;

  const now = new Date();
  await syncReservationStatuses(now);

  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date"); // YYYY-MM-DD or "all"
  const tableIdParam = searchParams.get("tableId");
  const includeCancelled = searchParams.get("includeCancelled") === "1";

  let dateFilter: { gte: Date; lt: Date } | undefined;
  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const start = parseWITAToUtc(dateParam, "00:00");
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    dateFilter = { gte: start, lt: end };
  }

  const [reservations, pendingCancelRequests, tables, customers] = await Promise.all([
    prisma.reservation.findMany({
      where: {
        startTime: dateFilter,
        tableId: tableIdParam && tableIdParam !== "ALL" ? tableIdParam : undefined,
        status: includeCancelled ? "CANCELLED" : { not: "CANCELLED" },
      },
      orderBy: [{ startTime: "desc" }],
      include: {
        table: { select: { id: true, number: true, name: true, status: true } },
        customer: { select: { id: true, code: true, fullName: true, phone: true } },
        transaction: { select: { id: true, code: true, status: true, totalAmount: true } },
      },
    }),
    prisma.reservation.findMany({
      where: {
        cancelRequestStatus: "PENDING",
        status: { not: "CANCELLED" },
      },
      orderBy: { cancelRequestedAt: "asc" },
      include: {
        table: { select: { id: true, number: true, name: true, status: true } },
        customer: { select: { id: true, code: true, fullName: true, phone: true } },
        transaction: { select: { id: true, code: true, status: true, totalAmount: true } },
      },
    }),
    prisma.mahjongTable.findMany({
      where: { isActive: true },
      orderBy: { number: "asc" },
      select: { id: true, number: true, name: true, status: true, hourlyRate: true },
    }),
    prisma.customer.findMany({
      where: { isDeleted: false },
      orderBy: { fullName: "asc" },
      select: { id: true, code: true, fullName: true, phone: true },
    }),
  ]);

  return NextResponse.json({
    serverTimeMs: now.getTime(),
    reservations,
    pendingCancelRequests,
    tables,
    customers,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("reservation:write");
  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await req.json();
    const parsed = createReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pemesanan tidak valid." },
        { status: 400 }
      );
    }

    const result = await createMultiTableReservationsAtomic({
      customerId: parsed.data.customerId,
      tableIds: parsed.data.tableIds,
      date: parsed.data.date,
      startTime: parsed.data.startTime,
      durationMinutes: parsed.data.durationMinutes,
      notes: parsed.data.notes,
      actorUserId: auth.user.id,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json(
        { error: err.message, conflict: err.conflict },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Gagal menyimpan pemesanan." },
      { status: 500 }
    );
  }
}
