# Public handout guides and optional reach counts

The guides and player referrals work without a new database table, an account or a reporting service. The hosted counters start **off**. The two SQL files in [optional](optional/) are operator tools, not migrations. Never move them into `supabase/migrations` or run them during a build.

## Public routes

| Clean path | Built-in sample | Editor fragment |
| --- | --- | --- |
| `/rpg-text-message-generator` | Fixer job offer | `#/build/text/text-cyber` |
| `/rpg-newspaper-generator` | Night City Today | `#/build/nct-tech` |
| `/rpg-email-generator` | Forwarded dossier | `#/build/email/email-fixer-intel` |
| `/fantasy-newspaper-generator` | Saltmere Gazette | `#/build/saltmere-v1` |
| `/gm-handout-generator` | Relay Nine quarantine order | `#/build/relay-nine-v1` |
| `/session-reveals` | Westbridge Rail dispatch | `#/build/night-mail-v1` |

[Shared routes](../shared/discovery.ts), [guide text](../script/guideCopy.ts) and [static rendering](../script/handoutGuides.ts) are the source of truth. Both `vite build` and `npm run build` emit six HTML files, plain-text robots instructions and a seven-URL XML sitemap in `dist/public`. Each page has its own canonical URL, three steps, a full-size WebP and a 1200 × 630 JPEG social preview. The editor needs JavaScript; the guides and their links do not.

- **Hosting:** [Vercel clean URLs](https://vercel.com/docs/project-configuration/vercel-json) and Express serve `/<slug>.html` at `/<slug>`. The Vite development middleware renders the same content. Keep `/s/:id` mapped to the share handler; the editor stays on the root with hash routing. Do not reinstall the catch-all rewrite to `index.html`: it disguises missing files as successful pages. For a fork, change the canonical origin in [legalCopy](../shared/legalCopy.ts), [index.html](../client/index.html), previews and tests.
- **Indexing:** The sitemap contains only the root and the six clean paths. Share pages include a noindex directive and suppress the referrer during the redirect. API, share and old root edit/load URLs receive noindex headers. The app marks non-home hash views noindex in the DOM; fragments do not reach the server. The share route is crawlable so clients can see its noindex and preview metadata. Noindex is not access control. Keep secret handouts GM only and check the player projection.
- **Referrals:** Guide buttons and the player footer select from fixed built-ins, never from a saved payload, private title or URL parameter. Different formats lead to matching editors, including a separate proclamation. Turning credit off hides the player referral. The new link is outside the handout and downloads. Existing archive and player links remain unchanged.
- **Adding a guide:** Add the catalog entry and original copy, export only a built-in fictional player example, then add `<id>.webp` and `<id>-social.jpg` to `client/public/guides`. Match intrinsic dimensions, alt text and caption. Update the route fixtures, optional SQL allowlist and checks together. No build step should fetch a real handout.

## What the counts mean

Place the source **before** the fragment, e.g. [open a Discord sample](https://screamsheet.vercel.app/?src=discord#/build/text/text-cyber). Only `discord`, `downlink`, `nexus`, `directory`, `player`, `search`, `guide` and `unknown` are valid. A recognized `src` takes priority over `utm_source`, then a short list of search or Discord referrer hosts. No recognized signal means the last recognized tab label, otherwise `guide` for an untagged guide or `unknown`. The first recorded example open fixes its source for follow-up actions at that placement. The editor strips source parameters from the displayed URL.

| Action | When the browser sends it | What it cannot prove |
| --- | --- | --- |
| `guide` | A guide loads with JavaScript | Reading time or a unique visitor |
| `open` | A fresh, recognized example initializes | A completed edit |
| `export` | A GM PNG or PDF export resolves | Whether the file was kept or opened |
| `copy` | A GM handout or archive link is written to the clipboard | Whether a player received it |

One tab attempts each action at most once per placement using session storage. A second export, switching PNG to PDF, reloading, canceling or failing a copy, autosaving, downloading in player view and operating a projector do not create extra successes. An ordinary workspace export or archive copy has placement `workspace` with no corresponding example open.

- **hits:** Accepted messages for the action, UTC receipt day, source and place. Not raw clicks. The individual export and copy totals can include the same tab.
- **finishes:** First export **or** successful copy at that placement in the tab. A tab finishing two placements contributes two finishes. The first success of a tab sets milestone `tab`; each subsequent placement's first success sets `place`. Other messages use `none`.
- **firsts:** Only a `tab` milestone increments this column. Sum it across all rows, including workspace, for a rough count of tabs that finished anything. Never sum exports plus copies to estimate finished tabs.

Run [the read-only report](optional/reach-report.sql) as an authorized database operator, replacing the two example dates with full UTC days. For SQLite change the table name as shown in the file. Compare the same source and example over equal windows. For example, 5 finishes and 12 opens give 41.7%; that is arithmetic, not a measured result. For multiple examples divide total example finishes by total example opens, not the average of percentages. Exclude `workspace` from both.

The rate is a directional ratio, **not a joined cohort**. Opens and finishes can cross midnight or reporting windows. Tabs can be restored, duplicated or blocked. Missing messages, bot traffic and forged counts are possible. A rate over 100% needs investigation, not clamping. No data, disabled collection and no denominator mean unknown, not zero. Compare trends with existing pageviews separately; changed exclusions for private views can shift that baseline.

## Collection boundary

The browser posts only `action`, `source`, `place` and `milestone` to `/api/reach`. It omits credentials and the referrer. The handler accepts fixed values from same-origin JSON and rejects extra fields, GM headers, cookies, referrers and authorization. The table stores a day, three labels and three integers, not request bodies, GM keys, handout IDs, titles, player details or persistent visitor IDs. There is no public read endpoint.

Global Privacy Control, Do Not Track, inaccessible session storage and offline use skip new counts. No queue, retries or waiting on the counter before a download. The existing Vercel pageview integration is separate: it skips privacy signals, suppresses private views and uses clean paths. Normal network and hosting logs are outside the aggregate table. Review host retention and any notice or consent requirements before enabling collection.

## Verify and roll out separately

1. **Local only:** Run the [README checks](../README.md#verification). Loopback defaults to local SQLite. The first valid event creates `handout_reach` in the disposable database. Set `VITE_HANDOUT_METRICS=false` for both build and server to turn off local counts. No hosted credentials are required.
2. **Review only:** The [Git deployment rule](https://vercel.com/docs/project-configuration/git-configuration) in `vercel.json` disables automatic Vercel builds for `growth/handout-guides` only. It does not alter the production branch. A draft PR is not approval to deploy. Do not merge until the intended production behavior, including automatic integrations, is approved.
3. **Staging, only after approval:** Test the app with metrics off first. If counters are approved separately, confirm a dedicated staging database and staging-only server credentials. Review and run [handout-reach.sql](optional/handout-reach.sql) there as the database owner. Verify anonymous and authenticated roles cannot call the RPC or read the table. Scope `VITE_HANDOUT_METRICS=true` and server-only `HANDOUT_METRICS_ENV=preview` to that isolated preview only. Confirm the runtime reports `VERCEL_ENV=preview`. Rebuild only the approved preview. Never use a production service role on a preview.
4. **Production, separate decision:** Recheck the target and approvals for release, SQL and measurement. The entire feature works with counters off. If approved, run the reviewed SQL on the intended project, verify permissions, then set `VITE_HANDOUT_METRICS=true` and `HANDOUT_METRICS_ENV=production` only in production and rebuild. Missing or mismatched server targets disable writes; a 204 alone does not prove a row was recorded. Never put credentials into a `VITE_` variable.
5. **Rollback:** For measurement, remove the flag and target and rebuild the affected environment. To stop writes before a rebuild, an authorized database owner can revoke service-role execute on `public.increment_handout_reach(text,text,text,text)`. A 503 must never break an export. Keep existing counts private pending a retention decision; do not drop schemas or alter Campaign Studio. For an app rollback, restore the last approved build and its routing together. Review external links before reverting clean paths.

## Release acceptance

- [ ] Visit each clean path without JavaScript and check the heading, three steps, screenshot and canonical URL. Confirm the root and six pages appear once in the XML, robots is plain text, unknown paths return 404, and a fictional share still works without indexing.
- [ ] At 320 and 390 CSS pixels and on desktop, open the correct blank example from each guide and return with Back. Export a dark chat, a dark email and a paper gazette. Inspect the redacted dispatch in a separate player view.
- [ ] Follow a player's credit into the right built-in sample, verify it carries no handout data and verify that opting out hides the link. Keep titles, captures and reports free of campaign content.
- [ ] With counters disabled on a hosted build, verify no reach requests from a new tab. On an approved isolated enabled build, open the text guide with a recognized label, export twice and copy once. Expect 1 guide, 1 open, 1 export, 1 copy, 1 finish and 1 first. A second example can add a finish but not a second first.
- [ ] Block the endpoint, deny clipboard access, enable a privacy signal and test offline access. Editing and downloads should remain available when their own prerequisites are met. Compare the report with the disposable fixtures, not player records.
- [ ] Only after release and separate approval, follow [Google's sitemap submission instructions](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and monitor [search performance](https://support.google.com/webmasters/answer/7576553). A sitemap is a discovery aid, not an indexing guarantee.
