"""Integration tests for private party rooms. No network or production data."""
import importlib.util
import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

from app import create_app, connect
from rooms import GAMES, install, cookie

BASE = "https://party.example:9453"


class RoomTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app(dict(TESTING=True, DATA_DIR=tmp.name, ADMIN_PATH="", PUBLIC_ORIGIN=BASE))
        if "rooms" not in self.app.blueprints:
            install(self.app)
        self.clients = [self.app.test_client() for _ in range(21)]

    def req(self, i, path, body=None, expected=200, **headers):
        options = dict(base_url=BASE,headers={"Origin":BASE,"X-Real-IP":"192.0.2.53",**headers})
        c = self.clients[i]
        resp = c.get("/api/rooms/"+path,**options) if body is None else c.post(
            "/api/rooms/"+path,json=body,**options)
        self.assertEqual(resp.status_code,expected,(path,body,resp.get_data(as_text=True)[:400]))
        return resp.get_json()

    def room(self, game, count=3, **options):
        options.setdefault("rounds",1)
        out = self.req(0,"create",dict(nickname="小茶0",game=game,**options))
        self.code = out["code"]
        self.assertRegex(self.code,r"^[1-9][0-9]{5}$")
        for i in range(1,count):
            self.join(i)
        return self.state(0)

    def join(self,i,expected=200):
        return self.req(i,"join",dict(code=self.code,nickname="小茶"+str(i)),expected)

    def state(self,i,expected=200):
        return self.req(i,"state?code="+self.code,expected=expected)

    def act(self,i,action,value="",v=None,expected=200):
        if v is None:
            v=self.state(i)
        return self.req(i,"act",dict(action=action,code=self.code,round=v["round"],turn=v["turn"],
                                    value=value),expected)

    def expire(self):
        with self.app.app_context():
            db=connect()
            data=json.loads(db.execute("SELECT data FROM party_rooms WHERE code=?",(self.code,)).fetchone()[0])
            data["deadline"]=1
            db.execute("UPDATE party_rooms SET data=? WHERE code=?",(json.dumps(data),self.code))

    def test_twelve_mechanics_end_to_end(self):
        for game in GAMES:
            with self.subTest(game=game):
                self.room(game,teams="random")
                self.act(0,"start")
                for step in range(6):
                    views=[self.state(i) for i in range(3)]
                    v=views[0]
                    self.assertEqual(len({p["team"] for p in v["players"]}),2)
                    if v["phase"]=="result":
                        break
                    self.assertTrue(v["deadline"])
                    for i,row in enumerate(views):
                        if not row["choices"]:
                            continue
                        action,value,_=row["choices"][0]
                        if action=="send":
                            value="我想和大家分享一段回忆"+str(i)
                        elif action=="guess":
                            value=str(20+i)
                        self.act(i,action,value,row)
                    if game=="bomb":
                        self.expire()
                self.assertEqual(v["phase"],"result")
                self.assertEqual(len(v["history"]),1)
                self.assertTrue(all(type(p["score"]) is int for p in v["players"]))
                self.assertNotIn("facts",v)
                self.assertNotIn("task",v)
                self.assertEqual(self.act(0,"next")["phase"],"done")
                self.assertEqual(self.act(0,"again")["phase"],"lobby")

    def test_forbidden_unique_cards_then_challenge(self):
        self.room("forbidden")
        self.act(0,"start")
        views = [self.state(i) for i in range(3)]
        self.assertEqual(len({v["private"] for v in views}),3)
        self.act(0,"report",views[0]["me"])
        self.act(1,"done")
        self.assertEqual(self.act(2,"done")["phase"],"perform")
        self.assertTrue(self.state(0)["canSkip"])
        self.assertEqual(self.act(0,"skip")["phase"],"result")

    def test_session_host_controls_and_privacy(self):
        room=self.room("secret",anonymous=True)
        self.assertNotIn("小茶",str(room))
        self.assertNotIn("auth",str(room))
        key=self.clients[0].get_cookie(cookie(self.code),domain="party.example",path="/api/rooms/")
        self.assertTrue(key.secure)
        self.assertTrue(key.http_only)
        self.assertEqual(key.same_site,"Strict")
        self.state(4,403)
        self.req(4,"qr?code="+self.code,expected=403)
        self.act(1,"start",expected=403)
        self.req(0,"act",dict(action="start",code=self.code,turn=0,round=0),403,
                 Origin="https://another.example")
        self.req(3,"join",dict(nickname="小茶０",code=self.code),409)
        v=self.act(0,"start")
        self.join(3,409)
        guest=self.state(1)
        self.assertNotEqual(guest["private"],v["private"])
        self.assertNotIn(guest["private"],str(v))
        self.assertNotIn(v["private"],str(guest))
        self.act(0,"vote","fake",expected=400)
        self.act(0,"done")
        self.act(0,"done",v=v,expected=409)
        self.act(1,"settle",expected=403)
        self.act(1,"skip")
        done=self.act(2,"done")
        self.assertEqual(sum(p["score"] for p in done["players"]),2)
        self.assertNotIn(guest["private"],str(done))
        self.assertFalse(done["private"])
        self.act(1,"skip",v=guest,expected=409)
        self.act(0,"leave")
        self.state(0,403)
        self.assertEqual(self.state(1)["host"],guest["me"])
        self.act(1,"leave")
        self.assertEqual(self.state(2)["phase"],"done")
        self.act(2,"leave")
        self.join(3,404)

    def test_bids_ballots_and_bottles_private(self):
        self.room("auction")
        first=self.act(0,"start")
        self.assertEqual(first["players"][0]["chips"],100)
        self.assertEqual([int(v) for _,v,_ in first["choices"]],list(range(5,101,5)))
        self.act(1,"bid","16",expected=400)
        self.act(1,"bid","105",expected=400)
        self.act(1,"bid","100")
        self.assertNotIn("answers",self.state(0))
        self.act(2,"bid","45")
        self.act(0,"bid","5")
        self.assertEqual(self.state(1)["phase"],"perform")
        self.assertTrue(self.state(1)["choices"])
        self.assertFalse(self.state(0)["choices"])
        self.assertIsNone(self.state(0)["players"][1]["chips"])
        self.assertEqual(self.state(1)["players"][1]["chips"],0)
        self.assertEqual(self.act(1,"done")["players"][1]["score"],7)
        self.act(0,"next")
        self.act(0,"again")
        self.assertEqual(self.state(1)["players"][1]["chips"],100)
        self.room("trial")
        preset = self.act(0,"start")["choices"][0][1]
        question = "雨天把约会改成室内，这样好不好？"
        self.act(0,"ask","https://test.example",expected=400)
        self.act(0,"ask",question)
        self.assertNotIn(question,str(self.state(1)))
        self.act(1,"preset",preset)
        ballot=self.act(2,"skip")
        self.assertEqual(ballot["phase"],"poll")
        self.assertCountEqual([c[2] for c in ballot["choices"]],[question,preset])
        self.assertNotIn("小茶",str(ballot["choices"]))
        chosen=next(c[1] for c in ballot["choices"] if c[2]==question)
        self.act(0,"vote",chosen)
        self.act(1,"vote",chosen)
        verdict=self.act(2,"skip")
        self.assertIn(question,verdict["prompt"])
        self.assertNotIn(preset,str(verdict))
        self.act(1,"vote","yes")
        self.assertNotIn("answers",self.state(2))
        self.act(2,"vote","no")
        review=self.act(0,"vote","yes")["history"][0]
        self.assertIn("反对 1 票",review["message"])
        self.assertIn(question,review["title"])
        self.assertNotIn("小茶",review["title"])
        self.room("bottle")
        self.act(0,"start")
        self.act(2,"send","https://example.org",expected=400)
        letters=["橘子也会微笑","沙漠里有花","海浪听得见"]
        for i,text in enumerate(letters):
            self.act(i,"send",text)
        received=[self.state(i)["private"] for i in range(3)]
        self.assertCountEqual(received,letters)
        for i,text in enumerate(received):
            self.assertNotEqual(text,letters[i])
            self.assertNotIn(letters[i],str(self.state(i)))
        self.act(0,"reply","会心一笑")
        self.act(1,"skip")
        self.act(2,"skip")
        receipts=[self.state(i)["receipt"] for i in range(3)]
        self.assertEqual(receipts.count("会心一笑"),1)
        self.assertEqual(receipts[letters.index(received[0])],"会心一笑")

    def test_thermal_limits_captain_and_signal(self):
        self.room("captain",1,heat=2,seconds=120)
        self.req(1,"join",dict(code=self.code,nickname="A",ceiling=True),400)
        self.req(1,"join",dict(code=self.code,nickname="A",ceiling=1))
        self.req(2,"join",dict(code=self.code,nickname="B",ceiling=2))
        for i in range(3):
            view=self.state(i)
            self.assertIsNone(view["settings"]["heat"])
            self.assertNotIn("ceiling",str(view))
        with patch("rooms.secrets.randbelow",return_value=42):
            v=self.act(0,"start")
        self.assertEqual(v["phase"],"guess")
        self.assertEqual(v["settings"]["heat"],1)
        self.assertLessEqual(v["deadline"]-v["now"],30)
        self.assertNotIn("target",v)
        self.act(1,"guess","100",expected=400)
        self.act(1,"guess","45")
        self.act(2,"guess","14")
        self.assertNotIn("answers",self.state(0))
        answer=self.act(0,"guess","52")
        self.assertEqual(answer["phase"],"choose")
        self.assertIn("43",answer["prompt"])
        self.assertFalse(answer["choices"])
        self.assertEqual(len(self.state(1)["choices"]),2)
        self.act(1,"choose",self.state(1)["choices"][0][1])
        self.act(1,"leave")
        self.act(0,"next")
        self.act(0,"again")
        self.assertEqual(self.act(0,"start")["settings"]["heat"],1)
        self.room("signal")
        self.act(0,"start")
        cards=[self.state(i)["private"] for i in range(3)]
        key=next(c for c in cards if "你是猎人" in c).split("「")[1].split("」")[0]
        self.assertIn(key,next(c for c in cards if "你是发令者" in c))
        self.assertNotIn(key,next(c for c in cards if "你是掩护者" in c))

    def test_racing_seats_and_votes(self):
        self.room("likely",count=2,capacity=3)
        def join(i):
            resp=self.clients[i].post("/api/rooms/join",base_url=BASE,
                 headers={"Origin":BASE,"X-Real-IP":"192.0.2.53"},
                 json=dict(code=self.code,nickname="选手"+str(i)))
            return resp.status_code
        with ThreadPoolExecutor(max_workers=4) as ex:
            self.assertEqual(sorted(ex.map(join,range(2,6))),[200,409,409,409])
        state=self.act(0,"start")
        self.assertEqual(len(state["players"]),3)
        guest=self.state(1)
        self.act(0,"vote",state["me"],expected=400)
        self.act(0,"vote",guest["me"])
        self.act(0,"vote",guest["me"],expected=409)
        self.act(1,"vote",state["me"])
        self.expire()
        view=self.state(0)
        self.assertEqual(view["phase"],"result")
        self.assertEqual(self.state(1)["history"],view["history"])
        self.assertEqual(sum(p["score"] for p in view["players"]),4)

    def test_large_groups_and_expiry(self):
        self.req(0,"create",dict(nickname="玩家",game="trial",capacity=16),400)
        self.req(0,"create",dict(nickname="玩家",game="spy",capacity=2),400)
        self.req(0,"create",dict(nickname="玩家",game="nope"),400)
        self.req(0,"create",dict(nickname="玩家",heat=True),400)
        self.req(0,"create",dict(nickname="<script>"),400)
        self.room("secret",20,teams="pairs",heat=2,capacity=20,rounds=3)
        self.assertEqual(len(set(p["team"] for p in self.act(0,"start")["players"])),10)
        self.assertEqual(len({self.state(i)["private"] for i in range(20)}),20)
        self.act(0,"settle")
        self.assertEqual(self.act(0,"next")["round"],2)
        self.act(4,"leave")
        self.assertEqual(self.state(0)["phase"],"result")
        with patch("rooms.now",return_value=10**10):
            self.state(0,404)

    @unittest.skipUnless(importlib.util.find_spec("qrcode"),"optional qrcode package missing")
    def test_qr(self):
        self.room("likely")
        self.req(1,"qr?code="+self.code,expected=403,Origin="https://other.example")
        self.req(1,"qr?code="+self.code,expected=403,**{"Sec-Fetch-Site":"cross-site"})
        resp=self.clients[1].get("/api/rooms/qr?code="+self.code,base_url=BASE,
                                 headers={"X-Real-IP":"192.0.2.53"})
        self.assertEqual(resp.mimetype,"image/png")
        self.assertEqual(resp.headers["Cross-Origin-Resource-Policy"],"same-origin")
        self.assertEqual(resp.data[:4],bytes([137,80,78,71]))
        with patch.dict(self.app.config,PUBLIC_ORIGIN="https://different.example"):
            self.req(1,"qr?code="+self.code,expected=403)


if __name__=="__main__":
    unittest.main()
