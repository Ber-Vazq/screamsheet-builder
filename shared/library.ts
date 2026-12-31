import type { Artifact } from "./artifact.js";

export type Summary = Pick<Artifact, "id" | "type" | "title" | "template" | "createdAt">;
export type LibraryPage = { items: Summary[]; more: boolean };
export const PAGE_SIZE = 25;
export function listOptions(page: unknown, kind: unknown) {
  const n = Number(page);
  const offset = Number.isSafeInteger(n) && n >= 0 && n <= 1000000 ? n * PAGE_SIZE : 0;
  const type = kind === "sheet" || kind === "textThread" || kind === "emailThread" ? kind : null;
  return { offset, type };
}

type Row = { id:string; title:string; template:string; artifact_type:string|null; created_at:number };
export function summaryPage(rows: Row[]): LibraryPage {
  return {
    more: rows.length > PAGE_SIZE,
    items: rows.slice(0, PAGE_SIZE).map(r => ({
      id:r.id, title:r.title, template:r.template, createdAt:r.created_at,
      type:r.artifact_type === "textThread" || r.artifact_type === "emailThread" ? r.artifact_type : "sheet"
    }))
  };
}
