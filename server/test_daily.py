"""Integration tests for daily tasks. Run python -m unittest -v test_daily."""
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

from app import COOKIE, connect, create_app
from make_admin import create_secret


ORIGIN = "https://game.example:9443"
IP = "192.0.2.103"
ADMIN = "/manage-dailytest/api/"
LOGIN = {"username": "reviewer", "password": "local-test-reviewer-only"}
PASSWORD = "local-test-password"
TODAY = "2026-12-31"
TOPICS = ("sm", "bdsm", "spank")


class DailyTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        secret = Path(folder.name) / "review.json"
        create_secret(secret, **LOGIN)
        self.config = dict(TESTING=True, DATA_DIR=folder.name, PUBLIC_ORIGIN=ORIGIN,
                           ADMIN_PATH="manage-dailytest", ADMIN_CREDENTIALS_FILE=str(secret))
        # One second before midnight in Shanghai, regardless of the server's timezone.
        self.clock = int(datetime.fromisoformat("2026-12-31T15:59:59+00:00").timestamp())
        for name in ("app.now", "daily.now", "moderation.now"):
            self.freeze(name, lambda: self.clock)
        self.freeze("moderation.millis", lambda: self.clock * 1000)
        self.app = create_app(self.config)
        self.guest = self.app.test_client()

    def freeze(self, name, fn):
        mock = patch(name, new=fn)
        mock.start()
        self.addCleanup(mock.stop)

    def request(self, client, path, data=None, status=200, ip=IP, **headers):
        headers = {"Origin": ORIGIN, "X-Real-IP": ip, "X-Forwarded-Proto": "https", **headers}
        response = client.open(path if path.startswith("/") else "/api/" + path,
                               base_url=ORIGIN, method="GET" if data is None else "POST",
                               json=data, headers=headers)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        if status is None:
            return response.status_code
        self.assertEqual(response.status_code, status, (path, response.json))
        return response.json

    def captcha(self):
        with patch("app.random_code", return_value="AKR52"):
            token = self.request(self.guest, "captcha")["id"]
        return {"captchaId": token, "captcha": "akr52"}

    def register(self, qq, name, status=200):
        client = self.app.test_client()
        payload = dict(qq=qq, password=PASSWORD, **self.captcha())
        if name is not None:
            payload["nickname"] = name
        result = self.request(client, "register", payload, status)
        if status != 200:
            return result["error"]
        self.assertEqual(result["user"]["qq"], qq)
        return client

    def submit_form(self, tag, topic="sm", tier=2):
        return dict(topic=topic, tier=tier, text="一起聊聊今天的心情和小愿望" + tag, **self.captcha())

    def submit(self, client, tag, topic="sm", tier=2, status=200):
        return self.request(client, "submissions", self.submit_form(tag, topic, tier), status)

    def moderate(self, post, status="approved", previous="pending"):
        if not hasattr(self, "admin"):
            self.admin = self.app.test_client()
            self.request(self.admin, ADMIN + "login", LOGIN)
        self.request(self.admin, ADMIN + "moderate", {"id": post, "from": previous, "status": status})

    def race(self, client, route, forms):
        # The requests run on separate SQLite connections and independent cookie jars.
        token = client.get_cookie(COOKIE, domain="game.example").value
        ready = Barrier(len(forms), timeout=15)

        def send(payload):
            other = self.app.test_client()
            other.set_cookie(COOKIE, token, domain="game.example")
            ready.wait()
            return self.request(other, route, payload, status=None)

        with ThreadPoolExecutor(max_workers=len(forms)) as pool:
            return sorted(pool.map(send, forms))

    def draw_form(self, previous=None, kind="mix", tier=2, day=TODAY):
        return dict(agreed=True, kind=kind, tier=tier, day=day, previous=previous)

    def draw(self, client, status=200, **params):
        return self.request(client, "daily/draw", self.draw_form(**params), status)

    def review(self, client, task, status=200, **changes):
        form = {k: task[k] for k in ("id", "note", "progress", "rating", "version")}
        return self.request(client, "daily/review", {**form, **changes}, status)

    def test_registration_collisions_and_legacy_nickname(self):
        for nick in [None, "   ", "bad nickname", "x"*17]:
            self.register("21000", nick, 400)
        owner = self.register("21000", " Ａlice ")
        self.assertEqual(self.request(owner, "daily")["nickname"], "Alice")
        self.assertIn("昵称", self.register("21001", "aLICE", 409))
        self.assertIn("QQ", self.register("21000", "小南", 409))
        both = self.register("21000", "Alice", 409)
        self.assertIn("昵称", both)
        self.assertIn("QQ", both)
        legacy = self.register("21001", "小南")
        with self.app.app_context():
            connect().execute("DELETE FROM nicknames WHERE display='小南'")
        self.assertIsNone(self.request(legacy, "me")["user"]["nickname"])
        self.request(legacy, "set_nickname", {"nickname": "alice"}, 409)
        assigned = self.request(legacy, "set_nickname", {"nickname": "北北"})
        self.assertEqual(assigned["user"]["nickname"], "北北")
        self.request(legacy, "set_nickname", {"nickname": "另一人"}, 409)
        self.register("21002", "小南")  # Failed attempts did not consume IP quota.

    def test_anonymous_access_and_account_mismatch(self):
        for route in ("daily", "daily/history", "daily/mine"):
            self.request(self.guest, route, status=401)
        self.draw(self.guest, 401)
        self.request(self.guest, "daily/review",
                     dict(id="unknown", progress=80, rating=4, note="", version=0), 401)
        self.request(self.guest, "daily/cheer", dict(id="unknown", reaction="加油"), 401)
        for topic in TOPICS:
            self.submit(self.guest, topic, topic, status=401)
        self.submit(self.guest, "其他普通游戏", "truth")
        user = self.register("22001", "白桃")
        self.request(user, "daily", status=409, **{"X-Player": "22002"})
        self.request(user, "daily/draw", self.draw_form(), 409, **{"X-Player": "22002"})
        # The daily count and task state are server-owned, unlike local game saves.
        self.request(user, "record", {"game": "sm", "eventId": "not-a-review", "win": True}, 400)
        self.request(user, "data", {"key": "sm", "value": {"progress": 100}}, 400)
        self.assertNotIn("sm", self.request(user, "me")["stats"])
        self.assertFalse(self.request(user, "daily")["tasks"])

    def test_quota_is_per_account_shared_across_topics_and_resets_at_midnight(self):
        user = self.register("23001", "蔷薇")
        other = self.register("23002", "玫瑰")
        self.submit(user, "甲")
        self.submit(user, "甲", "spank", status=409)
        self.submit(user, "非法热度", tier=9, status=400)
        self.submit(user, "乙", "bdsm")
        self.submit(user, "丙", "spank")
        listing = self.request(user, "daily/mine")
        self.assertEqual((listing["posted"], listing["total"]), (3, 3))
        first, second, _ = listing["items"]
        self.moderate(first["id"])
        self.moderate(second["id"], "rejected")
        states = self.request(user, "daily/mine")
        self.assertEqual({r["status"] for r in states["items"]}, {"approved", "pending", "rejected"})
        self.assertEqual(states["posted"], 3)
        self.assertEqual([x["id"] for x in self.request(self.guest, "submissions")["items"]],
                         [first["id"]])
        self.submit(user, "第四道", "bdsm", status=429)
        self.submit(user, "普通投稿", "truth")
        self.assertEqual(self.request(user, "daily")["posted"], 3)
        self.assertEqual(self.request(other, "daily/mine")["total"], 0)
        self.submit(other, "别人的", "sm")
        self.assertEqual(self.request(other, "daily")["posted"], 1)
        self.clock += 1
        self.assertEqual(self.request(user, "daily")["posted"], 0)
        self.submit(user, "第四道", "bdsm")
        after = self.request(user, "daily/mine")
        self.assertEqual((after["posted"], after["total"]), (1, 5))
        self.assertEqual(after["items"][0]["created"], self.clock * 1000)

    def test_parallel_submission_quota_is_atomic(self):
        user = self.register("24001", "薄荷")
        forms = [self.submit_form(str(i), TOPICS[i % 3]) for i in range(6)]
        self.assertEqual(self.race(user, "submissions", forms), [200]*3 + [429]*3)
        listing = self.request(user, "daily/mine")
        self.assertEqual((listing["posted"], listing["total"]), (3, 3))
        self.assertTrue(all(item["status"] == "pending" for item in listing["items"]))

    def test_draw_validates_consent_tier_kind_and_community_availability(self):
        user = self.register("25001", "落日")
        valid = self.draw_form()
        for invalid in (dict(agreed=1), dict(agreed=False), dict(kind="other"),
                        dict(tier=True), dict(tier=-1), dict(tier=6), dict(tier="3")):
            self.request(user, "daily/draw", {**valid, **invalid}, 400)
        self.draw(user, 400, kind="community")
        self.draw(user, 409, day="2026-12-30")
        self.draw(user, 409, previous="stale")
        blank = self.request(user, "daily")
        self.assertEqual((blank["tasks"], blank["replacements"]), ([], 3))
        for kind in ("bdsm", "spank"):
            for tier in range(6):
                day = self.request(user, "daily")["day"]
                result = self.draw(user, kind=kind, tier=tier, day=day)
                card = result["tasks"][0]
                self.assertEqual((card["topic"], card["tier"]), (kind, tier))
                self.assertFalse(card["community"])
                self.clock += 86400

    def test_draw_replacements_and_calendar_history(self):
        user = self.register("26001", "山茶")
        last = None
        for seq in range(4):
            current = self.draw(user, previous=last, kind="bdsm")
            tasks = current["tasks"]
            self.assertEqual((current["day"], current["replacements"]), (TODAY, 3-seq))
            self.assertEqual([x["seq"] for x in tasks], list(range(seq+1)))
            last = tasks[-1]["id"]
        self.assertEqual(len({t["text"] for t in tasks}), 4)
        self.draw(user, 409, previous=tasks[-2]["id"])
        self.draw(user, 429, previous=last)
        self.review(user, tasks[0], 409, progress=100)
        self.clock += 1
        tomorrow = self.request(user, "daily")
        self.assertEqual((tomorrow["day"], tomorrow["tasks"], tomorrow["replacements"]),
                         ("2027-01-01", [], 3))
        self.draw(user, 409, previous=last)
        self.draw(user, day=tomorrow["day"])
        history = self.request(user, "daily/history")
        self.assertEqual(history["total"], 5)
        self.assertEqual([t["replaced"] for t in history["items"]], [0, 0, 1, 1, 1])
        self.assertEqual([t["seq"] for t in history["items"]], [0, 3, 2, 1, 0])
        for route in ("daily/history", "daily/mine"):
            self.request(user, route+"?page=0", status=400)
            self.assertEqual(self.request(user, route+"?page=2")["items"], [])

    def test_double_click_spends_one_draw_and_records_one_completion(self):
        user = self.register("27001", "晚霞")
        parent = None
        for _ in range(2):
            result = self.race(user, "daily/draw", [self.draw_form(previous=parent)]*3)
            self.assertEqual(result, [200, 409, 409])
            current = self.request(user, "daily")
            task = current["tasks"][-1]
            parent = task["id"]
        self.assertEqual(current["replacements"], 2)
        form = dict(id=task["id"], version=0, progress=100, note="今天做到了", rating=4)
        self.assertEqual(self.race(user, "daily/review", [form]*3), [200, 409, 409])
        edited = self.request(user, "daily")["tasks"][-1]
        self.assertEqual((edited["version"], edited["progress"]), (1, 100))
        edited = self.review(user, edited, progress=80)["tasks"][-1]
        self.review(user, edited, progress=100, rating=5)
        self.assertEqual(self.request(user, "me")["stats"]["sm"]["rounds"], 1)

    def test_private_review_validation_and_optimistic_update(self):
        user = self.register("28001", "微风")
        stranger = self.register("28002", "细雨")
        task = self.draw(user)["tasks"][0]
        for bad in (dict(progress=True), dict(progress=-1), dict(progress=101),
                    dict(progress=45.5), dict(rating=0), dict(rating=6), dict(rating=True),
                    dict(rating=1.5), dict(note="文"*301), dict(note="字符\x00"),
                    dict(note=[]), dict(version=False)):
            self.review(user, task, 400, **bad)
        self.review(stranger, task, 404, progress=100)
        self.assertEqual(self.request(stranger, "daily/history")["total"], 0)
        self.assertEqual(self.request(user, "daily")["tasks"], [task])
        result = self.review(user, task, progress=35, note="  只给自己看\n第二行  ", rating=3)
        saved = result["tasks"][0]
        self.assertEqual((saved["progress"], saved["note"], saved["rating"], saved["version"]),
                         (35, "只给自己看\n第二行", 3, 1))
        self.review(user, task, 409, progress=100, rating=4)
        self.assertNotIn("sm", self.request(user, "me")["stats"])
        self.review(user, saved, rating=None, note="")
        history = self.request(user, "daily/history")["items"][0]
        self.assertEqual((history["rating"], history["note"], history["version"]), (None, "", 2))

    def test_partner_visibility_cheers_permissions_and_unlink(self):
        a = self.register("29001", "朝露")
        b = self.register("29002", "晚星")
        c = self.register("29003", "无关玩家")
        code = self.request(a, "pair", {"action": "invite"})["code"]
        self.request(b, "pair", {"action": "join", "code": code})
        for user in (a, b, c):
            self.assertIsNone(self.request(user, "daily")["partner"])
        self.request(a, "pair", {"action": "accept"})
        a_task = self.draw(a)["tasks"][0]
        self.review(a, a_task, progress=72, rating=5, note="保密的笔记")
        b_task = self.draw(b)["tasks"][0]
        react = {"id": a_task["id"], "reaction": "加油"}
        self.assertEqual(self.request(a, "daily")["partner"]["name"], "晚星")
        partner = self.request(b, "daily")["partner"]
        self.assertEqual(partner["name"], "朝露")
        shared = partner["tasks"][0]
        self.assertEqual((shared["id"], shared["progress"], shared["text"]),
                         (a_task["id"], 72, a_task["text"]))
        self.assertFalse({"uid", "qq", "note", "rating", "version", "source"} & shared.keys())
        self.assertNotIn("保密的笔记", str(partner))
        self.assertNotIn("29001", str(partner))
        self.review(b, a_task, 404, rating=1)
        self.assertEqual([t["id"] for t in self.request(b, "daily/history")["items"]],
                         [b_task["id"]])
        self.request(c, "daily/cheer", react, 403)
        self.request(a, "daily/cheer", react, 403)
        self.request(b, "daily/cheer", {**react, "reaction": "其他消息"}, 400)
        for signal in ("加油", "抱抱", "好棒", "慢慢来"):
            sent = self.request(b, "daily/cheer", {**react, "reaction": signal})
            self.assertEqual(sent["partner"]["tasks"][0]["reaction"], signal)
            self.assertEqual(self.request(a, "daily")["tasks"][0]["reaction"], signal)
        self.request(a, "daily/cheer", {**react, "id": b_task["id"]})
        self.request(b, "pair", {"action": "unlink"})
        for client in (a, b):
            result = self.request(client, "daily")
            self.assertIsNone(result["partner"])
            self.assertIsNone(result["tasks"][0]["reaction"])
        self.request(b, "daily/cheer", react, 403)
        # Old cheers must not reappear when the same people link again.
        code = self.request(b, "pair", {"action": "invite"})["code"]
        self.request(a, "pair", {"action": "join", "code": code})
        self.request(b, "pair", {"action": "accept"})
        for client in (a, b):
            self.assertIsNone(self.request(client, "daily")["tasks"][0]["reaction"])
            self.assertEqual(self.request(client, "daily")["partner"]["tasks"], [])
        self.request(b, "daily/cheer", react, 403)
        new_task = self.draw(a, previous=a_task["id"])["tasks"][-1]
        self.assertEqual([t["seq"] for t in self.request(b, "daily")["partner"]["tasks"]], [0])
        self.clock += 1
        self.assertEqual(self.request(b, "daily")["partner"]["tasks"], [])
        self.request(b, "daily/cheer", {**react, "id": new_task["id"]}, 403)

    def test_same_second_reassignment_never_reshares_history_or_original_sequence(self):
        a = self.register("29101", "朝露")
        b = self.register("29102", "晚星")
        c = self.register("29103", "清风")
        private = self.draw(a)["tasks"][0]
        code = self.request(a, "pair", {"action": "invite"})["code"]
        self.request(b, "pair", {"action": "join", "code": code})
        self.request(b, "daily/cheer", {"id":private["id"], "reaction":"加油"}, 403)
        self.request(a, "pair", {"action": "accept"})
        self.assertEqual(self.request(b, "daily")["partner"]["tasks"], [])
        self.request(b, "daily/cheer", {"id":private["id"], "reaction":"加油"}, 403)
        first = self.draw(a, previous=private["id"])["tasks"][-1]
        self.review(a, first, progress=60, note="个人记录")
        self.request(b, "daily/cheer", {"id":first["id"], "reaction":"加油"})
        self.request(a, "pair", {"action": "unlink"})
        code = self.request(c, "pair", {"action": "invite"})["code"]
        self.request(a, "pair", {"action": "join", "code": code})
        self.request(c, "pair", {"action": "accept"})
        self.assertEqual(self.request(c, "daily")["partner"]["tasks"], [])
        second = self.draw(a, previous=first["id"])["tasks"][-1]
        third = self.draw(a, previous=second["id"])["tasks"][-1]
        self.app = create_app(self.config)
        shared = self.request(c, "daily")["partner"]["tasks"]
        self.assertEqual([(t["id"], t["seq"]) for t in shared], [(second["id"],0), (third["id"],1)])
        for task in (private, first):
            self.request(c, "daily/cheer", {"id":task["id"], "reaction":"加油"}, 403)
        self.request(b, "daily/cheer", {"id":third["id"], "reaction":"加油"}, 403)
        self.request(c, "daily/cheer", {"id":third["id"], "reaction":"加油"})
        own = self.request(a, "daily")
        self.assertEqual(own["replacements"], 0)
        self.assertEqual([t["seq"] for t in own["tasks"]], [0,1,2,3])
        self.assertEqual([t["reaction"] for t in own["tasks"]], [None,None,None,"加油"])
        history = self.request(a, "daily/history")
        self.assertEqual(history["total"], 4)
        self.assertEqual(history["items"][2]["note"], "个人记录")

    def test_legacy_draw_with_no_link_is_private_after_upgrade(self):
        a = self.register("29201", "初夏")
        b = self.register("29202", "秋日")
        code = self.request(a, "pair", {"action":"invite"})["code"]
        self.request(b, "pair", {"action":"join", "code":code})
        self.request(a, "pair", {"action":"accept"})
        task = self.draw(a)["tasks"][0]
        reaction = {"id":task["id"], "reaction":"抱抱"}
        self.request(b, "daily/cheer", reaction)
        with self.app.app_context():
            connect().execute("DROP TABLE daily_shares")
        self.app = create_app(self.config)
        self.assertEqual(self.request(b, "daily")["partner"]["tasks"], [])
        self.request(b, "daily/cheer", reaction, 403)
        self.assertEqual(self.request(a, "daily")["tasks"], [task])
        self.assertEqual(self.request(a, "daily/history")["total"], 1)

    def test_public_views_deduplicate_by_visitor_or_account_and_exclude_authors(self):
        author = self.register("30001", "暖茶")
        reader = self.register("30002", "小鹿")
        self.submit(author, "浏览量统计")

        def counts():
            return self.request(author, "daily/mine")["items"][0]

        post = counts()["id"]
        view = {"ids": [post, post]}
        for ids in (None, "abc", ["bad"], [False], [post]*51):
            self.request(self.guest, "daily/views", {"ids": ids}, 400)
        self.request(self.guest, "daily/views", view)
        self.request(reader, "daily/views", view)
        self.assertEqual(counts()["views"], 0)  # Pending posts are private.
        self.moderate(post)
        self.request(author, "daily/views", view)
        self.assertEqual(counts()["views"], 0)
        browser = {"User-Agent": "Test reader"}
        for _ in range(2):
            self.request(self.guest, "daily/views", view, **browser)
        self.assertEqual(counts()["views"], 1)
        self.request(self.app.test_client(), "daily/views", view, **browser)
        self.assertEqual(counts()["views"], 1)
        self.request(self.guest, "daily/views", view, ip="192.0.2.204", **browser)
        self.assertEqual(counts()["views"], 2)
        for ip in ("192.0.2.201", "192.0.2.202"):
            self.request(reader, "daily/views", view, ip=ip, **{"User-Agent": ip})
        self.assertEqual(counts()["views"], 3)
        self.draw(reader, kind="community")
        self.assertEqual(counts()["views"], 3)  # Drawing and viewing share a reader key.
        self.moderate(post, "rejected", "approved")
        self.request(self.guest, "daily/views", view, ip="192.0.2.205")
        self.assertEqual(counts()["views"], 3)

    def test_moderation_author_totals_rating_changes_and_withdrawal(self):
        author = self.register("31001", "猫咪")
        reader = self.register("31002", "松鼠")
        second = self.register("31003", "小熊")
        self.submit(author, "社区挑战", "bdsm", tier=3)

        def stats():
            return self.request(author, "daily/mine")["items"][0]

        post = stats()["id"]
        self.draw(reader, 400, kind="community", tier=3)
        self.moderate(post)
        self.draw(author, 400, kind="community", tier=3)
        self.draw(reader, 400, kind="community", tier=2)
        card = self.draw(reader, kind="community", tier=3)["tasks"][0]
        self.assertTrue(card["community"])
        self.assertEqual((card["topic"], card["text"]), ("bdsm", stats()["text"]))
        self.assertNotIn("31001", str(card))
        self.draw(reader, 400, previous=card["id"], kind="community", tier=3)
        self.assertEqual(self.request(reader, "daily")["replacements"], 3)
        edited = self.review(reader, card, note="仅自己可见", progress=100, rating=5)["tasks"][0]
        self.assertEqual(stats()["completions"], 1)
        self.review(reader, edited, rating=4)
        other = self.draw(second, kind="community", tier=3)["tasks"][0]
        self.review(second, other, progress=100, rating=3)
        row = stats()
        self.assertEqual((row["views"], row["completions"], row["ratings"], row["stars"]),
                         (2, 2, 2, 3.5))
        self.assertFalse({"note", "rating", "uid", "qq", "viewer"} & row.keys())
        self.assertNotIn("仅自己可见", str(row))
        self.assertEqual(self.request(reader, "daily/mine")["total"], 0)
        self.moderate(post, "rejected", "approved")
        self.assertEqual(stats()["status"], "rejected")
        self.assertEqual(self.request(self.guest, "submissions")["items"], [])
        withdrawn = self.request(reader, "daily")["tasks"][0]
        self.assertTrue(withdrawn["withdrawn"])
        self.assertEqual(withdrawn["text"], "投稿已撤回")
        old = self.request(reader, "daily/history")["items"][0]
        self.assertEqual((old["text"], old["note"]), ("投稿已撤回", "仅自己可见"))

    def test_saved_results_and_quota_survive_restart(self):
        user = self.register("32001", "飞鸟")
        task = self.draw(user)["tasks"][0]
        self.review(user, task, progress=100, rating=4, note="跨设备的记录")
        for topic in TOPICS:
            self.submit(user, topic, topic)
        routes = ("me", "daily", "daily/history", "daily/mine")
        expected = {url: self.request(user, url) for url in routes}
        self.app = create_app(self.config)
        fresh = self.app.test_client()
        self.request(fresh, "login", {"qq": "32001", "password": PASSWORD})
        for url in routes:
            self.assertEqual(self.request(fresh, url), expected[url], url)
        self.submit(fresh, "重复配额", status=429)
        self.draw(fresh, 409)  # The previous task is still required.


if __name__ == "__main__":
    unittest.main()
