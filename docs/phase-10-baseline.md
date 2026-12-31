# Phase 10: reproducible local baseline

Use a disposable checkout and SQLite database. Install dependencies with npm ci,
pip install playwright and python -m playwright install chromium --only-shell.
Run npm run check, npm test, npm run build and npm start. In another terminal
run python script/seed-legacy.py (replaces the two test rows), then npm run benchmark.
Run script/e2e-{legacy,builder,phase6,phase7,phase8,phase9}.py individually with Python,
reseeding before each suite. Do not run fixture scripts against user data.

At 4673f98, five fresh headless Chromium contexts at 390 × 844, CPU throttled
4x, local production build, no network throttling: 333,210 bytes of requested JS
recompressed with gzip level 6. Legacy viewer ready with headline in 640, 446,
430, 425, 494 ms (median 446, worst 640). This is a DOM readiness check, not
LCP or a production network measurement. Compare only under the same conditions.
