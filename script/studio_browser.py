"""Shared helpers for the local-only campaign, presentation and offline checks."""
from contextlib import contextmanager
import os
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:%d/" % int(os.environ.get("TEST_PORT", "5000"))
KEY = uuid4().hex
HEADERS = {"X-GM-Key": KEY}
expect.set_options(timeout=10000)


@contextmanager
def browsers():
    with sync_playwright() as runner:
        browser = runner.chromium.launch()
        errors = []

        def new(gm=True, width=1360, motion="no-preference"):
            page = browser.new_page(viewport={"width": width, "height": 920},
                                    reduced_motion=motion)
            page.set_default_timeout(10000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            if gm:
                page.add_init_script("localStorage.setItem('screamsheet:gmKey','" + KEY + "')")
            return page

        first = new()
        try:
            yield first, new
            assert not errors, errors
        except Exception:
            for i, context in enumerate(browser.contexts):
                for page in context.pages:
                    if not page.is_closed():
                        print("Failed at:", page.url)
                        try:
                            shot(page, "failure-%d" % i)
                        except Exception as error:
                            print("Failure screenshot unavailable:", str(error).splitlines()[0])
            if errors:
                print("Uncaught errors:", errors)
            raise
        finally:
            browser.close()


def shot(page, label):
    if os.getenv("TEST_SCREENSHOTS"):
        folder = Path(os.environ["TEST_SCREENSHOTS"])
        folder.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=folder / (label + ".png"), animations="disabled")


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url
    for dialog in page.get_by_role("dialog").all():
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), page.url


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def accept(page):
    page.once("dialog", lambda dialog: dialog.accept())


def studio(page, action="open", **params):
    res = page.request.post(BASE + "api/studio", headers=HEADERS,
                            data={"action": action, **params})
    assert res.ok, (res.status, res.text()[:120])
    return res.json()


def get(page, sid, gm=False, suffix=""):
    return page.request.get(BASE + "api/screamsheets/" + sid + suffix,
                            headers=HEADERS if gm else {})


def saved(page):
    expect(page.get_by_test_id("save-status")).to_have_attribute("data-status", "saved")


def save(page):
    page.get_by_test_id("button-save").click()
    saved(page)
    return page.get_by_test_id("input-sharelink").input_value().split("/")[-1]


def command(page, query, option):
    page.keyboard.press("Control+k")
    box = page.get_by_placeholder("Search commands and content")
    expect(box).to_be_focused()
    box.fill(query)
    choice = page.get_by_role("option").filter(has_text=option)
    expect(choice).to_have_count(1)
    expect(choice).to_be_visible()
    choice.click()


def drag(page, target, x, y):
    target.scroll_into_view_if_needed()
    rect = target.bounding_box()
    dx = rect["x"] + rect["width"] / 2
    dy = rect["y"] + rect["height"] / 2
    page.mouse.move(dx, dy)
    page.mouse.down()
    page.mouse.move(dx + x, dy + y, steps=10)
    page.mouse.up()
