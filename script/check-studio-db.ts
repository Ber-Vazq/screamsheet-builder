// Real PostgreSQL semantics in an isolated, in-memory PGlite database.
import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { publicHandout } from "../shared/publicHandout";
import { emptyDesk } from "../shared/studio";
// The hosted migration runner compares timestamps, not descriptive names.
// A renamed file can make an existing DB appear to need the one-time backup.
const phase21 = [
  "20260628023350_create_screamsheets_table.sql",
  "20260628033832_add_owner_key_to_screamsheets.sql",
  "20260628040939_add_screamsheets_update_policy.sql",
  "20261028173424_phase4_backup.sql",
  "20261028173533_phase4_artifact_columns.sql",
  "20261028181838_rls_lockdown.sql",
  "20261028183533_phase5_updated_at.sql",
];
const studio = "20261231000100_studio.sql";
const dir = new URL("../supabase/migrations/", import.meta.url);
const files = (await readdir(dir))
  .filter((name) => name.endsWith(".sql"))
  .sort();
assert.deepEqual(
  files,
  [...phase21, studio],
  "Review the deployed migration history before changing the release plan",
);
const sql = (file: string) => readFile(new URL(file, dir), "utf8");
const roles =
  "create role anon; create role authenticated; create role service_role bypassrls;";

async function assertPrivate(db: PGlite, table: string) {
  const { rows } = await db.query(
    `select c.relrowsecurity as rls,
       exists(select from pg_policy where polrelid=c.oid) as policies,
       has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate,references,trigger') as anon,
       has_table_privilege('authenticated',c.oid,'select,insert,update,delete,truncate,references,trigger') as authenticated
     from pg_class c where c.oid=$1::regclass`,
    [table],
  );
  assert.deepEqual(
    rows,
    [{ rls: true, policies: false, anon: false, authenticated: false }],
    table,
  );
}

// Empty database: run exactly the files discovered by the hosted runner.
// Browser access must stay closed even between the historical steps.
const fresh = new PGlite();
try {
  await fresh.exec(roles);
  for (const file of files) {
    await fresh.exec(await sql(file));
    await assertPrivate(fresh, "public.screamsheets");
  }
  await assertPrivate(fresh, "public.studio_entries");
  await assertPrivate(fresh, "public.studio_revisions");
} finally {
  await fresh.close();
}

// Upgrade: build a populated pre-Studio database and restore its private
// in-memory backup into a separate instance. Never use a linked project.
const prior = new PGlite();
const originals = async (db: PGlite) =>
  (
    await db.query(`select to_jsonb(s)-'embargo'-'trashed_at' as row
                    from public.screamsheets s order by id`)
  ).rows;
async function prepareBackup() {
  await prior.exec(roles);
  for (const file of phase21.slice(0, 3)) await prior.exec(await sql(file));
  await prior.exec(`insert into screamsheets values('a','Case','blank','{}','{}','[]',1,'owner-a'),
     ('index','Archive','session-index','{}','{}','[]',2,'owner-a'),
     ('other','Foreign','blank','{}','{}','[]',3,'owner-b');`);
  for (const file of phase21.slice(3)) await prior.exec(await sql(file));
  await prior.exec(`insert into screamsheets (id,title,template,branding,settings,blocks,created_at,artifact_type,schema_version,updated_at)
    values ('v1','Versioned','blank','{}','{}','[]',4,'sheet',1,5)`);
  return {
    before: await originals(prior),
    backup: await prior.dumpDataDir("none"),
  };
}
const { before, backup } = await prepareBackup().finally(() => prior.close());
const pg = new PGlite({ loadDataDir: backup });
try {
  assert.equal(before.length, 4);
  assert.deepEqual(
    await originals(pg),
    before,
    "Phase 21 backup must restore exactly",
  );
  const migration = await sql(studio);
  await pg.exec(migration);
  assert.deepEqual(
    await originals(pg),
    before,
    "Existing share IDs and content changed",
  );
  // Rehearse a second run of Studio only, never the one-time backup.
  await pg.exec(migration);
  assert.deepEqual(await originals(pg), before);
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
    before.length,
  );
  assert.equal(
    await count(`select count(*)::int n from pg_indexes
    where schemaname='public' and indexname in ('idx_screamsheets_owner_key','studio_recent','studio_history')`),
    3,
  );
  assert.equal(
    await count(`select count(*)::int n from pg_trigger
    where tgrelid='public.screamsheets'::regclass and tgenabled='O'
      and tgname in ('keep_handout_revision','withdraw_handout')`),
    2,
  );
  assert.equal(
    await count(`select count(*)::int n from information_schema.columns
    where table_schema='public' and table_name='screamsheets' and column_name in ('embargo','trashed_at')
      and is_nullable='YES' and data_type='bigint'`),
    2,
  );
  assert.equal(
    await count(`select (select count(*) from studio_entries)::int
      + (select count(*) from studio_revisions)::int as n`),
    0,
  );
  assert.equal(
    await count(`select count(*)::int n from pg_proc
    where pronamespace='public'::regnamespace
      and proname in ('keep_handout_revision','withdraw_handout','studio_command')
      and not prosecdef and has_function_privilege('service_role', oid, 'execute')
      and not has_function_privilege('anon', oid, 'execute')
      and not has_function_privilege('authenticated', oid, 'execute')`),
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
  assert.deepEqual(await run("history", { id: "a" }, "owner-b"), []);
  await pg.exec("update screamsheets set trashed_at=100 where id='a'");
  assert.equal((await run("open")).trash.length, 1);
  assert.equal((await run("open", {}, "owner-b")).trash.length, 0);
  await assert.rejects(run("recover", { id: "a" }, "owner-b"));
  await run("recover", { id: "a" });
  assert.equal((await run("open")).stages.a, 0);
  assert.deepEqual(await run("history", { id: "a" }), versions);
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
    "PostgreSQL fresh install, Phase 21 backup restore and upgrade, private access, CAS, reveals, history and recovery passed",
  );
} finally {
  await pg.close();
}
