import { PrismaClient } from "../lib/generated/prisma";
import bcrypt from "bcryptjs";
import { normalizePhone, parseWITAToUtc, formatTanggalInputWITA } from "../lib/format";

const prisma = new PrismaClient();

async function main() {
  // 1. Settings
  await prisma.setting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      businessName: "MAKMUR MAHJONG",
      businessAddress: "Jl. J. Sudirman (Hotel Makmur), Tarakan",
      receiptFooter: "Terima kasih telah bermain di Makmur Mahjong!",
      regularRate: 50000,
      happyHourRate: 30000,
      happyHourStart: "10:00",
      happyHourEnd: "17:00",
      happyHourDays: "1,2,3,4,5",
      weekdayOpen: "10:00",
      weekdayClose: "22:00",
      weekendOpen: "10:00",
      weekendClose: "23:00",
      minDurationMinutes: 60,
      durationStepMinutes: 60,
    },
  });

  // 2. Users (USR-01..USR-03 matching Frame 09)
  const passwordHash = await bcrypt.hash("makmur123", 12);

  const owner = await prisma.user.upsert({
    where: { username: "hendra" },
    update: {},
    create: {
      code: "USR-01",
      fullName: "Bapak Hendra",
      username: "hendra",
      passwordHash,
      role: "OWNER",
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: new Date(Date.now() - 2 * 3600 * 1000),
      createdAt: new Date("2026-11-01T02:00:00Z"),
    },
  });

  await prisma.user.upsert({
    where: { username: "sari" },
    update: {},
    create: {
      code: "USR-02",
      fullName: "Sari",
      username: "sari",
      passwordHash,
      role: "CASHIER",
      isActive: false,
      mustChangePassword: false,
      createdAt: new Date("2026-11-05T02:00:00Z"),
    },
  });

  const budi = await prisma.user.upsert({
    where: { username: "budi" },
    update: {},
    create: {
      code: "USR-03",
      fullName: "Budi Santoso",
      username: "budi",
      passwordHash,
      role: "CASHIER",
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: new Date(Date.now() - 35 * 60 * 1000),
      createdAt: new Date("2026-11-12T02:00:00Z"),
    },
  });

  // 3. Tables (Meja 1 - Meja 8)
  const tables: Array<{ id: string; number: number; name: string }> = [];
  for (let i = 1; i <= 8; i++) {
    const t = await prisma.mahjongTable.upsert({
      where: { number: i },
      update: {},
      create: {
        number: i,
        name: `Meja ${i}`,
        hourlyRate: 50000,
        status: i === 6 ? "MAINTENANCE" : "AVAILABLE",
        maintenanceNote: i === 6 ? "Bersihkan karpet meja" : null,
        isActive: true,
      },
    });
    tables.push(t);
  }
  const tableByNum = (n: number) => {
    const found = tables.find((t) => t.number === n);
    if (!found) throw new Error(`Missing table ${n}`);
    return found;
  };

  // 4. Customers (consistent names across all screens)
  const customerSeeds = [
    { code: "CUST-001", fullName: "Ibu Melani", phone: "0812-5400-8812", address: "Jl. Yos Sudarso No. 14" },
    { code: "CUST-002", fullName: "Pak Kevin", phone: "0813-4810-2219", address: null },
    { code: "CUST-003", fullName: "Ci Felicia", phone: "0811-5309-7741", address: "Komplek Mulawarman" },
    { code: "CUST-004", fullName: "Ko Andre", phone: "0852-4621-9034", address: null },
    { code: "CUST-005", fullName: "Ibu Linawati", phone: "0821-5772-3310", address: "Jl. Jend. Sudirman" },
    { code: "CUST-006", fullName: "Ibu Ratna", phone: "0815-4910-6620", address: "Jl. Kusuma Bangsa" },
  ];

  const customers: Record<string, { id: string; fullName: string }> = {};
  for (const c of customerSeeds) {
    const norm = normalizePhone(c.phone);
    const created = await prisma.customer.upsert({
      where: { code: c.code },
      update: {},
      create: {
        code: c.code,
        fullName: c.fullName,
        phone: norm.display,
        phoneNormalized: norm.normalized,
        address: c.address,
      },
    });
    customers[c.code] = created;
  }

  // Only seed reservations/transactions/cashbook if empty
  const existingResCount = await prisma.reservation.count();
  if (existingResCount > 0) {
    console.log("Seed data already present, skipping transactional seed.");
    return;
  }

  const now = new Date();
  const min = 60 * 1000;
  const hr = 60 * min;

  // Active sessions anchored to current time so Dashboard always displays 3 live occupied tables
  // RES-101: Meja 2 - Ibu Melani (2 jam, sisa ~1j 35m)
  const r101Start = new Date(now.getTime() - 25 * min);
  const r101End = new Date(r101Start.getTime() + 2 * hr);

  // RES-102: Meja 3 - Pak Kevin (3 jam, sisa ~1j 05m)
  const r102Start = new Date(now.getTime() - 115 * min);
  const r102End = new Date(r102Start.getTime() + 3 * hr);

  // RES-103: Meja 7 - Ci Felicia (3 jam, sisa ~2j 35m)
  const r103Start = new Date(now.getTime() - 25 * min);
  const r103End = new Date(r103Start.getTime() + 3 * hr);

  // RES-104: Upcoming Meja 1 - Ko Andre (3 jam Reguler tomorrow 18:00-21:00 WITA)
  const tomorrow = new Date(now.getTime() + 24 * hr);
  const tomorrowStr = formatTanggalInputWITA(tomorrow);
  const r104Start = parseWITAToUtc(tomorrowStr, "18:00");
  const r104End = parseWITAToUtc(tomorrowStr, "21:00");

  // Historical completed sessions earlier today / yesterday
  const yesterday = new Date(now.getTime() - 24 * hr);
  const yesterdayStr = formatTanggalInputWITA(yesterday);
  const r099Start = parseWITAToUtc(yesterdayStr, "17:15");
  const r099End = parseWITAToUtc(yesterdayStr, "20:15");

  const todayStr = formatTanggalInputWITA(now);
  const r100Start = parseWITAToUtc(todayStr, "10:00");
  const r100End = parseWITAToUtc(todayStr, "12:00");

  const res101 = await prisma.reservation.create({
    data: {
      code: "RES-101",
      tableId: tableByNum(2).id,
      customerId: customers["CUST-001"]!.id,
      createdById: budi.id,
      startTime: r101Start,
      endTime: r101End,
      durationMinutes: 120,
      status: "ACTIVE",
      tariffLabel: "Happy Hour",
      happyHourMinutes: 120,
      regularMinutes: 0,
      happyHourRate: 30000,
      regularRate: 50000,
      estimatedTotal: 60000,
    },
  });

  const res102 = await prisma.reservation.create({
    data: {
      code: "RES-102",
      tableId: tableByNum(3).id,
      customerId: customers["CUST-002"]!.id,
      createdById: budi.id,
      startTime: r102Start,
      endTime: r102End,
      durationMinutes: 180,
      status: "ACTIVE",
      tariffLabel: "Happy Hour",
      happyHourMinutes: 180,
      regularMinutes: 0,
      happyHourRate: 30000,
      regularRate: 50000,
      estimatedTotal: 90000,
    },
  });

  const res103 = await prisma.reservation.create({
    data: {
      code: "RES-103",
      tableId: tableByNum(7).id,
      customerId: customers["CUST-003"]!.id,
      createdById: budi.id,
      startTime: r103Start,
      endTime: r103End,
      durationMinutes: 180,
      status: "ACTIVE",
      tariffLabel: "Happy Hour",
      happyHourMinutes: 180,
      regularMinutes: 0,
      happyHourRate: 30000,
      regularRate: 50000,
      estimatedTotal: 90000,
    },
  });

  await prisma.reservation.create({
    data: {
      code: "RES-104",
      tableId: tableByNum(1).id,
      customerId: customers["CUST-004"]!.id,
      createdById: budi.id,
      startTime: r104Start,
      endTime: r104End,
      durationMinutes: 180,
      status: "SCHEDULED",
      tariffLabel: "Reguler",
      happyHourMinutes: 0,
      regularMinutes: 180,
      happyHourRate: 30000,
      regularRate: 50000,
      estimatedTotal: 150000,
    },
  });

  const res100 = await prisma.reservation.create({
    data: {
      code: "RES-100",
      tableId: tableByNum(4).id,
      customerId: customers["CUST-005"]!.id,
      createdById: budi.id,
      startTime: r100Start,
      endTime: r100End,
      durationMinutes: 120,
      status: "COMPLETED",
      tariffLabel: "Happy Hour",
      happyHourMinutes: 120,
      regularMinutes: 0,
      happyHourRate: 30000,
      regularRate: 50000,
      estimatedTotal: 60000,
    },
  });

  const res099 = await prisma.reservation.create({
    data: {
      code: "RES-099",
      tableId: tableByNum(5).id,
      customerId: customers["CUST-004"]!.id,
      createdById: budi.id,
      startTime: r099Start,
      endTime: r099End,
      durationMinutes: 180,
      status: "COMPLETED",
      tariffLabel: "Happy Hour",
      happyHourMinutes: 180,
      regularMinutes: 0,
      happyHourRate: 30000,
      regularRate: 50000,
      estimatedTotal: 90000,
    },
  });

  // Transactions (UNPAID for active sessions + PAID for completed sessions)
  await prisma.transaction.create({
    data: {
      code: "TRX-204",
      reservationId: res101.id,
      tableId: tableByNum(2).id,
      customerId: customers["CUST-001"]!.id,
      cashierId: budi.id,
      durationMinutes: 120,
      tariffLabel: "2 Jam (HH)",
      tariffDetail: "Happy Hour (Rp30.000/j)",
      subtotal: 60000,
      totalAmount: 60000,
      status: "UNPAID",
    },
  });

  await prisma.transaction.create({
    data: {
      code: "TRX-203",
      reservationId: res102.id,
      tableId: tableByNum(3).id,
      customerId: customers["CUST-002"]!.id,
      cashierId: budi.id,
      durationMinutes: 180,
      tariffLabel: "3 Jam (HH)",
      tariffDetail: "Happy Hour (Rp30.000/j)",
      subtotal: 90000,
      totalAmount: 90000,
      status: "UNPAID",
    },
  });

  await prisma.transaction.create({
    data: {
      code: "TRX-202",
      reservationId: res103.id,
      tableId: tableByNum(7).id,
      customerId: customers["CUST-003"]!.id,
      cashierId: budi.id,
      durationMinutes: 180,
      tariffLabel: "3 Jam (HH)",
      tariffDetail: "Happy Hour (Rp30.000/j)",
      subtotal: 90000,
      totalAmount: 90000,
      status: "UNPAID",
    },
  });

  const trx201PaidAt = new Date(now.getTime() - 2 * hr);
  const trx201 = await prisma.transaction.create({
    data: {
      code: "TRX-201",
      reservationId: res099.id,
      tableId: tableByNum(5).id,
      customerId: customers["CUST-004"]!.id,
      cashierId: budi.id,
      durationMinutes: 180,
      tariffLabel: "3 Jam (HH)",
      tariffDetail: "Happy Hour (Rp30.000/j)",
      subtotal: 90000,
      totalAmount: 90000,
      status: "PAID",
      paymentMethod: "TRANSFER_BCA",
      paymentRef: "BCA-882910",
      paidAt: trx201PaidAt,
    },
  });

  const trx200PaidAt = new Date(now.getTime() - 4 * hr);
  const trx200 = await prisma.transaction.create({
    data: {
      code: "TRX-200",
      reservationId: res100.id,
      tableId: tableByNum(8).id,
      customerId: customers["CUST-006"]!.id,
      cashierId: budi.id,
      durationMinutes: 120,
      tariffLabel: "2 Jam (Reg)",
      tariffDetail: "Reguler (Rp50.000/j)",
      subtotal: 100000,
      totalAmount: 100000,
      status: "PAID",
      paymentMethod: "CASH",
      cashReceived: 100000,
      changeAmount: 0,
      paidAt: trx200PaidAt,
    },
  });

  // Buku Kas Entries (Debit & Kredit)
  await prisma.cashEntry.createMany({
    data: [
      {
        date: new Date(now.getTime() - 3 * 24 * hr),
        type: "DEBIT",
        category: "Saldo Awal & Sewa Meja",
        description: "Modal Awal Kas & Rekap Sewa Mingguan",
        amount: 4360000,
        recordedById: owner.id,
        isSystem: false,
      },
      {
        date: new Date(now.getTime() - 2 * 24 * hr),
        type: "KREDIT",
        category: "Utilitas Bulanan",
        description: "Token Listrik & Wi-Fi Ruang Mahjong",
        amount: 950000,
        recordedById: owner.id,
        isSystem: false,
      },
      {
        date: new Date(now.getTime() - 1 * 24 * hr),
        type: "DEBIT",
        category: "Sewa Meja",
        description: "Sewa Meja 1 & Meja 4 — Rombongan Pak Anton",
        amount: 300000,
        recordedById: budi.id,
        isSystem: false,
      },
      {
        date: new Date(now.getTime() - 20 * hr),
        type: "KREDIT",
        category: "Perawatan Aset Meja",
        description: "Perawatan & Pembersihan Kain Meja 6",
        amount: 250000,
        recordedById: owner.id,
        isSystem: false,
      },
      {
        date: trx200PaidAt,
        type: "DEBIT",
        category: "Sewa Meja",
        description: "Sewa Meja 8 — Ibu Ratna (2 Jam Reguler) • Ref: TRX-200 • Tunai",
        amount: 100000,
        transactionId: trx200.id,
        recordedById: budi.id,
        isSystem: true,
      },
      {
        date: new Date(now.getTime() - 3 * hr),
        type: "KREDIT",
        category: "Konsumsi & Operasional",
        description: "Pembelian Air Mineral & Teh Botol Tamu",
        amount: 120000,
        recordedById: budi.id,
        isSystem: false,
      },
      {
        date: trx201PaidAt,
        type: "DEBIT",
        category: "Sewa Meja",
        description: "Sewa Meja 5 — Ko Andre (3 Jam Happy Hour) • Ref: TRX-201 • Transfer BCA",
        amount: 90000,
        transactionId: trx201.id,
        recordedById: budi.id,
        isSystem: true,
      },
    ],
  });

  // Initial audit entry
  await prisma.auditLog.create({
    data: {
      userId: owner.id,
      action: "SYSTEM_SEED",
      entityType: "System",
      entityId: "default",
      summary: "Inisialisasi data awal Makmur Mahjong Tarakan",
    },
  });

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
