import { nanoid } from "nanoid";
import type { SheetArtifact } from "./artifact.js";
import type { Block, SheetSettings } from "./schema.js";
export type Page = NonNullable<SheetSettings["pages"]>[number];
export type Section = { page: Page; blocks: Block[] };

/** Keep every legacy or orphaned block on page 1. Never key by array position. */
export function sections({
  settings,
  blocks,
}: Pick<SheetArtifact, "settings" | "blocks">): Section[] {
  const pages = settings.pages?.length
    ? settings.pages
    : [{ id: "first", columns: settings.columns || 1, margin: 24 }];
  const result = pages.map((page) => ({ page, blocks: [] as Block[] }));
  const lookup = new Map(result.map((s) => [s.page.id, s]));
  for (const b of blocks)
    (lookup.get(b.page || "") ?? result[0]).blocks.push(b);
  return result;
}
export function assemble(item: SheetArtifact, parts: Section[]): SheetArtifact {
  if (!parts.length || parts.length > 40) return item;
  return {
    ...item,
    settings: {
      ...item.settings,
      pages: parts.map((s) => s.page),
      columns: parts[0].page.columns,
      numberPages: item.settings.numberPages ?? true,
      repeatHeader: item.settings.repeatHeader ?? true,
    },
    blocks: parts.flatMap(({ page, blocks }) =>
      blocks.map((b) => (b.page === page.id ? b : { ...b, page: page.id })),
    ),
  };
}
export type PageAction =
  | "add"
  | "duplicate"
  | "delete"
  | "earlier"
  | "later"
  | "break";
export function editPage(
  a: SheetArtifact,
  id: string,
  action: PageAction,
  at?: string,
) {
  const parts = sections(a);
  const index = parts.findIndex((x) => x.page.id === id);
  if (index < 0) return { item: a, id };
  const original = parts[index];
  let next = id;
  switch (action) {
    case "earlier":
    case "later": {
      const target = index + (action === "earlier" ? -1 : 1);
      if (!parts[target]) return { item: a, id };
      [parts[index], parts[target]] = [parts[target], parts[index]];
      break;
    }
    case "delete":
      if (parts.length === 1) return { item: a, id };
      parts.splice(index, 1);
      next = parts[Math.min(index, parts.length - 1)].page.id;
      break;
    default: {
      if (parts.length >= 40) return { item: a, id };
      const page = { ...original.page, id: nanoid(12) };
      let blocks: Block[] = [];
      if (action === "duplicate")
        blocks = original.blocks.map((b) => ({ ...b, id: nanoid(12) }));
      if (action === "break") {
        const offset = original.blocks.findIndex((b) => b.id === at);
        if (offset < 0) return { item: a, id };
        blocks = original.blocks.splice(offset);
      }
      parts.splice(index + 1, 0, { page, blocks });
      next = page.id;
    }
  }
  return { item: assemble(a, parts), id: next };
}
export function moveToPage(item: SheetArtifact, id: string, target: string) {
  const parts = sections(item);
  const before = parts.find((p) => p.blocks.some((b) => b.id === id)),
    after = parts.find((p) => p.page.id === target);
  if (!before || !after || before === after) return item;
  after.blocks.push(
    ...before.blocks.splice(
      before.blocks.findIndex((b) => b.id === id),
      1,
    ),
  );
  return assemble(item, parts);
}
