// Phase 6: content fingerprint used for dirty-state, autosave and drafts.
// Pure (no React, no storage) so it can be unit-tested with tsx.
import type { EmailThreadArtifact, SheetArtifact, TextThreadArtifact } from "../../../shared/artifact";

/** JSON.stringify with sorted object keys, so key order never causes a false "unsaved". */
export function stableStringify(value: unknown): string {
  return sorted(value,false);
}

// Editor rows are immutable. Reuse the image fingerprint when a different
// row changes instead of escaping and hashing a whole photo per keystroke.
// Weak keys allow closed editors and old history entries to be collected.
const imageDigests=new WeakMap<object,{src:string;digest:string}>();
function sorted(value:unknown,compact:boolean):string{
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(v=>sorted(v,compact)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  function field(k:string){
    const src=obj[k];
    if(!compact||typeof src!=="string"||src.length<4096||!src.startsWith("data:image/"))return sorted(src,compact);
    let cached=imageDigests.get(obj);
    if(cached?.src!==src){
      cached={src,digest:"image("+src.length+":"+fnv1a(src)+")"};
      imageDigests.set(obj,cached);
    }
    return cached.digest;
  }
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${field(k)}`)
    .join(",")}}`;
}

/** 32-bit FNV-1a, hex. Fast enough for multi-MB strings; collisions don't matter here. */
export function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Hash of exactly what a save would persist: title, template, branding,
 * settings, blocks. `template` is passed in because the URL template wins on
 * save (see useSheetPersistence).
 */
export function sheetContentHash(sheet: SheetArtifact, template: string): string {
  const { title, branding, settings, blocks } = sheet;
  return `${fnv1a(sorted({ title, template, branding, settings, blocks },true))}:${title.length}:${blocks.length}`;
}

/** Phase 8: same idea for text threads (settings + messages are what gets saved). */
export function textThreadContentHash(t: TextThreadArtifact, template: string): string {
  const { title, platform, participants, selfId, headerTitle, headerSubtitle, clock, showAttribution, messages } = t;
  const body = { title, template, platform, participants, selfId, headerTitle, headerSubtitle, clock, showAttribution, messages };
  return `${fnv1a(sorted(body,true))}:${title.length}:${messages.length}`;
}

/** Phase 9: email threads. */
export function emailThreadContentHash(t: EmailThreadArtifact, template: string): string {
  const { title, style, clientName, mailbox, subject, classification, accent, showAttribution, messages } = t;
  const body = { title, template, style, clientName, mailbox, subject, classification, accent, showAttribution, messages };
  return `${fnv1a(stableStringify(body))}:${title.length}:${messages.length}`;
}
