import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { BookingError, checkAvailabilityAndPrice } from "@/lib/services/reservation-service";

const checkSchema = z
  .object({
    tableId: z.string().min(1).optional(),
    tableIds: z.array(z.string().min(1)).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    durationMinutes: z.coerce
      .number()
      .int()
      .min(60, "Durasi minimal 1 jam.")
      .max(720, "Durasi maksimal 12 jam.")
      .refine((v) => v % 60 === 0, "Durasi harus kelipatan 1 jam."),
    excludeReservationId: z.string().optional(),
  })
  .refine((d) => (d.tableIds && d.tableIds.length > 0) || Boolean(d.tableId), {
    message: "Minimal satu meja wajib dipilih.",
  });

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("reservation:read");
  if (!auth.ok) return auth.response;

  try {
    const body: unknown = await req.json();
    const parsed = checkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Parameter pengecekan jadwal tidak lengkap.",
        },
        { status: 400 }
      );
    }
    const result = await checkAvailabilityAndPrice(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memeriksa ketersediaan meja." },
      { status: 500 }
    );
  }
}
