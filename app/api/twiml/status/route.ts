import { after } from "next/server";
import { analyseSession } from "@/lib/agent/postcall";
import { finaliseSession } from "@/lib/agent/session";
import { getStore } from "@/lib/db";
import { getAnalysisRouter } from "@/lib/runtime";
import { forbidden, readTwilioForm } from "@/lib/twilio/signature";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FINAL = new Set(["completed", "busy", "failed", "no-answer", "canceled"]);

/** Call status callback → finalise the session and run post-call analysis in the background. */
export async function POST(req: Request) {
  const { ok, params } = await readTwilioForm(req);
  if (!ok) return forbidden();
  if (!FINAL.has(params.CallStatus ?? "")) return new Response(null, { status: 204 });
  const store = getStore();
  const session = params.CallSid ? await store.getSessionByCallSid(params.CallSid) : null;
  if (session) {
    const dur = params.CallDuration ? parseInt(params.CallDuration, 10) : undefined;
    await finaliseSession(store, session, session.endReason ?? params.CallStatus, Number.isFinite(dur) ? dur : undefined);
    if (dur && session.endedAt) await store.updateSession(session.id, { durationS: dur });
    after(() => analyseSession(store, getAnalysisRouter(), session.id).catch((e) => console.error("[postcall]", e?.message)));
  }
  return new Response(null, { status: 204 });
}
