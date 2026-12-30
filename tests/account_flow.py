"""Isolated HTTPS account-to-browser test. No access to live users or the live quota."""
import logging, os, sys, tempfile
from pathlib import Path
from threading import Thread
from unittest.mock import patch
from playwright.sync_api import sync_playwright, expect
from werkzeug.serving import make_server
from werkzeug.wrappers import Response

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'server'))
from app import create_app
from flask import Flask,send_from_directory
logging.getLogger('werkzeug').setLevel(logging.ERROR)
password='unit-testing-only!'
def connect(browser,url,qq,create=True):
    ctx=browser.new_context(ignore_https_errors=True,viewport={'width':390,'height':844},reduced_motion='reduce')
    page=ctx.new_page()
    page.set_default_timeout(5500)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    page.locator('#account').click()
    if create:
        page.locator('[data-acc="register"]').click()
        page.locator('#acc-nickname').fill('新用户'+qq)
        page.locator('#acc-captcha').fill('ANV42')
        expect(page.locator('.acc-captcha img')).to_be_visible()
    page.locator('#acc-qq').fill(qq)
    page.locator('#acc-password').fill(password)
    with page.expect_navigation():
        page.locator('.acc-auth [type="submit"]').click()
    expect(page.locator('#account.acc-member')).to_be_visible()
    return page

errors=[]
with tempfile.TemporaryDirectory() as dbdir, patch('app.random_code',side_effect=lambda n:'ANV42' if n==5 else 'ZVWWA937') as code:
    api=create_app({'TESTING':True,'DATA_DIR':dbdir})
    static=Flask('public')
    @static.route('/<path:path>')
    @static.route('/',defaults={'path':'index.html'})
    def serve(path):
        if path.startswith(('server/','deploy/','.','tests/')):return Response(status=404)
        return send_from_directory(ROOT,path if '.' in path else 'index.html')
    def web(env,respond):
        env['HTTP_X_REAL_IP']='192.0.2.36'
        return (api if env['PATH_INFO'].startswith('/api/') else static)(env,respond)
    server=make_server('127.0.0.1',0,web,ssl_context='adhoc',threaded=True)
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'https://127.0.0.1:{server.server_port}/'
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH'))
        visitor=browser.new_context(ignore_https_errors=True,viewport={'width':360,'height':720},reduced_motion='reduce')
        page=visitor.new_page()
        page.set_default_timeout(6000)
        page.goto(url)
        expect(page.locator('.game-link')).to_have_count(10)
        page.locator('[href="/community"]').click()
        page.locator('.contribute').click()
        page.locator('.post-form select[name=topic]').select_option('truth')
        page.locator('.post-form textarea').fill('轮流提出自己喜欢的称呼，彼此都愿意后再进入角色。')
        expect(page.locator('.post-code img')).to_be_visible()
        page.locator('#challenge').fill('ANV42')
        with page.expect_response('**/api/submissions') as submission:
            page.locator('.post-form button[type=submit]').click()
        assert submission.value.ok
        expect(page.locator('#modalTitle')).to_have_text('投稿已收到')
        page.reload()
        expect(page.locator('.public-list article')).to_have_count(0)
        visitor.close()
        print('PASS anonymous browser form and pending visibility')
        a=connect(browser,url,'12345678')
        b=connect(browser,url,'76543210')
        print('PASS two account registrations in temporary DB')
        a.locator('#account').click()
        a.locator('[data-acc="invite"]').click()
        invitation=a.locator('.acc-code code').inner_text()
        b.locator('#account').click()
        b.locator('.acc-join input').fill(invitation)
        b.locator('.acc-join button').click()
        expect(b.locator('[data-acc="cancel"]')).to_be_visible()
        a.locator('[data-acc="refresh"]').click()
        a.locator('[data-acc="accept"]').click()
        expect(a.locator('.acc-paired')).to_be_visible()
        b.locator('[data-acc="refresh"]').click()
        expect(b.locator('.acc-paired')).to_be_visible()
        print('PASS request + mutual confirmation')
        a.locator('[data-acc="close"]').click()
        a.locator('[href="/cards"]').click()
        a.locator('.cg-card').first.click()
        with a.expect_response('**/api/data') as save:
            a.locator('[data-do="arc-done"]').click()
        assert save.value.ok,save.value.status
        expect(a.locator('.round-number')).to_have_text('第 2 轮')
        a.locator('#account').click()
        expect(a.locator('.acc-stats dd').nth(1)).to_have_text('1')
        expect(b.locator('.acc-stats dd').nth(1)).to_have_text('0')
        c=connect(browser,url,'12345678',False)
        c.locator('[href="/cards"]').click()
        expect(c.locator('.round-number')).to_have_text('第 2 轮')
        print('PASS progress sync, account isolation and stats')
        c.locator('#account').click()
        c.locator('[data-acc="confirm"]').click()
        c.locator('[data-acc="unlink"]').click()
        expect(c.locator('.acc-join')).to_be_visible()
        with c.expect_navigation():
            c.locator('[data-acc="logout"]').click()
        expect(c.locator('#account.acc-member')).to_have_count(0)
        expect(c.locator('.round-number')).to_have_text('第 1 轮')
        print('PASS unlink, logout and clean guest state')
        assert not errors,errors
        browser.close()
    server.shutdown()
    server.server_close()
