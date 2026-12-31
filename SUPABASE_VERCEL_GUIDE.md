# Hosted setup and rollout

The hosted app serves a static Vite build and the [Vercel functions](api/) in this repository. Those functions use Supabase PostgreSQL. The Express server uses a separate local SQLite database. Running it does not prepare or migrate the hosted database.

**Upgrading from Phase 21?** If the earlier migrations are in place, the only new SQL is [20261231000100_studio.sql](supabase/migrations/20261231000100_studio.sql). A build, branch push or merge does not run SQL. If merging automatically publishes the production build, complete the approved database step before merging.

## Isolate the environments

1. **Staging:** Use a separate Supabase project and a Vercel preview configured for that project. Use synthetic campaigns, not production GM keys, backups or player data. Do not point an unreviewed branch at production.
2. **Server configuration:** Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for each environment on the server only. Store the service role as a sensitive variable. It bypasses row-level security (RLS). Never prefix it with `VITE_`, send it to the browser, log it, commit it or put it in a share URL.
3. **Permissions:** The app calls its own API, not database tables from the browser. Keep RLS enabled. Do not give browser roles direct table or function access. The legacy anonymous fallback in [the server client](api/_supabase.ts) cannot run a locked-down installation.
4. **Build:** Use the repository root. [vercel.json](vercel.json) runs `vite build`, serves `dist/public`, routes `/s/:id` through the share handler and leaves `/api/` for functions. Do not run the SQLite server or a database push command as a Vercel build step.

## Prepare the database

Before changing an existing project, record the target and the last migration actually applied. Take a fresh private backup and verify that it can be restored in isolation. Keep the backup schema out of exposed schemas. Backups contain GM keys and private content.

- **Existing project:** Do not run the bootstrap or replay migrations already applied. Confirm that `public.screamsheets` has `owner_key` and the expected metadata columns, RLS is on, and the server is using the service role. If the schema and migration history disagree, reconcile them before continuing.
- **Empty project only:** Run [bootstrap.sql](supabase/bootstrap.sql) once. It creates the original handout table with nullable `owner_key`, enables RLS and gives only the backend role the required application access. It deliberately fails if the table already exists.

Apply only missing migrations in this order, using a database administrator on the intended project. Run each file as a unit. Do not use historical walkthroughs or commented rollback examples as setup instructions.

| Order | File | Purpose |
| --- | --- | --- |
| 1 | [Phase 4 backup](supabase/migrations/20261028000000_phase4_backup.sql) | One-time private copy. Do not rerun or overwrite the original backup. |
| 2 | [Artifact columns](supabase/migrations/20261028000100_phase4_artifact_columns.sql) | Nullable `artifact_type` and `schema_version` preserve legacy rows. |
| 3 | [RLS lockdown](supabase/migrations/20261028000200_rls_lockdown.sql) | Removes historical public policies and browser grants. The server must already use the service role. |
| 4 | [Edit timestamps](supabase/migrations/20261028000300_phase5_updated_at.sql) | Adds `updated_at`, needed for conflict detection and recency. |
| 5 | [Campaign studio](supabase/migrations/20261231000100_studio.sql) | Adds access holds, trash, workspace and revision tables, indexes, triggers and the server-only `studio_command` function. |

After the studio migration, existing rows start with null `embargo` and `trashed_at`. This keeps existing player links working. A hold of zero means GM only; a positive value means queued. Old browser-only queues are not server holds until the GM imports them or queues those items again.

## Check staging before release

Run the [local checks](README.md#verification) first. The database test runs the bootstrap and all five files on a disposable PostgreSQL instance. Stubbed handler tests are not proof of a working hosted connection.

1. **Check schema and permissions.** Confirm that RLS is enabled on `screamsheets`, `studio_entries` and `studio_revisions`. Verify that `anon`, `authenticated` and `PUBLIC` have no direct privileges on these tables or the studio functions. Confirm the service role can use the tables and call `studio_command(text, jsonb)`.
2. **Deploy the matching preview.** Open a test GM library, save one document of each format, reopen the library on a second browser with the same key and verify the campaign profile. Confirm an existing shared legacy sheet still opens.
3. **Check disclosure.** Follow [the sample session](docs/campaign-studio.md#try-a-session-in-five-minutes) in separate GM and player windows. A held item must return 404 on the public document, update check and share metadata paths. Release it, open it on the projector, reveal one passage and queue it again. Confirm withdrawal from the archive, open reader, projector and direct link.
4. **Check recovery.** Compare and restore a named checkpoint, move a test item to trash, then restore it as GM only. Import a campaign backup and confirm the new IDs and closed player links. Prepare offline access on a trusted device and verify an offline save synchronizes on reconnect.
5. **Review operations.** Check function errors and request sizes with realistic images. Monitor storage for revisions, named checkpoints and trash. Revisions contain prior content, including images. Automatic history is limited to 20 prior saves per owned handout; named checkpoints are separate.

## Production and rollback

**Production requires separate approval.** Confirm the backup, review staging results, coordinate a quiet window and run only the outstanding SQL on the approved database. Verify the migration before promoting the matching build. Restrict or retire older deployment URLs that can reach the same database, including previews. Old handlers do not enforce the new access rules.

Check a known public link and a dedicated test campaign after release. Existing GM clients should reload and refresh their offline packs after syncing outstanding changes.

If a check fails, pause publishing and restrict access to the affected deployment. Check the environment assignment, migration state and function logs without logging GM keys or bodies. Keep RLS and revocations in place. Do not restore anonymous policies, drop columns or overwrite live tables from the old Phase 4 copy.

Once held, trashed or redacted documents exist, **never roll back to an API that ignores those controls**. Fix forward or use a verified compatible build. Restore data only through a separately approved recovery plan tested on a private copy.
