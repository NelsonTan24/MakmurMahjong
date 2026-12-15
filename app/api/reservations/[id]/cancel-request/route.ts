import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { reviewCancelRequestSchema } from "@/lib/validators/schemas";
import {
  CancellationError,
  reviewCancelRequest,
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
    const parsed = reviewCancelRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data persetujuan tidak valid." },
        { status: 400 }
      );
    }

    const reservation = await reviewCancelRequest({
      reservationId: id,
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      decision: parsed.data.decision,
      note: parsed.data.note,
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
      { error: "Gagal memproses pengajuan pembatalan." },
      { status: 500 }
    );
  }
}
