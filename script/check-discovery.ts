// Built-in samples, guide output, both aggregate stores, and the Vercel boundary.
// All databases and accounts here are disposable in-process fixtures.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Database from "better-sqlite3";
import { PGlite } from "@electric-sql/pglite";
import { publicFiles } from "./handoutGuides";
import { guides, exampleLink, playerExample } from "../shared/discovery";
import { publicHandout } from "../shared/publicHandout";
import { SITE_URL } from "../shared/legalCopy";
import { channel, examplePlacement, readMetric, type Metric } from "../shared/traffic";
import { createCounter } from "../server/traffic";
import { getTemplate, sheetArtifactFromTemplate } from "../client/src/lib/templates";
import { getEmailTemplate, emailThreadFromTemplate } from "../client/src/lib/emailTemplates";
import { getTextTemplate, textThreadFromTemplate } from "../client/src/lib/textTemplates";

const files = publicFiles("/guide.js");
const urls = [...files.get("sitemap.xml")!.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.deepEqual(urls, [SITE_URL + "/", ...guides.map(g => SITE_URL + "/" + g.slug)]);
assert.equal(new Set(urls).size, 7);
assert.ok(files.get("robots.txt")!.includes("Sitemap: " + SITE_URL + "/sitemap.xml"));
const titles = new Set(), descriptions = new Set();
for (const g of guides) {
  const html = files.get(g.slug + ".html")!;
  titles.add(html.match(/<title>([^<]+)/)![1]);
  descriptions.add(html.match(/<meta name="description" content="([^"]+)/)![1]);
  assert.ok(html.includes('rel="canonical" href="' + SITE_URL + "/" + g.slug + '"'));
  assert.ok(html.includes('property="og:image" content="' + SITE_URL + "/guides/" + g.id + '-social.jpg"'));
  assert.equal(html.match(/<li>/g)?.length, 3);
  assert.ok(html.includes(exampleLink(g.id, "guide")));
  assert.doesNotMatch(html, /[?&](edit|load)=|\/s\/|\/api\/|noindex|gmKey/);
  const path = "#/build/" + g.route;
  assert.equal(examplePlacement(path), g.id);
  assert.equal(examplePlacement(path + "?edit=private"), "workspace");
  assert.equal(examplePlacement(path + "?load=private"), "workspace");
  const id = g.route.split("/").at(-1)!;
  const a = g.id === "email" ? emailThreadFromTemplate(getEmailTemplate(id)) :
    g.id === "text" ? textThreadFromTemplate(getTextTemplate(id)) : sheetArtifactFromTemplate(getTemplate(id));
  assert.equal(a.template, id);
  assert.equal(a.id + a.shareSlug, "");
  if (a.type === "sheet") assert.ok(!getTemplate(id).unavailable && a.blocks.length);
  if (g.id === "session") {
    assert.ok(JSON.stringify(a).includes("[[platform six]]"));
    assert.doesNotMatch(JSON.stringify(publicHandout(a)), /platform six/);
  }
  const [referral] = playerExample({ ...a, title:"private", id:"secret", shareSlug:"mine" });
  assert.equal(referral, "/?src=player" + path);
}
assert.equal(titles.size, 6);
assert.equal(descriptions.size, 6);
const sheet = sheetArtifactFromTemplate(getTemplate("lantern-port-v1"));
assert.equal(playerExample(sheet)[0], "/?src=player#/build/lantern-port-v1");
assert.equal(playerExample({ ...sheet, template:"unknown?edit=private" })[0], "/?src=player#/build/nct-tech");
assert.equal(channel("unlisted"), undefined);
console.log("Public guide manifests, fresh examples, redactions and contextual links passed");

const headers = { "sec-fetch-site": "same-origin", "content-type": "application/json" };
const sample: Metric = { action:"export", source:"discord", place:"text", milestone:"tab" };
assert.deepEqual(readMetric(headers, sample), sample);
for (const bad of [null, [], "text", {}, { ...sample, url:"private" }, { ...sample, id:"secret" },
  { ...sample, action:"open" }, { ...sample, action:"save" }, { ...sample, source:"some-domain" },
  { ...sample, place:"arbitrary-template" }, { ...sample, milestone:true }, { ...sample, source:["discord"] }]) {
  assert.equal(readMetric(headers, bad), null);
}
assert.equal(readMetric({}, sample), null);
for (const h of [{ "sec-fetch-site":"cross-site" }, { "x-gm-key":"no" }, { "content-length":"999" }, { "content-type":"text/plain" },
  { "authorization":"no" }, { "cookie":"no" }, { "referer":"no" }]) {
  assert.equal(readMetric({ ...headers, ...h }, sample), null);
}
const report = await readFile(new URL("../docs/optional/reach-report.sql", import.meta.url), "utf8");
const db = new Database(":memory:");
const add = createCounter(db);
add(sample);
add({ ...sample, milestone:"place" });
add({ ...sample, milestone:"none" });
assert.deepEqual(db.prepare("select hits, finishes, firsts from handout_reach").all(), [{ hits:3, finishes:2, firsts:1 }]);
// Exercise the same operator report against each engine, including both
// boundaries of an example week and a workspace action with no denominator.
const fixtures = `
  update handout_reach set day = '2027-01-04';
  insert into handout_reach values
    ('2027-01-03','open','discord','text',10,0,0),
    ('2027-01-10','open','discord','text',3,0,0),
    ('2027-01-11','copy','discord','text',1,1,1),
    ('2027-01-10','copy','player','workspace',1,1,1);`;
db.exec(fixtures);
const localReport = db.prepare(report.replaceAll("reach_private.", "")).all() as any[];
assert.equal(localReport.length, 2);
assert.deepEqual([localReport[0].opens, localReport[0].finishes, localReport[0].firsts, localReport[0].finish_pct], [3,2,1,66.7]);
assert.equal(localReport[1].finish_pct, null);
db.close();

const sql = await readFile(new URL("../docs/optional/handout-reach.sql", import.meta.url), "utf8");
const pg = new PGlite();
await pg.exec("create role anon; create role authenticated; create role service_role bypassrls;");
await pg.exec(sql);
await pg.exec(sql);
const rpc = (milestone: string) => pg.query("select public.increment_handout_reach('export','discord','text',$1)", [milestone]);
for (const role of ["anon","authenticated"]) {
  await pg.exec("set role " + role);
  await assert.rejects(rpc("tab"), /permission denied/);
  await assert.rejects(pg.query("select * from reach_private.handout_reach"), /permission denied/);
  await pg.exec("reset role");
}
await pg.exec("set role service_role");
for (const value of ["tab","place","none"]) await rpc(value);
await assert.rejects(rpc("extra"), /Invalid counter/);
await assert.rejects(pg.query("select public.increment_handout_reach('copy','unlisted','text','none')"), /check constraint/);
await pg.exec("reset role");
const totals = await pg.query("select hits::int, finishes::int, firsts::int from reach_private.handout_reach");
assert.deepEqual(totals.rows, [{hits:3, finishes:2, firsts:1}]);
await pg.exec(fixtures.replaceAll("handout_reach", "reach_private.handout_reach"));
const hostedReport = await pg.query(report);
assert.deepEqual(hostedReport.rows.map(row => Object.values(row as object).map(String)), localReport.map(row => Object.values(row).map(String)));
await pg.close();
console.log("Strict input, SQLite, service-only PostgreSQL counters and weekly report parity passed");

(globalThis as any).WebSocket ??= class {};
process.env.SUPABASE_URL = "http://localhost";
process.env.SUPABASE_SERVICE_ROLE_KEY = "stub";
const { default: handler } = await import("../api/reach.js");
const { supabase } = await import("../api/_supabase.js");
const calls: unknown[] = [];
(supabase as any).rpc = async (...args: unknown[]) => { calls.push(args); return { error:null }; };
const request = async (method: string, body: unknown) => {
  let status;
  const res: any = { setHeader() {}, status(s: number) { status = s; return this; }, end() {} };
  await handler({method, headers, body} as any, res);
  return status;
};
delete process.env.VITE_HANDOUT_METRICS;
delete process.env.HANDOUT_METRICS_ENV;
delete process.env.VERCEL_ENV;
assert.equal(await request("POST",sample),204);
process.env.VITE_HANDOUT_METRICS = "true";
assert.equal(await request("POST",sample),204);
process.env.HANDOUT_METRICS_ENV = "production";
process.env.VERCEL_ENV = "preview";
assert.equal(await request("POST",sample),204);
process.env.VERCEL_ENV = "production";
process.env.HANDOUT_METRICS_ENV = "preview";
assert.equal(await request("POST",sample),204);
assert.equal(calls.length,0);
process.env.HANDOUT_METRICS_ENV = "production";
assert.equal(await request("GET",sample),405);
assert.equal(await request("POST",{...sample, key:"private"}),400);
assert.equal(calls.length,0);
assert.equal(await request("POST",sample),204);
assert.deepEqual(calls, [["increment_handout_reach", {
  p_action:"export", p_source:"discord", p_place:"text", p_milestone:"tab",
}]]);
process.env.VERCEL_ENV = process.env.HANDOUT_METRICS_ENV = "preview";
assert.equal(await request("POST",sample),204);
assert.equal(calls.length,2);
(supabase as any).rpc = () => { throw Error("unavailable"); };
assert.equal(await request("POST",sample),503);
console.log("Hosted measurement off by default; Vercel RPC contract and failure isolation passed");
