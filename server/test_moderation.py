"""Run with python -m unittest -v from the server directory."""
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from app import connect, create_app
from make_admin import create_secret
from moderation import ADMIN_COOKIE, TOPICS

BASE = "https://game.example:9443"
PATH = "manage-testlocal"
LOGIN = {"username":"reviewer", "password":"automation-only-credential"}
IP = "192.0.2.89"
TEXT = "请和对方一起分享今天最喜欢的风景。"


class ModerationTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.secret = Path(tmp.name) / "review.json"
        create_secret(self.secret, **LOGIN)
        self.config = dict(DATA_DIR=tmp.name, PUBLIC_ORIGIN=BASE, TESTING=True,
                           ADMIN_PATH=PATH, ADMIN_CREDENTIALS_FILE=str(self.secret))
        self.app = create_app(self.config)
        self.guest = self.app.test_client()
        self.mod = self.app.test_client()

    def req(self, path, payload=None, *, client=None, ip=IP, **headers):
        h = {"X-Real-IP":ip, "X-Forwarded-Proto":"https", "Origin":BASE, **headers}
        return (client or self.guest).open(path, base_url=BASE, headers=h, json=payload,
                                            method="GET" if payload is None else "POST")

    def admin(self, route, payload=None, **kw):
        kw.setdefault("client", self.mod)
        return self.req("/" + PATH + "/api/" + route, payload, **kw)

    def challenge(self):
        with patch("app.random_code", return_value="H2N89"):
            token = self.req("/api/captcha").json["id"]
        return dict(captchaId=token, captcha="h2n89")

    def post(self, text=TEXT, topic="truth", tier=2, client=None):
        return self.req("/api/submissions", dict(text=text, topic=topic, tier=tier,
                                                  **self.challenge()), client=client)

    def test_secret_path_and_static(self):
        self.assertNotIn(LOGIN["password"], self.secret.read_text())
        with self.assertRaises(FileExistsError):
            create_secret(self.secret, **LOGIN)
        for path in ("/api/admin", "/api/admin/login", "/admin", "/admin.html",
                     f"/{PATH}/app.py", f"/{PATH}/../schema.sql", f"/{PATH}/review.json"):
            response = self.req(path)
            self.assertEqual(response.status_code, 404)
            self.assertNotIn(PATH, response.get_data(as_text=True))
        for suffix in ["", "/"]:
            response = self.req(f"/{PATH}{suffix}")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers["Cache-Control"], "no-store")
            self.assertIn("script-src 'self'", response.headers["Content-Security-Policy"])
            self.assertIn(f"/{PATH}/admin.js", response.get_data(as_text=True))
            self.assertNotIn("__ADMIN_PATH__", response.get_data(as_text=True))
        for extension in ("js", "css"):
            self.assertEqual(self.req(f"/{PATH}/admin.{extension}").status_code, 200)
        disabled = create_app({**self.config, "ADMIN_PATH": ""}).test_client()
        self.assertEqual(self.admin("me", client=disabled).status_code, 404)
        with self.assertRaises(RuntimeError):
            create_app({**self.config, "ADMIN_PATH":"manage-test/../api"})

    def test_separate_sessions_and_admin_limits(self):
        self.assertEqual(self.admin("me").json, {"admin":False})
        self.assertEqual(self.admin("login", LOGIN, Origin="https://example.test").status_code, 403)
        self.assertEqual(self.admin("posts").status_code, 401)
        self.assertEqual(self.admin("moderate", {}).status_code, 401)
        self.assertEqual(self.admin("login", {**LOGIN, "username":"another"}).status_code, 401)
        result = self.admin("login", LOGIN)
        self.assertEqual(result.json, {"admin":True})
        for flag in ("HttpOnly", "Secure", "SameSite=Strict", "Path=/" + PATH + "/"):
            self.assertIn(flag, result.headers["Set-Cookie"])
        self.assertIsNone(self.req("/api/me", client=self.mod).json["user"])
        self.assertTrue(self.admin("me").json["admin"])
        self.assertEqual(self.admin("logout", {}).json, {"admin":False})
        self.assertEqual(self.admin("posts").status_code, 401)
        for _ in range(3):
            self.assertEqual(self.admin("login", {"username":"m","password":"bad"}).status_code, 401)
        self.assertEqual(self.admin("login", LOGIN, **{"X-Forwarded-For":"192.0.2.4"}).status_code, 429)

    def test_expiration_and_secret_rotation(self):
        self.admin("login", LOGIN)
        rotated_path = self.secret.with_name("alternate.json")
        create_secret(rotated_path, **LOGIN)
        rotated = create_app({**self.config, "ADMIN_CREDENTIALS_FILE": str(rotated_path)}).test_client()
        self.copy_admin_cookie(rotated)
        self.assertEqual(self.admin("posts", client=rotated).status_code, 401)
        with self.app.app_context():
            connect().execute("UPDATE admin_sessions SET expires=0")
        self.assertEqual(self.admin("posts").status_code, 401)

    def copy_admin_cookie(self, client):
        attrs = dict(domain="game.example", path="/" + PATH + "/")
        client.set_cookie(ADMIN_COOKIE, self.mod.get_cookie(ADMIN_COOKIE, **attrs).value, **attrs)

    def test_moderation_lifecycle_and_anonymity(self):
        self.assertEqual(self.post().json, {"ok":True})
        self.assertEqual(self.post(text=TEXT[:-1] + "！", topic="pose").status_code, 409)
        player = self.app.test_client()
        registration = dict(qq="918273645", nickname="测试投稿者", password="test-address", **self.challenge())
        self.assertEqual(self.req("/api/register", registration, client=player).status_code, 200)
        self.assertEqual(self.admin("posts", client=player).status_code, 401)
        self.assertEqual(self.post(text="给今天的约会设计一句专属的开场白。", client=player).status_code, 200)
        self.assertEqual(self.req("/api/submissions").json, {"items":[]})
        self.admin("login", LOGIN)
        listing = self.admin("posts?status=pending&page=1").json
        self.assertEqual(listing["countByStatus"], dict(pending=2, approved=0, rejected=0))
        self.assertEqual({row["author"] for row in listing["items"]}, {"游客","9***45"})
        target = next(row for row in listing["items"] if row["author"] != "游客")
        self.assertTrue(target["id"].startswith("p-"))
        self.assertGreater(target["created"], 1_000_000_000_000)
        change = {"id":target["id"], "from":"pending", "status":"approved"}
        self.assertEqual(self.admin("moderate", change).json, {"ok":True})
        self.assertEqual(self.admin("moderate", change).status_code, 409)
        public = self.req("/api/submissions")
        self.assertEqual(public.json, {"items":[{k:target[k] for k in ("id","text","topic","tier")}]})
        self.assertNotIn("918273645", public.get_data(as_text=True))
        self.assertEqual(self.admin("moderate", {**change,"from":"approved","status":"pending"}).status_code, 200)
        self.assertEqual(self.admin("moderate", {**change,"status":"rejected"}).status_code, 200)
        self.assertEqual(self.admin("posts?status=rejected").json["total"], 1)
        self.assertEqual(self.req("/api/submissions").json, {"items":[]})

    def test_one_time_challenge_input_validation_and_limits(self):
        self.assertTrue({"pose","bdsm","sm","spank","truth","positions"}.issubset(TOPICS))
        data = dict(text=TEXT, tier=0, topic="kiss", **self.challenge())
        self.assertEqual(self.req("/api/submissions", {**data, "captcha":"wrong"}).status_code, 400)
        self.assertEqual(self.req("/api/submissions", data).status_code, 400)
        for value in (dict(text="太短"), dict(text="字"*161), dict(text=TEXT+"https://example.org"),
                      dict(text=TEXT+"www．example．com"), dict(text=TEXT+"1234567890"),
                      dict(topic="invalid"), dict(tier=6), dict(tier=True)):
            self.assertEqual(self.post(**value).status_code, 400)
        self.assertEqual(self.post().status_code, 429)

    def test_pagination_public_cap_and_concurrent_decisions(self):
        self.admin("login", LOGIN)
        with self.app.app_context():
            connect().executemany("""INSERT INTO submissions
                (id,fingerprint,text,topic,tier,created,changed,status)
                VALUES (?,?,?,'truth',1,?,?,?)""",
                [("p-"+str(n), str(n).encode(), TEXT+str(n), n, n,
                  "pending" if n < 21 else "approved") for n in range(323)])
        self.assertEqual(self.admin("posts?page=0").status_code, 400)
        self.assertEqual(self.admin("posts?status=hidden").status_code, 400)
        self.assertEqual(len(self.admin("posts?page=1").json["items"]), 20)
        self.assertEqual(len(self.admin("posts?page=2").json["items"]), 1)
        published = self.req("/api/submissions").json["items"]
        self.assertEqual(len(published), 300)
        self.assertEqual(published[0]["id"], "p-322")
        def review(status):
            c = self.app.test_client()
            self.copy_admin_cookie(c)
            vote = {"id":"p-0", "from":"pending", "status":status}
            return self.admin("moderate", vote, client=c).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(review, ["approved","rejected"])), [200,409])

    def test_additive_migration(self):
        with tempfile.TemporaryDirectory() as old:
            db = sqlite3.connect(Path(old) / "heart.sqlite3")
            try:
                schema = Path(__file__).with_name("schema.sql").read_text(encoding="utf8")
                db.executescript(schema.split("-- Additive moderation")[0])
                db.execute("INSERT INTO users VALUES (1, '12345', 'not-a-real-password', 100)")
                db.execute("INSERT INTO progress VALUES (1, 'wheel', '{}')")
                db.execute("INSERT INTO registrations VALUES (?,3)", (b"legacy",))
                db.commit()
            finally:
                db.close()
            migrated = create_app({**self.config, "DATA_DIR":old})
            with migrated.app_context():
                self.assertEqual(connect().execute("SELECT qq FROM users").fetchone()[0], "12345")
                self.assertEqual(connect().execute("SELECT successes FROM registrations").fetchone()[0], 3)
                self.assertEqual(connect().execute("SELECT value FROM progress").fetchone()[0], "{}")
                self.assertEqual(connect().execute("SELECT count(*) FROM submissions").fetchone()[0], 0)


if __name__ == "__main__":
    unittest.main()
