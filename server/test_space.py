"""Real account sessions, separate clients, no production data or network access."""
import unittest
from concurrent.futures import ThreadPoolExecutor

from app import COOKIE, create_app
import test_daily as fixtures


class SpaceTest(unittest.TestCase):
    def setUp(self):
        api = self.api = fixtures.DailyTest()
        self.addCleanup(api.doCleanups)
        api.setUp()
        api.freeze("space.now", lambda: api.clock)
        self.clients = [api.register(str(764310+i), "角色"+str(i)) for i in range(2)]
        self.bind()

    def pair(self, side, action, **body):
        return self.api.request(self.clients[side], "pair", dict(action=action, **body))

    def bind(self, other=1):
        code = self.pair(0, "invite")["code"]
        self.pair(other, "join", code=code)
        self.api.request(self.clients[other], "space", status=403)
        self.pair(0, "accept")

    def get(self, side=0):
        return self.api.request(self.clients[side], "space")

    def send(self, side, action, status=200, saved=None, **values):
        state = saved or self.get(side)
        data = dict(action=action, revision=state["revision"], linkId=state["linkId"], **values)
        return self.api.request(self.clients[side], "space", data, status,
                                **{"X-Player": str(764310+side)})

    def add(self, side, kind, text="今晚一起跳一支舞", **kw):
        data = self.send(side, "add", kind=kind, text=text, **kw)
        return next(t["id"] for t in data["events"] if t["kind"]==kind and t["text"]==text)

    def test_auth_anniversary_stale_rebind_and_ex_isolation(self):
        self.api.request(self.api.guest, "space", status=401)
        old = self.get()
        self.assertEqual((old["anniversary"],old["days"]), (fixtures.TODAY,1))
        self.assertEqual(self.get(1)["linkId"],old["linkId"])
        self.api.request(self.clients[0],"space", {"action":"openBox"},409)
        self.api.request(self.clients[0],"space", {},409, **{"X-Player":"764311"})
        self.api.clock += 1
        self.assertEqual(self.get()["days"],2)
        item = self.add(0,"task")
        self.send(1,"checkin",id=item,result="今天完成了")
        self.send(0,"add",409,old,kind="wish",text="过期的修改")
        self.pair(0,"unlink")
        for c in self.clients:
            self.api.request(c,"space",status=403)
        self.bind()
        self.assertNotEqual(old["linkId"],self.get()["linkId"])
        self.send(0,"add",403,old,kind="wish",text="上一次的绑定")
        self.assertEqual(self.get()["events"],[])
        self.assertEqual(self.get(1)["profiles"][1]["xp"],0)
        self.send(1,"checkin",404,id=item,result="不能读取旧任务")
        self.pair(1,"unlink")
        self.clients.append(self.api.register("764312","下一位"))
        self.bind(2)
        self.assertEqual(self.get(2)["events"],[])
        self.api.request(self.clients[1],"space",status=403)
        self.api.request(self.clients[0],"space",status=403, **{"X-Space":old["linkId"]})

    def test_contract_requires_two_separate_signatures_and_can_be_revoked(self):
        terms=dict(mine="主导",theirs="配合",term=2,likes="一起跳舞",limits="不要拍照",stop="暂停")
        pact=self.send(0,"propose",**terms)["pact"]
        self.assertEqual(pact["votes"],[False,False])
        sign={"id":pact["id"],"agreed":True}
        self.send(0,"sign",409,id=pact["id"],agreed=False)
        self.send(0,"sign",**sign)
        self.send(0,"sign",409,**sign)
        self.assertEqual(self.get(1)["pact"]["state"],"pending")
        agreed=self.send(1,"sign",**sign)["pact"]
        self.assertEqual(agreed["state"],"active")
        self.assertEqual(agreed["until"]-self.api.clock,172800)
        self.send(1,"revoke",id=pact["id"])
        self.assertEqual(self.get()["pact"]["state"],"revoked")
        second=self.send(1,"propose",**terms)["pact"]
        self.assertEqual(second["roles"],["配合","主导"])
        self.send(0,"sign",409,**sign)
        for i in (0,1):
            self.send(i,"sign",id=second["id"],agreed=True)
        self.api.clock+=172800
        self.assertEqual(self.get()["pact"]["state"],"expired")

    def test_private_notes_and_quiz_only_share_mutual_yes(self):
        secret = self.add(0,"note","这是只给自己看的日记")
        self.add(0,"letter","可以分享这段留言")
        visible = self.get(1)
        self.assertEqual([e["text"] for e in visible["events"]],["可以分享这段留言"])
        self.send(1,"remove",404,id=secret)
        n = len(visible["quiz"]["labels"])
        self.send(0,"quiz",400,answers=[True]*n)
        self.send(0,"quiz",400,answers=[1])
        self.send(0,"quiz",answers=[1,2,3,1]+[0]*(n-4))
        state = self.get(1)["quiz"]
        self.assertEqual(set(state),{"labels","choices","mine","ready","matches",
                                     "confirmed","partnerConfirmed","revealed"})
        self.assertTrue(state["ready"])
        self.assertIsNone(state["mine"])
        self.assertEqual(state["matches"],[])
        self.send(1,"quiz",answers=[2,1,1,1]+[0]*(n-4))
        self.assertEqual(self.get(0)["quiz"]["matches"],[3])
        self.assertEqual(self.get(1)["quiz"]["matches"],[3])
        self.send(0,"quiz",answers=None)
        self.assertEqual(self.get(1)["quiz"]["matches"],[])

    def test_match_edits_and_clear_need_both_users_to_reconfirm(self):
        quiz=self.get()["quiz"]
        codes={label:code for code,label in quiz["choices"]}
        like,try_it=codes["喜欢"],codes["愿意尝试"]
        no,never=codes["不感兴趣"],codes["明确拒绝"]
        n=len(quiz["labels"])
        first=[like,try_it,no,never,0]+[0]*(n-5)
        second=[try_it,like,try_it,like,like]+[0]*(n-5)
        self.send(0,"quiz",answers=first)
        self.send(1,"quiz",answers=second)
        for i in (0,1):
            q=self.get(i)["quiz"]
            self.assertEqual(q["matches"],[0,1])
            self.assertTrue(q["revealed"])
        old=self.get()
        changed=self.send(0,"quiz",answers=[like]*n)["quiz"]
        self.assertFalse(changed["revealed"])
        self.assertFalse(changed["confirmed"])
        self.assertFalse(changed["partnerConfirmed"])
        self.assertEqual(changed["matches"],[])
        self.send(1,"confirmQuiz",409,old)
        self.assertEqual(self.send(0,"confirmQuiz")["quiz"]["matches"],[])
        self.send(0,"confirmQuiz",409)
        # Posting the same answer or changing it again cannot reuse an earlier vote.
        self.send(0,"quiz",answers=[like]*n)
        self.assertEqual(self.get(1)["quiz"]["matches"],[])
        self.send(0,"quiz",answers=[try_it]*n)
        self.assertFalse(self.get()["quiz"]["confirmed"])
        self.send(1,"confirmQuiz")
        self.assertEqual(self.get(1)["quiz"]["matches"],[])
        self.assertEqual(self.send(0,"confirmQuiz")["quiz"]["matches"],list(range(5)))
        self.send(1,"quiz",answers=None)
        self.send(0,"confirmQuiz",409)
        self.send(1,"quiz",answers=second)
        self.assertFalse(self.get(0)["quiz"]["revealed"])
        self.assertEqual(self.send(1,"confirmQuiz")["quiz"]["matches"],[])
        self.assertEqual(self.send(0,"confirmQuiz")["quiz"]["matches"],list(range(5)))

    def test_empty_result_also_locks_and_private_preferences_never_surface(self):
        n=len(self.get()["quiz"]["labels"])
        self.send(0,"quiz",answers=[1]*n)
        self.send(1,"quiz",answers=[2,3]*(n//2))
        self.assertTrue(self.get()["quiz"]["revealed"])
        self.assertFalse(self.get()["quiz"]["matches"])
        self.send(1,"quiz",answers=[4]*n)
        self.assertFalse(self.get()["quiz"]["revealed"])
        self.assertFalse(self.get()["quiz"]["matches"])
        self.send(1,"quiz",400,answers=[5]*n)
        self.send(1,"quiz",400)

    def test_anniversary_proposal_confirmation_rejection_and_reset_on_rebind(self):
        for day in ("2025-02-30","2026-12-32","2027-01-01","19980617",""):
            self.send(0,"proposeDate",400,date=day)
        before=self.send(0,"proposeDate",date="2026-01-01")
        pending=before["dateRequest"]["id"]
        self.assertEqual((before["anniversary"],before["days"]),(fixtures.TODAY,1))
        self.send(1,"proposeDate",409,date="2026-10-01")
        self.send(0,"confirmDate",403,id=pending)
        self.send(1,"cancelDate",id=pending)
        self.assertIsNone(self.get()["dateRequest"])
        new=self.send(1,"proposeDate",date="2026-01-01")["dateRequest"]
        self.send(0,"confirmDate",409,id=pending)
        self.send(0,"confirmDate",id=new["id"])
        for i in (0,1):
            s=self.get(i)
            self.assertIsNone(s["dateRequest"])
            self.assertEqual((s["bound"],s["days"],s["anniversary"]),(fixtures.TODAY,365,"2026-01-01"))
            self.assertTrue(s["customAnniversary"])
        self.pair(0,"unlink")
        self.bind()
        self.assertFalse(self.get()["customAnniversary"])
        self.assertEqual(self.get()["days"],1)

    def test_live_proposal_changes_checkin_and_week_rollover(self):
        uid=self.add(0,"remote")
        self.send(0,"accept",403,id=uid)
        self.send(0,"add",409,kind="remote",text="再次发送")
        self.send(1,"counter",id=uid,text="改成给彼此一个拥抱吧")
        self.send(1,"accept",403,id=uid)
        event=self.send(0,"accept",id=uid)["events"][0]
        self.assertEqual((event["state"],event["recipient"]),("accepted",1))
        self.send(0,"checkin",403,id=uid,result="替别人打卡")
        self.send(1,"checkin",id=uid,result="已经拥抱")
        self.send(1,"checkin",403,id=uid,result="重复完成")
        self.send(0,"reply",id=uid,reply="谢谢你")
        again=self.add(0,"remote","一起散步")
        self.send(1,"skip",id=again)
        task=self.add(1,"task")
        self.send(0,"checkin",id=task,result="跳了五分钟")
        wish=self.add(1,"wish")
        self.send(0,"fulfill",id=wish)
        self.send(0,"mood",mood="平静",message="今天过得很好")
        self.send(0,"mood",mood="开心",message="今晚很开心")
        self.send(1,"profile",alias="晚安熊",role="倾听者")
        self.send(1,"boundaries",likes="散步",ask="拥抱",limits="不录像")
        view=self.get()
        self.assertEqual(view["profiles"][1]["alias"],"晚安熊")
        self.assertEqual(view["profiles"][1]["limits"],"不录像")
        self.assertEqual(len(view["moods"]),1)
        self.assertEqual(sum(x["n"] for x in view["report"]),3)
        self.assertEqual(view["counts"]["wishes"],1)
        self.assertEqual([p["points"] for p in view["profiles"]],[10,10])
        self.assertEqual(self.api.request(self.clients[0],"space",
                         **{"X-Space-Stamp":view["stamp"]}),{"unchanged":True})
        self.api.clock+=86400*7
        self.assertFalse(self.get()["report"])
        self.assertFalse(self.get()["moods"])
        self.assertTrue(self.get()["events"])

    def test_atomic_reward_debit_refund_and_restart(self):
        blind=self.add(0,"box","不提前透露的惊喜")
        shop=self.add(0,"shop","约会券",price=10)
        self.assertNotIn("不提前透露的惊喜",str(self.get(1)))
        self.send(1,"openBox",400)
        self.send(0,"redeem",403,id=shop)
        self.send(1,"redeem",403,id=blind)
        task=self.add(0,"task")
        view=self.send(1,"checkin",id=task,result="完成")
        token=self.clients[1].get_cookie(COOKIE, domain="game.example").value
        def open_box(_):
            c=self.api.app.test_client()
            c.set_cookie(COOKIE,token,domain="game.example")
            return self.api.request(c,"space",dict(linkId=view["linkId"],revision=view["revision"],
                                    action="openBox"),None,**{"X-Player":"764311"})
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(open_box,range(2))),[200,409])
        self.assertIn("不提前透露的惊喜",str(self.get(1)))
        self.assertEqual(self.get(1)["profiles"][1]["points"],0)
        self.send(1,"redeem",400,id=shop)
        self.send(0,"refund",id=blind)
        self.send(0,"refund",403,id=blind)
        self.send(1,"redeem",id=shop)
        self.send(1,"received",id=shop)
        self.assertEqual(self.get()["counts"]["gifts"],1)
        self.assertEqual(self.get()["profiles"][1]["points"],0)
        self.assertEqual(self.get()["profiles"][1]["xp"],10)
        fresh=create_app(self.api.config).test_client()
        fresh.set_cookie(COOKIE,token,domain="game.example")
        self.assertEqual(self.api.request(fresh,"space"),self.get(1))


if __name__ == "__main__":
    unittest.main()
