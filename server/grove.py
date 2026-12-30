"""A premoderated letterbox. No account fields appear in the reading or review APIs."""
import re
import secrets
import unicodedata

from flask import Blueprint, g, jsonify, request

from app import Invalid, account, connect, digest, field, throttle, transaction
from moderation import CONTACT, PAGE_SIZE, STATES, millis, require_admin


public = Blueprint("grove", __name__)
review = Blueprint("grove_review", __name__)
CATEGORIES = ("心事", "恋爱", "亲密", "生活", "好消息")
REACTIONS = ("抱抱", "懂你", "加油")
REASONS = ("隐私或联系方式", "骚扰或攻击", "不当内容", "广告或刷屏", "其他")
PAGE = 12
CONTACT_HINT = re.compile(
    r"微信|微[信訊]|微芯|加微|加v|扣扣|企鹅号|qq|邮箱|电报群|wechat|telegram|"
    r"私聊我|私信我|联系方式|手机号码?|电话号|vx号|v信|wx号|"
    r"(?:[零〇一二三四五六七八九两幺洞拐勾壹贰叁肆伍陆柒捌玖\d][ .·-]*){6,}", re.I)

SCHEMA = """
CREATE TABLE IF NOT EXISTS grove_posts(
  id TEXT PRIMARY KEY, parent TEXT REFERENCES grove_posts(id) ON DELETE CASCADE,
  owner BLOB NOT NULL, category TEXT NOT NULL, text TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),
  created INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS grove_reader ON grove_posts(parent,status,created DESC);
CREATE INDEX IF NOT EXISTS grove_filter ON grove_posts(category,parent,status,created DESC);
CREATE INDEX IF NOT EXISTS grove_personal ON grove_posts(owner,created DESC);
CREATE INDEX IF NOT EXISTS grove_queue ON grove_posts(status,created DESC);
CREATE TABLE IF NOT EXISTS grove_reactions(
  post TEXT REFERENCES grove_posts(id) ON DELETE CASCADE,
  actor BLOB NOT NULL, reaction TEXT NOT NULL, PRIMARY KEY(post,actor)
);
CREATE TABLE IF NOT EXISTS grove_reports(
  post TEXT REFERENCES grove_posts(id) ON DELETE CASCADE,
  actor BLOB NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(post,actor)
);
CREATE INDEX IF NOT EXISTS grove_open_reports ON grove_reports(resolved,post);
"""


@public.before_request
@review.before_request
def same_site():
    # Writes are checked by the app's JSON/Origin guard. Also restrict personalized reads.
    if request.method in ("GET", "HEAD") and (
        request.headers.get("Sec-Fetch-Site") not in (None, "same-origin", "none")
        or request.headers.get("Origin") not in (None, "https://" + request.host)
    ):
        raise Invalid("请求来源不正确", 403)


@public.after_request
@review.after_request
def headers(response):
    response.headers["Referrer-Policy"] = "strict-origin"
    response.headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    return response


def page_number():
    page = request.args.get("page", "1")
    if not re.fullmatch(r"[1-9][0-9]{0,6}", page):
        raise Invalid("页码无效")
    return int(page)


def actor(optional=False):
    user = account(connect(), optional=optional)
    return digest("grove-member", str(user["id"])) if user else None


def writer(kind, limit):
    key = actor()
    throttle("grove-ip", 140, 900)
    throttle("grove-" + kind, limit, 900, key.hex())
    return key


def validate_text(reply):
    text = field("text").replace("\r\n", "\n").strip()
    low, high = (2, 300) if reply else (8, 800)
    if not low <= len(text) <= high or not any(c.isalnum() for c in text):
        raise Invalid(f"请写下 {low} 至 {high} 个字")
    compact = "".join(unicodedata.normalize("NFKC", text).casefold().split()).replace("。", ".")
    if (any(c != "\n" and unicodedata.category(c) in ("Cc", "Cf") for c in text)
            or CONTACT.search(compact) or CONTACT_HINT.search(compact)
            or re.search(r"\d{5,}", re.sub(r"[-_.·()]", "", compact))):
        raise Invalid("请删除个人信息、联系方式、外链或隐藏字符")
    return re.sub(r"\n{3,}", "\n\n", text)


def alias(row):
    if not row["parent"] or row["owner"] == row["host"]:
        return "写信人"
    token = digest("grove-alias", row["parent"] + ":" + row["owner"].hex())
    name = ("松鼠", "白鹭", "小鹿", "山雀", "刺猬", "雪兔", "田鼠", "小熊")[token[0] % 8]
    return name + "·" + token[1:3].hex().upper()


# Every public lookup of a reply also checks its parent, including reactions and reports.
VISIBLE = "p.status='approved' AND (p.parent IS NULL OR h.status='approved')"
SOURCE = "grove_posts p LEFT JOIN grove_posts h ON p.parent=h.id"
FIELDS = """p.id,p.parent,p.text,p.category,p.created,p.owner,p.status,h.owner host,
            h.status parent_state,
            (SELECT COUNT(*) FROM grove_posts r WHERE r.parent=p.id AND r.status='approved') replies"""


def present(db, row, key, private=False):
    item = {k: row[k] for k in ("id", "parent", "category", "text", "created")}
    item.update(alias=alias(row), mine=row["owner"] == key)
    visible = row["status"] == "approved" and (not row["parent"] or row["parent_state"] == "approved")
    if private:
        item.update(status=row["status"], visible=visible)
    if visible:
        counts = dict.fromkeys(REACTIONS, 0)
        counts.update(db.execute("SELECT reaction,COUNT(*) FROM grove_reactions WHERE post=? GROUP BY reaction",
                                 (row["id"],)))
        item.update(reactions=counts, replies=row["replies"])
        if key:
            choice = db.execute("SELECT reaction FROM grove_reactions WHERE post=? AND actor=?",
                                (row["id"], key)).fetchone()
            item.update(reaction=choice[0] if choice else None,
                        reported=bool(db.execute("SELECT 1 FROM grove_reports WHERE post=? AND actor=?",
                                                 (row["id"], key)).fetchone()))
    return item


def lookup(db, item):
    row = db.execute(f"SELECT {FIELDS} FROM {SOURCE} WHERE p.id=? AND {VISIBLE}", (item,)).fetchone()
    if not row:
        raise Invalid("这封信或回信已不可见", 404)
    return row


def listing(db, key, where, params, order, private=False):
    page = page_number()
    query = f"FROM {SOURCE} WHERE {where}"
    total = db.execute("SELECT COUNT(*) " + query, params).fetchone()[0]
    rows = db.execute(f"SELECT {FIELDS} {query} ORDER BY {order} LIMIT ? OFFSET ?",
                      (*params, PAGE, (page - 1) * PAGE))
    return dict(items=[present(db, row, key, private) for row in rows], page=page, total=total, size=PAGE)


@public.get("")
def feed():
    category = request.args.get("category", "")
    sort = request.args.get("sort", "latest")
    if (category and category not in CATEGORIES) or sort not in ("latest", "popular", "unanswered"):
        raise Invalid("请选择有效分类和排序")
    where = "p.parent IS NULL AND p.status='approved'"
    order = "p.created DESC,p.id DESC"
    if category:
        where += " AND p.category=?"
    if sort == "popular":
        order = "(SELECT COUNT(*) FROM grove_reactions WHERE post=p.id) DESC,replies DESC," + order
    if sort == "unanswered":
        where += " AND NOT EXISTS(SELECT 1 FROM grove_posts r WHERE r.parent=p.id AND r.status='approved')"
    with transaction(False) as db:
        return jsonify(listing(db, actor(True), where, (category,) if category else (), order))


@public.get("/mine")
def mine():
    with transaction(False) as db:
        key = actor()
        return jsonify(listing(db, key, "p.owner=?", (key,), "p.created DESC,p.id DESC", True))


@public.get("/<item>")
def thread(item):
    with transaction(False) as db:
        key = actor(True)
        row = lookup(db, item)
        if row["parent"]:
            raise Invalid("这封信已不可见", 404)
        result = listing(db, key, "p.parent=? AND p.status='approved'", (item,), "p.created,p.id")
        return jsonify(entry=present(db, row, key), **result)


@public.post("/entry")
@public.post("/reply")
def submit():
    reply = request.path.endswith("/reply")
    key = writer("reply" if reply else "entry", 20 if reply else 5)
    text = validate_text(reply)
    parent = field("id") if reply else None
    with transaction() as db:
        if reply:
            original = lookup(db, parent)
            if original["parent"]:
                raise Invalid("请直接回复原信")
            category = original["category"]
        else:
            category = field("category")
            if category not in CATEGORIES:
                raise Invalid("请选择信件分类")
        if db.execute("SELECT 1 FROM grove_posts WHERE owner=? AND parent IS ? AND text=?",
                      (key, parent, text)).fetchone():
            raise Invalid("已经寄过相同的内容了", 409)
        item = "g-" + secrets.token_hex(14)
        db.execute("""INSERT INTO grove_posts(id,parent,owner,category,text,status,created)
                      VALUES (?,?,?,?,?,'pending',?)""", (item, parent, key, category, text, millis()))
    return jsonify(id=item, status="pending")


@public.post("/react")
def react():
    key = writer("react", 90)
    item, value = field("id"), field("reaction")
    if value and value not in REACTIONS:
        raise Invalid("请选择有效的回应")
    with transaction() as db:
        row = lookup(db, item)
        if value:
            db.execute("""INSERT INTO grove_reactions VALUES (?,?,?) ON CONFLICT(post,actor)
                          DO UPDATE SET reaction=excluded.reaction""", (item, key, value))
        else:
            db.execute("DELETE FROM grove_reactions WHERE post=? AND actor=?", (item, key))
        return jsonify(present(db, row, key))


@public.post("/report")
def report():
    key = writer("report", 10)
    item, reason = field("id"), field("reason")
    if reason not in REASONS:
        raise Invalid("请选择举报原因")
    with transaction() as db:
        row = lookup(db, item)
        if row["owner"] == key:
            raise Invalid("自己的内容可以直接撤回")
        result = db.execute("""INSERT INTO grove_reports(post,actor,reason,created)
                               VALUES (?,?,?,?) ON CONFLICT DO NOTHING""", (item, key, reason, millis()))
        if not result.rowcount:
            raise Invalid("你已经举报过这条内容", 409)
        db.execute("UPDATE grove_posts SET version=version+1 WHERE id=?", (item,))
    return jsonify(ok=True)


@public.post("/withdraw")
def withdraw():
    key = writer("withdraw", 30)
    with transaction() as db:
        deleted = db.execute("DELETE FROM grove_posts WHERE id=? AND owner=?", (field("id"), key))
        if not deleted.rowcount:
            raise Invalid("没有可撤回的内容", 404)
    return jsonify(ok=True)


@review.get("/posts")
def queue():
    with transaction(False) as db:
        require_admin(db)
        state, page = request.args.get("status", "pending"), page_number()
        if state not in (*STATES, "reported"):
            raise Invalid("审核状态不正确")
        counts = dict.fromkeys(STATES, 0)
        counts.update(db.execute("SELECT status,COUNT(*) FROM grove_posts GROUP BY status"))
        counts["reported"] = db.execute(
            "SELECT COUNT(DISTINCT post) FROM grove_reports WHERE resolved=0").fetchone()[0]
        flagged = state == "reported"
        where = ("EXISTS(SELECT 1 FROM grove_reports WHERE post=p.id AND resolved=0)"
                 if flagged else "p.status=?")
        rows = db.execute(f"""SELECT p.id,p.text,p.status,p.created,p.category,p.parent,p.version,
                              h.text original,h.status parentState,p.owner,h.owner host
                              FROM {SOURCE} WHERE {where} ORDER BY p.created DESC,p.id DESC LIMIT ? OFFSET ?""",
                          (*(() if flagged else (state,)), PAGE_SIZE, (page-1)*PAGE_SIZE))
        items = []
        for row in rows:
            result = {k: row[k] for k in ("id", "text", "status", "created", "category", "original",
                                           "parentState", "version")}
            result["author"] = alias(row)
            result["reports"] = dict(db.execute("""SELECT reason,COUNT(*) FROM grove_reports
                                                 WHERE post=? AND resolved=0 GROUP BY reason""", (row["id"],)))
            items.append(result)
    return jsonify(items=items, total=counts[state], countByStatus=counts)


@review.post("/moderate")
def moderate():
    with transaction() as db:
        require_admin(db)
        item, previous, state = field("id"), field("from"), field("status")
        version = g.body.get("version")
        if (previous not in STATES or type(version) is not int or version < 0
                or state not in (*STATES, "dismiss") or previous == state):
            raise Invalid("审核操作无效")
        row = db.execute(f"SELECT {FIELDS},p.version FROM {SOURCE} WHERE p.id=?", (item,)).fetchone()
        if not row or row["status"] != previous or row["version"] != version:
            raise Invalid("状态或举报已更新，请刷新后再处理", 409)
        if state == "approved" and row["parent"] and row["parent_state"] != "approved":
            raise Invalid("原信未发布，暂时无法发布回信", 409)
        cleared = db.execute("UPDATE grove_reports SET resolved=1 WHERE post=? AND resolved=0", (item,))
        if state == "dismiss" and not cleared.rowcount:
            raise Invalid("该举报已处理", 409)
        db.execute("UPDATE grove_posts SET status=?,version=version+1 WHERE id=?",
                   (previous if state == "dismiss" else state, item))
    return jsonify(ok=True, version=version+1)


def install(app):
    with app.app_context():
        connect().executescript(SCHEMA)
    app.register_blueprint(public, url_prefix="/api/grove")
    if app.config.get("ADMIN_PATH") and "admin_credentials" in app.extensions:
        app.register_blueprint(review, url_prefix="/" + app.config["ADMIN_PATH"] + "/api/grove")
