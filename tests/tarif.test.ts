import { describe, expect, it } from "vitest";
import {
  DEFAULT_TARIFF_CONFIG,
  hitungTarif,
  isHappyHourNow,
  validateOperatingHours,
} from "@/lib/tarif/hitungTarif";
import {
  formatDurasi,
  formatRupiah,
  normalizePhone,
  parseWITAToUtc,
} from "@/lib/format";

describe("hitungTarif (WITA / UTC+8)", () => {
  it("calculates full Happy Hour on weekday 15:00-17:00 WITA (2 hours = Rp60.000)", () => {
    // 2026-12-08 is Tuesday
    const start = parseWITAToUtc("2026-12-08", "15:00");
    const end = parseWITAToUtc("2026-12-08", "17:00");
    const res = hitungTarif(start, end, DEFAULT_TARIFF_CONFIG);

    expect(res.tariffLabel).toBe("Happy Hour");
    expect(res.happyHourMinutes).toBe(120);
    expect(res.regularMinutes).toBe(0);
    expect(res.totalAmount).toBe(60000);
  });

  it("calculates full Regular on weekday 18:00-21:00 WITA (3 hours = Rp150.000)", () => {
    const start = parseWITAToUtc("2026-12-08", "18:00");
    const end = parseWITAToUtc("2026-12-08", "21:00");
    const res = hitungTarif(start, end, DEFAULT_TARIFF_CONFIG);

    expect(res.tariffLabel).toBe("Reguler");
    expect(res.happyHourMinutes).toBe(0);
    expect(res.regularMinutes).toBe(180);
    expect(res.totalAmount).toBe(150000);
  });

  it("splits mixed segment crossing 17:00 WITA (16:00-18:00 = 1h HH + 1h Reg = Rp80.000)", () => {
    const start = parseWITAToUtc("2026-12-08", "16:00");
    const end = parseWITAToUtc("2026-12-08", "18:00");
    const res = hitungTarif(start, end, DEFAULT_TARIFF_CONFIG);

    expect(res.tariffLabel).toBe("Campuran");
    expect(res.happyHourMinutes).toBe(60);
    expect(res.regularMinutes).toBe(60);
    expect(res.happyHourAmount).toBe(30000);
    expect(res.regularAmount).toBe(50000);
    expect(res.totalAmount).toBe(80000);
  });

  it("applies Regular rate on Saturday even between 10:00-17:00 WITA", () => {
    // 2026-12-12 is Saturday
    const start = parseWITAToUtc("2026-12-12", "13:00");
    const end = parseWITAToUtc("2026-12-12", "15:00");
    const res = hitungTarif(start, end, DEFAULT_TARIFF_CONFIG);

    expect(res.tariffLabel).toBe("Reguler");
    expect(res.totalAmount).toBe(100000);
    expect(isHappyHourNow(parseWITAToUtc("2026-12-12", "14:00"))).toBe(false);
    expect(isHappyHourNow(parseWITAToUtc("2026-12-08", "14:00"))).toBe(true);
  });

  it("handles fractional 90-minute duration accurately", () => {
    const start = parseWITAToUtc("2026-12-08", "16:30");
    const end = parseWITAToUtc("2026-12-08", "18:00");
    const res = hitungTarif(start, end, DEFAULT_TARIFF_CONFIG);

    expect(res.happyHourMinutes).toBe(30); // Rp15.000
    expect(res.regularMinutes).toBe(60);   // Rp50.000
    expect(res.totalAmount).toBe(65000);
  });
});

describe("validateOperatingHours & formatting", () => {
  it("rejects weekday bookings past 22:00 WITA and allows Saturday until 23:00 WITA", () => {
    const weekdayLate = validateOperatingHours(
      parseWITAToUtc("2026-12-08", "20:30"),
      parseWITAToUtc("2026-12-08", "22:30")
    );
    expect(weekdayLate.valid).toBe(false);

    const saturdayLate = validateOperatingHours(
      parseWITAToUtc("2026-12-12", "21:00"),
      parseWITAToUtc("2026-12-12", "23:00")
    );
    expect(saturdayLate.valid).toBe(true);
  });

  it("formats Rupiah, duration, and Indonesian phone numbers consistently", () => {
    expect(formatRupiah(50000)).toBe("Rp50.000");
    expect(formatDurasi(95)).toBe("1j 35m");
    expect(formatDurasi(120)).toBe("2 Jam");
    expect(normalizePhone("+62812-5400-8812")).toEqual({
      normalized: "6281254008812",
      display: "0812-5400-8812",
      waNumber: "6281254008812",
    });
  });

  it("enforces hourly reservation durations and supports multi-table + notes schema", async () => {
    const { createReservationSchema } = await import("@/lib/validators/schemas");

    const invalid30 = createReservationSchema.safeParse({
      customerId: "cust-1",
      tableIds: ["tbl-1"],
      date: "2026-12-20",
      startTime: "14:00",
      durationMinutes: 90,
    });
    expect(invalid30.success).toBe(false);

    const validMulti = createReservationSchema.safeParse({
      customerId: "cust-1",
      tableIds: ["tbl-1", "tbl-2"],
      date: "2026-12-20",
      startTime: "14:00",
      durationMinutes: 120,
      notes: "Rombongan keluarga, 2 meja bersebelahan",
    });
    expect(validMulti.success).toBe(true);
    if (validMulti.success) {
      expect(validMulti.data.tableIds).toEqual(["tbl-1", "tbl-2"]);
      expect(validMulti.data.notes).toBe("Rombongan keluarga, 2 meja bersebelahan");
    }
  });
});
