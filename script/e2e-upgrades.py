"""Local-only Phase 10–15 regression checks. Requires running npm start and seeded data.db."""
from playwright.sync_api import sync_playwright, expect
import json
import sqlite3
from uuid import uuid4

BASE = "http://localhost:5000/"
owner = uuid4().hex
db = sqlite3.connect("data.db")
assert db.execute("select count(*) from screamsheets where id='legacy001'").fetchone()[0]


def library(request):
    with db:
        for i in range(100):
            db.execute("""insert into screamsheets
                (id, title, template, branding, settings, blocks, created_at, owner_key, artifact_type)
                select ?,title,template,branding,settings,blocks,created_at,?,?
                from screamsheets where id='legacy001'""",
                (owner+str(i), owner, [None, "sheet", "emailThread", "textThread"][i % 4]))
    seen = set()
    for i in range(4):
        r = request.get(BASE + f"api/screamsheets?summary=1&owner={owner}&page={i}")
        data = r.json()
        assert r.ok and len(r.body()) < 30000 and len(data["items"]) == 25
        assert data["more"] == (i < 3)
        for row in data["items"]:
            assert set(row) == {"id", "title", "type", "createdAt", "template"}
            assert row["id"].startswith(owner)
            seen.add(row["id"])
    assert len(seen) == 100
    for kind in ["sheet", "textThread", "emailThread"]:
        page = request.get(BASE + f"api/screamsheets?summary=1&owner={owner}&kind={kind}").json()
        assert len(page["items"]) == 25 and all(x["type"] == kind for x in page["items"])
        assert page["more"] == (kind == "sheet")
    assert request.get(BASE+"api/screamsheets?summary=1").json()["items"] == []
    print("PASS: 100 equal-time rows, projections, filters, pagination and unkeyed list")


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url


def exercise(browser):
    page = browser.new_page(viewport={"width":320,"height":740}, reduced_motion="reduce")
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE)
    page.get_by_text("Try a sample", exact=True).wait_for()
    fits(page)
    page.get_by_text("Start blank", exact=True).click()
    page.get_by_test_id("create-blank").click()
    page.get_by_test_id("input-title").wait_for()
    assert page.locator('[data-testid^="input-headline-"]').count() == 0
    fits(page)
    page.goto(BASE+"#/build/lantern-port-v1")
    expect(page.locator('[data-testid^="input-headline-"]').first).to_have_value("The midnight ferry is missing")
    page.get_by_test_id("button-add-byline").click()
    expect(page.locator('[data-testid^="input-dateline-"]').last).to_have_value("East Quay")
    page.get_by_text("Use private library", exact=True).click()
    page.get_by_label("GM key", exact=True).fill(owner)
    page.get_by_role("button", name="Use key").click()
    page.get_by_test_id("button-save").click()
    link = page.get_by_test_id("input-sharelink").input_value()
    sid = link.split("/")[-1]
    item = page.request.get(BASE+"api/screamsheets/"+sid).json()
    assert item["branding"]["paper"] and item["settings"]["hideStatus"]
    assert "NIGHT CITY" not in json.dumps(item).upper()
    print("PASS: blank start, fantasy defaults, inline library and save")
    page.goto(link)
    reader = page.get_by_test_id("handout-reader")
    expect(reader).to_contain_text("midnight ferry")
    fits(page)
    def png():
        with page.expect_download(timeout=20000) as out:
            page.get_by_test_id("button-view-png").click()
        return out.value.path().read_bytes()
    first = png()
    assert first.startswith(b"\x89PNG")
    original = page.get_by_role("button", name="Original", exact=True)
    original.focus()
    page.keyboard.press("Enter")
    expect(reader).to_have_count(0)
    assert png() == first
    for width in [390,768,1280,320]:
        page.set_viewport_size({"width":width,"height":800})
        expect(original).to_have_attribute("aria-pressed","true")
        fits(page)
    page.get_by_role("button", name="Read", exact=True).click()
    with page.expect_download(timeout=20000) as out:
        page.get_by_test_id("button-view-pdf").click()
    assert out.value.path().read_bytes().startswith(b"%PDF")
    print("PASS: keyboard mode switch, resize, identical PNGs, PDF in reading mode")
    page.goto(BASE+"#/build/lantern-port-v1?edit="+sid)
    page.get_by_test_id("banner-editing").wait_for()
    page.get_by_test_id("input-title").fill("Saved harbor notice")
    page.get_by_test_id("button-save").click()
    expect(page.get_by_test_id("save-status")).to_have_attribute("data-status","saved")
    assert page.request.get(BASE+"api/screamsheets/"+sid).json()["template"] == "lantern-port-v1"
    page.goto(BASE+"#/build/relay-nine-v1")
    expect(page.locator('[data-testid^="input-headline-"]').first).to_have_value("Dock 04 under quarantine")
    page.get_by_test_id("input-title").fill("Station draft")
    expect(page.get_by_test_id("save-status-hint")).to_contain_text("Draft on this device")
    page.goto(BASE)
    page.get_by_text("Resume draft", exact=True).click()
    page.get_by_test_id("button-restore-draft").click()
    expect(page.get_by_test_id("input-title")).to_have_value("Station draft")
    def pending(route):
        response = route.fetch()
        page.get_by_test_id("input-title").fill("Newer unsent edit")
        route.fulfill(response=response)
    page.route("**/api/screamsheets", pending, times=1)
    page.get_by_test_id("button-save").click()
    new_id = page.get_by_test_id("input-sharelink").input_value().split("/")[-1]
    expect(page.get_by_test_id("save-status")).to_have_attribute("data-status", "unsaved")
    backup = page.evaluate("id=>localStorage.getItem('screamsheet:draft:'+id)", new_id)
    assert json.loads(backup)["sheet"]["title"] == "Newer unsent edit"
    expect(page.get_by_test_id("save-status")).to_have_attribute("data-status", "saved")
    assert page.request.get(BASE+"api/screamsheets/"+new_id,headers={"X-GM-Key":owner}).json()["title"] == "Newer unsent edit"
    assert "Newer unsent edit" not in page.request.get(BASE+"api/screamsheets/"+new_id).text()
    print("PASS: edit URL retains template, slow create preserves later changes through autosave")
    page.goto(BASE+"#/s/legacy001")
    expect(reader).to_contain_text("LEGACY HEADLINE")
    assert not errors, errors
    print("PASS: station draft recovery, legacy reader, no page errors")


try:
    with sync_playwright() as p:
        library(p.request.new_context())
        br = p.chromium.launch()
        exercise(br)
        br.close()
finally:
    with db:
        db.execute("delete from screamsheets where owner_key=?", (owner,))
    db.close()
