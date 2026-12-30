"""Check two independent guest browsers against a disposable loopback-only room.

Run python tests/rooms.py for the integrated app, or pass --component to test
the rooms module on its own when developing the site shell.
"""
import logging
import os
import sys
import tempfile
from pathlib import Path
from threading import Thread

from flask import Flask, abort, send_from_directory
from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app import create_app


COMPONENT = """<!doctype html>
<html lang="zh-CN" data-page="game">
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/arcade.css">
<link rel="stylesheet" href="/games/rooms.css">
<main><div id="arcade"></div></main>
<script type="module">
import {mountRooms} from '/games/rooms.js'
const escape=s=>{const n=document.createElement('div');n.textContent=s;return n.innerHTML}
mountRooms(document.querySelector('#arcade'),{escape,session:null})
</script></html>"""


def mobile(browser, origin, width):
    context = browser.new_context(ignore_https_errors=True, reduced_motion="reduce", service_workers="block",
                                  viewport={"width":width, "height":800})
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin+"/") else r.abort())
    page = context.new_page()
    page.set_default_timeout(10000)
    return page


def check(browser, origin):
    errors=[]
    host, guest = mobile(browser,origin,1080), mobile(browser,origin,320)
    for page in [host,guest]:
        page.on("pageerror", lambda exc: errors.append(str(exc)))
    guest.goto(origin+"/rooms?join=1")
    expect(guest.locator(".rm-form [name=code]")).to_be_visible()
    host.goto(origin+"/rooms?game=secret")
    expect(host.locator(".rm-form [name=game]")).to_have_value("secret")
    host.locator(".rm-form [name=nickname]").fill("房主小茶")
    host.locator(".rm-form [name=rounds]").select_option("1")
    host.locator(".rm-heat label").nth(2).click()
    host.locator(".rm-form [name=anonymous]").check(force=True)
    host.locator(".rm-form button[type=submit]").click()
    code = host.locator(".rm-invite strong").inner_text()
    assert len(code)==6 and code.isdigit()
    host.wait_for_function("document.querySelector('.rm-qr img')?.naturalWidth > 0")
    expect(host.locator("[data-room=start]")).to_be_disabled()
    guest.goto(origin+"/rooms?code="+code)
    expect(guest.locator(".rm-form [name=code]")).to_have_value(code)
    guest.locator(".rm-form [name=nickname]").fill("嘉宾小梅")
    guest.locator(".rm-heat label").nth(1).click()
    guest.locator(".rm-form button[type=submit]").click()
    expect(guest.locator(".rm-roster li")).to_have_count(2)
    expect(guest.locator(".rm-center")).not_to_contain_text("房主小茶")
    expect(host.locator(".rm-roster li")).to_have_count(2)
    expect(host.locator(".rm-center")).not_to_contain_text("嘉宾小梅")
    for page in [host,guest]:
        expect(page.locator(".rm-summary")).to_contain_text("热度开局揭晓")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    host.locator("[data-room=start]").click()
    for page in [host,guest]:
        expect(page.locator(".rm-task .rm-kicker")).to_contain_text("心动")
        page.locator("[data-room=secret]").click()
        expect(page.locator(".rm-secret p")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    secret=guest.locator(".rm-secret p").inner_text()
    assert secret!=host.locator(".rm-secret p").inner_text()
    guest.reload()
    guest.locator("[data-room=secret]").click()
    expect(guest.locator(".rm-secret p")).to_have_text(secret)
    guest.locator("[data-move=done]").click()
    expect(guest.locator(".rm-wait")).to_contain_text("已提交")
    host.locator("[data-room=skip]").click()
    expect(host.locator(".rm-result")).to_contain_text("玩家 02 +1")
    expect(guest.locator(".rm-result")).to_be_visible()
    host.locator("[data-room=next]").click()
    expect(guest.locator(".rm-champion")).to_contain_text("玩家 02")
    host.locator("[data-room=again]").click()
    expect(guest.locator(".rm-invite")).to_be_visible()
    host.locator("[data-room=leave]").click()
    host.locator("[data-room=confirm]").click()
    expect(guest.locator("[data-room=start]")).to_be_disabled()
    assert not errors, errors
    print("PASS loopback HTTPS, QR, private guests, two displays, live sync, refresh, score, transfer")


def main():
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    with tempfile.TemporaryDirectory() as dbdir:
        api=create_app(dict(DATA_DIR=dbdir,TESTING=True,ADMIN_PATH="",PUBLIC_ORIGIN=""))
        static=Flask("party-test",static_folder=None)
        @static.get("/rooms")
        def index():
            if "--component" in sys.argv:
                return COMPONENT
            return send_from_directory(ROOT,"index.html")
        @static.get("/<path:path>")
        def serve(path):
            if path.startswith(("server/","tests/","deploy/",".")):
                abort(404)
            return send_from_directory(ROOT,path)

        def web(env, respond):
            env["HTTP_X_REAL_IP"]="192.0.2.37"
            return (api if env["PATH_INFO"].startswith("/api/") else static)(env,respond)

        server=make_server("127.0.0.1",0,web,ssl_context="adhoc",threaded=True)
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(headless=True,executable_path=os.getenv("CHROMIUM_PATH"))
                try:
                    check(browser,f"https://127.0.0.1:{server.server_port}")
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()


if __name__=="__main__":
    main()
