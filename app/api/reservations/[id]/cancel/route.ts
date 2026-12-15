import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { cancelReservationSchema } from "@/lib/validators/schemas";
import {
  CancellationError,
  directCancelReservation,
} from "@/lib/services/cancellation-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("reservation:cancel");
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = cancelReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Alasan pembatalan wajib diisi." },
        { status: 400 }
      );
    }

    const reservation = await directCancelReservation({
      reservationId: id,
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      reason: parsed.data.reason,
    });

    return NextResponse.json({ reservation });
  } catch (err) {
    if (err instanceof CancellationError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Gagal membatalkan reservasi." },
      { status: 500 }
    );
  }
}
