import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readMetric } from "../shared/traffic.js";

// The public build flag alone cannot enable hosted writes. Require a separate,
// matching server target so a production configuration cannot run in a preview.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  if (req.method !== "POST") return res.status(405).end();
  const target = process.env.HANDOUT_METRICS_ENV;
  if (process.env.VITE_HANDOUT_METRICS !== "true" ||
      (target !== "production" && target !== "preview") ||
      process.env.VERCEL_ENV !== target) return res.status(204).end();
  const m = readMetric(req.headers, req.body);
  if (!m) return res.status(400).end();
  try {
    const { supabase, usingServiceRole } = await import("./_supabase.js");
    if (!usingServiceRole) return res.status(503).end();
    const { error } = await supabase.rpc("increment_handout_reach", {
      p_action: m.action, p_source: m.source, p_place: m.place, p_milestone: m.milestone,
    });
    return res.status(error ? 503 : 204).end();
  } catch {
    return res.status(503).end();
  }
}
