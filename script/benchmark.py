"""Run on isolated data with: npm run build && bash script/run-browser.sh benchmark."""
import gzip
import statistics
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5000/"
# Check bytes, not elapsed time: runner load can dominate short timing samples.
PLAYER_JS_BUDGET = 128 * 1024
with sync_playwright() as p:
    browser = p.chromium.launch()
    times, sizes = [], []
    for run in range(5):
        page = browser.new_page(viewport={"width": 390, "height": 844})
        session = page.context.new_cdp_session(page)
        session.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        scripts = []
        page.on("response", lambda r: scripts.append(r) if r.request.resource_type == "script"
                and r.url.startswith(BASE) and r.ok and ".js" in r.url else None)
        page.goto(BASE + "#/s/legacy001", wait_until="domcontentloaded")
        page.wait_for_function("""() => document.querySelector('[data-state=ready][data-testid=view-main]')
            && document.body.innerText.includes('LEGACY HEADLINE')""")
        times.append(round(page.evaluate("performance.now()")))
        page.wait_for_load_state("networkidle")
        sizes.append(sum(len(gzip.compress(r.body(), compresslevel=6)) for r in scripts))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not any("jspdf" in r.url for r in scripts)
        page.close()
    print("Ready ms:", times, "median:", statistics.median(times), "worst:", max(times))
    print("Cold JS gzip bytes:", sizes)
    browser.close()
    assert min(sizes) > 0, "No same-origin JavaScript was measured"
    assert max(sizes) <= PLAYER_JS_BUDGET, f"Player JS exceeds {PLAYER_JS_BUDGET} gzip bytes"
