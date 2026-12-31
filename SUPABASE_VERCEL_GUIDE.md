# Hosted setup and rollout

The hosted app serves a static Vite build and the [Vercel functions](api/) in this repository. Those functions use Supabase PostgreSQL. The Express server uses a separate local SQLite database. Running it does not prepare or migrate the hosted database.

**Upgrading from Phase 21?** If all seven earlier versions match, the only pending migration should be [20261231000100_studio.sql](supabase/migrations/20261231000100_studio.sql). The Vite build does not run SQL, but [Supabase's GitHub integration](https://supabase.com/docs/guides/deployment/branching/github-integration) can apply pending migrations on push or merge, independently of Vercel. A skipped preview is not a database test. Check both integrations before releasing. Do not merge as a way to race the database and app deployments.

## Isolate the environments

1. **Staging:** Use a separate Supabase project and a Vercel preview configured for that project. Use synthetic campaigns, not production GM keys, backups or player data. Do not point an unreviewed branch at production.
2. **Server configuration:** Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for each environment on the server only. Store the service role as a sensitive variable. It bypasses row-level security (RLS). Never prefix it with `VITE_`, send it to the browser, log it, commit it or put it in a share URL.
3. **Permissions:** The app calls its own API, not database tables from the browser. Keep RLS enabled. Do not give browser roles direct table or function access. The legacy anonymous fallback in [the server client](api/_supabase.ts) cannot run a locked-down installation.
4. **Build:** Use the repository root. [vercel.json](vercel.json) runs `vite build`, serves `dist/public`, routes `/s/:id` through the share handler and leaves `/api/` for functions. Do not run the SQLite server or a database push command as a Vercel build step.

## Prepare the database

Before changing an existing project, record the target and the last migration actually applied. Take a fresh private backup and verify that it can be restored in isolation. Keep the backup schema out of exposed schemas. Backups contain GM keys and private content.

- **Existing project:** Compare the complete timestamp list below with the migration ledger, not just the names. Confirm that `public.screamsheets` has the owner index, metadata columns and RLS, and that the service role works. Do not replay the original schema or backup. Stop for a DBA review if the migration plan contains anything other than the expected outstanding version.
- **Empty project only:** The first numbered migration is now the bootstrap. Run the numbered chain once, with no separate bootstrap. For an upgrade rehearsal, stop after the seventh file, populate only synthetic fixtures and verify the baseline and backup before seeking Studio approval.

The first three versions reconstruct the deployed foundation for clean installs without resurrecting the prototype's public policies. The four October files retain their SQL but use the timestamps recorded by the hosted project. If another installation used the old `20261028000000` through `20261028000300` filenames or a standalone bootstrap, **stop** and compare its actual schema, backup and migration receipts. Do not blindly repair history, rerun the one-time copy or mark missing SQL as applied. See [Supabase's migration history guidance](https://supabase.com/docs/guides/deployment/database-migrations).

Apply only missing migrations in this order, using a database administrator on the intended project. Run each file as a unit. Do not use historical walkthroughs or commented rollback examples as setup instructions.

| Version | File | Purpose |
| --- | --- | --- |
| `20260628023350` | [Base table](supabase/migrations/20260628023350_create_screamsheets_table.sql) | Create once with RLS and browser access denied. |
| `20260628033832` | [Owner key](supabase/migrations/20260628033832_add_owner_key_to_screamsheets.sql) | Nullable `owner_key` and `idx_screamsheets_owner_key`. |
| `20260628040939` | [Update access](supabase/migrations/20260628040939_add_screamsheets_update_policy.sql) | Backend only, not the retired public policy. |
| `20261028173424` | [Phase 4 backup](supabase/migrations/20261028173424_phase4_backup.sql) | One-time private copy. Do not rerun or overwrite the original backup. |
| `20261028173533` | [Artifact columns](supabase/migrations/20261028173533_phase4_artifact_columns.sql) | Nullable `artifact_type` and `schema_version` preserve legacy rows. |
| `20261028181838` | [RLS lockdown](supabase/migrations/20261028181838_rls_lockdown.sql) | Removes historical public policies and browser grants. The server must already use the service role. |
| `20261028183533` | [Edit timestamps](supabase/migrations/20261028183533_phase5_updated_at.sql) | Adds `updated_at`, needed for conflict detection and recency. |
| `20261231000100` | [Campaign studio](supabase/migrations/20261231000100_studio.sql) | Adds access holds, trash, workspace and revision tables, indexes, triggers and the server-only `studio_command` function. |

Use a migration runner that preserves the filename version. Check that the ledger contains the intended version exactly once after the approved run. Do not apply a second copy under a generated timestamp. If the tool does not record the file version, stop and agree on a reconciliation plan first.

After the studio migration, existing rows start with null `embargo` and `trashed_at`. This keeps existing player links working. A hold of zero means GM only; a positive value means queued. Old browser-only queues are not server holds until the GM imports them or queues those items again.

## Check staging before release

Run the [local checks](README.md#verification) first. The database test replays the full chain in an empty PGlite instance, then backs up a populated Phase 21 fixture, restores it separately and applies only Studio. Neither local recovery nor stubbed handlers prove that the hosted preview works.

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
