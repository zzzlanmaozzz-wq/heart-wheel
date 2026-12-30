"""Local HTTPS only. Run python tests/captcha_flow.py with the API and Playwright installed."""
import logging
import os
import re
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from flask import Flask, abort, send_from_directory
from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app import create_app

CODE = "ANV42"
PNG = "/api/captcha.png?id="
CHALLENGE = "/api/captcha?format=png"


@contextmanager
def local_https():
    with tempfile.TemporaryDirectory() as directory, patch("app.random_code", return_value=CODE):
        api = create_app(dict(TESTING=True, DATA_DIR=directory, ADMIN_PATH="", PUBLIC_ORIGIN=""))
        static = Flask("captcha-test", static_folder=None)

        @static.get("/")
        @static.get("/community")
        def index():
            return send_from_directory(ROOT, "index.html")

        @static.get("/<path:name>")
        def assets(name):
            if not (name.startswith(("assets/", "content/", "games/")) or
                    re.fullmatch(r"[\w.-]+\.(?:js|css)", name)):
                abort(404)
            return send_from_directory(ROOT, name)

        def serve(env, respond):
            env["HTTP_X_REAL_IP"] = "192.0.2.36"
            target = api if env["PATH_INFO"].startswith("/api/") else static
            return target(env, respond)

        server = make_server("127.0.0.1", 0, serve, ssl_context="adhoc", threaded=True)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"https://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=3)


@contextmanager
def mobile_page(browser, origin):
    errors = []
    with browser.new_context(ignore_https_errors=True, service_workers="block",
                             viewport={"width": 360, "height": 720}, reduced_motion="reduce") as ctx:
        ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
        ctx.add_init_script("delete HTMLImageElement.prototype.decode")
        page = ctx.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        yield page
        assert page.evaluate("typeof HTMLImageElement.prototype.decode") == "undefined"
        assert not errors, errors


def loaded(image, src):
    expect(image).to_be_visible()
    expect(image).to_have_attribute("src", src)
    assert image.evaluate("img => img.complete && img.naturalWidth > 0 && img.naturalHeight > 0")


def registration(page, origin):
    page.goto(origin + "/")
    page.locator("#account").click()
    expect(page.locator("#acc-qq")).to_be_visible()
    expect(page.locator("#acc-nickname")).to_have_count(0)

    def load_png(button):
        with page.expect_response(origin + CHALLENGE) as metadata, \
             page.expect_response(lambda r: r.url.startswith(origin + PNG)) as png:
            button.click()
        assert metadata.value.ok
        info = metadata.value.json()
        assert info["id"] and info["src"] == PNG + info["id"]
        assert png.value.ok and png.value.url == origin + info["src"]
        assert png.value.headers["content-type"].split(";")[0] == "image/png"
        assert png.value.body().startswith(b"\x89PNG\r\n\x1a\n")
        loaded(page.locator(".acc-captcha img"), info["src"])
        return info

    first = load_png(page.locator('[data-acc="register"]'))
    dialog = page.locator(".acc-dialog")
    expect(dialog).not_to_contain_text(re.compile(r"IP|最多注册|(?:3|三)\s*个账号", re.I))
    captcha = page.locator("#acc-captcha")
    captcha.fill("OLD")
    second = load_png(page.locator('[data-acc="captcha"]'))
    assert first["src"] != second["src"]
    expect(captcha).to_have_value("")
    page.locator("#acc-qq").fill("12345678")
    page.locator("#acc-password").fill("test-only-Password!")
    captcha.fill(CODE)
    name = page.locator("#acc-nickname")
    assert name.evaluate("el => el.required")
    submit = page.locator('.acc-auth [type="submit"]')
    submit.click()
    expect(name).to_have_attribute("aria-invalid", "true")
    expect(dialog.locator(".acc-name-error")).to_contain_text("昵称")
    name.fill("测试玫瑰")
    with page.expect_response(origin + "/api/register") as response, page.expect_navigation():
        submit.click()
    assert response.value.ok, response.value.status
    submitted = response.value.request.post_data_json
    assert submitted["captchaId"] == second["id"] and submitted["nickname"] == "测试玫瑰"
    expect(page.locator("#account.acc-member")).to_be_visible()
    print("PASS registration without decode(), PNG refresh, nickname validation and quota privacy")


def guest_fallback(page, origin):
    page.goto(origin + "/community")
    expect(page.locator("#account.acc-member")).to_have_count(0)
    aborted = []

    def fail_once(route):
        aborted.append(route.request.url)
        route.abort("failed")

    page.route(re.compile("^" + re.escape(origin + PNG)), fail_once, times=1)
    with page.expect_response(origin + CHALLENGE) as first, \
         page.expect_response(origin + "/api/captcha") as retry:
        page.locator(".contribute").click()
    primary, fallback = first.value.json(), retry.value.json()
    assert aborted == [origin + primary["src"]]
    assert fallback["id"] != primary["id"]
    assert fallback["image"].startswith("data:image/png;base64,")
    loaded(page.locator(".post-code img"), fallback["image"])
    form = page.locator(".post-form")
    expect(form.locator("select[name=topic]")).to_have_value("truth")
    form.locator("textarea").fill("如果把今天的相遇拍成电影，你会给它取什么名字？")
    form.locator("#challenge").fill(CODE)
    with page.expect_response(lambda r: r.url == origin + "/api/submissions" and
                              r.request.method == "POST") as response:
        form.locator('button[type="submit"]').click()
    assert response.value.ok and response.value.json()["ok"]
    assert response.value.request.post_data_json["captchaId"] == fallback["id"]
    expect(page.locator("#modalTitle")).to_have_text("投稿已收到")
    print("PASS guest submission after aborted PNG, automatic inline image retry and fresh token")


if __name__ == "__main__":
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with local_https() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            for check in (registration, guest_fallback):
                with mobile_page(browser, origin) as page:
                    check(page, origin)
        finally:
            browser.close()
