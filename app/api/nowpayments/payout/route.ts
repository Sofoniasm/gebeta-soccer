/**
 * POST /api/nowpayments/payout — NOWPayments tells us a payout changed.
 * The message is only a nudge: the status is read back from NOWPayments before anything changes.
 */
import { NextResponse, type NextRequest } from "next/server";
import { verifyNowPaymentsSignature } from "@/lib/crypto-pay";
import { sweepPayouts } from "@/lib/usdt-payout";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { id?: unknown; batch_withdrawal_id?: unknown };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 });
  }
  if (!verifyNowPaymentsSignature(body, req.headers.get("x-nowpayments-sig"), process.env.NOWPAYMENTS_IPN_SECRET)) {
    return NextResponse.json({ ok: false, error: "bad signature" }, { status: 401 });
  }
  const batch = String(body.batch_withdrawal_id ?? body.id ?? "");
  if (batch) await sweepPayouts(batch);
  return NextResponse.json({ ok: true });
}
