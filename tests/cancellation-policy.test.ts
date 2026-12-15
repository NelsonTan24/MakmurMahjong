import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { createReservationAtomic } from "@/lib/services/reservation-service";
import {
  CancellationError,
  directCancelReservation,
  reviewCancelRequest,
} from "@/lib/services/cancellation-service";
import { formatTanggalInputWITA } from "@/lib/format";

const createdReservationIds: string[] = [];
const createdTransactionIds: string[] = [];

afterAll(async () => {
  if (createdTransactionIds.length > 0) {
    await prisma.transaction.deleteMany({
      where: { id: { in: createdTransactionIds } },
    });
  }
  if (createdReservationIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityId: { in: createdReservationIds } },
    });
    await prisma.reservation.deleteMany({
      where: { id: { in: createdReservationIds } },
    });
  }
  await prisma.$disconnect();
});

describe("Cancellation Policy (Owner & Cashier)", () => {
  it("allows Cashier direct cancel and frees slot for rebooking", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { username: "hendra" } });
    const cashier = await prisma.user.findUniqueOrThrow({ where: { username: "budi" } });
    const cust1 = await prisma.customer.findUniqueOrThrow({ where: { code: "CUST-001" } });
    const cust2 = await prisma.customer.findUniqueOrThrow({ where: { code: "CUST-002" } });
    const table5 = await prisma.mahjongTable.findUniqueOrThrow({ where: { number: 5 } });

    const futureDate = "2027-09-10";
    const created = await createReservationAtomic({
      customerId: cust1.id,
      tableId: table5.id,
      date: futureDate,
      startTime: "14:00",
      durationMinutes: 120,
      actorUserId: cashier.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(created.reservation.id);
    createdTransactionIds.push(created.transaction.id);

    const cancelled = await directCancelReservation({
      reservationId: created.reservation.id,
      actorUserId: cashier.id,
      actorRole: "CASHIER",
      reason: "Pelanggan pindah hari",
    });
    expect(cancelled.status).toBe("CANCELLED");

    const trx = await prisma.transaction.findUniqueOrThrow({
      where: { id: created.transaction.id },
    });
    expect(trx.status).toBe("VOIDED");

    const rebooked = await createReservationAtomic({
      customerId: cust2.id,
      tableId: table5.id,
      date: futureDate,
      startTime: "14:00",
      durationMinutes: 120,
      actorUserId: owner.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(rebooked.reservation.id);
    createdTransactionIds.push(rebooked.transaction.id);
    expect(rebooked.reservation.status).toBe("SCHEDULED");
  });

  it("allows both Cashier and Owner to cancel < 24h while blocking GAME_MASTER", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { username: "hendra" } });
    const cashier = await prisma.user.findUniqueOrThrow({ where: { username: "budi" } });
    const cust1 = await prisma.customer.findUniqueOrThrow({ where: { code: "CUST-001" } });
    const table4 = await prisma.mahjongTable.findUniqueOrThrow({ where: { number: 4 } });

    const bookingDate = "2027-09-12";
    const created = await createReservationAtomic({
      customerId: cust1.id,
      tableId: table4.id,
      date: bookingDate,
      startTime: "15:00",
      durationMinutes: 120,
      actorUserId: cashier.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(created.reservation.id);
    createdTransactionIds.push(created.transaction.id);

    const tenHoursBefore = new Date(created.reservation.startTime.getTime() - 10 * 3600_000);

    // GAME_MASTER is blocked from cancelling
    await expect(
      directCancelReservation({
        reservationId: created.reservation.id,
        actorUserId: cashier.id,
        actorRole: "GAME_MASTER",
        reason: "Game master coba batal",
        now: tenHoursBefore,
      })
    ).rejects.toBeInstanceOf(CancellationError);

    // Cashier CAN approve cancel request < 24h
    await prisma.reservation.update({
      where: { id: created.reservation.id },
      data: {
        cancelRequestStatus: "PENDING",
        cancelReason: "Permintaan batal",
        cancelRequestedAt: new Date(created.reservation.startTime.getTime() - 30 * 3600_000),
      },
    });

    const cashierApproved = await reviewCancelRequest({
      reservationId: created.reservation.id,
      actorUserId: cashier.id,
      actorRole: "CASHIER",
      decision: "APPROVE",
      now: tenHoursBefore,
    });
    expect(cashierApproved.status).toBe("CANCELLED");
    expect(cashierApproved.cancelRequestStatus).toBe("APPROVED");

    // Verify Owner direct cancel < 24h works too
    const nextDayStr = formatTanggalInputWITA(
      new Date(created.reservation.startTime.getTime() + 24 * 3600_000)
    );
    const created2 = await createReservationAtomic({
      customerId: cust1.id,
      tableId: table4.id,
      date: nextDayStr,
      startTime: "16:00",
      durationMinutes: 120,
      actorUserId: owner.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(created2.reservation.id);
    createdTransactionIds.push(created2.transaction.id);

    const fiveHoursBefore = new Date(created2.reservation.startTime.getTime() - 5 * 3600_000);
    const ownerDirect = await directCancelReservation({
      reservationId: created2.reservation.id,
      actorUserId: owner.id,
      actorRole: "OWNER",
      reason: "Pemilik setujui pembatalan",
      now: fiveHoursBefore,
    });
    expect(ownerDirect.status).toBe("CANCELLED");
  });
});
