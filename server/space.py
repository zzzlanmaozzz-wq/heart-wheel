"""Pair-scoped activities. A new accepted invitation always creates a new space."""
import json
import secrets
import unicodedata
from datetime import date, datetime, timedelta, timezone

from flask import Blueprint, g, jsonify, request

from app import Invalid, account, connect, field, nickname, now, relation, throttle, transaction

bp = Blueprint("space", __name__, url_prefix="/api/space")
ZONE = timezone(timedelta(hours=8))
MOODS = ("开心", "想你", "期待", "平静", "疲惫", "低落", "紧张", "想独处")
QUIZ = (
    "睡前互道晚安", "牵手散步", "给彼此写情书", "约会时交换礼物",
    "耳边轻声说情话", "慢舞与拥吻", "肩颈按摩", "互相挑选约会穿搭",
    "用专属称呼", "即兴角色扮演", "轮流发号施令", "用暗号邀请亲吻",
    "轻拍游戏", "接受任务与表扬", "交换主导角色", "一起挑选情趣玩具",
)
# 0 is unanswered. Keep the pre-upgrade codes for interested (1), undecided
# (2, never positive), and no (3). Old clients cannot accidentally opt into (4).
CHOICES = ((4,"喜欢"), (1,"愿意尝试"), (2,"不感兴趣"), (3,"明确拒绝"))
POSITIVE = (1,4)
KINDS = ("task", "remote", "wish", "shop", "box", "note", "letter")
SCHEMA = """
CREATE TABLE IF NOT EXISTS space_state (
    link TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS space_events (
    id TEXT PRIMARY KEY,
    link TEXT NOT NULL REFERENCES space_state(link),
    kind TEXT NOT NULL,
    author INTEGER NOT NULL CHECK(author IN (0,1)),
    recipient INTEGER NOT NULL CHECK(recipient IN (0,1)),
    day TEXT NOT NULL, stamp INTEGER NOT NULL,
    state TEXT NOT NULL, text TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0,
    result TEXT NOT NULL DEFAULT '', reply TEXT NOT NULL DEFAULT '', completed TEXT
);
CREATE INDEX IF NOT EXISTS space_feed ON space_events(link,kind,state,stamp DESC);
CREATE INDEX IF NOT EXISTS space_dates ON space_events(link,completed);
CREATE TABLE IF NOT EXISTS space_moods (
    link TEXT NOT NULL REFERENCES space_state(link), side INTEGER NOT NULL, day TEXT NOT NULL,
    mood TEXT NOT NULL, message TEXT NOT NULL, PRIMARY KEY (link,side,day)
) WITHOUT ROWID;
"""


def initial():
    return dict(profiles=[dict(alias="", role="", likes="", ask="", limits="", xp=0, points=0,
                               completed=0) for _ in range(2)],
                pact=None, answers=[None, None], confirmed=[False,False], hasMatched=False,
                counts=dict(wishes=0, gifts=0, pacts=0))


def clean(key, limit, *, optional=False):
    value = field(key).strip()
    if (not optional and not value) or len(value)>limit or any(
            unicodedata.category(c) == "Cc" and c not in "\n\r\t" for c in value):
        raise Invalid(f"请检查内容，最长 {limit} 个字")
    return value


def number(key, minimum, maximum):
    value = g.body.get(key)
    if type(value) is not int or not minimum <= value <= maximum:
        raise Invalid(f"请输入 {minimum} 至 {maximum} 的整数")
    return value


def as_day(timestamp):
    return datetime.fromtimestamp(timestamp, ZONE).date()


def context(db, write=False):
    user = account(db)
    if write and request.headers.get("X-Player") != user["qq"]:
        raise Invalid("请刷新页面，确认当前账号", 409)
    pair = relation(db, user["id"])
    if not pair or not pair["accepted"] or not pair["link_id"] or not pair["bound_at"]:
        raise Invalid("请先在账号里完成双人绑定", 403)
    link = pair["link_id"]
    # The server looks up membership on every request, in the same transaction
    # as any write. A stale tab must never post to a newly accepted pair.
    expected = field("linkId") if write else request.headers.get("X-Space")
    if expected is not None and expected != link:
        raise Invalid("绑定关系已变化，请重新进入双人空间", 403)
    row = db.execute("SELECT revision,payload FROM space_state WHERE link=?", (link,)).fetchone()
    rev, data = (row["revision"], json.loads(row["payload"])) if row else (0, initial())
    if "confirmed" not in data:
        # In older saves 2 meant "先聊聊". It is not permission to publish a match.
        data["answers"] = [[0 if value==2 else value for value in answers] if answers else None
                           for answers in data["answers"]]
        data["hasMatched"] = all(data["answers"])
        data["confirmed"] = [bool(a) for a in data["answers"]]
    side = int(user["id"] == pair["applicant"])
    if write:
        if type(g.body.get("revision")) is not int or g.body["revision"] != rev:
            raise Invalid("空间内容已更新，请刷新后再确认", 409)
        if row is None:
            db.execute("INSERT INTO space_state VALUES (?,0,'{}')", (link,))
    timestamp = now()
    return dict(link=link, side=side, pair=pair, revision=rev, data=data, now=timestamp,
                today=as_day(timestamp).isoformat())


def pact_state(ctx):
    pact = ctx["data"]["pact"]
    if not pact:
        return "empty"
    if pact["state"] == "active" and ctx["now"] >= pact["until"]:
        return "expired"
    return pact["state"]


def output(db, ctx):
    link, side, day, data = ctx["link"], ctx["side"], ctx["today"], ctx["data"]
    pair = ctx["pair"]
    bound = as_day(pair["bound_at"])
    start = date.fromisoformat(data["anniversary"]) if data.get("anniversary") else bound
    today = as_day(ctx["now"])
    status = pact_state(ctx)
    stamp = f'{ctx["revision"]}-{day}-{status}'
    if request.method == "GET" and request.headers.get("X-Space-Stamp") == stamp:
        return jsonify(unchanged=True)
    people = []
    for i, uid in enumerate((pair["owner"], pair["applicant"])):
        profile = data["profiles"][i]
        people.append(dict(**profile, name=nickname(db, uid) or "搭档", level=1+profile["xp"]//50))
    answers = data["answers"]
    revealed = all(data["confirmed"]) and all(answers)
    matches = [i for i in range(len(QUIZ)) if all(a[i] in POSITIVE for a in answers)] if revealed else []
    # Never serialize the other person's answer vector, anonymous no/maybe
    # counts, private notes or contents of unopened gifts.
    quiz = dict(labels=QUIZ, choices=CHOICES, mine=answers[side], ready=answers[1-side] is not None,
                confirmed=data["confirmed"][side], partnerConfirmed=data["confirmed"][1-side],
                revealed=revealed, matches=matches)
    feed = []
    for kind in KINDS:
        rows = db.execute("""SELECT id,kind,author,recipient,day,stamp,state,text,price,result,reply,completed
            FROM space_events WHERE link=? AND kind=? AND (kind!='note' OR author=?)
            ORDER BY (state IN ('open','pending','accepted','claimed')) DESC,stamp DESC,rowid DESC
            LIMIT 60""", (link, kind, side))
        for row in rows:
            event = dict(row)
            if kind == "box" and row["state"] == "open" and row["author"] != side:
                event["text"] = ""
            feed.append(event)
    week = [(today-timedelta(days=n)).isoformat() for n in range(6,-1,-1)]
    moods = [dict(r) for r in db.execute("""SELECT side,day,mood,message FROM space_moods
        WHERE link=? AND day BETWEEN ? AND ? ORDER BY day,side""", (link,week[0],day))]
    report = [dict(r) for r in db.execute("""SELECT completed day,kind,recipient side,count(*) n
        FROM space_events WHERE link=? AND state='done' AND completed BETWEEN ? AND ?
        GROUP BY completed,kind,recipient""", (link,week[0],day))]
    return jsonify(linkId=link, revision=ctx["revision"], stamp=stamp, me=side, day=day,
                   anniversary=start.isoformat(), days=max(1,(today-start).days+1), profiles=people,
                   bound=bound.isoformat(), dateRequest=data.get("dateRequest"),
                   customAnniversary=bool(data.get("anniversary")),
                   events=feed, week=week, moods=moods, report=report, counts=data["counts"],
                   quiz=quiz, pact={**data["pact"], "state":status} if data["pact"] else None)


def anniversary(ctx, action):
    data, side = ctx["data"],ctx["side"]
    pending = data.get("dateRequest")
    if action=="proposeDate":
        if pending:
            raise Invalid("已有一个日期等待确认",409)
        raw = field("date")
        try:
            chosen = date.fromisoformat(raw)
        except ValueError:
            raise Invalid("请选择有效的纪念日") from None
        if chosen.isoformat()!=raw or raw>ctx["today"]:
            raise Invalid("请选择今天或以前的日期")
        data["dateRequest"] = dict(id=secrets.token_hex(12), author=side, date=raw)
        return
    if not pending or field("id")!=pending["id"]:
        raise Invalid("日期申请已变化，请刷新确认",409)
    if action=="confirmDate":
        if side==pending["author"]:
            raise Invalid("需要由搭档确认日期",403)
        data["anniversary"] = pending["date"]
    data.pop("dateRequest")


def match_preferences(ctx, action):
    data, side = ctx["data"],ctx["side"]
    stored = data["answers"]
    if action=="confirmQuiz":
        if not all(stored) or data["confirmed"][side]:
            raise Invalid("请两人先提交答案，分别确认一次",409)
        data["confirmed"][side]=True
        return
    if "answers" not in g.body:
        raise Invalid("请提交偏好清单")
    answers = g.body["answers"]
    if answers is not None and (not isinstance(answers,list) or len(answers)!=len(QUIZ)
            or any(type(choice) is not int or choice not in range(5) for choice in answers)):
        raise Invalid("请检查偏好清单中的选项")
    if stored[side]==answers:
        return
    stored[side]=answers
    if data["hasMatched"]:
        # Clearing and then resubmitting is an edit too. Invalidate *both* votes
        # even if the previous match had no overlaps, or one vote was pending.
        data["confirmed"]=[False,False]
    else:
        data["confirmed"][side]=answers is not None
        if all(stored):
            data["hasMatched"]=True


def agreement(ctx, action):
    side, data = ctx["side"], ctx["data"]
    status = pact_state(ctx)
    if action == "propose":
        if status in ("active", "pending"):
            raise Invalid("请先撤销上一份约定", 409)
        roles = [None, None]
        roles[side] = clean("mine", 16)
        roles[1-side] = clean("theirs", 16)
        data["pact"] = dict(id=secrets.token_hex(12), roles=roles, term=number("term", 1, 365),
                            likes=clean("likes", 180), limits=clean("limits", 180),
                            stop=clean("stop", 24), author=side, state="pending",
                            votes=[False, False], until=None)
        return
    pact = data["pact"]
    if status not in ("pending", "active") or field("id") != pact["id"]:
        raise Invalid("这份约定已失效", 409)
    if action == "revoke":
        pact["state"] = "revoked"
        pact["votes"] = [False, False]
        return
    if status != "pending" or pact["votes"][side] or g.body.get("agreed") is not True:
        raise Invalid("请本人确认同意，另一人须用自己的账号确认", 409)
    pact["votes"][side] = True
    if all(pact["votes"]):
        pact["state"] = "active"
        pact["until"] = ctx["now"] + pact["term"] * 86400
        data["counts"]["pacts"] += 1


def create_event(db, ctx):
    kind = field("kind")
    if kind not in KINDS:
        raise Invalid("未知记录类型")
    side, link = ctx["side"], ctx["link"]
    text = clean("text", 400 if kind in ("note","letter") else 140)
    price = number("price", 1, 500) if kind=="shop" else 10 if kind=="box" else 0
    if kind=="remote" and db.execute("""SELECT 1 FROM space_events WHERE link=? AND kind='remote'
            AND state IN ('pending','accepted')""", (link,)).fetchone():
        raise Invalid("先处理当前的遥控邀请", 409)
    state = "pending" if kind=="remote" else "saved" if kind in ("note","letter") else "open"
    db.execute("""INSERT INTO space_events(id,link,kind,author,recipient,day,stamp,state,text,price)
               VALUES(?,?,?,?,?,?,?,?,?,?)""",
               (secrets.token_hex(16),link,kind,side,1-side,ctx["today"],ctx["now"],state,text,price))


def change_event(db, ctx, action):
    link, side, data = ctx["link"], ctx["side"], ctx["data"]
    if action == "openBox":
        pick = db.execute("""SELECT * FROM space_events WHERE link=? AND kind='box'
            AND author<>? AND state='open' ORDER BY RANDOM() LIMIT 1""", (link,side)).fetchone()
        if not pick:
            raise Invalid("搭档还没有放入新的盲盒", 409)
    else:
        pick = db.execute("""SELECT * FROM space_events WHERE link=? AND id=?
            AND (kind!='note' OR author=?)""", (link,field("id"),side)).fetchone()
    if not pick:
        raise Invalid("记录不存在", 404)
    event = dict(pick)
    kind, state = event["kind"], event["state"]
    author = event["author"]
    mine = author == side
    is_task = kind in ("remote","task")
    is_gift = kind in ("box","shop")
    profile = data["profiles"][side]
    if action=="remove" and mine and state in ("open", "saved") and not is_task:
        db.execute("DELETE FROM space_events WHERE link=? AND id=?", (link,event["id"]))
        return
    if action=="counter" and kind=="remote" and state=="pending" and event["recipient"]==side:
        event.update(text=clean("text",140),recipient=1-side)
    elif action=="accept" and kind=="remote" and state=="pending" and event["recipient"]==side:
        event.update(state="accepted",recipient=1-author)
    elif action=="skip" and is_task and state in ("open","pending","accepted"):
        event.update(state="cancelled" if mine else "skipped")
    elif action=="checkin" and not mine and (
            (kind=="remote" and state=="accepted") or (kind=="task" and state=="open")):
        event.update(state="done", result=clean("result", 250), completed=ctx["today"])
        profile["completed"] += 1
        profile["xp"] += 10
        profile["points"] += 10
    elif action=="reply" and mine and is_task and state=="done" and not event["reply"]:
        event.update(reply=clean("reply",180))
    elif action=="fulfill" and kind=="wish" and state=="open":
        event.update(state="done", completed=ctx["today"], recipient=side)
        data["counts"]["wishes"] += 1
    elif not mine and state=="open" and ((action=="openBox" and kind=="box") or
                                         (action=="redeem" and kind=="shop")):
        if profile["points"] < event["price"]:
            raise Invalid("心动币不够，先完成一项任务吧")
        profile["points"] -= event["price"]
        event.update(state="claimed")
    elif is_gift and state=="claimed" and action=="refund":
        data["profiles"][1-author]["points"] += event["price"]
        event.update(state="refunded")
    elif is_gift and state=="claimed" and action=="received" and not mine:
        event.update(state="done", completed=ctx["today"])
        data["counts"]["gifts"] += 1
    else:
        raise Invalid("当前不能执行这个操作", 403)
    db.execute("""UPDATE space_events SET recipient=:recipient,state=:state,text=:text,
        result=:result,reply=:reply,completed=:completed,stamp=:stamp WHERE link=:link AND id=:id""",
        {**event, "stamp":ctx["now"]})


@bp.get("")
def read():
    with transaction(False) as db:
        return output(db, context(db))


@bp.post("")
def write():
    throttle("space-action", 150, 300)
    with transaction() as db:
        ctx = context(db, True)
        action = field("action")
        link, side, data = ctx["link"], ctx["side"], ctx["data"]
        me = data["profiles"][side]
        if action=="profile":
            me.update(alias=clean("alias",16,optional=True), role=clean("role",16,optional=True))
        elif action=="boundaries":
            me.update({key: clean(key,180,optional=True) for key in ("likes","ask","limits")})
        elif action=="mood":
            mood = field("mood")
            if mood not in MOODS:
                raise Invalid("请选择今天的心情")
            message = clean("message",120,optional=True)
            db.execute("""INSERT INTO space_moods VALUES (?,?,?,?,?)
                ON CONFLICT(link,side,day) DO UPDATE SET mood=excluded.mood,message=excluded.message""",
                (link,side,ctx["today"],mood,message))
        elif action in ("quiz","confirmQuiz"):
            match_preferences(ctx,action)
        elif action in ("proposeDate","confirmDate","cancelDate"):
            anniversary(ctx,action)
        elif action in ("propose","sign","revoke"):
            agreement(ctx,action)
        elif action=="add":
            create_event(db, ctx)
        elif action in ("remove","counter","accept","skip","checkin","reply",
                        "fulfill","openBox","redeem","refund","received"):
            change_event(db, ctx, action)
        else:
            raise Invalid("未知操作")
        ctx["revision"] += 1
        db.execute("UPDATE space_state SET revision=?,payload=? WHERE link=?",
                   (ctx["revision"],json.dumps(data,ensure_ascii=False),link))
        return output(db, ctx)


def install(app):
    with app.app_context():
        connect().executescript(SCHEMA)
    app.register_blueprint(bp)
