import assert from "node:assert/strict";
import { getTemplate, newBlock, sheetArtifactFromTemplate, TEMPLATES } from "../client/src/lib/templates";
import { settingTemplates } from "../client/src/lib/settingsCatalog";
import { deserializeStoredRecord, serializeArtifactForStorage } from "../shared/artifactCodec";

const catalog = [...TEMPLATES, ...settingTemplates, getTemplate("blank")];
assert.equal(new Set(catalog.map(t => t.id)).size, catalog.length);
for (const tpl of settingTemplates) {
  const first = sheetArtifactFromTemplate(getTemplate(tpl.id));
  const second = sheetArtifactFromTemplate(getTemplate(tpl.id));
  assert.notEqual(first.blocks[0].id, second.blocks[0].id);
  for (const type of ["byline", "ad"] as const) first.blocks.push(newBlock(type, tpl));
  assert.doesNotMatch(JSON.stringify(first), /Night City|ripperdoc|Watson district/i);
  const stored = serializeArtifactForStorage({...first, version:1, id:"fixture"}, "v1");
  const loaded = deserializeStoredRecord({...stored, id:"fixture", template:"removed-preset"});
  assert(loaded.type === "sheet");
  assert.equal(getTemplate(loaded.template).unavailable, true);
  assert.equal(getTemplate(loaded.template).id, "removed-preset");
  assert.deepEqual(loaded.blocks, first.blocks);
  assert.deepEqual(loaded.branding, first.branding);
  assert.deepEqual(loaded.settings, first.settings);
}
assert.equal(sheetArtifactFromTemplate(getTemplate("blank")).blocks.length, 0);
console.log("Setting snapshot checks passed");
