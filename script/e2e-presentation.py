"""Real GM, player and public-only projector contexts sharing a disposable server."""
import re
from playwright.sync_api import expect
from studio_browser import (BASE, KEY, accept, browsers, button, command, drag,
                            fits, get, save, shot, studio)


def closed(page, sid):
    assert get(page, sid).status == 404
    assert get(page, sid, suffix="?watch=1").status == 404
    assert page.request.get(BASE + "s/" + sid).status == 404
    assert get(page, sid, True).ok


with browsers() as (gm, new):
    by = gm.get_by_test_id
    gm.set_viewport_size({"width": 360, "height": 800})
    ids = {}
    for kind in ["Email", "Text"]:
        email = kind == "Email"
        gm.goto(BASE + "#/new")
        button(gm, kind).click()
        by("setup-name").fill("Vera Pike" if email else "Gatekeeper")
        by("setup-title").fill("Private " + kind)
        if email:
            by("setup-subject").fill("Last crossing")
            by("setup-detail").fill("scout@example.org")
        by("create-blank").click()
        editor = by("pane-edit")
        preview = by("pane-preview")
        bodies = editor.locator('[data-testid^="input-body-"]')
        bodies.first.fill("Meet at [[Quarry Road]] before dawn." if email else "The harbor is clear.")
        expect(preview).to_have_attribute("inert", "")
        add = by("button-add-email" if email else "button-add-msg-me")
        add.click()
        bodies.nth(1).fill("Second clue")
        gm.keyboard.press("Alt+ArrowUp")
        expect(bodies.first).to_be_focused()
        gm.keyboard.press("Control+Enter")
        expect(preview).to_be_focused()
        expect(editor).not_to_be_visible()
        expect(preview.locator("[data-linked]")).to_have_count(1)
        expect(preview).not_to_contain_text("Quarry Road")
        fits(gm)
        shot(gm, "preview-" + kind.lower())
        preview.locator("[data-msg-id]").nth(1).click()
        expect(bodies.nth(1)).to_be_focused()
        expect(preview).to_have_attribute("inert", "")
        label = "Email" if email else "Message"
        gm.get_by_label(label + " 2 visibility").select_option("sealed")
        add.click()
        bodies.last.fill("GM notebook")
        gm.get_by_label(label + " 3 visibility").select_option("hidden")
        command(gm, "redactions", "Redactions and GM-only content")
        modal = gm.get_by_role("dialog")
        expect(modal).to_contain_text("Second clue")
        expect(modal).to_contain_text("GM notebook")
        fits(gm)
        gm.keyboard.press("Escape")
        expect(preview).not_to_contain_text("Second clue")
        expect(preview).not_to_contain_text("GM notebook")
        if email:
            gm.get_by_label("GM only until revealed").check()
            expect(by("button-save")).to_have_accessible_name("Save privately")
        sid = ids[kind] = save(gm)
        fits(gm)
        if email:
            closed(gm, sid)
            expect(gm.get_by_role("combobox", name="Access", exact=True)).to_have_value("private")
            expect(by("save-status-hint")).to_contain_text("Player access paused")
            expect(gm.get_by_text("Player link paused")).to_be_visible()
            expect(gm.get_by_text("Open the player view", exact=False)).to_have_count(0)
            shot(gm, "private-editor")
        else:
            assert get(gm, sid).ok
            assert "Second clue" not in get(gm, sid).text()
            expect(gm.get_by_text("Open the player view", exact=False)).to_be_visible()
        print("PASS:", kind, "mobile preview, keyboard return, redaction menu and visibility")

    mail, text_id = ids["Email"], ids["Text"]
    gm.goto(BASE)
    expect(gm.get_by_role("region", name="Recent documents")).to_be_visible()
    fits(gm)
    gm.get_by_role("link", name="Run session", exact=True).click()
    search = gm.get_by_label("Search all handouts")
    for kind in ["Email", "Text"]:
        search.fill("Private " + kind)
        button(gm, "Queue").click()
        expect(button(gm, "Queued")).to_be_visible()
        closed(gm, ids[kind])
    search.fill("")
    button(gm, "New session link").click()
    expect(button(gm, "Reveal next")).to_be_enabled()
    board = gm.get_by_label("Session archive", exact=True).input_value()
    assert board and not get(gm, board).json()["blocks"]
    fits(gm)
    shot(gm, "session-mobile")
    gm.set_viewport_size({"width": 1360, "height": 920})
    rows = gm.locator("ol > li").filter(has=gm.get_by_role("button", name=re.compile("^Reorder ")))
    expect(rows).to_have_count(2)
    expect(rows.first).to_contain_text("Private Email")
    drag(gm, button(gm, "Reorder Private Email"), 0, rows.first.bounding_box()["height"] + 4)
    expect(rows.first).to_contain_text("Private Text")
    gm.reload()
    expect(rows.first).to_contain_text("Private Text")
    expect(button(gm, "Reveal next")).to_be_enabled()
    assert studio(gm)["desk"]["order"] == [text_id, mail]
    shot(gm, "session-desktop")
    print("PASS: blocked earlier direct URL, metadata, stamp and body; persisted drag order")

    player = new(False, width=360)
    # Intentionally run the projector on a machine with the GM key. The
    # projector must still only read public responses without a GM header.
    screen = new()
    requests = []
    for page in [screen, player]:
        page.on("request", lambda r: requests.append((r.url, r.headers))
                if "/api/" in r.url else None)
    screen.goto(BASE + "#/present/" + board)
    player.goto(BASE + "#/s/" + board)
    archive = player.get_by_test_id("evidence-archive")
    expect(archive).to_contain_text("Waiting for the first reveal")
    stage = screen.get_by_test_id("presentation")
    expect(stage).to_contain_text("Waiting for the GM")
    gm.get_by_label("Public section for new reveals", exact=False).fill("Act II")
    gm.get_by_label("Public title for the next reveal", exact=False).fill("Courier instructions")
    button(rows.last, "Reveal").click()  # release the second, not the first
    expect(rows).to_have_count(1)
    # Observe the transient five-second notice before waiting for the other
    # browser's polling interval, which is intentionally independent.
    expect(player.get_by_test_id("delivery")).to_contain_text("Incoming email", timeout=18000)
    expect(archive).to_contain_text("Courier instructions")
    expect(stage).to_contain_text("Last crossing", timeout=16000)
    expect(stage).not_to_contain_text("Unknown sender")
    shot(screen, "projected-email")
    expect(archive).to_contain_text("Act II")
    closed(gm, text_id)
    public_board = get(gm, board).json()
    assert public_board["blocks"][0]["releasedAt"] > 0 and text_id not in str(public_board)
    for output in [str(public_board), get(gm, mail).text(),
                   gm.request.get(BASE + "s/" + mail).text(), stage.inner_text()]:
        for secret in ["Private Email", "Quarry Road", "GM notebook", "Second clue", KEY]:
            assert secret not in output
    assert "Quarry Road" in get(gm, mail, True).text()
    player.get_by_label("Evidence type").select_option("Messages")
    expect(archive).to_contain_text("No matches")
    player.get_by_label("Evidence type").select_option("Email")
    player.get_by_label("Search archive").fill("Courier")
    shot(player, "archive-mobile")
    archive.get_by_text("Courier instructions", exact=True).click()
    button(player, "Read").click()
    reader = player.get_by_test_id("handout-reader")
    expect(reader).to_contain_text("[REDACTED]")
    expect(player).to_have_title(re.compile("Last crossing"))
    expect(reader).not_to_contain_text("To:")
    expect(reader).to_contain_text("From: Vera Pike")
    button(player, "Reading preferences").click()
    player.get_by_label("Text size").select_option("22")
    player.get_by_label("Line spacing").select_option("2")
    player.get_by_label("Typeface").select_option("mono")
    player.get_by_label("High contrast").check()
    player.get_by_label("Animate deliveries").check()
    player.keyboard.press("Escape")
    player.reload()
    expect(reader).to_have_css("font-size", "22px")
    expect(reader).to_have_css("line-height", "44px")
    expect(reader).to_have_css("background-color", "rgb(0, 0, 0)")
    expect(reader).to_have_css("font-family", re.compile("mono"))
    fits(player)
    shot(player, "reader-mobile")
    player.emulate_media(reduced_motion="reduce")
    button(player, "Reading preferences").click()
    expect(player.get_by_label("Animate deliveries", exact=False)).to_be_disabled()
    player.keyboard.press("Escape")
    print("PASS: out-of-order release, projector, public title, archive search, delivery and reader settings")

    button(gm, "Preview Private Email").first.click()
    modal = gm.get_by_role("dialog")
    modal.get_by_label("Player copy").check()
    expect(modal).not_to_contain_text("Quarry Road")
    modal.get_by_label("Player copy").uncheck()
    accept(gm)
    modal.get_by_role("button", name=re.compile("^Reveal Passage 1")).click()
    expect(modal).to_contain_text("Reveal saved.")
    expect(reader).to_contain_text("Quarry Road", timeout=18000)
    expect(reader).not_to_contain_text("Second clue")
    assert "GM notebook" not in get(player, mail).text()
    accept(gm)
    modal.get_by_role("button", name=re.compile("^Reveal 2\\. email")).click()
    expect(reader).to_contain_text("Second clue", timeout=18000)
    expect(stage).to_contain_text("Second clue", timeout=16000)
    assert "GM notebook" not in get(player, mail).text()
    gm.keyboard.press("Escape")
    button(gm, "Idle screen").click()
    expect(stage).to_contain_text("Waiting for the GM", timeout=14000)
    button(gm, "Show on screen").first.click()
    expect(stage).to_contain_text("Last crossing", timeout=14000)
    screen.keyboard.press("=")
    expect(button(screen, "Reset zoom")).to_contain_text("115%")
    screen.keyboard.press("0")
    screen.keyboard.press("i")
    expect(stage).to_contain_text("Stand by")
    screen.keyboard.press("g")
    expect(stage).to_contain_text("Last crossing")
    print("PASS: live passage and row reveals, GM-only row stays out, GM and local projector controls")

    search.fill("Private Email")
    button(gm, "Queue").click()
    expect(button(gm, "Queued")).to_be_visible()
    closed(gm, mail)
    assert mail not in get(player, board).text()
    expect(stage).to_contain_text("Waiting for the GM", timeout=14000)
    expect(player.get_by_test_id("view-main")).to_have_attribute("data-state", "notfound", timeout=18000)
    expect(player).not_to_have_title(re.compile("Last crossing"))
    expect(player.get_by_test_id("view-error-notfound")).to_contain_text("refresh after the GM reveals")
    button(gm, "Reveal next").click()
    expect(stage).to_contain_text("The harbor is clear", timeout=14000)
    assert "Second clue" not in get(player, text_id).text()
    assert any("?watch=1" in url for url, headers in requests)
    assert all(KEY not in url and "x-gm-key" not in headers and "/api/studio" not in url
               for url, headers in requests)
    print("PASS: re-queue withdraws from archive, projector and open reader; no private requests in public views")
