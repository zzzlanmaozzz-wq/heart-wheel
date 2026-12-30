"""Isolated public/author/reviewer integration tests for the anonymous letterbox."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_app
from grove import install
from make_admin import create_secret

BASE = "https://game.example:9443"
ADMIN = "/manage-testlocal/api/"
LOGIN = dict(username="reviewer", password="test-only-credential")
LETTER = "今天天气很好，想留下一点开心的回忆。"


class GroveTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        secret = Path(folder.name) / "review.json"
        create_secret(secret, **LOGIN)
        self.app = create_app(dict(TESTING=True, DATA_DIR=folder.name, PUBLIC_ORIGIN=BASE,
                                   ADMIN_PATH="manage-testlocal", ADMIN_CREDENTIALS_FILE=str(secret)))
        if "grove" not in self.app.blueprints:
            install(self.app)
        self.guest, self.admin = self.app.test_client(), self.app.test_client()
        self.req(self.admin, ADMIN+"login", LOGIN)
        self.a = self.register("28663971", "私密笔名甲")
        self.b = self.register("69845223", "私密笔名乙")

    def req(self, client, path="", body=None, status=200, **headers):
        if not path.startswith("/"):
            path = "/api/grove" + ("/" if path and not path.startswith("?") else "") + path
        h = {"Origin":BASE, "X-Real-IP":"192.0.2.8", **headers}
        r = client.open(path, base_url=BASE, headers=h, json=body,
                        method="POST" if body is not None else "GET")
        self.assertEqual(r.status_code, status, (path, r.get_data(as_text=True)))
        self.assertEqual(r.headers["Cache-Control"], "no-store")
        if "/grove" in path and r.is_json:
            text = r.get_data(as_text=True)
            for key in ("28663971", "69845223", "私密笔名", '"uid"', '"owner"', '"actor"', '"qq"'):
                self.assertNotIn(key, text)
        return r.json

    def register(self, qq, nickname):
        client = self.app.test_client()
        with patch("app.random_code", return_value="ANV42"):
            code = self.req(client, "/api/captcha")["id"]
        self.req(client, "/api/register", dict(qq=qq, nickname=nickname, password="local-test-only",
                                               captchaId=code, captcha="ANV42"))
        return client

    def queue(self, state="pending"):
        return self.req(self.admin, ADMIN+"grove/posts?status="+state)

    def moderate(self, item, target="approved", previous="pending", status=200, version=None):
        if version is None:
            version = next(p["version"] for p in self.queue(previous)["items"] if p["id"] == item)
        return self.req(self.admin, ADMIN+"grove/moderate",
                        {"id":item, "from":previous, "status":target, "version":version}, status)

    def letter(self, text=LETTER, category="生活"):
        return self.req(self.a, "entry", dict(text=text, category=category))["id"]

    def test_gate_and_validation(self):
        for action in ("entry", "reply", "report", "react", "withdraw"):
            self.req(self.guest, action, {}, 401)
        self.req(self.guest, "mine", status=401)
        self.req(self.guest, ADMIN+"grove/posts", status=401)
        self.req(self.a, ADMIN+"grove/moderate", {}, 401)
        self.req(self.admin, "mine", status=401)
        self.req(self.a, "entry", {}, 403, Origin="https://unrelated.invalid")
        self.req(self.a, "mine", status=403, **{"Sec-Fetch-Site":"cross-site"})
        self.req(self.a, "mine", status=409, **{"X-Player":"other"})
        self.req(self.guest, "?page=0", status=400)
        self.req(self.guest, "?sort=bad", status=400)
        self.req(self.guest, "?category=未知", status=400)
        for text in ("短", "呵"*801, "发给我这个号 １３８ ００００ １２３４", "请看https://example.com", "请联系我 微 信 号"):
            self.req(self.a, "entry", dict(text=text, category="恋爱"), 400)
        self.req(self.a, "entry", dict(text=LETTER, category="生活"), 429)
        self.req(self.b, "entry", dict(text=LETTER, category="生活"))

    def test_thread_and_private_identity(self):
        thread = self.letter()
        self.req(self.a, "entry", dict(text=LETTER, category="生活"), 409)
        self.assertEqual(self.req(self.a, "mine")["items"][0]["status"], "pending")
        self.assertFalse(self.req(self.b, "mine")["items"])
        self.assertFalse(self.req(self.guest)["items"])
        self.req(self.guest, thread, status=404)
        self.req(self.b, "reply", dict(id=thread, text="收到"), 404)
        self.req(self.b, "react", dict(id=thread, reaction="懂你"), 404)
        self.moderate(thread)
        self.assertTrue(self.req(self.a, thread)["entry"]["mine"])
        self.assertFalse(self.req(self.guest, thread)["entry"]["mine"])
        original = self.req(self.a, "reply", dict(id=thread, text="我今天出去散步了"))["id"]
        first = self.req(self.b, "reply", dict(id=thread, text="我也感受到你的开心啦"))["id"]
        second = self.req(self.b, "reply", dict(id=thread, text="祝你明天也开心"))["id"]
        self.assertEqual(self.req(self.guest, thread)["total"], 0)
        self.assertEqual(self.req(self.guest, "?sort=unanswered")["total"], 1)
        for item in (first, second, original):
            self.moderate(item)
        self.assertEqual(self.req(self.guest, "?sort=unanswered")["total"], 0)
        data = self.req(self.guest, thread)
        names = {post["id"]:post["alias"] for post in data["items"]}
        self.assertEqual(names[original], "写信人")
        self.assertEqual(names[first], names[second])
        self.assertNotEqual(names[first], names[original])
        other = self.letter("晚风吹过来，想给喜欢的人写一封情书。", "恋爱")
        self.moderate(other)
        other_reply = self.req(self.b, "reply", dict(id=other, text="我也想写信"))["id"]
        self.moderate(other_reply)
        self.assertNotEqual(names[first], self.req(self.b, other)["items"][0]["alias"])
        self.assertEqual(self.req(self.guest, "?category=生活")["total"], 1)
        self.req(self.b, "reply", dict(id=second, text="再回一次"), 400)
        self.req(self.b, "withdraw", dict(id=thread), 404)
        self.req(self.a, "withdraw", dict(id=thread))
        self.req(self.guest, thread, status=404)
        self.assertEqual(self.req(self.b, "mine")["total"], 1)

    def test_reaction_report_and_moderation_conflicts(self):
        item = self.letter()
        self.moderate(item)
        for reaction in ("抱抱", "懂你", "懂你", "", "加油"):
            result = self.req(self.b, "react", dict(id=item, reaction=reaction))
            self.assertEqual(sum(result["reactions"].values()), int(bool(reaction)))
        self.assertEqual(self.req(self.guest, "?sort=popular")["items"][0]["reactions"]["加油"], 1)
        self.req(self.b, "react", dict(id=item, reaction="非法选项"), 400)
        report = dict(id=item, reason="其他")
        self.req(self.a, "report", report, 400)
        self.req(self.b, "report", report)
        self.req(self.b, "report", report, 409)
        self.assertNotIn("reports", self.req(self.guest, item)["entry"])
        self.assertTrue(self.req(self.b, item)["entry"]["reported"])
        self.assertEqual(self.queue("reported")["items"][0]["reports"], {"其他":1})
        self.moderate(item, "dismiss", "approved", status=409, version=1)
        self.moderate(item, "dismiss", "approved")
        self.assertEqual(self.queue("reported")["total"], 0)
        reply = self.req(self.a, "reply", dict(id=item, text="晚安了"))["id"]
        self.moderate(reply)
        self.req(self.b, "report", dict(id=reply, reason="不当内容"))
        self.moderate(reply, "rejected", "approved")
        self.assertEqual(self.queue("reported")["total"], 0)
        self.assertEqual(self.req(self.b, item)["total"], 0)
        self.moderate(reply, "pending", "rejected")
        self.moderate(item, "pending", "approved")
        self.moderate(reply, status=409)
        self.moderate(item)
        self.moderate(reply)
        self.moderate(item, "rejected", "approved")
        self.assertFalse(self.req(self.guest)["items"])
        self.assertTrue(all(not p["visible"] for p in self.req(self.a, "mine")["items"]))
        self.req(self.b, "react", dict(id=reply, reaction="懂你"), 404)
        self.req(self.b, "report", dict(id=reply, reason="其他"), 404)
        self.req(self.a, "withdraw", dict(id=reply))
        self.assertEqual(self.req(self.a, "mine")["total"], 1)


if __name__ == "__main__":
    unittest.main()
