// Real PostgreSQL semantics in an isolated, in-memory PGlite database.
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { publicHandout } from "../shared/publicHandout";
import { emptyDesk } from "../shared/studio";
const pg = new PGlite();
const sql = (path: string) =>
  readFile(new URL("../supabase/" + path, import.meta.url), "utf8");
try {
  await pg.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await pg.exec(await sql("bootstrap.sql"));
  await pg.exec(`insert into screamsheets values('a','Case','blank','{}','{}','[]',1,'owner-a'),
     ('index','Archive','session-index','{}','{}','[]',2,'owner-a'),
     ('other','Foreign','blank','{}','{}','[]',3,'owner-b');`);
  // Run the one-time backup only once. Reapply just the studio migration.
  for (const file of [
    "20261028000000_phase4_backup.sql",
    "20261028000100_phase4_artifact_columns.sql",
    "20261028000200_rls_lockdown.sql",
    "20261028000300_phase5_updated_at.sql",
  ])
    await pg.exec(await sql("migrations/" + file));
  const migration = await sql("migrations/20261231000100_studio.sql");
  await pg.exec(migration);
  await pg.exec(migration);
  const count = async (query: string) =>
    (await pg.query<{ n: number }>(query)).rows[0].n;
  assert.equal(
    await count("select count(*)::int n from backup.screamsheets_pre_phase4"),
    3,
  );
  assert.equal(
    await count(
      "select count(*)::int n from screamsheets where embargo is null and trashed_at is null",
    ),
    3,
  );
  assert.equal(
    await count(`select count(*)::int n from pg_class
    where relnamespace='public'::regnamespace and relrowsecurity
    and relname in ('screamsheets','studio_entries','studio_revisions')`),
    3,
  );
  const run = async (action: string, args = {}, owner = "owner-a") =>
    (
      await pg.query<{ v: any }>("select studio_command($1,$2::jsonb) v", [
        owner,
        JSON.stringify({ action, ...args }),
      ])
    ).rows[0].v;
  for (const role of ["anon", "authenticated"]) {
    await pg.exec("set role " + role);
    await assert.rejects(run("open"), { code: "42501" });
    for (const table of [
      "screamsheets",
      "studio_entries",
      "studio_revisions",
    ]) {
      await assert.rejects(pg.query("select 1 from " + table), {
        code: "42501",
      });
    }
    await pg.exec("reset role");
  }
  await pg.exec("set role service_role");
  assert.equal((await run("open")).recent.length, 1);
  const desk = { version: 0, payload: emptyDesk() };
  await run("desk", desk);
  await assert.rejects(run("desk", desk));
  await run("desk", { ...desk, version: 1 });
  await run("resource", {
    slot: "template_test",
    label: "Example",
    payload: { title: "Private" },
  });
  assert.equal(
    (await run("read", { slot: "template_test" })).payload.title,
    "Private",
  );
  await assert.rejects(run("read", { slot: "template_test" }, "owner-b"));
  await run("stage", { id: "a", mode: "queue" });
  const queued = (await run("open")).stages.a;
  assert(queued > 0);
  await assert.rejects(run("release", { id: "a", board: "other" }));
  await assert.rejects(run("release", { id: "other", board: "index" }));
  assert.equal((await run("open")).stages.a, queued);
  const release = { id: "a", board: "index" };
  await run("release", release);
  await run("release", release);
  await run("cue", { id: null, board: "index" });
  assert.equal((await run("open")).stages.a, undefined);
  assert.equal(
    (await pg.query<any>("select blocks from screamsheets where id='index'"))
      .rows[0].blocks.length,
    1,
  );
  await run("cue", release);
  await run("stage", { id: "a", mode: "private" });
  const board = async () =>
    (
      await pg.query<any>(
        "select blocks,settings from screamsheets where id='index'",
      )
    ).rows[0];
  assert.equal((await board()).blocks[0].visibility, "hidden");
  assert(!(await board()).settings.onStage);
  await assert.rejects(run("cue", release));
  await run("release", {
    ...release,
    group: "Night 2",
    heading: "Public edition",
  });
  assert.equal((await board()).blocks.length, 1);
  assert.equal((await board()).blocks[0].heading, "Public edition");
  assert.equal((await board()).blocks[0].group, "Night 2");
  assert.equal((await board()).blocks[0].visibility, undefined);
  await run("checkpoint", { id: "a", label: "Before" });
  await pg.exec(
    "do $$ begin for i in 1..25 loop update screamsheets set title=i::text,updated_at=i+10 where id='a'; end loop;end $$;",
  );
  const versions = await run("history", { id: "a" });
  assert.equal(versions.length, 21);
  const id = versions.find((v: any) => v.label === "Before").id;
  const old = await run("snapshot", { id });
  assert.equal(old.title, "Case");
  assert(!("owner_key" in old));
  await assert.rejects(run("snapshot", { id }, "owner-b"));
  await pg.exec("update screamsheets set trashed_at=100 where id='a'");
  assert.equal((await run("open")).trash.length, 1);
  await run("recover", { id: "a" });
  assert.equal((await run("open")).stages.a, 0);
  await assert.rejects(run("purge", { id: "a" }));
  const projection = publicHandout({
    type: "sheet",
    blocks: [
      { id: "one", text: "[[classified]]" },
      { id: "two", text: "classified", visibility: "sealed" },
      { id: "three", text: "classified", visibility: "hidden" },
    ],
  } as any);
  assert(!JSON.stringify(projection).includes("classified"));
  console.log(
    "PostgreSQL bootstrap, all migrations, private access, CAS, reveals, history and recovery passed",
  );
} finally {
  await pg.close();
}
