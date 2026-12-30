"""Daily task browser flow on loopback HTTPS with a disposable account database."""
import logging
import os
import sys
import tempfile
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from flask import Flask, send_from_directory
from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server
from werkzeug.wrappers import Response

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app import create_app

CAPTCHA = "ANV42"
NOTE = "只有自己能读到的测试记录，下一次换个节奏。"
SUBMISSION = "轮流说出一个你喜欢的称呼，双方同意后再开始扮演角色。"


def new_page(browser, origin, errors, width=390):
    context = browser.new_context(
        ignore_https_errors=True, viewport={"width": width, "height": 844},
        reduced_motion="reduce", service_workers="block",
    )
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    return page


def register(page, origin, qq, nickname):
    page.goto(origin + "/")
    page.locator("#account").click()
    page.locator('[data-acc="register"]').click()
    page.locator("#acc-qq").fill(qq)
    page.locator("#acc-nickname").fill(nickname)
    page.locator("#acc-password").fill("automation-test-only!")
    expect(page.locator(".acc-captcha img")).to_be_visible()
    page.locator("#acc-captcha").fill(CAPTCHA)
    with page.expect_navigation():
        page.locator('.acc-auth [type="submit"]').click()
    page.locator("#account.acc-member").click()
    expect(page.locator(".acc-identity bdi")).to_have_text(nickname)


def bind(a, b):
    a.locator('[data-acc="invite"]').click()
    invitation = a.locator(".acc-code code").inner_text()
    b.locator(".acc-join input").fill(invitation)
    b.locator(".acc-join button").click()
    expect(b.locator('[data-acc="cancel"]')).to_be_visible()
    a.locator('[data-acc="refresh"]').click()
    a.locator('[data-acc="accept"]').click()
    expect(a.locator(".acc-paired")).to_contain_text("小鹿")
    b.locator('[data-acc="refresh"]').click()
    expect(b.locator(".acc-paired")).to_contain_text("晚星")
    for page in (a, b):
        page.locator('.acc-head [data-acc="close"]').click()
        expect(page.locator(".acc-dialog")).to_be_hidden()


def post_action(page, selector, path):
    with page.expect_response(lambda res: res.url.endswith(path) and res.request.method == "POST") as req:
        page.locator(selector).click()
    response = req.value
    assert response.ok, (path, response.status, response.text())
    return response.json()


def draw(page, kind, tier, seq):
    if seq:
        page.locator('[data-task="change"]').click()
    page.locator(f'[data-kind="{kind}"]').click()
    page.locator(f'[data-tier="{tier}"]').click()
    expect(page.locator(".sm-draw")).to_be_disabled()
    page.locator(".sd-opt input").check()
    result = post_action(page, ".sm-draw", "/api/daily/draw")
    task = result["tasks"][-1]
    assert (task["seq"], task["topic"], task["tier"]) == (seq, kind, tier)
    assert result["replacements"] == 3 - seq
    expect(page.locator(".sd-switch b")).to_have_text(str(3 - seq))
    expect(page.locator(".sd-cover.filled h2")).to_have_text(task["text"].replace("{p}", "对方"))
    return task


def guest_flow(page, origin):
    page.goto(origin + "/sm")
    expect(page.locator('[data-task="login"]')).to_be_visible()
    expect(page.locator(".sm-draw")).to_have_count(0)
    page.goto(origin + "/community?topic=sm")
    topic = page.locator('.post-form select[name="topic"]')
    expect(topic).to_have_value("sm")
    for key in ("sm", "bdsm", "spank"):
        topic.select_option(key)
        expect(page.locator(".post-login")).to_be_visible()
        expect(page.locator('.post-form [type="submit"]')).to_be_disabled()
    page.locator(".post-login").click()
    expect(page.locator("#acc-qq")).to_be_visible()
    # Confirm the server independently rejects an anonymous submission with a valid captcha.
    request = page.context.request
    challenge = request.get(origin + "/api/captcha")
    assert challenge.ok
    result = request.post(origin + "/api/submissions", headers={"Origin": origin}, data={
        "topic": "sm", "tier": 0, "text": SUBMISSION, "captchaId": challenge.json()["id"],
        "captcha": CAPTCHA,
    })
    assert result.status == 401, result.text()
    page.context.close()
    print("PASS guest draw and restricted posting blocked in UI and API")


def review_and_cheer(a, b, origin):
    a.goto(origin + "/sm")
    expect(a.locator(".sd-content")).to_contain_text("晚星")
    first = draw(a, "bdsm", 1, 0)
    words = first["text"].replace("{p}", "对方")
    a.reload()
    expect(a.locator(".sd-cover.filled h2")).to_have_text(words)
    expect(a.locator(".sd-switch b")).to_have_text("3")
    a.locator('[data-pct="75"]').click()
    a.locator('[data-star="4"]').click()
    a.locator("#sd-note").fill(NOTE)
    review = post_action(a, '[data-task="save"]', "/api/daily/review")["tasks"][-1]
    assert (review["id"], review["progress"], review["rating"], review["note"]) == (
        first["id"], 75, 4, NOTE,
    )
    a.reload()
    expect(a.locator("#sd-range")).to_have_value("75")
    expect(a.locator('#sd-note')).to_have_value(NOTE)
    expect(a.locator('.sd-stars [aria-pressed="true"]')).to_have_count(4)
    print("PASS daily draw, score, progress and note persist on reload")

    b.goto(origin + "/sm#partner")
    expect(b.locator(".sd-content .sd-head h2")).to_contain_text("晚星")
    expect(b.locator(".sd-list article p")).to_have_text(words)
    expect(b.locator(".sd-list .sd-progress b")).to_have_text("75%")
    expect(b.locator(".sd-content")).not_to_contain_text(NOTE)
    expect(b.locator(".sd-stars, .sd-private, #sd-note")).to_have_count(0)
    partner_response = b.context.request.get(origin + "/api/daily")
    assert partner_response.ok
    other = partner_response.json()
    assert other["tasks"] == []
    shared = other["partner"]["tasks"][0]
    assert shared["id"] == first["id"] and shared["progress"] == 75
    assert not {"note", "rating", "version", "qq"} & shared.keys()
    assert NOTE not in partner_response.text()
    post_action(b, '[data-signal="抱抱"]', "/api/daily/cheer")
    expect(b.locator('[data-signal="抱抱"]')).to_have_attribute("aria-pressed", "true")
    a.reload()
    expect(a.locator(".sd-signal")).to_contain_text("抱抱")
    print("PASS partner sees progress only, private review stays private and cheer arrives")
    return first


def replacements_and_history(a, b, first):
    ids = {first["id"]}
    for seq, kind in enumerate(("spank", "bdsm", "spank"), 1):
        ids.add(draw(a, kind, seq, seq)["id"])
    assert len(ids) == 4
    expect(a.locator('[data-task="change"]')).to_have_count(0)
    a.reload()
    expect(a.locator(".sd-switch b")).to_have_text("0")
    expect(a.locator('[data-task="change"]')).to_have_count(0)
    a.locator('.sd-tabs [href="#history"]').click()
    rows = a.locator(".sd-list article")
    expect(rows).to_have_count(4)
    expect(rows.first.locator("[data-edit]")).to_be_visible()
    expect(a.locator(".sd-list [data-edit]")).to_have_count(1)
    expect(rows.last.locator(".sd-private")).to_have_text(NOTE)
    expect(rows.last.locator(".sd-progress b")).to_have_text("75%")
    expect(rows.last).to_contain_text("4 星")
    expect(rows.last).to_contain_text("已换掉")
    b.reload()
    expect(b.locator(".sd-list article")).to_have_count(4)
    expect(b.locator(".sd-content")).not_to_contain_text(NOTE)
    print("PASS three replacements, depleted quota, immutable replaced history and partner list")


def submission(a, b, origin):
    a.locator('.sd-tabs [href="#mine"]').click()
    a.locator('.sd-buttons [href="/community?topic=sm"]').click()
    expect(a.locator('.post-form select[name="topic"]')).to_have_value("sm")
    expect(a.locator(".post-eligibility")).to_contain_text("今天还可投稿 3 道")
    a.locator(".post-form textarea").fill(SUBMISSION)
    expect(a.locator(".post-code img")).to_be_visible()
    a.locator("#challenge").fill(CAPTCHA)
    post_action(a, '.post-form button[type="submit"]', "/api/submissions")
    expect(a.locator("#modalTitle")).to_have_text("投稿已收到")
    a.locator('#modal [href="/sm#mine"]').click()
    expect(a.locator(".sd-list article p")).to_have_text(SUBMISSION)
    expect(a.locator(".sd-list .sd-pending")).to_have_text("待审核")
    expect(a.locator(".sd-content .sd-sub")).to_contain_text("1 / 3")
    a.reload()
    expect(a.locator(".sd-list article")).to_have_count(1)
    b.goto(origin + "/sm#mine")
    expect(b.locator(".sd-content .sd-sub")).to_contain_text("0 / 3")
    expect(b.locator(".sd-list article")).to_have_count(0)
    assert b.context.request.get(origin + "/api/submissions").json()["items"] == []
    print("PASS submission, pending status, quota and author isolation")


def exercise(origin):
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            guest_flow(new_page(browser, origin, errors), origin)
            a = new_page(browser, origin, errors)
            b = new_page(browser, origin, errors, width=1100)
            register(a, origin, "12345678", "晚星")
            register(b, origin, "76543210", "小鹿")
            bind(a, b)
            print("PASS two nickname registrations and mutual binding")
            first = review_and_cheer(a, b, origin)
            replacements_and_history(a, b, first)
            submission(a, b, origin)
            assert not errors, errors
            print("PASS no page errors")
        finally:
            browser.close()


def main():
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with tempfile.TemporaryDirectory() as dbdir, patch(
        "app.random_code", side_effect=lambda n: CAPTCHA if n == 5 else "ZVWWA937"
    ):
        api = create_app({"TESTING": True, "DATA_DIR": dbdir, "ADMIN_PATH": "", "PUBLIC_ORIGIN": ""})
        static = Flask("public", static_folder=None)

        @static.route("/<path:path>")
        @static.route("/", defaults={"path": "index.html"})
        def serve(path):
            if path.startswith(("server/", "deploy/", ".", "tests/")):
                return Response(status=404)
            return send_from_directory(ROOT, path if "." in path else "index.html")

        def web(env, respond):
            env["HTTP_X_REAL_IP"] = "192.0.2.36"
            return (api if env["PATH_INFO"].startswith("/api/") else static)(env, respond)

        server = make_server("127.0.0.1", 0, web, ssl_context="adhoc", threaded=True)
        origin = f"https://127.0.0.1:{server.server_port}"
        api.config["PUBLIC_ORIGIN"] = origin
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            exercise(origin)
        finally:
            server.shutdown()
            server.server_close()
            worker.join()


if __name__ == "__main__":
    main()
