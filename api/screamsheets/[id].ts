import type { VercelRequest, VercelResponse } from "@vercel/node";
import { supabase, TABLE } from "../_supabase.js";
import { decodeRow, decodeWritten } from "../_artifacts.js";
import {
  parseWriteMetadata,
  metadataColumns,
  WriteMetadataError,
  writeType,
  typeChangeError,
  type WriteMetadata,
} from "../../shared/writeMetadata.js";
import { validateThreadPayload } from "../../shared/threadCodec.js";
import { withheld,publicHandout,ownerHeader } from "../../shared/publicHandout.js";

function getOwner(req: VercelRequest): string {
  const raw = Array.isArray(req.query.owner) ? req.query.owner[0] : req.query.owner;
  return ownerHeader(req.headers?.["x-gm-key"])||(raw ?? "").trim();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control","private, no-store");
  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!id) return res.status(400).json({ error: "Missing id" });

  // GET /api/screamsheets/:id -> read a shared screamsheet
  if (req.method === "GET") {
    if(req.query.watch==="1"){
      const {data,error}=await supabase.from(TABLE).select("created_at,updated_at,embargo,trashed_at").eq("id",id).maybeSingle();
      if(error)return res.status(503).json({error:"Unable to check handout."});
      if(!data||withheld(data))return res.status(404).json({error:"Not found"});
      return res.status(200).json({stamp:data.updated_at??data.created_at});
    }
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) return res.status(500).json({ error: error.message });
    const owner=ownerHeader(req.headers["x-gm-key"]);
    if (!data||withheld(data,owner)) return res.status(404).json({ error: "Not found" });
    const artifact = decodeRow(data, "GET /api/screamsheets/:id");
    if (!artifact) return res.status(500).json({ error: "This screamsheet could not be read." });
    return res.status(200).json(owner&&owner===data.owner_key?artifact:publicHandout(artifact));
  }

  // PUT /api/screamsheets/:id?owner=KEY -> update in place, only if the GM key matches.
  if (req.method === "PUT") {
    const owner = getOwner(req);
    if (!owner) return res.status(403).json({ error: "A GM key is required to update." });

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const { title, template, branding, settings, blocks } = body ?? {};
    if (!title || !template || !branding || !settings || !Array.isArray(blocks)) {
      return res.status(400).json({ error: "Invalid screamsheet payload" });
    }
    // Phase 5: metadata is only ever added (legacy -> v1), never cleared. A
    // payload without metadata (old client, Release A) leaves the columns alone.
    let meta: WriteMetadata;
    try {
      meta = parseWriteMetadata(body);
    } catch (err) {
      if (err instanceof WriteMetadataError) return res.status(400).json({ error: err.message });
      throw err;
    }
    // Phase 8: type-specific shape checks for text/email threads.
    const problem = validateThreadPayload(writeType(meta), body);
    if (problem) return res.status(400).json({ error: problem });

    // Confirm ownership before writing.
    const { data: existing, error: lookupErr } = await supabase
      .from(TABLE)
      .select("id, owner_key, artifact_type, created_at, updated_at")
      .is("trashed_at",null)
      .eq("id", id)
      .maybeSingle();
    if (lookupErr) return res.status(500).json({ error: lookupErr.message });
    if (!existing) return res.status(404).json({ error: "Not found" });
    if (existing.owner_key !== owner)
      return res.status(403).json({ error: "This screamsheet belongs to a different GM key." });
    // Phase 8: a row never changes type (sheet <-> text thread).
    const conflict = typeChangeError(existing.artifact_type, meta);
    if (conflict) return res.status(409).json({ error: conflict });

    const stamp=Number(existing.updated_at??existing.created_at);
    if(body.expectedAt!=null && body.expectedAt!==stamp)
      return res.status(409).json({error:"A newer version exists. Save a copy or reopen the document."});
    let write = supabase
      .from(TABLE)
      .update({ title, template, branding, settings, blocks, updated_at: Math.max(Date.now(),stamp+1), ...metadataColumns(meta) })
      .eq("id", id)
      .eq("owner_key", owner)
      .is("trashed_at",null);
    if(body.expectedAt!=null)write=existing.updated_at==null?write.is("updated_at",null):write.eq("updated_at",stamp);
    const {data,error}=await write.select().maybeSingle();
    if (error) return res.status(500).json({ error: error.message });
    if(!data)return res.status(409).json({error:"Another change was saved first."});
    return res.status(200).json(decodeWritten(data, "PUT /api/screamsheets/:id"));
  }

  // DELETE /api/screamsheets/:id?owner=KEY -> remove, but only if the GM key matches.
  if (req.method === "DELETE") {
    const owner = getOwner(req);
    if (!owner) return res.status(403).json({ error: "A GM key is required to delete." });

    // Look up the sheet first so we can distinguish "not found" from "not yours".
    const { data: existing, error: lookupErr } = await supabase
      .from(TABLE)
      .select("id, owner_key")
      .eq("id", id)
      .maybeSingle();
    if (lookupErr) return res.status(500).json({ error: lookupErr.message });
    if (!existing) return res.status(404).json({ error: "Not found" });
    if (existing.owner_key !== owner)
      return res.status(403).json({ error: "This screamsheet belongs to a different GM key." });

    const { error } = await supabase
      .from(TABLE)
      .update({trashed_at:Date.now(),embargo:0})
      .eq("id", id)
      .eq("owner_key", owner);
    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ ok: true });
  }

  res.setHeader("Allow", "GET, PUT, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
}
