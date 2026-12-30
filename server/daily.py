"""Daily tasks, Asia/Shanghai calendar boundaries and account-scoped author stats."""
import json
import re
import secrets
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

from flask import Blueprint, current_app, g, jsonify, request
from app import (Invalid, account, connect, digest, field, nickname, now, relation,
                 throttle, transaction)

bp = Blueprint("daily", __name__)
ZONE = timezone(timedelta(hours=8))
TOPICS = ("sm", "bdsm", "spank")
CIRCLE_TOPICS = (*TOPICS, "truth")
SIGNALS = ("加油", "抱抱", "好棒", "慢慢来")
PAGE = 20


def bounds():
    start = datetime.fromtimestamp(now(), ZONE).replace(hour=0,minute=0,second=0,microsecond=0)
    return start.date().isoformat(), int(start.timestamp())*1000


def post_count(db, uid):
    _, start = bounds()
    return db.execute("""SELECT COUNT(*) FROM submissions WHERE uid=? AND
        (topic IN ('sm','bdsm','spank') OR (tier=5 AND topic='truth'))
        AND created>=? AND created<?""",
        (uid, start, start+86400000)).fetchone()[0]


def binding(db, uid):
    pair = relation(db, uid)
    if not pair or not pair["accepted"] or not pair["link_id"]:
        return None, None
    other = pair["owner"] if uid == pair["applicant"] else pair["applicant"]
    return other, pair["link_id"]


def mark_view(db, post, viewer, uid):
    db.execute("""INSERT OR IGNORE INTO task_views(post,viewer)
        SELECT id,? FROM submissions WHERE id=? AND status='approved' AND (uid IS NULL OR uid != ?)""",
        (viewer,post,uid or -1))


@bp.post("/views")
def views():
    throttle("views", 140, 300)
    ids = g.body.get("ids")
    if not isinstance(ids,list) or len(ids)>50 or not all(
            isinstance(x,str) and re.fullmatch("p-[a-f0-9]{24}",x) for x in ids):
        raise Invalid("题目编号不正确")
    with transaction() as db:
        user = account(db, optional=True)
        uid = user["id"] if user else None
        viewer = digest("reader",str(uid)) if uid else digest(
            "visitor",g.ip.hex()+":"+request.user_agent.string[:300])
        for post in set(ids):
            mark_view(db,post,viewer,uid)
    return jsonify(ok=True)


def page_number():
    value = request.args.get("page","1")
    if not re.fullmatch("[1-9][0-9]{0,6}",value):
        raise Invalid("无效页码")
    return int(value)


@bp.get("/mine")
def mine():
    page = page_number()
    with transaction(False) as db:
        uid = account(db)["id"]
        total = db.execute("SELECT count(*) FROM submissions WHERE uid=?",(uid,)).fetchone()[0]
        results = db.execute("""SELECT s.id,s.text,s.topic,s.tier,s.status,s.created,s.changed,
            (SELECT COUNT(*) FROM task_views WHERE post=s.id) views,
            (SELECT COUNT(*) FROM daily_tasks WHERE source=s.id AND progress=100) completions,
            (SELECT COUNT(rating) FROM daily_tasks WHERE source=s.id) ratings,
            (SELECT ROUND(AVG(rating),1) FROM daily_tasks WHERE source=s.id) stars
            FROM submissions s WHERE uid=? ORDER BY s.created DESC,s.id DESC LIMIT ? OFFSET ?""",
            (uid,PAGE,(page-1)*PAGE))
        return jsonify(items=[dict(row) for row in results],page=page,total=total,size=PAGE,
                       posted=post_count(db,uid))


def today_rows(db,uid,day,other,link,*,public=False):
    # Construct a narrow projection for the other person. A note/rating is never shared.
    fields = 't.id,t.seq,t.topic,t.tier,t.text,t.drawn,t.progress,t.source'
    if not public:
        fields += ',t.note,t.rating,t.version'
    rows = db.execute(f"""SELECT {fields}, c.reaction, s.status FROM daily_tasks t
        LEFT JOIN submissions s ON t.source=s.id
        LEFT JOIN daily_shares d ON d.task=t.id AND d.link=?
        LEFT JOIN cheers c ON c.task=d.task AND c.sender=?
        WHERE t.uid=? AND t.day=? AND (?=0 OR d.task IS NOT NULL)
        ORDER BY t.seq""",(link,other,uid,day,public))
    result=[]
    for row in rows:
        item=dict(row)
        if public:
            # Never reveal how many tasks the author drew before this binding.
            item['seq']=len(result)
        item['withdrawn']=item['source'].startswith('p-') and item.pop('status',None)!='approved'
        item.pop('status',None)
        if item['withdrawn']:
            item['text']='投稿已撤回'
        item['community']=item.pop('source').startswith('p-')
        result.append(item)
    return result


def snapshot(db,uid):
    day,_=bounds()
    other,link=binding(db,uid)
    mine=today_rows(db,uid,day,other,link)
    theirs=None
    if other:
        theirs=dict(name=nickname(db,other) or "搭档",tasks=today_rows(db,other,day,uid,link,public=True))
    return jsonify(day=day, tasks=mine, posted=post_count(db,uid),
                   partner=theirs, replacements=3-max(0,len(mine)-1),
                   nickname=nickname(db,uid))


@bp.get("")
def current():
    with transaction(False) as db:
        return snapshot(db,account(db)["id"])


@bp.get("/history")
def history():
    page=page_number()
    with transaction(False) as db:
        uid=account(db)["id"]
        total=db.execute("SELECT count(*) FROM daily_tasks WHERE uid=?",(uid,)).fetchone()[0]
        rows=db.execute("""SELECT t.day,t.seq,t.drawn,t.topic,t.tier,t.progress,t.note,t.rating,
            CASE WHEN t.source LIKE 'p-%' AND COALESCE(s.status,'')!='approved'
            THEN '投稿已撤回' ELSE t.text END text, t.id,t.version,
            EXISTS(SELECT 1 FROM daily_tasks x WHERE x.uid=t.uid AND x.day=t.day AND x.seq>t.seq) replaced
            FROM daily_tasks t LEFT JOIN submissions s ON t.source=s.id
            WHERE t.uid=? ORDER BY t.day DESC,t.seq DESC LIMIT ? OFFSET ?""",(uid,PAGE,(page-1)*PAGE))
        return jsonify(items=[dict(r) for r in rows],total=total,page=page,size=PAGE)


def choose(db,uid,day,kind,tier):
    previous = {r[0] for r in db.execute("SELECT source FROM daily_tasks WHERE uid=? AND day=?",(uid,day))}
    allowed = CIRCLE_TOPICS if tier==5 else TOPICS
    if kind in {"bdsm","spank"}:
        allowed = (kind,)
    defaults = [row for row in current_app.extensions["sm_bank"] if row["tier"]==tier
                and row["topic"] in allowed and row["id"] not in previous]
    posts=[dict(r) for r in db.execute("""SELECT id,topic,text,tier FROM submissions WHERE status='approved'
        AND tier=? AND (uid IS NULL OR uid<>?)""",(tier,uid))
        if r["topic"] in allowed and r["id"] not in previous]
    if kind=='community':
        if not posts:
            raise Invalid("本档没有其他可抽的社区任务，换个热度或主题吧。此次不扣次数。")
        return secrets.choice(posts)
    if posts and (not defaults or secrets.randbelow(3)==0):
        return secrets.choice(posts)
    if not defaults:
        raise Invalid("这个主题暂时没有新任务，请换一个。此次不扣次数。")
    return secrets.choice(defaults)


@bp.post("/draw")
def draw():
    throttle("daily-draw",90,300)
    kind, tier=field("kind"), g.body.get("tier")
    if kind not in ("mix","bdsm","spank","community") or type(tier) is not int or tier not in range(6):
        raise Invalid("请选择有效的主题和热度")
    if g.body.get("agreed") is not True:
        raise Invalid("请先确认你们都同意参与")
    with transaction() as db:
        uid=account(db)["id"]
        day,_=bounds()
        if field("day")!=day:
            raise Invalid("新的一天开始了，请刷新今日任务",409)
        latest=db.execute("SELECT id,seq FROM daily_tasks WHERE uid=? AND day=? ORDER BY seq DESC LIMIT 1",
                          (uid,day)).fetchone()
        seq=latest["seq"]+1 if latest else 0
        # Compare-and-swap prevents two clicks or concurrent clients spending two chances.
        if "previous" not in g.body or g.body["previous"] != (latest["id"] if latest else None):
            raise Invalid("任务已更新，请刷新后再操作",409)
        if seq>=4:
            raise Invalid("今天已更换 3 次，明天再来吧",429)
        row=choose(db,uid,day,kind,tier)
        task_id=secrets.token_hex(16)
        db.execute("""INSERT INTO daily_tasks(id,uid,day,seq,source,topic,tier,text,drawn)
            VALUES (?,?,?,?,?,?,?,?,?)""",(task_id,uid,day,seq,row["id"],row["topic"],
            tier,row["text"],now()*1000))
        _,link=binding(db,uid)
        if link:
            db.execute("INSERT INTO daily_shares(task,link) VALUES (?,?)",(task_id,link))
        if row["id"].startswith("p-"):
            mark_view(db,row["id"],digest("reader",str(uid)),uid)
        return snapshot(db,uid)


@bp.post("/review")
def review():
    throttle("daily-review",120,300)
    progress,rating,note,version=g.body.get("progress"),g.body.get("rating"),field("note").strip(),g.body.get("version")
    if type(progress) is not int or not 0<=progress<=100 or type(version) is not int:
        raise Invalid("完成度须为 0 至 100 的整数")
    if rating is not None and (type(rating) is not int or not 1<=rating<=5):
        raise Invalid("评分须为 1 至 5 星")
    if len(note)>300 or any(unicodedata.category(c)=="Cc" and c not in "\n\r\t" for c in note):
        raise Invalid("评价限 300 字")
    with transaction() as db:
        uid=account(db)["id"]
        row=db.execute("SELECT * FROM daily_tasks WHERE id=? AND uid=?",(field("id"),uid)).fetchone()
        if not row:
            raise Invalid("任务不存在",404)
        if row["version"]!=version or db.execute(
                "SELECT 1 FROM daily_tasks WHERE uid=? AND day=? AND seq>?",(uid,row["day"],row["seq"])).fetchone():
            raise Invalid("记录已更新或任务已更换，请刷新查看",409)
        stamp=now()*1000
        if progress==100 and row["finished"] is None:
            db.execute("""INSERT INTO stats VALUES (?,'sm',1,0,?) ON CONFLICT(uid,game)
              DO UPDATE SET rounds=rounds+1,last=excluded.last""",(uid,stamp))
        db.execute("""UPDATE daily_tasks SET progress=?,rating=?,note=?,version=version+1,
           finished=COALESCE(finished,?) WHERE id=?""",
           (progress,rating,note,stamp if progress==100 else None,row["id"]))
        return snapshot(db,uid)


@bp.post("/cheer")
def cheer():
    throttle("daily-cheers",90,300)
    signal=field("reaction")
    if signal not in SIGNALS:
        raise Invalid("请选择有效的回应")
    with transaction() as db:
        uid=account(db)["id"]
        other,link=binding(db,uid)
        task=field("id")
        if not other or not db.execute("""SELECT 1 FROM daily_tasks t JOIN daily_shares d ON d.task=t.id
                    WHERE t.id=? AND t.uid=? AND t.day=? AND d.link=?""",
                    (task,other,bounds()[0],link)).fetchone():
            raise Invalid("请先确认绑定关系和今天的任务",403)
        db.execute("""INSERT INTO cheers VALUES (?,?,?) ON CONFLICT(task)
                    DO UPDATE SET sender=excluded.sender,reaction=excluded.reaction""",(task,uid,signal))
        return snapshot(db,uid)


_OLD_LIMIT = re.compile(r"CHECK\s*\(\s*tier\s+BETWEEN\s+0\s+AND\s+4\s*\)", re.I)
_NEW_LIMIT = "CHECK(tier BETWEEN 0 AND 5) CHECK(tier <> 5 OR topic IN ('sm','bdsm','spank','truth'))"


def _rebuild_tier_table(db, table):
    """Widen a legacy CHECK while retaining all other constraints, indexes and triggers."""
    ddl = db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()[0]
    if not _OLD_LIMIT.search(ddl):
        if not re.search(r"CHECK\s*\(\s*tier\s+BETWEEN\s+0\s+AND\s+5\b", ddl, re.I):
            raise RuntimeError(f"Unrecognized {table} tier constraint")
        return False
    # Both tables have TEXT primary keys and implicit rowids. Copy both, including
    # gaps in rowid, before replacing the old table. Names come from a fixed list.
    temp = "_tier6_" + table
    suffix = _OLD_LIMIT.sub(_NEW_LIMIT, ddl[ddl.index("("):])
    dependent = db.execute("""SELECT sql FROM sqlite_master WHERE tbl_name=?
        AND type IN ('index','trigger') AND sql IS NOT NULL ORDER BY type,name""", (table,)).fetchall()
    db.execute(f"CREATE TABLE {temp} {suffix}")
    columns = "rowid," + ",".join('"' + c[1].replace('"', '""') + '"'
                                for c in db.execute(f"PRAGMA table_info({table})"))
    db.execute(f"INSERT INTO {temp} ({columns}) SELECT {columns} FROM {table}")
    copied = db.execute(f"SELECT (SELECT count(*) FROM {table})=(SELECT count(*) FROM {temp})").fetchone()[0]
    if not copied or db.execute(f"SELECT rowid,* FROM {table} EXCEPT SELECT rowid,* FROM {temp} LIMIT 1").fetchone():
        raise RuntimeError(f"Could not verify the {table} copy")
    db.execute(f"DROP TABLE {table}")
    db.execute(f"ALTER TABLE {temp} RENAME TO {table}")
    for row in dependent:
        db.execute(row[0])
    return True


def _migrate_tiers():
    db = connect()
    if db.in_transaction:
        raise RuntimeError("Tier upgrade requires a dedicated startup transaction")
    # Foreign key enforcement is local to this startup connection. Disable it
    # before BEGIN to prevent DROP TABLE cascading to task_views and cheers.
    db.execute("PRAGMA foreign_keys=OFF")
    try:
        if db.execute("PRAGMA foreign_keys").fetchone()[0]:
            raise RuntimeError("Could not suspend SQLite cascades for tier upgrade")
        with transaction():
            # BEGIN IMMEDIATE serializes concurrent startup; inspect after locking.
            posts = _rebuild_tier_table(db, "submissions")
            tasks = _rebuild_tier_table(db, "daily_tasks")
            if posts or tasks:
                if db.execute("PRAGMA foreign_key_check").fetchone():
                    raise RuntimeError("Foreign key check failed during tier upgrade")
                if db.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                    raise RuntimeError("Integrity check failed during tier upgrade")
    finally:
        db.execute("PRAGMA foreign_keys=ON")
        if not db.execute("PRAGMA foreign_keys").fetchone()[0]:
            raise RuntimeError("Could not restore SQLite foreign key enforcement")


def install(app):
    app.extensions["sm_bank"]=json.loads(Path(__file__).with_name('daily_bank.json').read_text('utf-8'))
    with app.app_context():
        _migrate_tiers()
        # Only draws inside an accepted binding are shared. No retroactive grants
        # for legacy rows, whose original binding cannot be reliably established.
        connect().executescript("""
            CREATE TABLE IF NOT EXISTS daily_shares(
                task TEXT PRIMARY KEY REFERENCES daily_tasks(id) ON DELETE CASCADE,
                link TEXT NOT NULL REFERENCES pairs(link_id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS daily_share_link ON daily_shares(link);
        """)
    app.register_blueprint(bp,url_prefix='/api/daily')

