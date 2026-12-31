# Phases 10–15: review and validation

Base 4673f98. No database migration or legacy URL changes required. Deploy
the summary-capable API before or alongside Home. Older clients retain the
full-list contract. Summary pages use deterministic descending timestamp and
ID ordering with offsets; refresh if the library changes between pages.

## Local results

Follow phase-10-baseline.md. Run each browser suite on a fresh seeded SQLite
database and include python script/e2e-upgrades.py. The latter creates and
removes synthetic rows using a unique test owner. Do not use real campaign data.

| Legacy headline, 390 × 844, CPU 4x | Base | Final |
|---|---:|---:|
| Requested JS recompressed with gzip | 333,210 B | 141,821 B |
| Median ready | 446 ms | 443 ms |
| Worst ready | 640 ms | 550 ms |

Final five runs: 550, 509, 402, 443, 394 ms. An earlier development run
measured a 605 ms median. The 57.4% JS reduction is repeatable; timing is noisy.
Do not infer a reliable latency improvement from these local samples.

Passed npm test, npm run check, npm run build and separate hosted handler
typecheck (npx tsc --noEmit --skipLibCheck --target es2022 --module nodenext
--moduleResolution nodenext api/screamsheets/index.ts). Chromium suites:
legacy, builder, phase6, phase7, phase8, phase9 and upgrades all passed on
isolated data. The new suite compares PNG bytes between modes, checks PDF
signature, pagination on 100 rows, keyboard mode switching, draft recovery,
template identity on direct edits, and typing during a pending create.

## Review before release

- Verify the hosted Supabase list on staging, including null legacy types,
  mixed filters, multiple pages and a large image. No live database tested.
- Check native iOS Safari and Android Chrome, screen reader order, 200% zoom
  and paper output. A simulated viewport is not a physical device.
- Measure a 50-block typing trace, try representative large photos and run
  the timed GM/player walkthrough before declaring those targets met.
- New settings are sheet presets, not rules engines. Add catalog data in
  client/src/lib/settingsCatalog.ts and keep old template IDs stable.
  Keep the reader independent of export DOM. If rolling back, retain support
  for new template IDs before editing previously saved new-setting sheets.
