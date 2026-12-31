import { nanoid } from "nanoid";
import { sqlite as sql } from "./storage";
import {
  emptyWorkspace,
  type StudioCommand,
  type Entry,
  type Workspace,
} from "@shared/studio";
import {
  deserializeStoredRecord,
  type StoredRecord,
} from "@shared/artifactCodec";
import { summaryPage } from "@shared/library";

// Mirrors supabase/migrations/20261231000100_studio.sql.
const snapshot = (row: string) =>
  "json_object(" +
  [
    "id",
    "title",
    "template",
    "branding",
    "settings",
    "blocks",
    "created_at",
    "updated_at",
    "schema_version",
    "artifact_type",
  ]
    .map((k) => "'" + k + "'," + row + "." + k)
    .join(",") +
  ")";
sql.exec(`
 CREATE TABLE IF NOT EXISTS studio_entries (
   owner_key TEXT NOT NULL, slot TEXT NOT NULL, label TEXT NOT NULL,
   version INTEGER NOT NULL, payload TEXT NOT NULL,PRIMARY KEY(owner_key,slot));
 CREATE TABLE IF NOT EXISTS studio_revisions (
   id TEXT PRIMARY KEY,owner_key TEXT NOT NULL, sheet_id TEXT NOT NULL,
   stamp INTEGER NOT NULL,label TEXT NOT NULL, snapshot TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS studio_history ON studio_revisions(owner_key,sheet_id,stamp DESC);
 CREATE INDEX IF NOT EXISTS studio_recent ON screamsheets(owner_key,coalesce(updated_at,created_at) DESC) WHERE trashed_at IS NULL;
 CREATE TRIGGER IF NOT EXISTS withdraw_handout AFTER UPDATE OF embargo,trashed_at ON screamsheets
 WHEN new.template!='session-index' AND new.owner_key IS NOT NULL AND old.embargo IS NULL AND (new.embargo IS NOT NULL OR new.trashed_at IS NOT NULL)
 BEGIN
   UPDATE screamsheets SET
     blocks=(SELECT json_group_array(json(CASE WHEN m.value->>'type'='brief' AND m.value->>'text'=new.id
       THEN json_set(m.value,'$.visibility','hidden') ELSE m.value END)) FROM json_each(blocks) m),
     settings=CASE WHEN settings->>'onStage'=new.id THEN json_remove(settings,'$.onStage') ELSE settings END,
     updated_at=max(coalesce(updated_at,created_at)+1,cast(unixepoch('subsec')*1000 as integer))
   WHERE template='session-index' AND owner_key=new.owner_key AND json_valid(blocks) AND json_valid(settings)
     AND EXISTS(SELECT 1 FROM json_each(blocks) b WHERE b.value->>'type'='brief' AND b.value->>'text'=new.id);
 END;
 CREATE TRIGGER IF NOT EXISTS keep_handout_revision BEFORE UPDATE OF title,template,settings,branding,blocks ON screamsheets
 WHEN old.owner_key IS NOT NULL AND old.template!='session-index'
 AND (old.title!=new.title OR old.template!=new.template OR old.settings!=new.settings OR old.branding!=new.branding OR old.blocks!=new.blocks)
 BEGIN
  INSERT INTO studio_revisions VALUES(lower(hex(randomblob(16))),old.owner_key,old.id,coalesce(old.updated_at,old.created_at),'',${snapshot("old")});
  DELETE FROM studio_revisions WHERE id IN (
    SELECT id FROM studio_revisions WHERE owner_key=old.owner_key AND sheet_id=old.id AND label='' ORDER BY stamp DESC,id DESC LIMIT -1 OFFSET 20);
 END;
`);
export class StudioError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const missing = (): never => {
  throw new StudioError(404, "Not found");
};
const conflict = (): never => {
  throw new StudioError(
    409,
    "Workspace changed. Refresh before applying changes.",
  );
};
function operate(owner: string, c: StudioCommand) {
  const now = Date.now();
  const row = (id: string): StoredRecord =>
    (sql
      .prepare(
        "SELECT * FROM screamsheets WHERE owner_key=? AND id=? AND trashed_at IS NULL",
      )
      .get(owner, id) as StoredRecord) || missing();
  const done = { ok: true };
  switch (c.action) {
    case "open": {
      const result = emptyWorkspace();
      const state = sql
        .prepare(
          "SELECT payload,version FROM studio_entries WHERE owner_key=? AND slot='desk'",
        )
        .get(owner) as Entry | undefined;
      if (state) {
        result.desk = JSON.parse(String(state.payload));
        result.version = state.version;
      }
      result.resources = sql
        .prepare(
          "SELECT slot,label,version FROM studio_entries WHERE owner_key=? AND slot!='desk' ORDER BY label",
        )
        .all(owner) as Entry[];
      result.trash = sql
        .prepare(
          "SELECT id,title,trashed_at AS stamp FROM screamsheets WHERE owner_key=? AND trashed_at IS NOT NULL ORDER BY trashed_at DESC",
        )
        .all(owner) as Workspace["trash"];
      const stages = sql
        .prepare(
          "SELECT id,embargo FROM screamsheets WHERE owner_key=? AND trashed_at IS NULL AND embargo IS NOT NULL",
        )
        .all(owner) as { id: string; embargo: number }[];
      result.stages = Object.fromEntries(stages.map((r) => [r.id, r.embargo]));
      const recent = sql
        .prepare(
          `SELECT id,title,template,artifact_type,created_at,coalesce(updated_at,created_at) AS modified,
        substr(coalesce(branding->>'outlet',settings->>'headerTitle',settings->>'subject',''),1,72) AS heading,
        CASE WHEN json_extract(blocks,'$[0].visibility') IS NULL THEN
          substr(coalesce(json_extract(blocks,'$[0].text'),json_extract(blocks,'$[0].body'),''),1,160) ELSE '' END AS excerpt
        FROM screamsheets WHERE owner_key=? AND trashed_at IS NULL AND template!='session-index'
          AND json_valid(branding) AND json_valid(settings) AND json_valid(blocks)
        ORDER BY modified DESC,id DESC LIMIT 6`,
        )
        .all(owner) as (Parameters<typeof summaryPage>[0][number] & {
        modified: number;
        heading: string;
        excerpt: string;
      })[];
      result.recent = summaryPage(recent).items.map((s, i) => ({
        ...s,
        modified: recent[i].modified,
        heading: recent[i].heading,
        excerpt: recent[i].excerpt,
      }));
      return result;
    }
    case "desk":
    case "resource": {
      const slot = c.action === "desk" ? "desk" : c.slot;
      const v = c.action === "desk" ? c.version : 0;
      const body = JSON.stringify(c.payload);
      const changed =
        v === 0
          ? sql
              .prepare("INSERT OR IGNORE INTO studio_entries VALUES(?,?,?,1,?)")
              .run(owner, slot, c.action === "desk" ? "" : c.label, body)
          : sql
              .prepare(
                "UPDATE studio_entries SET payload=?,version=version+1 WHERE owner_key=? AND slot=? AND version=?",
              )
              .run(body, owner, slot, v);
      if (!changed.changes) conflict();
      return { version: v + 1 };
    }
    case "read": {
      const entry = sql
        .prepare(
          "SELECT payload FROM studio_entries WHERE owner_key=? AND slot=?",
        )
        .get(owner, c.slot) as Entry;
      return entry ? { payload: JSON.parse(String(entry.payload)) } : missing();
    }
    case "remove":
      sql
        .prepare("DELETE FROM studio_entries WHERE owner_key=? AND slot=?")
        .run(owner, c.slot);
      return done;
    case "history":
      return sql
        .prepare(
          "SELECT id,label,stamp FROM studio_revisions WHERE owner_key=? AND sheet_id=? ORDER BY stamp DESC,id DESC",
        )
        .all(owner, c.id);
    case "snapshot": {
      const version = sql
        .prepare(
          "SELECT snapshot FROM studio_revisions WHERE id=? AND owner_key=?",
        )
        .get(c.id, owner) as { snapshot: string };
      return version
        ? {
            ...deserializeStoredRecord(JSON.parse(version.snapshot)),
            gmKeyScoped: true,
          }
        : missing();
    }
    case "checkpoint": {
      row(c.id);
      sql
        .prepare(
          `INSERT INTO studio_revisions SELECT ?,owner_key,id,?,?,${snapshot("s")} FROM screamsheets s WHERE owner_key=? AND id=?`,
        )
        .run(nanoid(), now, c.label, owner, c.id);
      return done;
    }
    case "recover":
      if (
        !sql
          .prepare(
            "UPDATE screamsheets SET trashed_at=NULL,embargo=0,updated_at=? WHERE owner_key=? AND id=? AND trashed_at IS NOT NULL",
          )
          .run(now, owner, c.id).changes
      )
        missing();
      return done;
    case "purge":
      if (
        !sql
          .prepare(
            "DELETE FROM screamsheets WHERE owner_key=? AND id=? AND trashed_at IS NOT NULL",
          )
          .run(owner, c.id).changes
      )
        missing();
      sql
        .prepare(
          "DELETE FROM studio_revisions WHERE owner_key=? AND sheet_id=?",
        )
        .run(owner, c.id);
      return done;
    case "stage": {
      const embargo =
        c.mode === "queue" ? now : c.mode === "private" ? 0 : null;
      if (
        !sql
          .prepare(
            "UPDATE screamsheets SET embargo=? WHERE owner_key=? AND id=? AND trashed_at IS NULL AND (template!='session-index' OR ?='public')",
          )
          .run(embargo, owner, c.id, c.mode).changes
      )
        missing();
      return { embargo };
    }
    case "cue":
    case "release": {
      const archiveRow = row(c.board);
      if (archiveRow.embargo != null) return missing();
      const archive = deserializeStoredRecord(archiveRow);
      if (archive.type !== "sheet" || archive.template !== "session-index")
        return missing();
      const listed = archive.blocks.some(
        (b) => b.type === "brief" && b.text === c.id && !b.visibility,
      );
      if (c.action === "release") {
        const next = row(c.id);
        if (next.template === "session-index") return missing();
        sql
          .prepare(
            "UPDATE screamsheets SET embargo=NULL WHERE id=? AND owner_key=?",
          )
          .run(c.id, owner);
        if (!listed) {
          const old = archive.blocks.findIndex(
            (b) => b.type === "brief" && b.text === c.id,
          );
          const previous =
            old < 0 ? undefined : archive.blocks.splice(old, 1)[0];
          const name =
            previous?.type === "brief"
              ? previous.heading
              : "Handout " + (archive.blocks.length + 1);
          archive.blocks.push({
            id: c.id,
            type: "brief",
            heading: c.heading || name,
            text: c.id,
            releasedAt: now,
            format: String(next.artifact_type || "sheet"),
            group: c.group || "",
          });
        }
      } else if (c.id && (!listed || row(c.id).embargo != null))
        return missing();
      archive.settings.onStage = c.id;
      sql
        .prepare(
          "UPDATE screamsheets SET blocks=?,settings=?,updated_at=max(?,coalesce(updated_at,created_at)+1) WHERE id=? AND owner_key=?",
        )
        .run(
          JSON.stringify(archive.blocks),
          JSON.stringify(archive.settings),
          now,
          c.board,
          owner,
        );
      return done;
    }
  }
}
export const studio = sql.transaction(operate);
