"""Isolated backend integration tests. Run python -m unittest -v from server/."""
import base64
import io
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

from PIL import Image

from app import COOKIE, GAMES, MAX_VALUE, connect, create_app


ORIGIN = "https://game.example:9443"
IP = "192.0.2.107"
PASSWORD = "rose and sunshine"


class ApiTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.config = {"TESTING": True, "DATA_DIR": folder.name, "PUBLIC_ORIGIN": ORIGIN}
        self.app = create_app(self.config)
        self.client = self.app.test_client()

    def query(self, route, body=None, client=None, ip=IP, **headers):
        h = {"X-Real-IP": ip, "X-Forwarded-Proto": "https", "Origin": ORIGIN, **headers}
        return (client or self.client).open("/api/" + route, method="GET" if body is None else "POST",
                                            json=body, headers=h, base_url=ORIGIN)

    def signup(self, qq, client=None, ip=IP, **changes):
        with patch("app.random_code", return_value="ANV42"):
            challenge = self.query("captcha", client=client, ip=ip).json
        return {"captchaId": challenge["id"], "captcha": "anv42", "qq": qq, "nickname":"用户"+str(qq),
                "password": PASSWORD, **changes}

    def create(self, qq, ip=IP):
        c = self.app.test_client()
        resp = self.query("register", self.signup(qq, c, ip), client=c, ip=ip)
        self.assertEqual(resp.status_code, 200, resp.json)
        return c

    def sql(self, statement):
        with self.app.app_context():
            return connect().execute(statement).fetchall()

    def test_permanent_ip_cap_only_successes(self):
        self.create("12345")
        self.assertEqual(self.query("register", self.signup("12345")).status_code, 409)
        self.assertEqual(self.query("register", self.signup("23456", captcha="NO")).status_code, 400)
        self.create("23456")
        self.create("34567")
        self.app = create_app(self.config)
        self.client = self.app.test_client()
        payload = self.signup("45678")
        response = self.query("register", payload, ip="::ffff:" + IP,
                              **{"X-Forwarded-For": "192.0.2.1", "Forwarded": "for=192.0.2.1"})
        self.assertEqual(response.status_code, 403)
        self.assertNotIn("3", response.json["error"])
        self.assertNotIn("IP", response.json["error"])
        self.assertEqual(self.sql("SELECT count(*) FROM users")[0][0], 3)
        self.create("45678", "192.0.2.108")

    def test_atomic_limit(self):
        forms = [self.signup(str(100000+n)) for n in range(4)]
        def attempt(body):
            return self.query("register", body, client=self.app.test_client()).status_code
        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(sorted(pool.map(attempt, forms)), [200,200,200,403])
        self.assertEqual(self.sql("SELECT count(*) FROM users")[0][0], 3)
        self.assertEqual(self.sql("SELECT successes FROM registrations")[0][0], 3)

    def test_captcha_and_credentials(self):
        image = self.query("captcha").json["image"]
        self.assertTrue(image.startswith("data:image/png;base64,"))
        with Image.open(io.BytesIO(base64.b64decode(image.split(",")[1]))) as png:
            self.assertEqual(png.format, "PNG")
            png.verify()
        form = self.signup("12345")
        self.assertEqual(self.query("register", form, ip="192.0.2.40").status_code, 400)
        self.assertEqual(self.query("register", {**form, "captcha":"WRONG"}).status_code, 400)
        self.assertEqual(self.query("register", form).status_code, 400)
        form = self.signup("12345")
        self.sql("UPDATE challenges SET expires=1")
        self.assertEqual(self.query("register", form).status_code, 400)
        for bad in ["01234", "1234", "1234567890123", "12345@qq.com", "1１２３４"]:
            self.assertEqual(self.query("register", self.signup(bad)).status_code, 400)
        for password in ("a"*7, "a"*73):
            self.assertEqual(self.query("register", self.signup("12345", password=password)).status_code, 400)
        self.assertEqual(self.sql("SELECT count(*) FROM registrations")[0][0], 0)

    def test_login_logout_cookie_and_expiry(self):
        empty = {"user": None, "stats": {}, "data": {}}
        self.assertEqual(self.query("me").json, empty)
        resp = self.query("register", self.signup("123456789012"))
        self.assertEqual(resp.json["user"]["qq"], "123456789012")
        self.assertEqual(resp.headers["Cache-Control"], "no-store")
        for attr in (COOKIE, "Secure", "HttpOnly", "SameSite=Lax", "Path=/"):
            self.assertIn(attr, resp.headers["Set-Cookie"])
        stolen = self.client.get_cookie(COOKIE, domain="game.example").value
        self.assertEqual(self.query("logout", {}).json, empty)
        self.client.set_cookie(COOKIE, stolen, domain="game.example")
        self.assertEqual(self.query("me").json, empty)
        login = {"qq":"123456789012","password":PASSWORD}
        for body in [{**login, "qq":"88888"}, {**login,"password":"wrong_password"}]:
            self.assertEqual(self.query("login", body).status_code, 401)
        self.assertEqual(self.query("login", login).json, resp.json)
        self.assertEqual(self.query("me").json, resp.json)
        self.sql("UPDATE sessions SET expires=0")
        self.assertEqual(self.query("me").json, empty)
        self.assertEqual(self.query("data", {"key":"wheel", "value":{}}).status_code, 401)

    def test_origin_json_and_limits(self):
        self.assertEqual(self.query("logout", {}, Origin="https://other.example").status_code, 403)
        self.assertEqual(self.query("logout", {}, **{"Sec-Fetch-Site":"cross-site"}).status_code, 403)
        self.assertEqual(self.query("me", **{"X-Forwarded-Proto":"http"}).status_code, 403)
        self.assertEqual(self.query("me", ip="192.0.2.1, 192.0.2.2").status_code, 403)
        self.assertEqual(self.query("me", {}).status_code, 405)
        self.assertEqual(self.query("register", []).status_code, 400)
        for route, count in (("register", 15), ("login", 20)):
            for _ in range(count):
                self.assertEqual(self.query(route, {}).status_code, 400)
            self.assertEqual(self.query(route, {}).status_code, 429)

    def test_invites_permissions_and_pairing(self):
        a, b, c = (self.create(qq) for qq in ("12345", "23456", "34567"))
        def pair(client, action, code="", status=200):
            resp = self.query("pair", {"action":action, "code":code}, client)
            self.assertEqual(resp.status_code, status, resp.json)
            return resp.json
        code = pair(a, "invite")["code"]
        self.assertEqual(len(code), 8)
        pair(a, "join", code, 400)
        pair(a, "cancel")
        pair(b, "join", code, 400)
        code = pair(a, "invite")["code"]
        self.sql("UPDATE invites SET expires=1")
        pair(b, "join", code, 400)
        for conclusion in ["cancel", "reject", "accept"]:
            code = pair(a, "invite")["code"]
            pending = pair(b, "join", code.lower())["user"]
            self.assertEqual(pending["requestOut"], "1***45")
            self.assertEqual(self.query("me", client=a).json["user"]["requestIn"], "2***56")
            pair(c, "join", code, 400)
            pair(b, "accept", status=409)
            pair(c, "reject", status=409)
            pair(a, "invite", status=409)
            pair(b if conclusion=="cancel" else a, conclusion)
        self.assertEqual(self.query("me", client=b).json["user"]["partner"], "1***45")
        self.assertEqual(self.query("me", client=a).json["user"]["partner"], "2***56")
        pair(c, "unlink", status=409)
        self.query("data", {"key":"preferences","value":{"private":True}}, a)
        self.assertEqual(self.query("me", client=b).json["data"], {})
        pair(b, "unlink")
        self.assertIsNone(self.query("me", client=a).json["user"]["partner"])

    def test_idempotent_records_and_isolation(self):
        a, b = self.create("10000"), self.create("10001")
        item = {"key":"board","value":{"positions":[1, 2]}}
        self.assertEqual(self.query("data", item, a).json, {"ok": True})
        self.assertEqual(self.query("me", client=a).json["data"]["board"], item["value"])
        self.assertEqual(self.query("me", client=b).json["data"], {})
        self.assertEqual(self.query("data", {**item, "key":"other"}, a).status_code, 400)
        self.assertEqual(self.query("data", {**item, "value":{"x":"a"*MAX_VALUE}}, a).status_code, 413)
        self.query("data", {**item,"value":None}, a)
        self.assertEqual(self.query("me", client=a).json["data"], {})
        for game in GAMES:
            event = {"game":game,"eventId":"first-"+game,"win":True}
            for _ in range(2):
                self.assertEqual(self.query("record", event, a).json, {"ok": True})
            self.query("record", {**event,"eventId":"second-"+game,"win":False}, a)
        stats = self.query("me", client=a).json["stats"]
        self.assertEqual(set(stats), GAMES)
        for stat in stats.values():
            self.assertEqual((stat["rounds"], stat["wins"]), (2,1))
            self.assertGreater(stat["last"], 1_000_000_000_000)
        self.assertEqual(self.query("me", client=b).json["stats"], {})
        self.query("record", event, b)
        self.assertEqual(self.query("me", client=b).json["stats"][game]["rounds"], 1)
        self.assertEqual(self.query("record", {**event,"win":"true"}, b).status_code, 400)


if __name__ == "__main__":
    unittest.main()
