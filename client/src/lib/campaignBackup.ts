import { nanoid } from "nanoid";
import { z } from "zod";
import type { Artifact } from "@shared/artifact";
import { buildWritePayload } from "@shared/writeMetadata";
import {
  profileSchema,
  resourceKey,
  tagSchema,
  studioCommand,
  type Workspace,
  type Tag,
} from "@shared/studio";
import { apiRequest } from "./queryClient";
import { getGmKey } from "./gmKey";
import { detached, parseBackup } from "./studio";
import {
  libraryItems,
  library,
  studio,
  modifyDesk,
  ownerRead,
  resource,
  invalidate,
  cacheHandout,
} from "./workspace";

const id = z.string().regex(/^[\w-]{1,100}$/);
const archiveSchema = z.object({
  campaignBackup: z.literal(1),
  profile: profileSchema,
  documents: z.array(
    z.object({ id, item: z.unknown(), tag: tagSchema, queued: z.boolean() }),
  ),
  order: z.array(id),
  files: z.array(
    z.object({
      slot: resourceKey,
      label: z.string().min(1).max(180),
      payload: z.unknown(),
    }),
  ),
});
export async function exportCampaign(
  owner: string,
  profile: string,
  includeShelf: boolean,
  report: (s: string) => void,
) {
  const { desk, stages, resources } = await studio<Workspace>(
    { action: "open" },
    owner,
  );
  const c = desk.profiles.find((p) => p.id === profile);
  if (!c) throw Error("Select a campaign before exporting.");
  const rows = (await libraryItems(owner)).filter((x) => {
    const t = desk.tags[x.id];
    return (
      x.id === c.archive ||
      t?.profile === profile ||
      (!t?.profile && t?.campaign === c.name)
    );
  });
  const documents = [];
  const docIds = new Set(rows.map((x) => x.id));
  for (const row of rows) {
    report(
      "Collecting handout " +
        (documents.length + 1) +
        " of " +
        rows.length +
        "…",
    );
    const item = detached(await ownerRead(row.id, owner));
    if (item.type === "sheet" && item.template === "session-index") {
      item.blocks = item.blocks.filter(
        (b) => b.type === "brief" && docIds.has(b.text),
      );
      item.settings = { ...item.settings, onStage: null };
    }
    documents.push({
      id: row.id,
      tag: desk.tags[row.id] || {},
      queued: stages[row.id] > 0,
      item,
    });
  }
  const files = [];
  const used = new Set([c.logo, ...c.directory.map((p) => p.portrait)]);
  for (const f of resources.filter((f) => used.has(f.slot) || includeShelf)) {
    const payload = await resource<Artifact | string>(f.slot, owner);
    files.push({
      slot: f.slot,
      label: f.label,
      payload: typeof payload === "string" ? payload : detached(payload),
    });
  }
  const backup = archiveSchema.parse({
    campaignBackup: 1,
    profile: c,
    documents,
    files,
    order: desk.order.filter((k) => docIds.has(k)),
  });
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  if (blob.size > 125_000_000)
    throw Error(
      "Campaign exceeds 125 MB. Try exporting without the shared shelf.",
    );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download =
    (c.name.replace(/[^\w-]+/g, "-") || "campaign") + ".campaign.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
export function parseCampaign(value: unknown) {
  const { documents, files, ...pack } = archiveSchema.parse(value);
  if (
    new Set(documents.map((d) => d.id)).size !== documents.length ||
    new Set(files.map((f) => f.slot)).size !== files.length
  )
    throw Error("Duplicate IDs in campaign backup.");
  const assets = files.map((f) => {
    const payload = f.slot.startsWith("asset_")
      ? z.string().parse(f.payload)
      : { ...parseBackup({ handout: 1, item: f.payload }) };
    const action = studioCommand.parse({
      action: "resource",
      label: f.label,
      slot: f.slot,
      payload,
    });
    if (new Blob([JSON.stringify(action)]).size > 4_000_000)
      throw Error("Library file exceeds 4 MB.");
    return { ...f, payload };
  });
  const docs = documents.map((d) => {
    const item = parseBackup({ handout: 1, item: d.item });
    if (
      !item.title ||
      !id.safeParse(item.template).success ||
      (item.template === "session-index" && item.type !== "sheet")
    )
      throw Error("Invalid title or template.");
    if (new Blob([JSON.stringify(item)]).size > 4_000_000)
      throw Error("A handout exceeds 4 MB.");
    return { ...d, item };
  });
  return { ...pack, files: assets, documents: docs };
}
export async function importCampaign(
  file: File,
  owner: string,
  report: (s: string) => void,
) {
  if (file.size > 125_000_000) throw Error("Choose a backup under 125 MB.");
  const pack = parseCampaign(JSON.parse(await file.text()));
  if (
    !confirm(
      "Import “" +
        pack.profile.name +
        "” as a new campaign with " +
        pack.documents.length +
        " private handouts and " +
        pack.files.length +
        " library files?",
    )
  )
    return false;
  const check = () => {
    if (!owner || getGmKey() !== owner || !navigator.onLine)
      throw Error("Reconnect with the same GM key first.");
  };
  const profile = {
    ...pack.profile,
    id: nanoid(),
    archive: undefined as string | undefined,
  };
  const slots = new Map<string, string>(),
    ids = new Map<string, string>();
  const tags: Record<string, Tag> = {};
  // Validate the entire payload first, then only create new, held rows. An
  // interrupted upload can leave private copies, never rewrite an existing ID.
  try {
    for (const f of pack.files) {
      check();
      const slot =
        (f.slot.startsWith("asset_") ? "asset_" : "template_") + nanoid();
      await studio(
        { action: "resource", slot, payload: f.payload, label: f.label },
        owner,
      );
      slots.set(f.slot, slot);
    }
    profile.logo = slots.get(profile.logo) || "";
    profile.directory = profile.directory.map((p) => ({
      ...p,
      id: nanoid(),
      portrait: slots.get(p.portrait) || "",
    }));
    const ordered = pack.documents
      .slice()
      .sort(
        (a, b) =>
          Number(a.item.template === "session-index") -
          Number(b.item.template === "session-index"),
      );
    for (const d of ordered) {
      check();
      report(
        "Importing handout " + (ids.size + 1) + " of " + ordered.length + "…",
      );
      const item = d.item;
      const board = item.template === "session-index";
      if (item.type === "sheet" && board) {
        item.blocks = item.blocks.flatMap((b) => {
          if (b.type !== "brief") return [];
          const id = ids.get(b.text);
          // Keep the GM's archive history, but all imported links start held.
          // Reopening the archive must not disclose their labels before release.
          return id
            ? [{ ...b, text: id, id, visibility: "hidden" as const }]
            : [];
        });
        item.settings.onStage = null;
      }
      const saved: Artifact = await (
        await apiRequest("POST", library, {
          ...buildWritePayload(item, "v1"),
          held: true,
          ownerKey: owner,
        })
      ).json();
      ids.set(d.id, saved.id);
      if (board && pack.profile.archive === d.id) profile.archive = saved.id;
      tags[saved.id] = { ...d.tag, profile: profile.id };
      if (d.queued && !board)
        await studio({ action: "stage", mode: "queue", id: saved.id }, owner);
      await cacheHandout(owner, saved);
    }
    await modifyDesk((d) => {
      let suffix = 1;
      const base = profile.name.slice(0, 160);
      while (d.profiles.some((p) => p.name === profile.name))
        profile.name = base + " (import " + suffix++ + ")";
      for (const t of Object.values(tags)) t.campaign = profile.name;
      return {
        ...d,
        profiles: [...d.profiles, profile],
        active: profile.id,
        tags: { ...d.tags, ...tags },
        order: [...d.order, ...pack.order.flatMap((i) => ids.get(i) || [])],
      };
    }, owner);
    return true;
  } catch (err) {
    if (ids.size || slots.size)
      throw Error(
        "Import interrupted. " +
          ids.size +
          " private handouts and " +
          slots.size +
          " files were created. Review your library before retrying.",
      );
    throw err;
  } finally {
    await invalidate(owner);
  }
}
