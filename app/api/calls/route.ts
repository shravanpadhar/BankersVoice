import { z } from "zod";
import { getStore } from "@/lib/db";
import { errorJson, json, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

const q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  persona: z.enum(["priya", "arjun", "meera", "rao", "greeter"]).optional(),
  mode: z.enum(["voice", "text"]).optional(),
  search: z.string().max(60).optional(),
});

export const GET = safe(async (req: Request) => {
  const p = q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return errorJson("Invalid query", 400);
  const { page, pageSize, persona, mode, search } = p.data;
  const r = await getStore().listSessions({ limit: pageSize, offset: (page - 1) * pageSize, personaId: persona, mode, search: search || undefined });
  return json({ ...r, page, pageSize, items: r.items.map((it) => ({ ...it, callerIpHash: undefined })) });
});
