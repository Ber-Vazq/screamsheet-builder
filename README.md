# Screamsheet Builder

Create in-world newspapers, notices, letters, posters, emails and text conversations for tabletop RPGs. Start with a template or choose a format, setting and outlet independently. Players can read a link on a phone, follow a live archive or watch a shared screen.

[Try a campaign session](docs/campaign-studio.md#try-a-session-in-five-minutes) · [Start blank and edit](docs/creative-workspace.md) · [Deploy on Vercel and Supabase](SUPABASE_VERCEL_GUIDE.md)

## Edit an example

Open a [fixer’s text conversation](https://screamsheet.vercel.app/#/build/text/text-cyber), [forwarded dossier](https://screamsheet.vercel.app/#/build/email/email-fixer-intel) or [Night City front page](https://screamsheet.vercel.app/#/build/nct-tech). Change one detail, tap **Preview** on a phone and export a PNG or PDF. Trying a sample does not require a GM key.

The [handout guide notes](docs/discovery.md) cover the six public pages, clean URLs, player referrals, opt-in aggregate counts and weekly reporting. They do not require a Campaign Studio schema change.

## How it works

- **Prepare:** Use a secret GM key to open your library on different devices. Save campaign profiles, contacts, brands, images, template variables, favorites and a reveal queue.
- **Build:** Edit the page layout, move or duplicate blocks, frame images and add optional effects. Select an item in the preview to focus its editor. Search commands and content with Ctrl/Cmd + K.
- **Protect:** Keep a handout GM only, hide a row or wrap a passage in `[[double brackets]]`. Check the player preview before sharing. PNG and PDF use the player copy; editable JSON includes private content.
- **Run:** Share an archive link or QR code, reveal items in any order, and control a second screen. Players can search the archive and adjust their reading preferences.
- **Recover:** Compare earlier saves, restore named checkpoints, recover trash or transfer a campaign. Opt in to offline editing on a trusted device.

**A private library is not the same as a private link.** By default anyone with a saved handout's player link can open its player copy. Select **GM only until revealed** before saving a secret. Never share a GM key, private backup or builder URL with players.

## Local development

Use a recent Node.js version supported by Vite 7 and npm. The Express app uses a local SQLite `data.db` and creates the needed tables, indexes and triggers on startup. No hosted credentials are needed.

```bash
npm ci
npm run dev
```

Open [localhost:5000](http://localhost:5000). To test production assets and the optional offline pack, run `npm run build` followed by `npm start` instead. Back up any existing local database before starting a newer version.

## Verification

The TypeScript project covers the client, shared code and Express. Run the separate NodeNext check for the deployed API handlers as well.

```bash
npm run check
npm test
npm run test:studio
npx tsc --noEmit --skipLibCheck --target es2022 --module nodenext --moduleResolution nodenext api/reach.ts api/studio.ts api/screamsheets/*.ts api/share/*.ts
npm run build
bash script/run-browser.sh
bash script/run-browser.sh benchmark
```

The browser runner requires Bash, curl, Python 3 (as `python`), Playwright Chromium and `pdfinfo` from Poppler. Install the Python package and browser with `python -m pip install playwright` and `python -m playwright install chromium`. Each suite gets its own server, port and disposable SQLite database. Pass suite names to run a subset, for example `bash script/run-browser.sh campaign presentation offline`. Do not run fixture seeders against real campaign data.

`npm test` includes guide metadata, template safety, counter privileges and a stubbed Vercel counter. After the build, `bash script/run-browser.sh discovery` checks the clean routes, mobile layouts, player referrals, export colors, privacy controls and successful versus failed actions in isolation.

`test:studio` exercises player projections, document editing, fresh PostgreSQL setup, a populated Phase 21 backup restore and upgrade in disposable PGlite, and Vercel handlers with a stubbed Supabase client. Expected corrupt-row fixtures log decode warnings. Local tests do not verify a deployed Supabase project.

The separate [player benchmark](docs/campaign-studio.md#player-page-benchmark) checks a 128 KiB compressed JavaScript budget for the legacy share route. It reports timing without using machine-dependent elapsed time as a pass or fail condition.

## Hosting

The UI uses React, TypeScript, Vite, Tailwind, wouter hash routes and TanStack Query. Production uses Vercel functions and Supabase PostgreSQL, separate from the Express/SQLite development backend.

**Before deploying this version**, follow the [rollout guide](SUPABASE_VERCEL_GUIDE.md). Verify the seven baseline versions and the [studio migration](supabase/migrations/20261231000100_studio.sql) on isolated staging. The build does not run migrations, but the [Supabase GitHub integration](https://supabase.com/docs/guides/deployment/branching/github-integration) can run them independently on merge. Obtain production approval and verify the database before promoting the matching app. Keep the service role server-only, keep RLS enabled and never grant browsers direct table or studio function access.
