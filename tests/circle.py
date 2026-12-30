"""Verify opt-in-only heat, reversible pause and limited topics across games."""
import os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from games import check_layout

url=sys.argv[1].rstrip('/')+'/'
def open_game(page,slug):
    page.goto(url+(slug if url.startswith("https:") else '?game='+slug))
def shot(pg,name):
    Path("shots").mkdir(exist_ok=True)
    pg.screenshot(path="shots/"+name+".png",full_page=True)
def click(pg,what):
    pg.locator(what).first.click()
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH'))
    with browser.new_context(viewport={'width':390,'height':844}, reduced_motion='reduce') as ctx:
        page=ctx.new_page()
        page.set_default_timeout(12500)
        page.set_default_navigation_timeout(45000)
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        open_game(page,'wheel')
        expect(page.locator('#tiers button')).to_have_count(6)
        shot(page,'wheel-six')
        click(page,'[data-do="tier"][data-num="5"]')
        expect(page.locator('.circle-grid button')).to_have_count(8)
        shot(page,'circle-settings')
        click(page,'[data-do="circle-confirm"]')
        expect(page.locator('#deckStatus b')).to_have_text('261')
        shot(page,'circle-wheel')
        click(page,'#start')
        click(page,'#wheel')
        expect(page.locator('#modal .answer b')).to_contain_text('字母圈')
        click(page,'.signal-slow')
        expect(page.locator('#modal .answer')).to_be_hidden()
        click(page,'.signal-go')
        expect(page.locator('#modal .answer')).to_be_visible()
        click(page,'[data-do="done"]')
        click(page,'#wheel')
        click(page,'.signal-stop')
        expect(page.locator('#modalTitle')).to_contain_text('停止')
        click(page,'[data-do="close"]')
        expect(page.locator('#live .levels button').first).to_have_attribute('aria-pressed','true')
        print('PASS wheel, 8 topics, pause/play, handoff, stop')
        for slug in ['cards','truth-or-dare','dice','never','board','bingo','position-wheel','keywords']:
            open_game(page,slug)
            click(page,'[data-do="arc-heat"]')
            click(page,'[data-do="arc-tier"][data-num="5"]')
            click(page,'[data-do="circle-confirm"]')
            expect(page.locator('.game-bar')).to_contain_text('字母圈')
            check_layout(page)
            if slug=='dice':
                click(page,'.ch-main')
                expect(page.locator('.answer b')).to_contain_text('字母圈')
                click(page,'[data-do="arc-done"]')
            if slug=='cards':
                click(page,'.cg-card')
                expect(page.locator('.answer b')).to_contain_text('字母圈')
                click(page,'[data-do="arc-done"]')
            print('PASS',slug)
        assert not errors,errors
    browser.close()

