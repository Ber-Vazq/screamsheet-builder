// Real PostgreSQL semantics in an isolated, in-memory PGlite database.
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { publicHandout } from "../shared/publicHandout";
import { emptyDesk } from "../shared/studio";
const pg = new PGlite();
try {
  await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create table screamsheets(id text primary key, title text not null,template text not null,
     branding jsonb not null, settings jsonb not null,blocks jsonb not null,created_at bigint not null,
     owner_key text,artifact_type text,schema_version integer,updated_at bigint);
   grant select,update,insert,delete on screamsheets to service_role;
   insert into screamsheets values('a','Case','blank','{}','{}','[]',1,'owner-a'),
     ('index','Archive','session-index','{}','{}','[]',2,'owner-a'),
     ('other','Foreign','blank','{}','{}','[]',3,'owner-b');`);
  const migration = await readFile(
    new URL(
      "../supabase/migrations/20261231000100_studio.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await pg.exec(migration);
  await pg.exec(migration);
  const run = async (action: string, args = {}, owner = "owner-a") =>
    (
      await pg.query<{ v: any }>("select studio_command($1,$2::jsonb) v", [
        owner,
        JSON.stringify({ action, ...args }),
      ])
    ).rows[0].v;
  await pg.exec("set role anon");
  await assert.rejects(run("open"));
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
    "Studio PostgreSQL migration, CAS, private access, reveals, history and recovery passed",
  );
} finally {
  await pg.close();
}
