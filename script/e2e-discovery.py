"""Static discovery, privacy, successful actions and handout referrals on disposable SQLite."""
import base64
import sqlite3
from urllib.parse import urlparse
from xml.etree.ElementTree import fromstring
from playwright.sync_api import expect
from studio_browser import BASE, browsers, fits, save, shot

PUBLIC = "https://screamsheet.vercel.app/"
GUIDES = {
    "rpg-text-message-generator": "text/text-cyber",
    "rpg-newspaper-generator": "nct-tech",
    "rpg-email-generator": "email/email-fixer-intel",
    "fantasy-newspaper-generator": "saltmere-v1",
    "gm-handout-generator": "relay-nine-v1",
    "session-reveals": "night-mail-v1",
}


def export_png(page):
    with page.expect_download(timeout=30000) as file:
        page.get_by_test_id("button-export-png").click()
    return file.value.path().read_bytes()


def check_pixels(page, png, selector):
    # Sample the quiet left margin at mid-height. Allow for cyber scanlines.
    result = page.evaluate("""async ([src, selector]) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + src;
        await img.decode();
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.drawImage(img, 2, Math.floor(img.height / 2), 1, 1, 0, 0, 1, 1);
        const bg = getComputedStyle(document.querySelector(selector)).backgroundColor;
        return [bg.match(/\\d+/g).slice(0,3).map(Number), Array.from(ctx.getImageData(0,0,1,1).data)];
    }""", [base64.b64encode(png).decode(), selector])
    assert all(abs(a - b) < 10 for a, b in zip(*result)), result


def messages(page):
    events = []
    def record(req):
        if req.url == BASE + "api/reach":
            # Record synchronously. Resolving extra headers here can reorder events.
            events.append((req.post_data_json, req))
    page.on("request", record)
    return events


with browsers() as (gm, new):
    http = gm.request
    root = http.get(BASE).text()
    assert "Free Screamsheet Generator" in root
    assert all('href="/' + slug + '"' in root for slug in GUIDES)
    robots = http.get(BASE + "robots.txt")
    assert robots.headers["content-type"].startswith("text/plain") and PUBLIC + "sitemap.xml" in robots.text()
    sitemap = http.get(BASE + "sitemap.xml")
    assert "xml" in sitemap.headers["content-type"]
    actual = [el.text for el in fromstring(sitemap.body()).findall(".//{*}loc")]
    assert actual == [PUBLIC] + [PUBLIC + slug for slug in GUIDES]
    assert http.get(BASE + "missing-page").status == 404
    for path in ("s/legacy001", "s/not-found", "api/screamsheets/legacy001", "?edit=legacy001", "?load=legacy001"):
        assert "noindex" in http.get(BASE + path).headers["x-robots-tag"]
    assert 'name="robots" content="noindex"' in http.get(BASE + "s/legacy001").text()
    assert http.get(BASE + "api/reach").status == 405
    assert http.post(BASE + "api/reach", data={"source":"player","id":"legacy001"}).status == 400
    assert http.post(BASE + "api/reach", data={"extra":"x"*300}).status == 413

    # No JavaScript required to read the content or discover the links.
    plain = gm.context.browser.new_page(java_script_enabled=False)
    previews = set()
    for slug, route in GUIDES.items():
        assert plain.goto(BASE + slug).status == 200
        expect(plain.locator("h1")).to_be_visible()
        assert plain.locator("ol li").count() == 3 and plain.locator("nav a").count() == 5
        assert plain.locator('link[rel="canonical"]').get_attribute("href") == PUBLIC + slug
        assert plain.locator('meta[property="og:url"]').get_attribute("content") == PUBLIC + slug
        assert plain.locator("[data-example]").get_attribute("href") == "/?src=guide#/build/" + route
        preview = plain.locator('meta[property="og:image"]').get_attribute("content")
        previews.add(preview)
        assert http.get(BASE + urlparse(preview).path[1:]).headers["content-type"] == "image/jpeg"
    assert len(previews) == 6
    plain.close()
    print("PASS: real sitemap, robots, noindex boundaries, six static guides and social images")

    for slug, route in GUIDES.items():
        page = new(False, 390)
        page.goto(BASE + slug)
        page.evaluate("document.fonts.ready")
        assert page.evaluate("""async () => {
          const img = document.querySelector("figure img");
          await img.decode();
          const og = new Image(); og.src = new URL(document.querySelector('meta[property="og:image"]').content).pathname;
          await og.decode();
          return img.naturalWidth === +img.getAttribute("width") && img.naturalHeight === +img.getAttribute("height")
            && og.naturalWidth === 1200 && og.naturalHeight === 630;
        }""")
        for width in (320,390,768,940,1280):
            page.set_viewport_size({"width":width,"height":844})
            fits(page)
            button = page.locator("[data-example]").bounding_box()
            assert button["height"] >= 44 and button["y"] + button["height"] < 700
            if width in (390,1280):
                shot(page, slug + "-" + str(width))
        page.set_viewport_size({"width":390,"height":844})
        page.locator("[data-example]").focus()
        page.keyboard.press("Enter")
        expect(page.get_by_test_id("input-title")).to_be_visible()
        assert page.url == BASE + "#/build/" + route
        expect(page.get_by_test_id("save-status")).to_have_attribute("data-status","new")
        page.get_by_test_id("tab-preview").click()
        fits(page)
        if route == "night-mail-v1":
            expect(page.get_by_test_id("pane-preview")).to_contain_text("[REDACTED]")
        if route in ("email/email-fixer-intel","saltmere-v1"):
            check_pixels(page, export_png(page), "[data-testid=email-thread]" if route.startswith("email") else "[data-sheet]")
        page.close()
    print("PASS: mobile to desktop, keyboard CTAs, real fresh templates, redactions, paper and email export colors")

    small = new(False, 320)
    small.goto(BASE)
    small.get_by_role("button", name="Handout guides").click()
    expect(small.locator("#guides a")).to_have_count(6)
    expect(small.locator("#guides a").first).to_be_visible()
    fits(small)
    shot(small, "home-guides-320")
    small.set_viewport_size({"width":1280,"height":844})
    fits(small)
    shot(small, "home-guides-1280")
    small.close()

    # A tagged guide -> open -> export -> copy. No cookies, referrer or custom ID.
    chat = new(False, 390)
    chat.context.add_cookies([{"name":"not_for_metrics","value":"private","url":BASE}])
    events = messages(chat)
    chat.goto(BASE + "rpg-text-message-generator?src=discord&arbitrary=PRIVATE")
    expect(chat.locator("[data-example]")).to_have_js_property("href",BASE + "?src=discord#/build/text/text-cyber")
    chat.locator("[data-example]").click()
    expect(chat.get_by_test_id("input-title")).to_be_visible()
    chat.reload()
    chat.get_by_test_id("input-title").fill("PRIVATE NIGHT JOB")
    chat.get_by_test_id("input-header-title").fill("Secret NPC")
    chat.get_by_test_id("tab-preview").click()
    chat.route("**/fonts/fonts.css", lambda r: r.abort())
    chat.get_by_test_id("button-export-png").click()
    expect(chat.get_by_text("Export failed",exact=True).first).to_be_visible()
    assert all(event["action"] != "export" for event, _ in events)
    chat.unroute("**/fonts/fonts.css")
    check_pixels(chat, export_png(chat), "[data-testid=text-thread]")
    export_png(chat)
    chat.get_by_test_id("tab-edit").click()
    sid = save(chat)
    chat.evaluate("""() => Object.defineProperty(navigator,'clipboard',{
        value:{writeText:async()=>{throw Error('blocked')}}, configurable:true
    })""")
    chat.get_by_test_id("button-copy").click()
    expect(chat.get_by_text("Select the link and copy it manually", exact=True).first).to_be_visible()
    assert not any(event["action"] == "copy" for event, _ in events)
    chat.evaluate("delete navigator.clipboard")
    chat.context.grant_permissions(["clipboard-write","clipboard-read"])
    with chat.expect_response(BASE + "api/reach") as copied:
        chat.get_by_test_id("button-copy").click()
    assert copied.value.status == 204
    chat.get_by_test_id("button-copy").click()
    assert chat.evaluate("navigator.clipboard.readText()") == BASE + "s/" + sid
    assert [e["action"] for e, _ in events] == ["guide","open","export","copy"], events
    assert [e["milestone"] for e, _ in events] == ["none","none","tab","none"]
    for event, request in events:
        # Inspect headers actually sent, including cookies. The provisional
        # headers may still list a suppressed Referer.
        headers = request.all_headers()
        assert sorted(event) == ["action","milestone","place","source"]
        assert event["source"] == "discord" and event["place"] == "text"
        assert not any(key in headers for key in ("cookie","referer","x-gm-key","authorization"))
    with sqlite3.connect("data.db") as db:
        assert db.execute("select sum(hits),sum(finishes),sum(firsts) from handout_reach where source='discord'").fetchone() == (4,1,1)
    with chat.expect_response(BASE + "api/reach") as opened:
        chat.goto(BASE + "?src=downlink#/build/email/email-fixer-intel")
    assert opened.value.request.post_data_json["action"] == "open"
    chat.get_by_test_id("tab-preview").click()
    with chat.expect_response(BASE + "api/reach") as mail:
        export_png(chat)
    assert mail.value.status == 204
    assert mail.value.request.post_data_json == {"source":"downlink","place":"email","action":"export","milestone":"place"}
    with sqlite3.connect("data.db") as db:
        assert db.execute("select sum(hits),sum(finishes),sum(firsts) from handout_reach where source='downlink'").fetchone() == (2,1,0)
    print("PASS: real clipboard, PNG pixels, failed exports/copies excluded, tagged tab deduplication, aggregate rows")

    player = new(False, 390)
    referrals = messages(player)
    player.goto(BASE + "s/" + sid)
    link = player.get_by_test_id("link-made-with")
    expect(link).to_contain_text("Make a conversation like this")
    expect(link).to_have_attribute("href", "/?src=player#/build/text/text-cyber")
    assert link.bounding_box()["height"] >= 44
    assert player.locator('meta[name="robots"]').get_attribute("content").startswith("noindex")
    with player.expect_download():
        player.get_by_test_id("button-view-png").click()
    assert not referrals
    link.scroll_into_view_if_needed()
    shot(player,"player-credit")
    with player.expect_response(BASE + "api/reach"):
        link.click()
    expect(player.get_by_test_id("input-header-title")).to_have_value("FIXER // ENCRYPTED")
    assert player.url == BASE + "#/build/text/text-cyber" and sid not in player.url
    assert "Secret NPC" not in player.locator("body").inner_text()
    assert player.evaluate("document.referrer") == ""
    assert [r[0] for r in referrals] == [{"action":"open","source":"player","place":"text","milestone":"none"}]
    print("PASS: player download ignored, player link contains no identifier, fresh editor contains no private content")

    gm.goto(BASE + "#/build/lantern-port-v1")
    gm.get_by_test_id("switch-attribution").click()
    hidden = save(gm)
    player.goto(BASE + "s/" + hidden)
    expect(player.locator("[data-testid=view-main][data-state=ready]")).to_be_visible()
    expect(player.get_by_test_id("disclaimer")).to_be_visible()
    expect(link).to_have_count(0)

    for guard in ("Object.defineProperty(navigator,'globalPrivacyControl',{value:true})",
                  "Object.defineProperty(navigator,'doNotTrack',{value:'1'})",
                  "Object.defineProperty(window,'sessionStorage',{get(){throw Error('unavailable')}})"):
        guarded = new(False)
        guarded.add_init_script(guard)
        denied = messages(guarded)
        guarded.goto(BASE + "rpg-email-generator?src=discord")
        guarded.locator("[data-example]").click()
        guarded.get_by_test_id("input-title").fill("Still editable")
        export_png(guarded)
        assert not denied
        guarded.close()
    blocked = new(False)
    blocked.route("**/api/reach", lambda r:r.abort())
    signals = messages(blocked)
    blocked.goto(BASE + "?src=an-unlisted-label#/build/relay-nine-v1")
    blocked.get_by_test_id("input-title").fill("Still editable")
    export_png(blocked)
    assert signals and all(e["source"] == "unknown" for e,_ in signals)
    print("PASS: opt-out, stored credit preference, blocked storage and unreachable counter never block editing or exports")
