"""Run against an isolated local production build, never a hosted library."""
from playwright.sync_api import sync_playwright, expect
from uuid import uuid4
import json
import subprocess

BASE = "http://localhost:5000/"
owner = uuid4().hex
with sync_playwright() as p:
    browser = p.chromium.launch()
    gm = browser.new_page(viewport={"width": 360, "height": 800})
    gm.set_default_timeout(6000)
    errors = []
    gm.on("pageerror", lambda e: errors.append(str(e)))
    gm.add_init_script("localStorage.setItem('screamsheet:gmKey','"+owner+"')")
    by = gm.get_by_test_id
    def click(label):
        gm.get_by_role("button", name=label, exact=True).first.click()

    ids = []
    for kind in ["Newspaper", "Notice", "Letter", "Poster", "Email", "Text"]:
        gm.goto(BASE+"#/new")
        click(kind)
        click("Fantasy")
        name = "Guild "+kind
        by("setup-name").fill(name)
        by("setup-title").fill("Private "+kind)
        if kind == "Email":
            by("setup-detail").fill("guild@example.com")
            by("setup-recipient").fill("scout@example.com")
            by("setup-subject").fill("Expedition")
        if kind == "Newspaper":
            gm.screenshot(path="/tmp/chooser-mobile.png", full_page=True)
            gm.set_viewport_size({"width":1280,"height":900})
            gm.screenshot(path="/tmp/chooser-desktop.png")
        assert gm.evaluate("document.documentElement.scrollWidth<=innerWidth")
        by("create-blank").click()
        expect(by("input-title")).to_have_value("Private "+kind)
        assert "Guild" not in gm.url
        by("input-title").fill("Temporary")
        click("Undo")
        expect(by("input-title")).to_have_value("Private "+kind)
        click("Redo")
        expect(by("input-title")).to_have_value("Temporary")
        click("Undo")
        if kind not in ("Email","Text"):
            expect(by("input-outlet")).to_have_value(name)
        if kind == "Newspaper":
            by("input-outlet").fill("Guild Newspaper Revised")
            by("button-add-paragraph").click()
            click("Duplicate")
            paragraphs = gm.locator('[data-testid^="input-paragraph-"]')
            expect(paragraphs).to_have_count(2)
            gm.get_by_label("Insert near block 1").select_option("before:paragraph")
            expect(paragraphs).to_have_count(3)
            click("Collapse all (3)")
            click("Expand all (3)")
            paragraphs.first.fill("North gate")
            gm.locator(".ss-body > p").first.click()
            expect(paragraphs.first).to_be_focused()
            paragraphs.last.fill("The messenger brought a sealed letter from the northern gate. "*160)
            assert gm.locator(".screamsheet").first.evaluate("el=>el.offsetHeight>1056")
            gm.keyboard.press("Control+k")
            with gm.expect_download(timeout=30000) as pdf:
                gm.get_by_text("Full-width PDF",exact=False).click()
            info=subprocess.check_output(["pdfinfo",pdf.value.path()],text=True)
            assert int(info.split("Pages:")[1].split()[0])>1
            paragraphs.last.fill("South gate")
            gm.keyboard.press("Control+k")
            with gm.expect_download() as backup:
                click("Download editable backup")
            assert owner not in backup.value.path().read_text()
            gm.get_by_label("Template name").fill("Guild copy")
            click("Save as template")
            gm.get_by_role("dialog").wait_for(state="hidden")
        by("button-save").click()
        sid = by("input-sharelink").input_value().split("/")[-1]
        ids.append(sid)
        data = gm.request.get(BASE+"api/screamsheets/"+sid).json()
        assert name in json.dumps(data) and owner not in json.dumps(data)
        if kind == "Email":
            assert data["messages"][0]["fromAddress"]=="guild@example.com"
        if kind == "Text":
            assert data["participants"][1]["name"]==name
        gm.get_by_text("Show player QR code").click()
        expect(gm.get_by_role("img", name="Scan to open this player link")).to_be_visible()
        print("PASS:",kind, "setup, history, save, QR")
        gm.set_viewport_size({"width":360,"height":800})

    gm.goto(BASE)
    gm.get_by_text("Guild copy",exact=True).wait_for()
    click("Use copy")
    expect(by("input-outlet")).to_have_value("Guild Newspaper Revised")
    copy_path=gm.url
    gm.goto(BASE)
    gm.once("dialog",lambda d:d.accept())
    gm.get_by_label("Import a trusted handout backup").set_input_files({"name":"test.json","mimeType":"application/json","buffer":backup.value.path().read_bytes()})
    expect(by("input-outlet")).to_have_value("Guild Newspaper Revised")
    assert gm.url!=copy_path
    by("input-outlet").fill("Another outlet")
    expect(by("save-status-hint")).to_contain_text("Draft on this device")
    gm.goto(copy_path)
    expect(by("input-outlet")).to_have_value("Guild Newspaper Revised")
    gm.goto(BASE)
    gm.get_by_text("Campaigns, search & run session").click()
    search=gm.get_by_label("Search all handouts")
    search.fill("Private Text")
    gm.get_by_label("campaign for Private Text").fill("Greyhawk")
    click("Star")
    click("Queue")
    click("New session link")
    reveal=gm.get_by_role("button",name="Reveal next")
    expect(reveal).to_be_enabled()
    board=gm.get_by_label("Session archive",exact=True).input_value()
    player=browser.new_page()
    player.goto(BASE+"#/s/"+board)
    player.get_by_text("Waiting for the first reveal",exact=False).wait_for(timeout=6000)
    def public():
        return player.request.get(BASE+"api/screamsheets/"+board).text()
    before=public()
    assert all(i not in before for i in ids) and owner not in before and "Private" not in before
    reveal.click()
    player.get_by_text("Handout 1").click(timeout=18000)
    after=public()
    assert ids[-1] in after and all(i not in after for i in ids[:-1]) and "Private" not in after
    player.get_by_role("button",name="Read",exact=True).click()
    expect(player.get_by_test_id("handout-reader")).to_contain_text("Guild Text")
    player.once("dialog",lambda d:d.accept("My clue"))
    player.get_by_role("button",name="Bookmark",exact=True).click()
    player.goto(BASE)
    player.get_by_text("Player bookmarks",exact=False).click()
    expect(player.get_by_text("My clue",exact=True)).to_be_visible()
    assert not errors,errors
    print("PASS: template copy, campaign search, separate player archive and live reveal")
    browser.close()
