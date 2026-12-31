"""Campaign, editor, media, revision and transfer workflows on a disposable server."""
import json
import subprocess
from playwright.sync_api import expect
from studio_browser import (BASE, KEY, accept, browsers, button, command, drag,
                            fits, get, save, saved, shot, studio)


with browsers() as (gm, new):
    by = gm.get_by_test_id
    gm.goto(BASE)
    button(gm, "New campaign").click()
    dialog = gm.get_by_role("dialog")
    field = dialog.get_by_label
    field("Campaign name").fill("The Lantern Guild")
    field("Setting").select_option("Fantasy")
    field("Location").fill("East Quay")
    field("In-world date").fill("Winter 31")
    field("Current session").fill("Episode 2")
    field("Default outlet").fill("Quayside Daily")
    field("News columns").select_option("3")
    button(dialog, "Add entry").click()
    field("Entry name").fill("Vera Pike")
    field("Placeholder alias").fill("scout")
    field("Contact / address").fill("pike@example.org")
    field("Affiliation").fill("Harbor Watch")
    field("Private notes").fill("Private directory note")
    button(dialog, "Add variable").click()
    field("Variable 1").fill("signal")
    field("Value 1").fill("gold lantern")
    gm.set_viewport_size({"width": 360, "height": 800})
    shot(gm, "campaign-mobile")
    fits(gm)
    button(dialog, "Save campaign").click()
    expect(dialog).to_have_count(0)
    expect(button(gm, "Use campaign The Lantern Guild")).to_have_attribute("aria-pressed", "true")
    fits(gm)
    gm.set_viewport_size({"width": 1360, "height": 920})
    gm.get_by_role("link", name="New handout", exact=True).click()
    expect(by("setup-name")).to_have_value("Quayside Daily")
    expect(button(gm, "Fantasy")).to_have_attribute("aria-pressed", "true")
    by("setup-title").fill("Private GM edition")
    by("create-blank").click()
    expect(by("input-outlet")).to_have_value("Quayside Daily")
    command(gm, "add paragraph", "Add paragraph")
    para = gm.locator('[data-testid^=input-paragraph-]')
    expect(para.first).to_be_focused()
    para.first.fill("{{scout}} found the {{signal}} at {{city}} on {{campaign.date}}.")
    command(gm, "fill campaign", "Fill campaign fields")
    expect(para.first).to_have_value("Vera Pike found the gold lantern at East Quay on Winter 31.")
    by("button-add-paragraph").click()
    para.last.fill("Wharf manifest")
    expect(by("pane-preview").locator("[data-linked]")).to_contain_text("Wharf manifest")
    gm.keyboard.press("Alt+ArrowUp")
    expect(para.first).to_be_focused()
    gm.keyboard.press("Control+Enter")
    expect(by("pane-preview")).to_be_focused()
    gm.keyboard.press("Escape")
    expect(para.first).to_be_focused()
    button(gm, "Collapse all (2)").click()
    gm.keyboard.press("Control+k")
    palette = gm.get_by_placeholder("Search commands and content")
    palette.fill("Wharf manifest")
    expect(gm.get_by_role("option").filter(has_text="Wharf manifest")).to_be_visible()
    shot(gm, "command-menu")
    palette.press("Enter")
    expect(para.last).to_be_focused()
    expect(para.last).to_have_value("Wharf manifest")
    button(gm, "Page break before").last.click()
    expect(button(gm, "Edit page 2")).to_have_attribute("aria-pressed", "true")
    expect(gm.get_by_label("Page columns")).to_have_value("3")
    gm.get_by_label("Page columns").select_option("1")
    gm.get_by_label("Repeating footer").fill("Winter issue")
    button(gm, "Duplicate page").click()
    expect(gm.locator("[data-print-page]")).to_have_count(3)
    button(gm, "Move page earlier").click()
    expect(button(gm, "Edit page 2")).to_have_attribute("aria-pressed", "true")
    accept(gm)
    button(gm, "Delete page").click()
    by("pane-preview").get_by_text("Vera Pike", exact=False).click()
    expect(button(gm, "Edit page 1")).to_have_attribute("aria-pressed", "true")
    expect(para.first).to_be_focused()
    expect(gm.get_by_label("Page columns")).to_have_value("3")
    gm.keyboard.press("Alt+ArrowDown")
    expect(para.first).to_have_value("Wharf manifest")
    expect(para.first).to_be_focused()
    expect(button(gm, "Edit page 2")).to_have_attribute("aria-pressed", "true")
    print("PASS: campaign defaults, field resolution, palette, keyboard and cross-page selection")

    # Simulate a paste with a real raster, then drag both the photograph and a corner.
    gm.evaluate("""async () => {
        const c=document.createElement('canvas'); c.width=360; c.height=200;
        const ctx=c.getContext('2d');ctx.fillStyle='#155e75';ctx.fillRect(0,0,360,200);
        ctx.fillStyle='white';ctx.fillRect(80,20,120,100);
        const data=new DataTransfer();
        const blob=await new Promise(resolve=>c.toBlob(resolve));
        data.items.add(new File([blob],'lantern.png',{type:'image/png'}));
        window.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));
    }""")
    gm.get_by_text("Frame and filter", exact=True).click()
    crop = by("image-cropper")
    expect(crop.locator("img")).to_be_visible()
    drag(gm, crop, 40, 18)
    assert int(gm.get_by_label("Horizontal focus").input_value()) < 50
    drag(gm, crop.locator('[data-handle=br]'), -40, -20)
    assert int(gm.get_by_label("Zoom", exact=True).input_value()) > 115
    gm.get_by_label("Image tone").select_option("halftone")
    gm.get_by_label("Brightness").press("ArrowRight")
    gm.get_by_label("Contrast", exact=True).press("ArrowLeft")
    gm.once("dialog", lambda d: d.accept("Guild map"))
    button(gm, "Save to images").click()
    expect(gm.get_by_label("Use library image")).to_be_visible()
    shot(gm, "image-editor")
    gm.get_by_text("Document effects", exact=True).click()
    gm.get_by_label("Document effect", exact=True).select_option("seal")
    gm.get_by_label("Inscription").fill("Approved")
    gm.get_by_label("Show margin guides").check()
    expect(gm.locator("[data-editor-guide]")).to_have_count(2)
    by("preview-mode-print").click()
    shot(gm, "print-editor")
    with gm.expect_download(timeout=30000) as result:
        by("button-export-pdf").click()
    info = subprocess.check_output(["pdfinfo", result.value.path()], text=True)
    assert int(info.split("Pages:")[1].split()[0]) == 2
    assert "private" not in result.value.suggested_filename.lower()

    def png():
        with gm.expect_download(timeout=30000) as result:
            by("button-export-png").click()
        return result.value.path().read_bytes()

    before = png()
    gm.get_by_label("Show margin guides").uncheck()
    button(gm, "Edit page 1").click()
    assert before.startswith(b"\x89PNG") and png() == before
    sid = save(gm)
    record = get(gm, sid).json()
    assert "Private GM edition" not in str(record) and "Private directory note" not in str(record)
    assert [p["columns"] for p in record["settings"]["pages"]] == [3, 1]
    assert record["settings"]["effect"] == "seal"
    photo = record["blocks"][-1]
    assert photo["tone"] == "halftone" and photo["brightness"] == 101 and photo["contrast"] == 99
    assert photo["src"].startswith("data:image/png") and photo["focusX"] < 50
    assert not any("data:image" in str(row) for row in studio(gm)["recent"])
    print("PASS: pasted image, pan, crop, image shelf, effects, two-page PDF and guide-free PNG")

    command(gm, "versions", "Versions and checkpoints")
    field("Checkpoint name").fill("Before the storm")
    button(dialog, "Save checkpoint").click()
    expect(dialog).to_contain_text("These versions match")
    gm.keyboard.press("Escape")
    by("input-title").fill("Changed headline")
    assert save(gm) == sid
    button(gm, "Versions").click()
    checkpoint = field("Restore from").locator("option").filter(has_text="Before the storm")
    field("Restore from").select_option(checkpoint.get_attribute("value"))
    expect(dialog).to_contain_text("Changed headline")
    expect(dialog).to_contain_text("Private GM edition")
    auto = field("Compare with").locator("option").filter(has_text="Autosnapshot")
    field("Compare with").select_option(auto.first.get_attribute("value"))
    expect(dialog).to_contain_text("These versions match")
    accept(gm)
    button(dialog, "Restore selected version").click()
    expect(by("input-title")).to_have_value("Private GM edition")
    assert save(gm) == sid and get(gm, sid, True).json()["title"] == "Private GM edition"
    gm.goto(BASE)
    expect(by("continue-working")).to_contain_text("The Lantern Guild")
    gm.get_by_text("Campaigns, search & run session").click()
    button(gm, "Star").click()
    expect(button(gm, "Unstar")).to_be_visible()
    print("PASS: named and automatic snapshots, compare, restore in place and favorite")

    other = new(width=360)
    other.goto(BASE)
    expect(other.get_by_test_id("continue-working")).to_contain_text("Episode 2")
    expect(other.get_by_role("link", name="Private GM edition", exact=True)).to_be_visible()
    fits(other)
    shot(other, "dashboard-mobile")
    other.set_viewport_size({"width": 1360, "height": 920})
    shot(other, "dashboard-desktop")
    button(other, "Quick view Private GM edition").click()
    expect(other.get_by_role("dialog")).to_contain_text("Wharf manifest")
    other.keyboard.press("Escape")
    other.get_by_role("link", name="Resume", exact=True).click()
    expect(other.get_by_test_id("input-title")).to_have_value("Private GM edition")
    other.get_by_test_id("button-add-image").click()
    other.get_by_label("Use library image").select_option(label="Guild map")
    expect(other.get_by_text("Frame and filter", exact=True)).to_be_visible()
    other.goto(BASE + "#/new")
    button(other, "Email").click()
    other.get_by_label("From directory").select_option(label="NPC: Vera Pike")
    expect(other.get_by_test_id("setup-detail")).to_have_value("pike@example.org")
    other.get_by_test_id("create-blank").click()
    expect(other.get_by_label("From address")).to_have_value("pike@example.org")
    other.close()
    print("PASS: second GM browser, mobile dashboard, quick view, resume, synced image and contact")

    accept(gm)
    by("button-delete-" + sid).click()
    by("button-delete-" + sid).wait_for(state="detached")
    assert get(gm, sid).status == get(gm, sid, True).status == 404
    gm.locator("summary").filter(has_text="Backups & recovery").click()
    button(gm, "Restore").click()
    expect(gm.get_by_text("Restored to your GM library.")).to_be_visible()
    assert get(gm, sid).status == 404 and get(gm, sid, True).ok
    assert studio(gm, "history", id=sid)
    button(gm, "New session link").click()
    expect(button(gm, "Copy player link")).to_be_visible()
    board = gm.get_by_label("Session archive", exact=True).input_value()
    studio(gm, "release", id=sid, board=board, heading="Gate manifest")
    assert "Gate manifest" in get(gm, board).text()
    gm.get_by_label("Include all library templates and images").check()
    with gm.expect_download() as backup:
        button(gm, "Export campaign").click()
    pack = json.loads(backup.value.path().read_bytes())
    assert KEY not in str(pack) and len(pack["files"]) == 1 and len(pack["documents"]) == 2
    assert pack["profile"]["directory"][0]["name"] == "Vera Pike"
    accept(gm)
    gm.get_by_label("Import a campaign backup").set_input_files(backup.value.path())
    expect(gm.get_by_text("Campaign imported with new private links.")).to_be_visible()
    w = studio(gm)
    assert len(w["desk"]["profiles"]) == 2 and len(w["resources"]) == 2
    imported = next(p for p in w["desk"]["profiles"] if p["id"] == w["desk"]["active"])
    new_board = imported["archive"]
    assert new_board != board and w["stages"][new_board] == 0 and get(gm, new_board).status == 404
    ids = [i for i in w["stages"] if i != new_board]
    assert len(ids) == 1 and ids[0] != sid and w["stages"][ids[0]] == 0 and get(gm, ids[0]).status == 404
    assert get(gm, ids[0], True).json()["blocks"] == get(gm, sid, True).json()["blocks"]
    studio(gm, "stage", id=new_board, mode="public")
    assert get(gm, new_board).json()["blocks"] == []
    assert get(gm, new_board, True).json()["blocks"][0]["text"] == ids[0]
    studio(gm, "release", id=ids[0], board=new_board)
    assert get(gm, new_board).json()["blocks"][0]["text"] == ids[0]
    assert "Gate manifest" in get(gm, new_board).text()
    print("PASS: trash, private restoration, full campaign transfer with fresh held IDs")
