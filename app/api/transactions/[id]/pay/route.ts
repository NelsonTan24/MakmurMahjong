import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { payTransactionSchema } from "@/lib/validators/schemas";
import { payTransactionAtomic, TransactionError } from "@/lib/services/transaction-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("transaction:pay");
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = payTransactionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pembayaran tidak valid." },
        { status: 400 }
      );
    }

    const updated = await payTransactionAtomic({
      transactionId: id,
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      ...parsed.data,
    });

    return NextResponse.json({ transaction: updated });
  } catch (err) {
    if (err instanceof TransactionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Gagal memproses pembayaran." },
      { status: 500 }
    );
  }
}
