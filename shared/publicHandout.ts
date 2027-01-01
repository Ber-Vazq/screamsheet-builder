import type { Artifact } from "./artifact.js";

export function archiveSheet(a?: Artifact) {
  return a && a.type === "sheet" && a.template === "session-index" ? a : null;
}
export function withheld(row: Record<string, unknown>, owner = "") {
  return (
    row.trashed_at != null ||
    (row.embargo != null && (!owner || owner !== row.owner_key))
  );
}
export function ownerHeader(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return "";
  }
}

// One set of prose fields for the GM inspector and both server projections.
// Never scan binary image data or modify navigation IDs and image references.
const prose = new Set([
  "footer",
  "effectText",
  "outlet",
  "tagline",
  "ticker",
  "text",
  "caption",
  "author",
  "dateline",
  "content",
  "sponsor",
  "attribution",
  "heading",
  "body",
  "subject",
  "quoted",
  "fromName",
  "headerTitle",
  "headerSubtitle",
  "classification",
  "clock",
  "name",
  "mailbox",
  "clientName",
  "sentAt",
  "attachments",
  "cc",
  "to",
  "fromAddress",
  "categories",
  "activeCategory",
  "group",
]);
const marker = /\[\[([\s\S]*?)(?:\]\]|$)/g;
export type Passage = { field: string; text: string; index: number };
/** List fields must not split a protected span at an internal comma or line break. */
export function splitProse(text: string, delimiters: string) {
  const out: string[] = [];
  let from = 0,
    protectedPart = false;
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith("[[", i) && !protectedPart) {
      protectedPart = true;
      i++;
      continue;
    }
    if (text.startsWith("]]", i) && protectedPart) {
      protectedPart = false;
      i++;
      continue;
    }
    if (!protectedPart && delimiters.includes(text[i])) {
      out.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}
function transform<T>(a: T, apply: (p: Passage) => string | undefined): T {
  let index = 0;
  const walk = (node: unknown, key: string): unknown => {
    if (typeof node === "string" && prose.has(key) && node.includes("[["))
      return node.replace(
        marker,
        (match, text) => apply({ field: key, text, index: index++ }) ?? match,
      );
    if (Array.isArray(node)) {
      const next = node.map((v) => walk(v, key));
      return next.some((value, i) => value !== node[i]) ? next : node;
    }
    if (node && typeof node === "object") {
      let next: Record<string, unknown> | undefined;
      for (const [k, v] of Object.entries(node)) {
        const replacement = walk(v, k);
        if (v !== replacement) {
          next ??= { ...node };
          next[k] = replacement;
        }
      }
      return next ?? node;
    }
    return node;
  };
  return walk(a, "") as T;
}
export function passages(a: Artifact) {
  const list: Passage[] = [];
  transform(a, (p) => {
    list.push(p);
    return undefined;
  });
  return list;
}
export function revealPassage(a: Artifact, index: number) {
  return transform(a, (p) => (p.index === index ? p.text : undefined));
}
export function revealRow(a: Artifact, id: string): Artifact {
  const expose = <T extends { id: string; visibility?: string }>(row: T) =>
    row.id === id ? { ...row, visibility: undefined } : row;
  if (a.type === "sheet") return { ...a, blocks: a.blocks.map(expose) };
  if (a.type === "textThread")
    return { ...a, messages: a.messages.map(expose) };
  return { ...a, messages: a.messages.map(expose) };
}
/** Return a fresh player copy before serializing JSON, OG metadata or an export.
 * Trailing unfinished markers must stay private while autosave is running. */
export function publicHandout<T extends Artifact>(a: T): T {
  const rows = a.type === "sheet" ? a.blocks : a.messages;
  if (!Array.isArray(rows)) throw Error("Invalid handout");
  const trimmed = rows
    .filter((row) => row?.visibility !== "hidden")
    .map((row) => {
      if (row?.visibility !== "sealed") return row;
      const id = row.id;
      const mark = "REDACTED";
      if (a.type === "sheet")
        return {
          id,
          type: "paragraph",
          text: mark,
          visibility: "sealed",
          page: "page" in row ? row.page : undefined,
        };
      if (a.type === "textThread")
        return {
          id,
          from: "",
          body: mark,
          kind: "system",
          sentAt: "",
          status: "none",
          visibility: "sealed",
        };
      return {
        id,
        fromName: "",
        fromAddress: "",
        subject: mark,
        to: [],
        cc: [],
        sentAt: "",
        attachments: [],
        quoted: "",
        body: "",
        flagged: false,
        visibility: "sealed",
      };
    });
  const copy = transform(
    { ...a, [a.type === "sheet" ? "blocks" : "messages"]: trimmed },
    () => "[REDACTED]",
  );
  // A sender used only by protected messages must not be discoverable via
  // the other participants listed in a phone header or link preview.
  if (copy.type === "textThread" && a.type === "textThread") {
    const protectedSenders = new Set(
      a.messages.filter((m) => m.visibility).map((m) => m.from),
    );
    for (const m of copy.messages) protectedSenders.delete(m.from);
    copy.participants = copy.participants.filter(
      (p) => p.id === copy.selfId || !protectedSenders.has(p.id),
    );
  }
  // The library title is private, including in downloaded file names.
  copy.title =
    (copy.type === "sheet"
      ? copy.branding?.outlet
      : copy.type === "textThread"
        ? copy.headerTitle
        : copy.subject) || "Handout";
  return copy;
}
