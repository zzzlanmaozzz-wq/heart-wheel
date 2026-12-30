"""Offline two-player checks. All browser requests use an isolated Flask test client."""
import mimetypes
import os
import sys
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/"server"), str(ROOT/"server"/".deps")]
from test_daily import ORIGIN
import test_space


SHELL = """<!doctype html><html lang="zh-CN" data-page="game"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/arcade.css">
<link rel="stylesheet" href="/games/space.css"></head><body><button id="account">账号</button>
<main><div id="arcade"></div></main><script type="module">
import {mountSpace} from '/games/space.js'
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
 .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const session=await fetch('/api/me').then(r=>r.json())
mountSpace(document.getElementById('arcade'),{session,escape})
</script></body></html>"""


class TwoBrowserTest(unittest.TestCase):
    def setUp(self):
        fixture = self.fixture = test_space.SpaceTest()
        self.addCleanup(fixture.doCleanups)
        fixture.setUp()
        self.errors = []
        pw = sync_playwright().start()
        self.addCleanup(pw.stop)
        self.browser = pw.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH"))
        self.addCleanup(self.browser.close)

    def browser_for(self, client, width):
        def intercept(route):
            req = route.request
            parsed = urlsplit(req.url)
            if parsed.netloc != "game.example:9443":
                return route.abort()
            path = parsed.path
            if path.startswith("/api/"):
                h = {k:v for k,v in req.headers.items() if k.startswith("x-")}
                h.update({"X-Real-IP":"192.0.2.103", "Origin":ORIGIN})
                r = client.open(path,base_url=ORIGIN,method=req.method,headers=h,
                                json=req.post_data_json if req.post_data else None)
                return route.fulfill(status=r.status_code,body=r.data,content_type="application/json")
            if path=="/space":
                return route.fulfill(status=200,body=SHELL,content_type="text/html; charset=utf-8")
            file = (ROOT/path.lstrip("/")).resolve()
            if file.is_relative_to(ROOT) and file.is_file() and file.suffix in (".js",".css",".webp",".ttf"):
                mime = "text/javascript" if file.suffix==".js" else mimetypes.guess_type(str(file))[0]
                return route.fulfill(status=200,body=file.read_bytes(),content_type=mime)
            route.fulfill(status=404,body="")
        ctx=self.browser.new_context(viewport={"width":width,"height":844},reduced_motion="reduce")
        ctx.route("**/*",intercept)
        page=ctx.new_page()
        page.on("pageerror",lambda exc:self.errors.append(str(exc)))
        page.set_default_timeout(6500)
        return page

    def go(self,page,tab=""):
        page.goto(ORIGIN+"/space"+("?game="+tab if tab else ""))
        expect(page.locator(".sp-card").first).to_be_visible()
        self.assertFalse(page.evaluate("document.documentElement.scrollWidth>window.innerWidth+1"),tab)
        self.assertFalse(self.errors)

    def submit(self,page,css,data=None):
        form = page.locator(css).first
        for key,value in (data or {}).items():
            form.locator(f'[name="{key}"]').fill(value)
        self.act(page,form.locator('button[type="submit"]'))

    def act(self,page,button):
        with page.expect_response(lambda r:r.url.endswith("/api/space") and r.request.method=="POST") as pending:
            button.click()
        self.assertEqual(pending.value.status,200,pending.value.text())
        expect(page.locator("#arcade")).not_to_have_attribute("aria-busy","true")
        self.assertFalse(self.errors)

    def test_two_players(self):
        a,b = [self.browser_for(c,width) for c,width in zip(self.fixture.clients,(1280,365))]
        self.go(a)
        self.go(b)
        self.go(a,"profile")
        self.submit(a,'[data-form="profile"]',{"alias":"双人昵称","role":"协作者"})
        self.submit(a,'[data-form="proposeDate"]',{"date":"2026-01-01"})
        self.go(b,"profile")
        self.act(b,b.locator('[data-ss="confirmDate"]'))
        expect(b.locator(".sp-view")).to_contain_text("第 365 天")
        self.go(b,"pact")
        self.submit(b,'[data-form="propose"]',{"mine":"发起人","theirs":"搭档","likes":"跳舞","limits":"不拍照","stop":"红灯"})
        b.locator('[name="agreed"]').check()
        self.submit(b,'[data-form="sign"]')
        self.go(a,"pact")
        a.locator('[name="agreed"]').check()
        self.submit(a,'[data-form="sign"]')
        expect(a.locator(".sp-paper")).to_contain_text("已生效")
        self.go(b,"remote")
        self.go(a,"remote")
        self.submit(a,'[data-kind="remote"]',{"text":"说一句晚安"})
        expect(b.locator('[data-ss="accept"]')).to_be_visible()
        b.locator(".sp-edit summary").click()
        self.submit(b,'[data-form="counter"]',{"text":"换成早安"})
        self.act(a,a.locator('[data-ss="accept"]'))
        self.submit(b,'[data-form="checkin"]',{"result":"已经说过早安"})
        self.go(a,"rewards")
        self.submit(a,'[data-kind="box"]',{"text":"下一次的约会"})
        self.go(b,"rewards")
        expect(b.locator(".sp-view")).not_to_contain_text("下一次的约会")
        self.act(b,b.locator('[data-ss="openBox"]'))
        expect(b.locator(".sp-view")).to_contain_text("下一次的约会")
        self.go(a,"diary")
        self.submit(a,'[data-kind="task"]',{"text":"新的任务"})
        self.go(b,"diary")
        self.submit(b,'[data-form="checkin"]',{"result":"顺利达成"})
        self.go(a,"diary")
        self.submit(a,'[data-form="reply"]',{"reply":"谢谢你的反馈"})
        for page,choice in ((a,"喜欢"),(b,"愿意尝试")):
            self.go(page,"match")
            page.locator(".sp-answer").first.get_by_text(choice,exact=True).click()
            self.submit(page,'[data-form="quiz"]')
        expect(b.locator(".sp-matches li")).to_have_count(1)
        b.locator(".sp-answer").nth(1).get_by_text("明确拒绝",exact=True).click()
        self.submit(b,'[data-form="quiz"]')
        expect(b.locator(".sp-matches li")).to_have_count(0)
        self.act(b,b.locator('[data-ss="confirmQuiz"]'))
        expect(b.locator(".sp-matches li")).to_have_count(0)
        self.go(a,"match")
        self.act(a,a.locator('[data-ss="confirmQuiz"]'))
        expect(a.locator(".sp-matches li")).to_have_count(1)
        self.go(a,"notes")
        self.submit(a,'[data-kind="note"]',{"text":"仅自己看到的 <em>私人文字</em>"})
        expect(a.locator(".sp-view em")).to_have_count(0)
        self.go(b,"notes")
        expect(b.locator(".sp-view")).not_to_contain_text("私人文字")
        self.go(a,"wishes")
        self.submit(a,'[data-kind="wish"]',{"text":"想见海"})
        self.go(b,"wishes")
        self.act(b,b.locator('[data-ss="fulfill"]'))
        self.go(b,"report")
        expect(b.locator(".sp-view")).to_contain_text("20 亲密值")
        self.fixture.pair(0,"unlink")
        b.locator('[data-ss="refresh"]').click()
        expect(b.locator(".sp-guest")).to_be_visible()
        expect(b.locator(".sp-card")).to_have_count(0)
        self.assertFalse(self.errors)


if __name__=="__main__":
    unittest.main()
