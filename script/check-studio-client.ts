import assert from "node:assert/strict";
import {
  deserializeStoredRecord,
  serializeArtifactForStorage,
} from "../shared/artifactCodec";
import { editPage, moveToPage, sections } from "../shared/documentPages";
import {
  publicHandout,
  revealPassage,
  revealRow,
  passages,
  splitProse,
} from "../shared/publicHandout";
import { sheetContentHash } from "../client/src/lib/sheetSnapshot";
import { describeArtifact } from "../shared/shareMeta";

const row = {
  id: "clue",
  title: "PRIVATE TITLE",
  template: "custom",
  schema_version: 1,
  artifact_type: "sheet",
  branding: { outlet: "Dispatch", tagline: "[[PRIVATE TAGLINE]]" },
  settings: {
    columns: 1,
    clock: "Noon",
    footer: "Access [[PRIVATE FOOTER]]",
    categories: ["[[PRIVATE CATEGORY]]"],
  },
  blocks: [
    {
      id: "a",
      type: "headline",
      size: "lead",
      text: "At [[PRIVATE VAULT]] by [[PRIVATE BRIDGE]]",
    },
    {
      id: "b",
      type: "paragraph",
      visibility: "sealed",
      text: "PRIVATE MESSAGE",
    },
    {
      id: "c",
      type: "image",
      src: "data:image/png;base64," + "A".repeat(6000),
      caption: "PRIVATE PHOTO",
      visibility: "hidden",
    },
    {
      id: "d",
      type: "two-column",
      left: { kind: "text", content: "[[PRIVATE CONTENT" },
      right: { kind: "text", content: "other" },
    },
  ],
};
const sheet = deserializeStoredRecord(row);
assert(sheet.type === "sheet");
const player = publicHandout(sheet);
assert(!JSON.stringify(player).includes("PRIVATE"));
assert(!JSON.stringify(describeArtifact(player)).includes("PRIVATE"));
assert.equal(player.blocks.length, 3);
assert.equal(player.title, "Dispatch");
assert.equal(sheet.title, row.title);
assert.equal(passages(sheet).length, 6);
const bridge = passages(sheet).find((p) => p.text === "PRIVATE BRIDGE")!;
const opened = publicHandout(revealPassage(sheet, bridge.index));
assert(JSON.stringify(opened).includes("PRIVATE BRIDGE"));
assert(!JSON.stringify(opened).includes("PRIVATE VAULT"));
assert(
  JSON.stringify(publicHandout(revealRow(sheet, "b"))).includes(
    "PRIVATE MESSAGE",
  ),
);
assert(!JSON.stringify(publicHandout(sheet)).includes("AAAAAAA"));
assert.deepEqual(splitProse("one, [[a; b]], [[c,d", ",;"), [
  "one",
  "[[a; b]]",
  "[[c,d",
]);
const fingerprint = sheetContentHash(sheet, "custom");
assert.equal(sheetContentHash({ ...sheet }, "custom"), fingerprint);
assert.notEqual(
  sheetContentHash(
    {
      ...sheet,
      blocks: sheet.blocks.map((b) =>
        b.type === "image" ? { ...b, src: b.src.slice(0, -1) + "B" } : b,
      ),
    },
    "custom",
  ),
  fingerprint,
);
const split = editPage(sheet, "first", "break", "b");
assert.deepEqual(
  sections(split.item).map((v) => v.blocks.length),
  [1, 3],
);
assert.equal(sections(publicHandout(split.item))[1].blocks.length, 2);
assert.equal(sections(sheet).length, 1);
const copied = editPage(split.item, split.id, "duplicate");
assert.equal(new Set(copied.item.blocks.map((b) => b.id)).size, 7);
const reordered = editPage(copied.item, copied.id, "earlier");
assert.equal(sections(reordered.item)[1].page.id, copied.id);
const moved = moveToPage(reordered.item, "a", copied.id);
assert.equal(sections(moved)[0].blocks.length, 0);
const deleted = editPage(moved, copied.id, "delete");
assert.equal(sections(deleted.item).length, 2);
assert.equal(deleted.item.blocks.length, 3);
for (const artifact_type of ["textThread", "emailThread"]) {
  const input = deserializeStoredRecord({
    ...row,
    artifact_type,
    settings: {
      participants: [
        { id: "p1", name: "You" },
        { id: "p2", name: "PRIVATE SENDER" },
      ],
      selfId: "p1",
      subject: "Routing [[PRIVATE INFO]]",
      headerTitle: "Public",
    },
    blocks: [
      {
        id: "a",
        body: "[[PRIVATE BODY]]",
        to: ["[[PRIVATE ADDRESS]]"],
        attachments: ["[[PRIVATE FILE]]"],
        quoted: "[[PRIVATE QUOTE]]",
        from: "p1",
      },
      {
        id: "b",
        body: "PRIVATE SENTENCE",
        from: "p2",
        fromAddress: "PRIVATE EMAIL",
        visibility: "sealed",
      },
      {
        id: "c",
        body: "PRIVATE HANDOUT",
        from: "p2",
        visibility: "hidden",
        imageSrc: "PRIVATE IMAGE",
      },
    ],
  });
  const full = deserializeStoredRecord(
    serializeArtifactForStorage(input, "v1"),
  );
  const copy = publicHandout(full);
  assert(copy.type !== "sheet");
  assert.equal(copy.messages.length, 2);
  assert(!JSON.stringify(copy).includes("PRIVATE"));
  assert(!JSON.stringify(describeArtifact(copy)).includes("PRIVATE"));
  assert(
    JSON.stringify(publicHandout(revealRow(full, "b"))).includes(
      "PRIVATE SENTENCE",
    ),
  );
  assert(
    !JSON.stringify(publicHandout(revealRow(full, "b"))).includes(
      "PRIVATE HANDOUT",
    ),
  );
}
console.log(
  "Player projections, independent reveals, image fingerprints, page operations and thread round trips passed",
);
