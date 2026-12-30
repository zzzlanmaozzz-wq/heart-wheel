"""Run with python tests/browser.py http://127.0.0.1:5213/"""
import os
import sys

from playwright.sync_api import expect, sync_playwright


def click(page, action, extra=""):
    page.locator(f'[data-do="{action}"]{extra}').click()


def anonymous_game(page):
    loc = page.locator
    expect(loc("#name0")).to_have_value("")
    expect(loc("#disc .slice")).to_have_count(8)
    loc("#wheel").click()
    expect(loc("#modalTitle")).to_have_text("试玩一轮")
    expect(loc(".answer p")).not_to_be_empty()
    loc('#modal [data-do="start"]').click()
    expect(loc(".turn h3")).to_have_text("玩家一")
    loc('#live [data-do="spin"]').click()
    expect(loc("#modalTitle")).to_have_text("第 1 轮 · 玩家一")
    first = loc(".answer p").inner_text()
    click(page, "skip")
    expect(loc("#modalTitle")).to_have_text("第 1 轮 · 玩家一")
    expect(loc(".answer p")).not_to_have_text(first)
    card_id = loc(".answer .star-btn").get_attribute("data-id")
    click(page, "star")
    page.reload()
    expect(loc(".answer .star-btn")).to_have_attribute("data-id", card_id)
    expect(loc(".answer .star-btn")).to_have_attribute("aria-pressed", "true")
    click(page, "done")
    expect(loc(".turn h3")).to_have_text("玩家二")
    expect(loc("#live h2")).to_have_text("第 2 轮")
    for sheet in ("history", "stars"):
        click(page, sheet)
        expect(loc("#modal article .star-btn")).to_have_attribute("data-id", card_id)
        click(page, "close")
    click(page, "pass")
    expect(loc(".turn h3")).to_have_text("玩家一")


def settings_and_custom(page):
    loc = page.locator
    sound = loc('[data-do="sound"]')
    expect(sound).to_have_attribute("aria-pressed", "true")
    sound.click()
    click(page, "pace")
    click(page, "paceSet", '[data-num="1"]')
    click(page, "truth")
    click(page, "topics")
    click(page, "group", '[data-num="0"]')
    click(page, "choose", '[data-id="lead"]')
    click(page, "applyTopics")
    expect(loc("#disc .slice b")).to_have_text(["主导游戏"] * 8)
    click(page, "topics")
    click(page, "choose", '[data-id="lead"]')
    click(page, "applyTopics")
    expect(loc("#start")).to_be_disabled()
    expect(loc("#wheel")).to_be_disabled()

    name = "<em>桃</em>"
    text = '和{p}说一句 <em>喜欢</em> & "谢谢"'
    loc("#name1").fill(name)
    click(page, "more")
    click(page, "custom")
    loc("#entry").fill(text)
    click(page, "add")
    expect(loc("#modal article p")).to_have_text(text)
    click(page, "close")
    page.reload()
    expect(sound).to_have_attribute("aria-pressed", "false")
    expect(loc("#name1")).to_have_value(name)
    expect(loc("#disc .slice b")).to_have_text(["私房题"] * 8)
    loc("#start").click()
    loc("#wheel").click()
    expect(loc(".answer p")).to_have_text(text.replace("{p}", name))
    expect(loc(".answer em")).to_have_count(0)
    click(page, "done")
    expect(loc(".turn h3")).to_have_text(name)
    expect(loc('#live [data-do="liveTier"][aria-pressed="true"]')).to_have_attribute("data-num", "1")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH"))
        for test, width in [(anonymous_game, 1440), (settings_and_custom, 390)]:
            with browser.new_context(reduced_motion="reduce", viewport={"width": width, "height": 844}) as ctx:
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.goto(sys.argv[1].rstrip('/')+('/wheel' if sys.argv[1].startswith("https:") else '/?game=wheel'))
                test(page)
                assert not errors, errors
                print("PASS", test.__name__)
        browser.close()
