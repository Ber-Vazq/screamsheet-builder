import { z } from "zod";
import type { Artifact } from "./artifact.js";
import type { Summary } from "./library.js";

// Private workspace data. Never included in shared artifact payloads.
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const label = z.string().max(180);
const text = z.string().max(2048);
const directoryEntry = z.object({
  id: key,
  alias: label,
  name: label,
  contact: label,
  faction: label,
  portrait: label,
  kind: z.enum(["NPC", "Organization", "Brand"]),
  notes: text,
  color: label,
});
export const profileSchema = z.object({
  id: key,
  name: label,
  world: label,
  city: label,
  date: label,
  outlet: label,
  tagline: label,
  accent: label,
  logo: label,
  session: label,
  variables: z.record(label, text),
  directory: z.array(directoryEntry).max(500),
  columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  archive: key.optional(),
});
export const tagSchema = z.object({
  campaign: label.optional(),
  session: label.optional(),
  starred: z.boolean().optional(),
  profile: label.optional(),
});
export const deskSchema = z.object({
  profiles: z.array(profileSchema).max(200),
  active: label,
  tags: z.record(key, tagSchema),
  order: z.array(key),
  board: label,
});
export type Campaign = z.infer<typeof profileSchema>;
export type Contact = z.infer<typeof directoryEntry>;
export type Tag = z.infer<typeof tagSchema>;
export type Desk = z.infer<typeof deskSchema>;
export const emptyDesk = (): Desk => ({
  profiles: [],
  active: "",
  tags: {},
  order: [],
  board: "",
});
export type Entry = {
  slot: string;
  label: string;
  version: number;
  payload?: unknown;
};
export type Revision = { id: string; label: string; stamp: number };
// Short, optional text previews only. Never include image data on the dashboard.
export type Recent = Summary & {
  modified: number;
  heading?: string;
  excerpt?: string;
};
export type Workspace = {
  desk: Desk;
  version: number;
  resources: Entry[];
  stages: Record<string, number>;
  trash: { id: string; title: string; stamp: number }[];
  recent: Recent[];
};
export const emptyWorkspace = (): Workspace => ({
  desk: emptyDesk(),
  version: 0,
  resources: [],
  stages: {},
  trash: [],
  recent: [],
});
export const resourceKey = z.string().regex(/^(asset|template)_[\w-]{1,80}$/);
export const studioCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open") }),
  z.object({
    action: z.literal("desk"),
    version: z.number().int().min(0),
    payload: deskSchema,
  }),
  z.object({
    action: z.literal("resource"),
    slot: resourceKey,
    label: label.min(1),
    payload: z.union([
      z.string().regex(/^data:image\/(jpeg|png|gif|webp);base64,/),
      z
        .object({
          type: z.enum(["sheet", "textThread", "emailThread"]),
          template: label,
          title: z.string(),
        })
        .passthrough(),
    ]),
  }),
  z.object({ action: z.literal("read"), slot: resourceKey }),
  z.object({ action: z.literal("remove"), slot: resourceKey }),
  z.object({ action: z.literal("history"), id: key }),
  z.object({ action: z.literal("snapshot"), id: key }),
  z.object({
    action: z.literal("checkpoint"),
    id: key,
    label: label.trim().min(1),
  }),
  z.object({ action: z.literal("recover"), id: key }),
  z.object({ action: z.literal("purge"), id: key }),
  z.object({
    action: z.literal("stage"),
    id: key,
    mode: z.enum(["queue", "private", "public"]),
  }),
  z.object({
    action: z.literal("release"),
    id: key,
    board: key,
    group: label.optional(),
    heading: label.optional(),
  }),
  z.object({ action: z.literal("cue"), id: key.nullable(), board: key }),
]);
export type StudioCommand = z.infer<typeof studioCommand>;

export function variables(c?: Campaign): Record<string, string> {
  if (!c) return {};
  const out: Record<string, string> = {
    "campaign.name": c.name,
    "campaign.date": c.date,
    date: c.date,
    city: c.city,
    location: c.city,
    session: c.session,
    outlet: c.outlet,
    ...c.variables,
  };
  for (const person of c.directory) {
    if (!/^[\w.]+$/.test(person.alias)) continue;
    out[person.alias] = person.name;
    for (const k of ["name", "contact", "faction"] as const)
      out[person.alias + "." + k] = person[k];
  }
  return out;
}
export function docPath(item: Pick<Artifact, "type" | "template">) {
  return (
    "/build/" +
    (item.type === "sheet"
      ? ""
      : item.type === "emailThread"
        ? "email/"
        : "text/") +
    encodeURIComponent(item.template)
  );
}
