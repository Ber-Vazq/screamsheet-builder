import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// A screamsheet is a saved, shareable in-world news document for a tabletop session.
// Most of the rich content (blocks, branding, settings) lives in JSON columns.
export const screamsheets = sqliteTable("screamsheets", {
  id: text("id").primaryKey(), // nanoid, used as the share slug
  title: text("title").notNull(), // internal title for the GM's library
  template: text("template").notNull(), // template id, e.g. "nct-tech", "augmented-optic", "custom"
  // Branding overrides for custom sheets (name, tagline, colors, logo style)
  branding: text("branding", { mode: "json" }).$type<Branding>().notNull(),
  // Masthead / chrome settings (clock time, active category, ticker)
  settings: text("settings", { mode: "json" }).$type<SheetSettings>().notNull(),
  // Ordered list of content blocks
  blocks: text("blocks", { mode: "json" }).$type<Block[]>().notNull(),
  // Secret GM key that owns this sheet. The library only lists sheets matching
  // the GM's key; players opening a share link never receive this value.
  ownerKey: text("owner_key"),
  createdAt: integer("created_at").notNull(),
  // Phase 4: artifact metadata. NULL on every legacy row and NULL means
  // "legacy sheet, schema version 0" (see shared/artifactCodec.ts).
  // Phase 5: new sheets and copies write artifact_type='sheet', schema_version=1.
  artifactType: text("artifact_type"),
  schemaVersion: integer("schema_version"),
  // Phase 5: epoch ms of the last update. NULL = not edited since Phase 5.
  updatedAt: integer("updated_at"),
});

export type Branding = {
  paper?: boolean;
  outlet: string; // e.g. "NIGHT CITY TODAY"
  tagline: string; // e.g. "NEWS"
  accent: string; // hex highlight color for active tab / rules
  headerBg: string; // hex masthead background
  headerText: string; // hex masthead text
  logoStyle: "nct" | "optic" | "text" | "custom-image";
  logoSrc?: string;// which built-in logo treatment
};

export type SheetSettings = {
  pages?: {id:string;columns:1|2|3;margin:number}[];
  repeatHeader?:boolean;
  footer?:string;
  numberPages?:boolean;
  effect?:string;
  effectText?:string;
  intensity?:number;
  onStage?:string|null;
  hideStatus?: boolean;
  clock: string; // e.g. "12:00 AM"
  categories: string[]; // nav tabs
  activeCategory: string; // which tab is highlighted in accent
  showNav: boolean; // tabloid templates hide the nav grid
  ticker: string; // optional scrolling breaking-news line
  columns: 1 | 2 | 3; // multi column layout
  // Phase 7: small "Made with Screamsheet Builder" line at the bottom of the
  // sheet (and its exports). Only true shows it, so legacy sheets are unchanged.
  showAttribution?: boolean;
};

export type TwoColumnSlot =
  | { kind: "image"; src: string; caption: string }
  | { kind: "text"; content: string };

export type ImagePosition =
  | "inline"
  | "above-headline"
  | "float-right"
  | "float-left";

export type Block = {page?:string;visibility?:"hidden"|"sealed"} & (
  | { id: string; type: "headline"; text: string; size: "lead" | "section" }
  | { id: string; type: "byline"; author: string; dateline: string }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "image"; src: string; caption: string; position?: ImagePosition; colSpan?: 1 | 2; crop?:number; tone?:string; zoom?:number; rotate?:number; focusX?:number; brightness?:number;contrast?:number; frame?:number }
  | { id: string; type: "pullquote"; text: string; attribution: string }
  | { id: string; type: "ad"; text: string; sponsor: string; bgColor?: string; bgImage?: string; textColor: string; }
  | { id: string; type: "sidebar"; heading: string; text: string }
  | { id: string; type: "brief"; heading: string; text: string; releasedAt?:number; format?:string; group?:string }
  | { id: string; type: "divider" }
  | { id: string; type: "two-column"; left: TwoColumnSlot; right: TwoColumnSlot });

export const blockSchema: z.ZodType<Block> = z.any();
export const brandingSchema: z.ZodType<Branding> = z.any();
export const settingsSchema: z.ZodType<SheetSettings> = z.any();

export const insertScreamsheetSchema = z.object({
  title: z.string().min(1),
  template: z.string().min(1),
  branding: brandingSchema,
  settings: settingsSchema,
  blocks: z.array(blockSchema),
  ownerKey: z.string().trim().optional(),
});

export type InsertScreamsheet = z.infer<typeof insertScreamsheetSchema>;

// Phase 8: text/email threads reuse the same columns with looser shapes;
// shared/threadCodec.ts validateThreadPayload does the type-specific checks.
export const insertThreadSchema = z.object({
  title: z.string().min(1),
  template: z.string().min(1),
  branding: z.record(z.unknown()),
  settings: z.record(z.unknown()),
  blocks: z.array(z.record(z.unknown())),
  ownerKey: z.string().trim().optional(),
});
export type Screamsheet = typeof screamsheets.$inferSelect;
