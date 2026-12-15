import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { createReservationAtomic } from "@/lib/services/reservation-service";
import { payTransactionAtomic, TransactionError } from "@/lib/services/transaction-service";

const createdReservationIds: string[] = [];
const createdTransactionIds: string[] = [];

afterAll(async () => {
  if (createdTransactionIds.length > 0) {
    await prisma.cashEntry.deleteMany({
      where: { transactionId: { in: createdTransactionIds } },
    });
    await prisma.transaction.deleteMany({
      where: { id: { in: createdTransactionIds } },
    });
  }
  if (createdReservationIds.length > 0) {
    await prisma.reservation.deleteMany({
      where: { id: { in: createdReservationIds } },
    });
  }
  await prisma.$disconnect();
});

describe("Booking, Anti-Double-Booking & Payment Flow Integration", () => {
  it("allows only ONE booking when two concurrent requests target the same table & slot", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { username: "hendra" } });
    const table8 = await prisma.mahjongTable.findUniqueOrThrow({ where: { number: 8 } });
    const customer = await prisma.customer.findUniqueOrThrow({ where: { code: "CUST-001" } });

    const testDate = "2027-06-15"; // Tuesday far future

    const [r1, r2] = await Promise.allSettled([
      createReservationAtomic({
        customerId: customer.id,
        tableId: table8.id,
        date: testDate,
        startTime: "14:00",
        durationMinutes: 120,
        actorUserId: owner.id,
        allowPastForTest: true,
      }),
      createReservationAtomic({
        customerId: customer.id,
        tableId: table8.id,
        date: testDate,
        startTime: "15:00",
        durationMinutes: 120,
        actorUserId: owner.id,
        allowPastForTest: true,
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const winner = fulfilled[0] as PromiseFulfilledResult<
      Awaited<ReturnType<typeof createReservationAtomic>>
    >;
    createdReservationIds.push(winner.value.reservation.id);
    createdTransactionIds.push(winner.value.transaction.id);

    // Pay transaction with cash & verify idempotent CashEntry
    const paid = await payTransactionAtomic({
      transactionId: winner.value.transaction.id,
      actorUserId: owner.id,
      actorRole: "OWNER",
      paymentMethod: "CASH",
      cashReceived: 100000,
    });

    expect(paid.status).toBe("PAID");
    expect(paid.changeAmount).toBe(40000); // 2h Happy Hour = Rp60.000

    const cashEntries = await prisma.cashEntry.findMany({
      where: { transactionId: paid.id },
    });
    expect(cashEntries).toHaveLength(1);
    expect(cashEntries[0]?.type).toBe("DEBIT");
    expect(cashEntries[0]?.amount).toBe(60000);

    // Second payment attempt must fail
    await expect(
      payTransactionAtomic({
        transactionId: paid.id,
        actorUserId: owner.id,
        actorRole: "OWNER",
        paymentMethod: "CASH",
        cashReceived: 100000,
      })
    ).rejects.toBeInstanceOf(TransactionError);
  });

  it("frees the slot immediately when a reservation is cancelled", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { username: "hendra" } });
    const table4 = await prisma.mahjongTable.findUniqueOrThrow({ where: { number: 4 } });
    const customer = await prisma.customer.findUniqueOrThrow({ where: { code: "CUST-002" } });

    const testDate = "2027-06-16";

    const first = await createReservationAtomic({
      customerId: customer.id,
      tableId: table4.id,
      date: testDate,
      startTime: "18:00",
      durationMinutes: 120,
      actorUserId: owner.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(first.reservation.id);
    createdTransactionIds.push(first.transaction.id);

    // Cancel reservation directly as cancel route does
    await prisma.reservation.update({
      where: { id: first.reservation.id },
      data: { status: "CANCELLED", cancelReason: "Uji coba batal" },
    });

    const second = await createReservationAtomic({
      customerId: customer.id,
      tableId: table4.id,
      date: testDate,
      startTime: "18:00",
      durationMinutes: 120,
      actorUserId: owner.id,
      allowPastForTest: true,
    });
    createdReservationIds.push(second.reservation.id);
    createdTransactionIds.push(second.transaction.id);

    expect(second.reservation.status).toBe("SCHEDULED");
  });
});
