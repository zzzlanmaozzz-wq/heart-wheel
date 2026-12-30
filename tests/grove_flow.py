"""Exercise anonymous letters in the real web shell on disposable loopback HTTPS."""
import logging
import os
import secrets
import sys
import tempfile
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from flask import Flask, abort, send_from_directory
from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app import create_app
from make_admin import create_secret

LETTER = "今天在小巷里遇到一家花店，雨后整条街都是栀子花的香气。"
REPLY = "看到你的信，想起外婆家开满栀子花的小院。"
MEMBERS = (("71620831", "试验花栗鼠"), ("86125308", "试验朱鹮"))
CAPTCHA = "AV2NT"


def exercise(browser, origin, admin_url, admin_password):
    errors = []

    def open_context(width):
        ctx = browser.new_context(
            ignore_https_errors=True, reduced_motion="reduce", service_workers="block",
            viewport={"width": width, "height": 900},
        )
        ctx.route("**/*", lambda r: r.continue_()
                  if r.request.url.startswith(origin + "/") else r.abort())
        page = ctx.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        return page

    def reader(width, member=None):
        page = open_context(width)
        page.goto(origin)
        if member:
            page.locator("#account").click()
            page.locator('[data-acc="register"]').click()
            page.locator("#acc-qq").fill(member[0])
            page.locator("#acc-nickname").fill(member[1])
            page.locator("#acc-password").fill(secrets.token_urlsafe(20))
            expect(page.locator(".acc-captcha img")).to_be_visible()
            page.locator("#acc-captcha").fill(CAPTCHA)
            with page.expect_navigation():
                page.locator('.acc-auth [type="submit"]').click()
            expect(page.locator("#account.acc-member")).to_be_visible()
        page.locator('.ct-tabs [href="/grove"]').click()
        expect(page.locator(".gv-intro h1")).to_have_text("匿名树洞")
        return page

    def assert_anonymous(text):
        assert all(value not in text for person in MEMBERS for value in person)

    def submit(page):
        page.locator('.gv-form button[type="submit"]').click()
        expect(page.locator(".gv-form")).to_have_count(0)

    def approve(item, kind):
        admin.locator("#refresh").click()
        expect(admin.locator("#items .text")).to_have_text(item)
        expect(admin.locator("#items .topic")).to_have_text(kind)
        assert_anonymous(admin.locator("#items").inner_text())
        admin.get_by_role("button", name="通过并发布", exact=True).click()
        expect(admin.locator('[data-filter="pending"] span')).to_have_text("0")

    guest = reader(320)
    author = reader(390, MEMBERS[0])
    responder = reader(980, MEMBERS[1])
    admin = open_context(1100)
    admin.goto(admin_url + "/")
    admin.locator("#username").fill("reviewer")
    admin.locator("#password").fill(admin_password)
    admin.locator("#submit").click()
    admin.locator('[data-section="grove"]').click()
    expect(admin.locator('[data-section="grove"]')).to_have_attribute("aria-pressed", "true")

    author.locator('.gv-choices [data-gv="write"]').click()
    author.locator('.gv-form select[name="category"]').select_option("生活")
    author.locator(".gv-form textarea").fill(LETTER)
    submit(author)
    expect(author.locator(".gv-state")).to_have_text("待审核")
    guest.reload()
    expect(guest.locator(".gv-empty h2")).to_be_visible()
    expect(guest.locator(".gv-stream")).not_to_contain_text(LETTER)
    approve(LETTER, "来信")
    guest.reload()
    expect(guest.locator(".gv-read")).to_have_text(LETTER)
    guest.locator(".gv-read").click()
    expect(guest.locator(".gv-text")).to_have_text(LETTER)
    assert_anonymous(guest.locator(".gv-stream").inner_text())
    url = guest.url
    detail_url = origin + "/api/grove/" + url.split("#")[1]
    assert_anonymous(guest.context.request.get(detail_url).text())
    print("PASS anonymous letter pending, approved, and visible to guests")

    responder.goto(url)
    reaction = responder.locator('[data-gv="react"][data-sign="抱抱"]')
    reaction.click()
    expect(reaction).to_have_attribute("aria-pressed", "true")
    responder.locator('[data-gv="reply"]').click()
    responder.locator(".gv-form textarea").fill(REPLY)
    submit(responder)
    expect(responder.locator(".gv-state")).to_have_text("待审核")
    guest.reload()
    expect(guest.locator('[data-sign="抱抱"] span')).to_have_text("1")
    expect(guest.locator(".gv-reply")).to_have_count(0)
    assert REPLY not in guest.context.request.get(detail_url).text()
    approve(REPLY, "回信")
    guest.reload()
    expect(guest.locator(".gv-reply .gv-text")).to_have_text(REPLY)
    assert_anonymous(guest.context.request.get(detail_url).text())
    print("PASS reaction, reply withheld until approved, anonymous public detail")

    author.goto(url)
    author.locator('.gv-reply [data-gv="report"]').click()
    author.locator('.gv-form select[name="reason"]').select_option("其他")
    submit(author)
    expect(author.locator(".gv-reply .gv-info")).to_contain_text("已举报")
    admin.locator('[data-filter="reported"]').click()
    expect(admin.locator("#items .text")).to_have_text(REPLY)
    expect(admin.locator("#items")).to_contain_text("其他")
    assert_anonymous(admin.locator("#items").inner_text())
    admin.get_by_role("button", name="下架并驳回", exact=True).click()
    expect(admin.locator('[data-filter="reported"] span')).to_have_text("0")
    guest.reload()
    expect(guest.locator(".gv-text")).to_have_text(LETTER)
    expect(guest.locator(".gv-reply")).to_have_count(0)
    responder.reload()
    expect(responder.locator(".gv-state")).to_have_text("未通过")
    print("PASS moderation removes reported reply and closes the report")

    author.locator('[data-gv="withdraw"]').click()
    submit(author)
    expect(author.locator(".gv-empty h2")).to_be_visible()
    assert guest.context.request.get(detail_url).status == 404
    responder.reload()
    expect(responder.locator(".gv-empty h2")).to_be_visible()
    expect(responder.locator(".gv-letter")).to_have_count(0)
    assert not errors, errors
    print("PASS withdrawal removes thread including replies, no page errors")


def main():
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with tempfile.TemporaryDirectory() as dbdir, patch("app.random_code", return_value=CAPTCHA):
        private_path = "manage-" + secrets.token_hex(10)
        password = secrets.token_urlsafe(20)
        secret = Path(dbdir) / "review.json"
        create_secret(secret, "reviewer", password)
        api = create_app(dict(TESTING=True, DATA_DIR=dbdir, PUBLIC_ORIGIN="",
                              ADMIN_PATH=private_path, ADMIN_CREDENTIALS_FILE=str(secret)))
        static = Flask("static-app", static_folder=None)

        @static.get("/<path:path>")
        @static.get("/", defaults={"path": "index.html"})
        def serve(path):
            if path.startswith(("server/", "deploy/", "tests/", ".")):
                abort(404)
            return send_from_directory(ROOT, path if "." in path else "index.html")

        def web(env, respond):
            env["HTTP_X_REAL_IP"] = "192.0.2.73"
            dynamic = env["PATH_INFO"].startswith(("/api/", "/" + private_path))
            return (api if dynamic else static)(env, respond)

        server = make_server("127.0.0.1", 0, web, ssl_context="adhoc", threaded=True)
        origin = f"https://127.0.0.1:{server.server_port}"
        api.config["PUBLIC_ORIGIN"] = origin
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH"))
                try:
                    exercise(browser, origin, origin + "/" + private_path, password)
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()
            worker.join()


if __name__ == "__main__":
    main()
