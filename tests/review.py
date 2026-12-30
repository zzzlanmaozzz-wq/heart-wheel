"""End-to-end moderation against an isolated temporary HTTPS Flask app."""
import logging
import os
import sys
import tempfile
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app import create_app
from make_admin import create_secret

ADMIN_PATH = "manage-localreview"
LOGIN = {"username": "test-reviewer", "password": "test-only-review-credential"}
POST = {"topic": "truth", "tier": 2, "text": "和对方分享一件今天让你特别开心的小事。"}


def exercise(api, origin):
    guest = api.test_client()
    headers = {"Origin": origin, "X-Real-IP": "192.0.2.36"}

    def public_posts():
        response = guest.get("/api/submissions", base_url=origin, headers=headers)
        assert response.status_code == 200, response.json
        return response.json["items"]

    with patch("app.random_code", return_value="ANV42"):
        challenge = guest.get("/api/captcha", base_url=origin, headers=headers)
    assert challenge.status_code == 200
    submission = guest.post(
        "/api/submissions", base_url=origin, headers=headers,
        json={**POST, "captchaId": challenge.json["id"], "captcha": "ANV42"},
    )
    assert submission.status_code == 200 and submission.json == {"ok": True}, submission.json
    assert public_posts() == []
    print("PASS guest submission remains private pending review")

    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            headless=True, executable_path=os.getenv("CHROMIUM_PATH")
        )
        try:
            context = browser.new_context(
                ignore_https_errors=True, viewport={"width": 390, "height": 844},
                reduced_motion="reduce", service_workers="block",
            )
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(origin + "/") else route.abort())
            page = context.new_page()
            page.set_default_timeout(6000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            admin = f"{origin}/{ADMIN_PATH}"

            def click(label):
                page.get_by_role("button", name=label, exact=True).click()

            def select(status):
                button = page.locator(f'[data-filter="{status}"]')
                button.click()
                expect(button).to_have_attribute("aria-pressed", "true")

            page.goto(admin)
            page.locator("#username").fill(LOGIN["username"])
            page.locator("#password").fill(LOGIN["password"])
            click("登录")
            expect(page.locator("#items .text")).to_have_text(POST["text"])
            expect(page.locator("#items .author")).to_have_text("游客")
            expect(page.locator("#items .topic")).to_have_text("真心话")
            expect(page.locator("#items .tier")).to_have_text("暧昧")
            click("通过并发布")
            expect(page.locator('[data-filter="approved"] span')).to_have_text("1")
            published = public_posts()
            assert len(published) == 1 and published[0] == {**POST, "id": published[0]["id"]}
            print("PASS admin login, approval and anonymous publication")

            page.goto(admin + "/")
            expect(page.locator("#dashboard")).to_be_visible()
            select("approved")
            expect(page.locator("#items .text")).to_have_text(POST["text"])
            click("撤回至待审")
            expect(page.locator('[data-filter="approved"] span')).to_have_text("0")
            assert public_posts() == []
            select("pending")
            click("驳回")
            expect(page.locator('[data-filter="rejected"] span')).to_have_text("1")
            select("rejected")
            expect(page.locator("#items .text")).to_have_text(POST["text"])
            assert public_posts() == []
            print("PASS session across both URL variants, withdrawal and rejection")

            click("退出登录")
            expect(page.locator("#signin")).to_be_visible()
            page.reload()
            expect(page.locator("#signin")).to_be_visible()
            expect(page.locator("#dashboard")).to_be_hidden()
            assert not errors, errors
            print("PASS logout persisted, no page errors")
        finally:
            browser.close()


def main():
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with tempfile.TemporaryDirectory() as dbdir:
        secret = Path(dbdir) / "review.json"
        create_secret(secret, **LOGIN)
        api = create_app({
            "TESTING": True, "DATA_DIR": dbdir, "PUBLIC_ORIGIN": "",
            "ADMIN_PATH": ADMIN_PATH, "ADMIN_CREDENTIALS_FILE": str(secret),
        })

        def web(env, respond):
            env["HTTP_X_REAL_IP"] = "192.0.2.37"
            return api(env, respond)

        server = make_server("127.0.0.1", 0, web, ssl_context="adhoc", threaded=True)
        origin = f"https://127.0.0.1:{server.server_port}"
        api.config["PUBLIC_ORIGIN"] = origin
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            exercise(api, origin)
        finally:
            server.shutdown()
            server.server_close()
            worker.join()


if __name__ == "__main__":
    main()
