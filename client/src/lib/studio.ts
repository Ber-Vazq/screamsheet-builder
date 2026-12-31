import { createStore, del, entries, set } from "idb-keyval";
import type { Artifact } from "@shared/artifact";
import { nanoid } from "nanoid";
import { z } from "zod";
import {
  normalizeEmailMessages,
  normalizeEmailSettings,
  normalizeTextMessages,
  normalizeTextSettings,
  validateThreadPayload,
} from "@shared/threadCodec";

const shelf = createStore("handout-studio-v1", "templates");
export type Snapshot = {
  id: string;
  name: string;
  savedAt: number;
  item: Artifact;
};
export const listSnapshots = async () =>
  (await entries<string, Snapshot>(shelf))
    .map(([, v]) => v)
    .sort((a, b) => b.savedAt - a.savedAt);
export const removeSnapshot = (id: string) => del(id, shelf);
export function detached(a: Artifact): Artifact {
  return {
    ...a,
    id: "",
    shareSlug: "",
    gmKeyScoped: false,
    createdAt: null,
    updatedAt: null,
  };
}
export function saveSnapshot(a: Artifact, name: string) {
  const id = nanoid();
  return set(id, { id, name, savedAt: Date.now(), item: detached(a) }, shelf);
}
export function downloadBackup(a: Artifact) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ handout: 1, item: detached(a) })], {
      type: "application/json",
    }),
  );
  link.download =
    (a.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 64) || "handout") + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
const str = z.string();
const side = z.union([
  z.object({ kind: z.literal("text"), content: str }),
  z.object({ kind: z.literal("image"), src: str, caption: str }),
]);
const block = z
  .object({
    id: str.min(1),
    type: z.enum([
      "headline",
      "byline",
      "paragraph",
      "image",
      "pullquote",
      "ad",
      "sidebar",
      "brief",
      "divider",
      "two-column",
    ]),
    text: str.optional(),
    author: str.optional(),
    dateline: str.optional(),
    src: str.optional(),
    caption: str.optional(),
    attribution: str.optional(),
    heading: str.optional(),
    releasedAt: z.number().optional(),
    format: str.optional(),
    group: str.optional(),
    sponsor: str.optional(),
    textColor: str.optional(),
    bgColor: str.optional(),
    bgImage: str.optional(),
    position: str.optional(),
    size: str.optional(),
    left: side.optional(),
    right: side.optional(),
    colSpan: z.number().optional(),
    crop: z.number().optional(),
    tone: str.optional(),
    zoom: z.number().optional(),
    rotate: z.number().optional(),
    focusX: z.number().optional(),
    brightness: z.number().optional(),
    contrast: z.number().optional(),
    frame: z.number().optional(),
    visibility: z.enum(["hidden", "sealed"]).optional(),
    page: str.optional(),
  })
  .refine((b) => b.type !== "two-column" || (b.left && b.right));
const sheet = z.object({
  branding: z.object({
    outlet: str,
    tagline: str,
    accent: str,
    headerBg: str,
    headerText: str,
    logoStyle: z.enum(["nct", "optic", "text", "custom-image"]),
    logoSrc: str.optional(),
    paper: z.boolean().optional(),
  }),
  settings: z.object({
    clock: str,
    categories: z.array(str),
    activeCategory: str,
    showNav: z.boolean(),
    ticker: str,
    columns: z.number().int().min(1).max(3),
    hideStatus: z.boolean().optional(),
    showAttribution: z.boolean().optional(),
    pages: z
      .array(
        z.object({
          id: str,
          columns: z.number().int().min(1).max(3),
          margin: z.number().min(0).max(100),
        }),
      )
      .min(1)
      .max(40)
      .optional(),
    repeatHeader: z.boolean().optional(),
    footer:str.optional(),
    numberPages: z.boolean().optional(),
    effect: str.optional(),
    effectText:str.optional(),
    intensity: z.number().optional(),
  }),
  blocks: z.array(block).max(500),
});
export async function importBackup(file: File): Promise<Artifact> {
  if (file.size > 12_000_000) throw Error("Choose a backup under 12 MB.");
  return parseBackup(JSON.parse(await file.text()));
}
export function parseBackup(value: unknown): Artifact {
  const { item: a } = z
    .object({
      handout: z.literal(1),
      item: z
        .object({
          title: str,
          template: str,
          type: z.enum(["sheet", "textThread", "emailThread"]),
        })
        .passthrough(),
    })
    .parse(value);
  const base = {
    title: a.title,
    template: a.template,
    id: "",
    shareSlug: "",
    gmKeyScoped: false,
    createdAt: null,
    updatedAt: null,
    version: 1 as const,
  };
  if (a.type === "sheet") {
    const data = sheet.parse(a);
    if (new Set(data.blocks.map((b) => b.id)).size !== data.blocks.length)
      throw Error("Duplicate blocks");
    if (
      data.settings.pages &&
      new Set(data.settings.pages.map((p) => p.id)).size !==
        data.settings.pages.length
    )
      throw Error("Duplicate pages");
    return { ...base, type: "sheet", ...data } as Artifact;
  }
  if (validateThreadPayload(a.type, { settings: a, blocks: a.messages }))
    throw Error("Invalid messages");
  return a.type === "textThread"
    ? {
        ...base,
        type: a.type,
        ...normalizeTextSettings(a),
        messages: normalizeTextMessages(a.messages),
      }
    : {
        ...base,
        type: a.type,
        ...normalizeEmailSettings(a),
        messages: normalizeEmailMessages(a.messages),
      };
}

// Resolve only visible prose, never routing IDs, URLs, colours or addresses.
const prose = new Set([
  "footer","effectText",
  "title",
  "text",
  "heading",
  "attribution",
  "sponsor",
  "outlet",
  "tagline",
  "author",
  "dateline",
  "ticker",
  "caption",
  "content",
  "name",
  "headerTitle",
  "headerSubtitle",
  "subject",
  "body",
  "fromName",
  "quoted",
  "classification",
  "sentAt",
]);
export function resolveFields(a: Artifact, values: Record<string, string>) {
  return JSON.parse(
    JSON.stringify(a, (k, v) =>
      prose.has(k) && typeof v === "string"
        ? v.replace(/\{\{([\w.]+)\}\}/g, (match, key) =>
            Object.hasOwn(values, key) && values[key] ? values[key] : match,
          )
        : v,
    ),
  ) as Artifact;
}
