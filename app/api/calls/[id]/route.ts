import { getStore } from "@/lib/db";
import { errorJson, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return errorJson("Invalid id", 400);
  const store = getStore();
  const session = await store.getSession(id);
  if (!session) return errorJson("Not found", 404);
  const [turns, flags, outcome, artifacts, customer] = await Promise.all([
    store.listTurns(id), store.listFlags(id), store.getOutcome(id), store.sessionArtifacts(id),
    session.customerId ? store.getCustomer(session.customerId) : Promise.resolve(null),
  ]);
  const s = { ...session, callerIpHash: undefined };
  return json({
    session: s, turns, flags, outcome, artifacts,
    customer: customer ? { name: customer.fullName.split(" ")[0] + " " + (customer.fullName.split(" ")[1]?.charAt(0) ?? "") + ".", riskBand: customer.riskBand } : null,
  });
});
