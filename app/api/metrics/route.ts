import { computeMetrics } from "@/lib/analytics/metrics";
import { getStore } from "@/lib/db";
import { json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = safe(async (req: Request) => {
  const range = new URL(req.url).searchParams.get("range") ?? "7d";
  const days = range === "all" ? 3650 : range === "30d" ? 30 : range === "1d" ? 1 : 7;
  const rows = await getStore().metricsRows(new Date(Date.now() - days * 86400000));
  return json({ range, ...computeMetrics(rows) });
});
