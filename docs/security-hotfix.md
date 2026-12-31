# Phase 4.5 security hotfix

This is historical context, not a deployment procedure. For the current schema, migration order, staging checks and rollback precautions, follow the [hosted rollout guide](../SUPABASE_VERCEL_GUIDE.md).

The original prototype allowed browser roles to access the handout table directly. This bypassed the GM ownership checks in the application API. The [lockdown migration](../supabase/migrations/20261028000200_rls_lockdown.sql) removed those grants and public policies. RLS remains enabled.

## Controls to preserve

- **Server access:** Use the server-only service role. Never add a service role to client configuration or pass it to a browser.
- **Ownership:** The API checks the GM key and limits library queries and edits to that owner. Public responses must omit the key, private titles, hidden material and protected passages.
- **Studio data:** Keep workspace entries, revisions and the studio command unavailable to browser roles. The [studio migration](../supabase/migrations/20261231000100_studio.sql) adds those objects and their permission rules.
- **Recovery:** Do not execute the commented rollback in the old lockdown migration or reintroduce anonymous policies. Fix configuration or roll forward with compatible handlers. An older reader may disclose held or redacted content.

If a library was used under the original prototype's open policies, treat its old key as potentially exposed. Do not reuse it for new confidential material. Back up data privately and plan any transfer to a fresh, unique GM key with the library owner.
