import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabase } from "./_supabase.js";
import { studioCommand } from "../shared/studio.js";
import { ownerHeader } from "../shared/publicHandout.js";
import { decodeRow } from "./_artifacts.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).end();
  const owner = ownerHeader(req.headers["x-gm-key"]);
  if (!owner)
    return res.status(403).json({ error: "Unlock a GM library first." });
  const cmd = studioCommand.safeParse(req.body);
  if (!cmd.success)
    return res.status(400).json({ error: "Invalid workspace action." });
  const { data, error } = await supabase.rpc("studio_command", {
    p_owner: owner,
    p_cmd: cmd.data,
  });
  if (error) {
    if (error.code === "P0002")
      return res.status(404).json({ error: "Not found" });
    if (error.code === "40001")
      return res
        .status(409)
        .json({ error: "Workspace changed. Refresh before applying changes." });
    return res
      .status(503)
      .json({ error: "Studio unavailable. Check the database migration." });
  }
  if (cmd.data.action === "snapshot") {
    const item = decodeRow(data, "studio snapshot");
    return item
      ? res.json({ ...item, gmKeyScoped: true })
      : res.status(500).end();
  }
  return res.json(data);
}
