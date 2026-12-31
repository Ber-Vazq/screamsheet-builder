import { nanoid } from "nanoid";
import type {
  Artifact,
  EmailClientStyle,
  TextPlatform,
} from "@shared/artifact";
import { getTemplate, sheetArtifactFromTemplate } from "./templates";
import { draftKey, readDraft } from "./drafts";

export const formats = [
  "Newspaper",
  "Notice",
  "Letter",
  "Poster",
  "Email",
  "Text",
] as const;
export const worlds = [
  "Custom",
  "Cyberpunk",
  "Fantasy",
  "Sci-fi",
  "Horror",
  "Western",
  "Modern",
] as const;
export type Format = (typeof formats)[number];
export type World = (typeof worlds)[number];
export type Setup = {
  format: Format;
  world: World;
  name: string;
  detail: string;
  recipient: string;
  subject: string;
  title: string;
  accent: string;
  platform: TextPlatform;
  style: EmailClientStyle;
};
export const palette: Record<World, string> = {
  Custom: "#21578d",
  Cyberpunk: "#00ddff",
  Fantasy: "#683b18",
  "Sci-fi": "#9aeeff",
  Horror: "#832435",
  Western: "#8a421b",
  Modern: "#1c427d",
};
export function blankArtifact(s: Setup): Artifact {
  const title =
    s.title.trim() ||
    s.subject.trim() ||
    s.name.trim() ||
    "Untitled " + s.format.toLowerCase();
  const base = {
    id: "",
    title,
    createdAt: null,
    updatedAt: null,
    shareSlug: "",
    gmKeyScoped: false,
    version: 1 as const,
    showAttribution: true,
  };
  if (s.format === "Text")
    return {
      ...base,
      type: "textThread",
      template: "blank-text",
      platform: s.platform,
      headerTitle: s.name.trim() || "Conversation",
      headerSubtitle: "",
      clock: "",
      selfId: "me",
      participants: [
        { id: "me", name: s.recipient.trim() || "You", color: "#4aa8ff" },
        { id: "contact", name: s.name.trim() || "Contact", color: s.accent },
      ],
      messages: [
        {
          id: nanoid(),
          from: "contact",
          body: "",
          sentAt: "",
          kind: "text",
          status: "none",
        },
      ],
    };
  if (s.format === "Email")
    return {
      ...base,
      type: "emailThread",
      template: "blank-email",
      style: s.style,
      clientName: "Mail",
      mailbox: s.recipient.trim(),
      subject: s.subject,
      classification: "",
      accent: s.accent,
      messages: [
        {
          id: nanoid(),
          fromName: s.name.trim(),
          fromAddress: s.detail.trim(),
          to: s.recipient.trim() ? [s.recipient.trim()] : [],
          cc: [],
          subject: s.subject,
          body: "",
          sentAt: "",
          attachments: [],
          quoted: "",
          flagged: false,
        },
      ],
    };
  const sheet = sheetArtifactFromTemplate(getTemplate("blank"));
  const paper = ["Fantasy", "Western", "Horror"].includes(s.world);
  const dark = ["Cyberpunk", "Sci-fi"].includes(s.world);
  sheet.title = title;
  sheet.branding = {
    outlet: s.name.trim() || s.format,
    tagline: s.detail.trim(),
    logoStyle: "text",
    paper,
    headerBg: paper ? "#f4e6ca" : dark ? "#102838" : "#f4f6fa",
    headerText: dark ? "#fff" : "#241f1b",
    accent: s.accent,
  };
  sheet.settings = {
    ...sheet.settings,
    columns: s.format === "Newspaper" ? 2 : 1,
    hideStatus: s.format !== "Newspaper" || paper,
    clock: "",
  };
  if (s.format !== "Newspaper") {
    if (s.format !== "Letter")
      sheet.blocks.push({
        id: nanoid(),
        type: "headline",
        size: "lead",
        text: "",
      });
    if (s.format === "Poster")
      sheet.blocks.push({ id: nanoid(), type: "image", src: "", caption: "" });
    sheet.blocks.push({ id: nanoid(), type: "paragraph", text: "" });
    if (s.format === "Letter")
      sheet.blocks.push({
        id: nanoid(),
        type: "byline",
        author: s.name,
        dateline: "",
      });
  }
  return sheet;
}

// Only an opaque draft ID goes in the route. No sender, key or campaign content.
const pending = new Map<string, Artifact>();
export function startArtifact(a: Artifact) {
  const prefix =
    a.type === "textThread"
      ? "text/"
      : a.type === "emailThread"
        ? "email/"
        : "";
  const template = "blank-" + nanoid(12);
  pending.set(template, {
    ...a,
    template,
    id: "",
    shareSlug: "",
    createdAt: null,
    updatedAt: null,
    gmKeyScoped: false,
  });
  return "/build/" + prefix + template;
}
export function localStart(template: string, type: Artifact["type"]) {
  if (!/^blank-[\w-]{12}$/.test(template)) return;
  const seed =
    pending.get(template) ||
    readDraft(draftKey({ template, editId: null, loadId: null }))?.sheet;
  if (seed?.type === type && seed.template === template) return seed;
}
export function releaseStart(template: string) {
  pending.delete(template);
}
