"""Run from heart-wheel with python tests/games.py https://host:port/."""
import os
import re
import sys
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright


MODES = {
    "cards": "心动卡牌",
    "truth-or-dare": "真心话大冒险",
    "keywords": "关键词剧场",
    "board": "心动棋盘",
    "bingo": "默契宾果",
    "dice": "浪漫骰子",
    "position-wheel": "姿势转盘",
    "never": "我从来没有",
    "sm": "随机 SM 任务",
}
PHONE = {"width": 390, "height": 844}
DESKTOP = {"width": 1440, "height": 900}
SPACE = "#arcade .play-space"
ROUND = "#arcade .round-number"


def check_layout(page, scope=SPACE):
    """Also check controls when overflow-x:clip masks an oversized container."""
    expect(page.locator(scope)).to_be_visible()
    result = page.evaluate(
        """async (selector) => {
            await document.fonts.ready
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const width = document.documentElement.clientWidth
            const box = document.querySelector(selector)
            const bad = [box, ...box.querySelectorAll('button')].flatMap(el => {
                const {left, right, width: w, height} = el.getBoundingClientRect()
                if (!w || !height || left >= -1 && right <= width + 1) return []
                return [{element:el.className, left, right}]
            })
            return {width, scroll:document.documentElement.scrollWidth, bad}
        }""", scope
    )
    assert result["scroll"] <= result["width"] + 1 and not result["bad"], result


def round_number(page, number):
    expect(page.locator(ROUND)).to_have_text(re.compile(rf"第\s*{number}\s*轮"))


def answer(page, *, skip=False):
    modal = page.locator("#modal")
    expect(modal).to_be_visible()
    check_layout(page, "#modal")
    action = "arc-skip" if skip else "arc-done"
    modal.locator(f'button[data-do="{action}"]').click()
    expect(modal).to_be_hidden()


def play(page, mode):
    area = page.locator(SPACE).locator
    if mode == "cards":
        expect(area(".cg-choice")).to_have_count(4)
        area(".cg-hide").click()
        expect(area(".cg-hide")).to_have_attribute("aria-pressed", "true")
        area(".cg-shuffle").click()
        area(".cg-choice").first.click()
        answer(page, skip=True)
        round_number(page, 1)
        area(".cg-choice").last.click()
        answer(page)
    elif mode == "truth-or-dare":
        options = area(".cg-duel button")
        expect(options).to_have_count(2)
        options.first.click()
        answer(page, skip=True)
        round_number(page, 1)
        options.last.click()
        answer(page)
    elif mode == "keywords":
        expect(area(".cg-ticket")).to_have_count(6)
        area(".cg-ticket").first.click()
        answer(page, skip=True)
        area(".cg-tabs button").last.click()
        expect(area(".cg-tabs button").last).to_have_attribute("aria-pressed", "true")
        title = area(".cg-word").first.inner_text()
        area(".cg-ticket").first.click()
        expect(page.locator("#modal")).to_contain_text(title)
        answer(page)
    elif mode == "board":
        expect(area(".bg-step")).to_have_count(30)
        expect(area(".bg-score b")).to_have_text(["1", "1"])
        area(".bg-roll").click()
        answer(page)
        assert 2 <= int(area(".bg-score b").first.inner_text()) <= 7
        expect(area(".bg-score b").last).to_have_text("1")
    elif mode == "bingo":
        expect(area(".bg-cell")).to_have_count(25)
        tile = area('[data-tile="0"]')
        tile.click()
        answer(page)
        expect(tile).to_be_disabled()
        expect(area(".bg-checked")).to_have_count(1)
    elif mode == "dice":
        expect(area(".ch-cube")).to_have_count(2)
        expect(area(".ch-face")).to_have_count(12)
        lock = area(".ch-lock").first
        lock.click()
        expect(lock).to_have_attribute("aria-pressed", "true")
        area(".ch-main").click()
        answer(page)
        expect(lock).to_have_attribute("aria-pressed", "true")
        lock.click()
        expect(lock).to_have_attribute("aria-pressed", "false")
    elif mode == "position-wheel":
        labels = area(".ch-wedge b")
        expect(labels).to_have_count(10)
        area(".ch-open-filter").click()
        area("[data-position='0']").click()
        expect(labels).to_have_count(9)
        check_layout(page)
        area(".ch-apply").click()
        choices = labels.all_text_contents()
        assert len(set(choices)) == 9 and "传教士式" not in choices, choices
        area(".ch-wheel").click()
        modal = page.locator("#modal")
        expect(modal).to_be_visible()
        text = modal.inner_text()
        picked = next(label for label in choices if "「" + label + "」" in text)
        modal.locator(".ch-change").click()
        expect(modal).to_contain_text("「" + picked + "」")
        assert text != modal.inner_text()
        modal.locator('[data-do="arc-skip"]').click()
        expect(modal).to_be_visible()
        expect(modal).not_to_contain_text("「" + picked + "」")
        answer(page)
        expect(labels).to_have_count(9)
    elif mode == "never":
        scores = area(".ch-score b")
        expect(scores).to_have_text(["0 分", "0 分"])
        area(".ch-yes").click()
        expect(scores).to_have_text(["0 分", "0 分"])
        area(".ch-skip").click()
        expect(scores).to_have_text(["0 分", "0 分"])
        area(".ch-no").click()
        expect(area(".ch-score small").first).to_have_text("已作答")
        area(".ch-yes").click()
        expect(scores).to_have_text(["0 分", "1 分"])
        expect(area(".ch-score small")).to_have_text(["我没有", "我有"])
        area(".ch-next").click()
        expect(scores).to_have_text(["0 分", "1 分"])
    else:
        raise ValueError(mode)


def check_game(browser, base, mode, title):
    with browser.new_context(reduced_motion="reduce", viewport=PHONE) as ctx:
        page = ctx.new_page()
        page.set_default_timeout(20000)
        page.set_default_navigation_timeout(45000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        response = page.goto(base + (mode if base.startswith("https://") else "?" + urlencode({"game": mode})))
        assert response and response.ok, (mode, response and response.status)
        try:
            if mode == "sm":
                expect(page.locator('.sd-guest')).to_be_visible()
                expect(page.locator('.sm-draw')).to_have_count(0)
                check_layout(page,'.sd-content')
                print('PASS daily guest access',flush=True)
                return
            round_number(page, 1)
            expect(page.locator("body")).to_contain_text(title, use_inner_text=True)
            check_layout(page)
            play(page, mode)
            round_number(page, 2)
            check_layout(page)
            page.set_viewport_size(DESKTOP)
            check_layout(page)
            round_number(page, 2)
        finally:
            assert not errors, (mode, errors)
    print("PASS", mode, flush=True)


if __name__ == "__main__":
    base_url = sys.argv[1].rstrip("/") + "/"
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH"))
        failures = []
        try:
            for game_id, name in MODES.items():
                try:
                    check_game(chromium, base_url, game_id, name)
                except Exception as exc:
                    failures.append(game_id)
                    print("FAIL", game_id, repr(exc), flush=True)
        finally:
            chromium.close()
        if failures:
            raise SystemExit("Failed game checks: " + ", ".join(failures))
