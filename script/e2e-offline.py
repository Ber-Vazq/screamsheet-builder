"""Test the built service worker and IndexedDB outbox, not a mock offline flag."""
from playwright.sync_api import expect
from studio_browser import BASE, accept, browsers, button, get, save, saved, studio


def offline(page, yes):
    page.context.set_offline(yes)
    page.wait_for_function("offline => navigator.onLine !== offline", arg=yes)


def queue(page, title):
    page.get_by_test_id("input-title").fill(title)
    page.get_by_test_id("button-save").click()
    expect(page.get_by_test_id("save-status")).to_have_attribute("data-status", "queued")


def recovery(page):
    page.goto(BASE)
    page.locator("summary").filter(has_text="Backups & recovery").click()


def resync(page, method):
    with page.expect_response(lambda r: "/api/screamsheets" in r.url
                              and r.request.method == method) as request:
        offline(page, False)
    return request.value


with browsers() as (gm, new):
    other = new()
    gm.goto(BASE + "#/build/lantern-port-v1")
    gm.get_by_test_id("input-title").fill("Local issue")
    sid = save(gm)
    url = BASE + "#/build/lantern-port-v1?edit=" + sid
    recovery(gm)
    button(gm, "Prepare offline access").click()
    expect(gm.get_by_text("Ready for offline editing.", exact=False)).to_be_visible(timeout=30000)
    gm.wait_for_function("!!navigator.serviceWorker.controller")
    cache = gm.evaluate("""async ()=>{
        const saved=await caches.open('screamsheet-static-v1');
        return (await saved.keys()).map(r=>new URL(r.url).pathname);
    }""")
    assert "/" in cache and any(k.startswith("/fonts/") for k in cache)
    assert all(k == "/" or k.startswith(("/fonts/", "/assets/")) for k in cache)
    offline(gm, True)
    assert gm.reload().from_service_worker
    gm.get_by_test_id("button-edit-" + sid).click()
    title = gm.get_by_test_id("input-title")
    expect(title).to_have_value("Local issue")
    assert gm.url == url
    queue(gm, "River crossing")
    assert gm.reload().from_service_worker
    expect(title).to_have_value("River crossing")
    expect(gm.get_by_test_id("save-status")).to_have_attribute("data-status", "queued")
    assert get(other, sid, True).json()["title"] == "Local issue"
    with gm.expect_download(timeout=30000) as file:
        gm.get_by_test_id("button-export-png").click()
    assert file.value.path().read_bytes().startswith(b"\x89PNG")
    assert resync(gm, "PUT").ok
    saved(gm)
    assert get(other, sid, True).json()["title"] == "River crossing"
    print("PASS: static assets only in cache, offline reload, edit, export and automatic reconnect")

    # A stale offline PUT must never replace a newer server version.
    other.goto(BASE + "?edit=" + sid + "#/build/lantern-port-v1")
    remote = other.get_by_test_id("input-title")
    expect(remote).to_have_value("River crossing")
    assert other.url == url
    offline(gm, True)
    queue(gm, "Offline evidence")
    remote.fill("Server evidence")
    assert save(other) == sid
    assert resync(gm, "PUT").status == 409
    expect(gm.get_by_text("Some edits need review")).to_be_visible()
    assert get(other, sid, True).json()["title"] == "Server evidence"
    recovery(gm)
    expect(button(gm, "Remove offline files")).to_be_disabled()
    with gm.expect_download() as export:
        button(gm, "Download edit").click()
    assert "Offline evidence" in export.value.path().read_text()
    button(gm, "Keep both").click()
    expect(gm.get_by_text("Kept both versions.", exact=False)).to_be_visible()
    work = studio(other)
    copies = [s["id"] for s in work["recent"] if s["title"] == "Offline evidence (offline copy)"]
    assert len(copies) == 1 and work["stages"][copies[0]] == 0
    assert get(other, copies[0]).status == 404
    assert get(other, sid, True).json()["title"] == "Server evidence"
    print("PASS: conflict, independent download, keep both, original unchanged and copy GM only")

    offline(gm, True)
    gm.get_by_role("link", name="New handout", exact=True).click()
    button(gm, "Text").click()
    gm.get_by_test_id("setup-name").fill("Gatekeeper")
    gm.get_by_test_id("create-blank").click()
    gm.get_by_label("GM only until revealed").check()
    queue(gm, "New offline thread")
    expect(gm.get_by_test_id("input-sharelink")).to_have_count(0)
    # The original hold must survive navigation, a full reload and another
    # local save, before the server has assigned a real ID.
    gm.goto(BASE)
    gm.locator('[data-testid^="button-edit-local_"]').click()
    expect(gm.get_by_test_id("input-title")).to_have_value("New offline thread")
    assert gm.reload().from_service_worker
    expect(gm.get_by_test_id("save-status")).to_have_attribute("data-status", "queued")
    queue(gm, "New offline thread, revised")
    created = resync(gm, "POST")
    assert created.ok
    new_id = created.json()["id"]
    saved(gm)
    assert get(other, new_id).status == 404
    assert get(other, new_id, True).json()["title"] == "New offline thread, revised"
    assert gm.url.endswith("?edit=" + new_id)
    expect(gm.get_by_test_id("save-status-hint")).to_contain_text("Player access paused")
    recovery(gm)
    accept(gm)
    button(gm, "Remove offline files").click()
    expect(gm.get_by_text("Offline copies removed.")).to_be_visible()
    assert not gm.evaluate("caches.has('screamsheet-static-v1')")
    print("PASS: creation offline, held on sync, device removal without deleting server documents")
