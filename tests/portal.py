"""Full shell, routing & quiz checks on disposable loopback HTTPS."""
import logging,os,sys,tempfile
from threading import Thread
from pathlib import Path
from flask import Flask,send_from_directory,abort
from werkzeug.serving import make_server
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'server'))
from app import create_app

def exercise(browser,url):
    with browser.new_context(ignore_https_errors=True,viewport={'width':1440,'height':900},reduced_motion="reduce",accept_downloads=True) as ctx:
        pg=ctx.new_page()
        pg.set_default_timeout(8000)
        errors=[]
        pg.on("pageerror",lambda exc:errors.append(str(exc)))
        pg.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
        def capture(name):
            pg.wait_for_timeout(220)
            if os.getenv('SCREENSHOTS'):
                pg.screenshot(path=str(root/'shots'/('next-'+name+'.png')),full_page=True)
        def go(part):
            pg.goto(url+part)
        def widths():
            for w,h in [(320,720),(390,844),(768,1024),(1024,768),(1440,900)]:
                pg.set_viewport_size({'width':w,'height':h})
                pg.wait_for_timeout(45)
                assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(w,pg.url)
                if w in (390,1440):
                    capture(pg.url.split('/')[-1].split('?')[0].replace('#','')+str(w))
        go('/')
        for section,count in [('duo',10),('party',12),('circle',10),('tests',6)]:
            pg.locator(f'.ct-tabs a[href="#{section}"]').click()
            expect(pg.locator('.game-link')).to_have_count(count)
            expect(pg.locator('.ct-tabs [aria-current=page]')).to_have_attribute('href','#'+section)
            widths()
        print('PASS lobby tabs and layouts',flush=True)
        pg.set_viewport_size({'width':390,'height':844})
        for key,n in [('persona',12),('desire',16),('dominance',12),('bdsm',16),('couple',14),('list',28)]:
            go('/quiz?test='+key)
            expect(pg.locator('.q-options')).to_be_visible()
            for j in range(2 if key=='couple' else 1):
                if j: pg.locator('[data-q="handover"]').click()
                for i in range(n):
                    pg.locator(f'[data-response="{(i+1+j)%4}"]').click()
            if key=='list':
                expect(pg.locator('.q-row span')).to_have_count(28)
                pg.locator('[data-q="review"]').click()
                expect(pg.locator('[data-response="1"]')).to_have_attribute('aria-pressed','true')
            else:
                expect(pg.locator('.q-report')).to_be_visible()
                if key=='persona':
                    capture('persona-result')
                    with pg.expect_download() as d: pg.locator('[data-q="save"]').click()
                    assert d.value.path().read_bytes().startswith(b'\x89PNG')
            pg.locator('[data-q=clear]').first.click()
            expect(pg.locator('.q-options')).to_be_visible()
        print('PASS all six tests, private handoff and PNG card generation',flush=True)
        for route,selector in [('grove','[data-gv="write"]'),('rooms?join=1','input[name=code]'),('rooms?game=auction','[name=game]'),('space?game=match','.sp-guest'),('swap','[data-swap=agree]')]:
            go('/'+route)
            expect(pg.locator(selector).first).to_be_visible()
            widths()
        pg.locator('[data-swap=agree]').nth(0).check()
        pg.locator('[data-swap=agree]').nth(1).check()
        pg.locator('[data-swap=start]').click()
        pg.locator('[data-swap=pause]').click()
        pg.locator('[data-swap=resume]').click()
        pg.locator('[data-swap=stop]').click()
        expect(pg.locator('[data-swap=again]')).to_be_visible()
        go('/wheel?circle=1')
        expect(pg.locator('.circle-grid')).to_be_visible()
        assert not errors,errors
        print('PASS room selection, grove, space, role timer, consent')
def main():
    logging.getLogger('werkzeug').setLevel(logging.ERROR)
    with tempfile.TemporaryDirectory() as directory:
        api=create_app(dict(DATA_DIR=directory,TESTING=True,ADMIN_PATH="",PUBLIC_ORIGIN=""))
        static=Flask('test',static_folder=None)
        @static.route("/<path:path>")
        @static.route("/",defaults={"path":"index.html"})
        def serve(path):
            if path.startswith(("server/","tests/","deploy/",".")):abort(404)
            return send_from_directory(root,path if "." in path else "index.html")
        def web(env,respond):
            env["HTTP_X_REAL_IP"]="192.0.2.37"
            return (api if env["PATH_INFO"].startswith("/api/") else static)(env,respond)
        server=make_server("127.0.0.1",0,web,ssl_context="adhoc",threaded=True)
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                br=p.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH'))
                try: exercise(br,f"https://127.0.0.1:{server.server_port}")
                finally: br.close()
        finally:
            server.shutdown()
            server.server_close()
if __name__=="__main__":main()
