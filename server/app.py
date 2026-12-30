"""Heart Wheel JSON API. The network boundary is the trusted HTTPS reverse proxy."""
import hashlib
import hmac
import ipaddress
import json
import os
import re
import secrets
import sqlite3
import time
import unicodedata
from contextlib import contextmanager
from pathlib import Path

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from flask import Flask, Response, current_app, g, jsonify, request
from werkzeug.exceptions import HTTPException

from captcha import random_code, to_png

GAMES = frozenset(("wheel", "cards", "dice", "truth-or-dare", "board", "bingo",
                   "keywords", "never", "position-wheel", "swap"))
COOKIE = "__Host-heart"
SESSION_TTL = 30 * 86400
MAX_VALUE = 256 * 1024
PASSWORDS = PasswordHasher(memory_cost=49152, time_cost=3, parallelism=1)


class Invalid(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def connect():
    if "db" not in g:
        path = Path(current_app.config["DATA_DIR"]) / "heart.sqlite3"
        db = sqlite3.connect(path, timeout=10, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("PRAGMA synchronous = FULL")
        g.db = db
    return g.db


@contextmanager
def transaction(write=True):
    db = connect()
    db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
    try:
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise


def now():
    return int(time.time())


def digest(purpose, value):
    secret = current_app.extensions["server_key"]
    return hmac.digest(secret, (purpose + ":" + value).encode(), "sha256")


def ip_digest():
    # Nginx overwrites this header. X-Forwarded-For is deliberately ignored.
    try:
        addr = ipaddress.ip_address(request.headers.get("X-Real-IP", ""))
    except ValueError:
        raise Invalid("无法确认访问来源", 403) from None
    if isinstance(addr, ipaddress.IPv6Address):
        addr = addr.ipv4_mapped or addr
    return digest("ip", addr.packed.hex())


def throttle(purpose, limit, period, identifier=None):
    bucket = digest("limit:" + purpose, identifier or g.ip.hex())
    tick = now()
    with transaction() as db:
        db.execute("DELETE FROM attempts WHERE at <= ?", (tick - 900,))
        count, = db.execute("SELECT count(*) FROM attempts WHERE bucket=? AND at>?",
                            (bucket, tick-period)).fetchone()
        if count >= limit:
            raise Invalid("操作过于频繁，请稍后再试", 429)
        db.execute("INSERT INTO attempts VALUES (?,?)", (bucket, tick))


def field(key):
    value = g.body.get(key)
    if not isinstance(value, str):
        raise Invalid("请检查填写的内容")
    return value


def credentials():
    qq, password = field("qq"), field("password")
    if not re.fullmatch(r"[1-9][0-9]{4,11}", qq):
        raise Invalid("请输入 5 到 12 位数字的 QQ 号，首位不能为 0")
    if not 8 <= len(password) <= 72:
        raise Invalid("密码长度应为 8 到 72 个字符")
    return qq, password


def nickname_fields():
    nick = unicodedata.normalize("NFKC", field("nickname")).strip()
    if not 1 <= len(nick) <= 16 or not all(c.isalnum() or c in "_-·" for c in nick):
        raise Invalid("昵称限 1 至 16 个字，可用汉字、字母、数字、短横线、下划线或间隔号")
    return nick, nick.casefold()


def nickname(db, uid):
    row = db.execute("SELECT display FROM nicknames WHERE uid=?", (uid,)).fetchone()
    return row[0] if row else None


def save_name(db, uid, name, normalized):
    result = db.execute("INSERT INTO nicknames VALUES (?,?,?) ON CONFLICT DO NOTHING",
                        (uid, name, normalized))
    if not result.rowcount:
        raise Invalid("昵称已被使用，请换一个", 409)


def set_nickname():
    throttle("set-name", 20, 600)
    values = nickname_fields()
    with transaction() as db:
        user = account(db)
        if nickname(db, user["id"]):
            raise Invalid("已设置昵称，请刷新页面", 409)
        save_name(db, user["id"], *values)
        return snapshot(db, user)


def session_digest():
    token = request.cookies.get(COOKIE, "")
    return hashlib.sha256(token.encode()).digest()


def account(db, optional=False):
    row = db.execute("""SELECT u.id, u.qq FROM sessions s JOIN users u ON u.id=s.uid
                       WHERE s.token=? AND s.expires>?""", (session_digest(), now())).fetchone()
    if row is None and not optional:
        raise Invalid("请先登录", 401)
    if row is not None and request.headers.get("X-Player", row["qq"]) != row["qq"]:
        raise Invalid("账号已切换，请刷新页面", 409)
    return row


def relation(db, uid):
    return db.execute("""SELECT applicant,owner,accepted,link_id,bound_at FROM pairs
                         WHERE applicant=? OR owner=?""", (uid,uid)).fetchone()


def snapshot(db, user, **extra):
    if user is None:
        return jsonify(user=None, data={}, stats={})
    uid = user["id"]
    identity = dict(qq=user["qq"], nickname=nickname(db,uid), partner=None, requestIn=None, requestOut=None)
    pair = relation(db, uid)
    if pair:
        inbound = uid == pair["owner"]
        other_id = pair["applicant"] if inbound else pair["owner"]
        other, = db.execute("SELECT qq FROM users WHERE id=?", (other_id,)).fetchone()
        key = "partner" if pair["accepted"] else ("requestIn" if inbound else "requestOut")
        identity[key] = other[:1] + "***" + other[-2:]
        identity["partnerName"] = nickname(db,other_id)
    stats = {game: dict(rounds=n, wins=w, last=last) for game,n,w,last in db.execute(
        "SELECT game,rounds,wins,last FROM stats WHERE uid=?", (uid,))}
    data = {k: json.loads(v) for k,v in db.execute(
        "SELECT key,value FROM progress WHERE uid=?", (uid,))}
    return jsonify(user=identity, stats=stats, data=data, **extra)


def sign_in(db, uid, qq):
    token = secrets.token_urlsafe(32)
    db.execute("DELETE FROM sessions WHERE expires<=?", (now(),))
    db.execute("DELETE FROM sessions WHERE token=?", (session_digest(),))
    db.execute("INSERT INTO sessions VALUES (?,?,?)",
               (hashlib.sha256(token.encode()).digest(), uid, now()+SESSION_TTL))
    response = snapshot(db, {"id": uid, "qq": qq})
    response.set_cookie(COOKIE, token, max_age=SESSION_TTL, path="/", secure=True,
                        httponly=True, samesite="Lax")
    return response


def captcha():
    throttle("captcha", 30, 300)
    code, token = random_code(5), secrets.token_urlsafe(24)
    image = to_png(code, binary=True)
    with transaction() as db:
        db.execute("DELETE FROM challenges WHERE expires<=?", (now(),))
        db.execute("INSERT INTO challenges VALUES (?,?,?,?)",
                   (token, g.ip, digest("captcha:"+token, code), now()+180))
        if request.args.get("format") == "png":
            db.execute("INSERT INTO captcha_images VALUES (?,?)", (token,image))
            return jsonify(id=token, src="/api/captcha.png?id="+token, expiresIn=180)
    # Older pages can finish a registration after an upgrade.
    import base64
    return jsonify(id=token, image="data:image/png;base64,"+base64.b64encode(image).decode("ascii"))


def captcha_file():
    token=request.args.get("id","")
    row=connect().execute("""SELECT i.png FROM captcha_images i JOIN challenges c ON c.id=i.id
           WHERE c.id=? AND c.ip=? AND c.expires>?""",(token,g.ip,now())).fetchone()
    if not row:
        raise Invalid("验证码已失效，请刷新",404)
    return Response(row[0],mimetype="image/png")


def verify_captcha():
    token = field("captchaId")
    # Consume first, in its own transaction. Later failures cannot revive the challenge.
    with transaction() as db:
        challenge = db.execute("""DELETE FROM challenges WHERE id=? AND ip=?
                                  RETURNING answer,expires""", (token, g.ip)).fetchone()
    answer = field("captcha").strip().upper()
    if (not challenge or challenge["expires"] <= now() or
            not hmac.compare_digest(challenge["answer"], digest("captcha:"+token, answer))):
        raise Invalid("验证码错误或已失效，请刷新后重试")


def register():
    throttle("register", 15, 600)
    verify_captcha()
    qq, password = credentials()
    display, normalized = nickname_fields()
    hashed = PASSWORDS.hash(password)
    # The account, lifetime counter and session commit or roll back as a unit.
    with transaction() as db:
        taken = []
        if db.execute("SELECT 1 FROM users WHERE qq=?", (qq,)).fetchone():
            taken.append("QQ 号已注册")
        if db.execute("SELECT 1 FROM nicknames WHERE normalized=?", (normalized,)).fetchone():
            taken.append("昵称已被使用")
        if taken:
            raise Invalid("，".join(taken), 409)
        quota = db.execute("""INSERT INTO registrations VALUES (?,1)
            ON CONFLICT(ip) DO UPDATE SET successes=successes+1
            WHERE successes<3 RETURNING successes""", (g.ip,)).fetchone()
        if not quota:
            raise Invalid("暂时无法注册，请使用已有账号登录。", 403)
        user = db.execute("""INSERT INTO users(qq,password_hash,created) VALUES (?,?,?)
                             ON CONFLICT(qq) DO NOTHING RETURNING id""",
                          (qq, hashed, now())).fetchone()
        if not user:
            raise Invalid("该 QQ 号已注册，请直接登录", 409)
        save_name(db, user["id"], display, normalized)
        return sign_in(db, user["id"], qq)


def login():
    throttle("login", 20, 600)
    qq, password = credentials()
    throttle("login-account", 30, 900, qq)
    user = connect().execute("SELECT id,password_hash FROM users WHERE qq=?", (qq,)).fetchone()
    hashed = user["password_hash"] if user else current_app.extensions["dummy_hash"]
    try:
        PASSWORDS.verify(hashed, password)
    except VerifyMismatchError:
        raise Invalid("QQ 号或密码不正确", 401) from None
    if not user:
        raise Invalid("QQ 号或密码不正确", 401)
    with transaction() as db:
        return sign_in(db, user["id"], qq)


def logout():
    with transaction() as db:
        db.execute("DELETE FROM sessions WHERE token=?", (session_digest(),))
    response = snapshot(None, None)
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="Lax")
    return response


def me():
    with transaction(write=False) as db:
        return snapshot(db, account(db, optional=True))


def pair():
    action = field("action")
    throttle("pair", 40, 600)
    if action == "join":
        throttle("join", 12, 600)
    with transaction() as db:
        user = account(db)
        uid = user["id"]
        db.execute("DELETE FROM invites WHERE expires<=?", (now(),))
        link = relation(db, uid)
        if action in {"invite", "join"} and link:
            raise Invalid("已有配对或待处理的申请", 409)
        if action == "invite":
            while True:
                code = random_code(8)
                hashed = digest("invite", code)
                if not db.execute("SELECT 1 FROM invites WHERE code=?", (hashed,)).fetchone():
                    break
            db.execute("""INSERT INTO invites VALUES (?,?,?) ON CONFLICT(owner)
                          DO UPDATE SET code=excluded.code,expires=excluded.expires""",
                       (uid, hashed, now()+900))
            return snapshot(db, user, code=code)
        if action == "join":
            code = field("code").strip().upper()
            target = db.execute("SELECT owner FROM invites WHERE code=?",
                                (digest("invite", code),)).fetchone()
            if not target:
                raise Invalid("邀请码错误或已失效")
            owner = target["owner"]
            if uid == owner:
                raise Invalid("不能使用自己的邀请码")
            if relation(db, owner):
                raise Invalid("对方已有配对或申请", 409)
            db.execute("DELETE FROM invites WHERE owner IN (?,?)", (uid, owner))
            db.execute("INSERT INTO pairs(applicant,owner) VALUES (?,?)", (uid, owner))
        elif action == "cancel" and not link:
            db.execute("DELETE FROM invites WHERE owner=?", (uid,))
        elif action in {"accept", "reject"} and link and not link["accepted"] and link["owner"] == uid:
            if action == "accept":
                db.execute("UPDATE pairs SET accepted=1,link_id=?,bound_at=? WHERE owner=?",
                           (secrets.token_hex(16),now(),uid))
            else:
                db.execute("DELETE FROM pairs WHERE owner=?", (uid,))
        elif action == "cancel" and link and not link["accepted"] and link["applicant"] == uid:
            db.execute("DELETE FROM pairs WHERE applicant=?", (uid,))
        elif action == "unlink" and link and link["accepted"]:
            db.execute("DELETE FROM cheers WHERE sender IN (?,?)", (link["applicant"],link["owner"]))
            db.execute("DELETE FROM pairs WHERE applicant=?", (link["applicant"],))
        else:
            raise Invalid("配对状态已变化，请刷新后重试", 409)
        return snapshot(db, user)


def record():
    game, event = field("game"), field("eventId")
    won = g.body.get("win")
    if game not in GAMES or type(won) is not bool or not 1 <= len(event.strip()) <= len(event) <= 128:
        raise Invalid("游戏记录格式不正确")
    with transaction() as db:
        uid = account(db)["id"]
        insert = db.execute("INSERT INTO events VALUES (?,?) ON CONFLICT DO NOTHING",
                            (uid, hashlib.sha256(event.encode()).digest()))
        if insert.rowcount:
            db.execute("""INSERT INTO stats VALUES (?,?,1,?,?) ON CONFLICT(uid,game)
                DO UPDATE SET rounds=rounds+1,wins=wins+excluded.wins,last=MAX(last,excluded.last)""",
                       (uid, game, int(won), time.time_ns() // 1_000_000))
    return jsonify(ok=True)


def data():
    key = field("key")
    value = g.body.get("value")
    if key not in GAMES | {"preferences"} or "value" not in g.body or (
            value is not None and not isinstance(value, dict)):
        raise Invalid("存档格式不正确")
    raw = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    if len(raw.encode()) > MAX_VALUE:
        raise Invalid("单项存档不能超过 256 KB", 413)
    with transaction() as db:
        uid = account(db)["id"]
        if value is None:
            db.execute("DELETE FROM progress WHERE uid=? AND key=?", (uid,key))
        else:
            db.execute("""INSERT INTO progress VALUES (?,?,?) ON CONFLICT(uid,key)
                          DO UPDATE SET value=excluded.value""", (uid,key,raw))
    return jsonify(ok=True)


def create_app(config=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(DATA_DIR=os.environ.get("DATA_DIR", "/data"),
                      PUBLIC_ORIGIN=os.environ.get("PUBLIC_ORIGIN", "").rstrip("/"),
                      ADMIN_PATH=os.environ.get("ADMIN_PATH", ""),
                      ADMIN_CREDENTIALS_FILE=os.environ.get("ADMIN_CREDENTIALS_FILE", "/run/secrets/heart_admin.json"),
                      MAX_CONTENT_LENGTH=512 * 1024)
    if config:
        app.config.update(config)
    app.json.ensure_ascii = False
    app.json.sort_keys = False
    Path(app.config["DATA_DIR"]).mkdir(mode=0o700, parents=True, exist_ok=True)

    @app.teardown_appcontext
    def close_db(_exc):
        db = g.pop("db", None)
        if db is not None:
            db.close()

    with app.app_context():
        db = connect()
        db.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf8"))
        # Each accepted binding gets a fresh namespace. Rebinding must never
        # make an old space available to a new (or previously unlinked) pair.
        with transaction() as db:
            columns={row["name"] for row in db.execute("PRAGMA table_info(pairs)")}
            if "link_id" not in columns:
                db.execute("ALTER TABLE pairs ADD COLUMN link_id TEXT")
            if "bound_at" not in columns:
                db.execute("ALTER TABLE pairs ADD COLUMN bound_at INTEGER")
            db.execute("CREATE UNIQUE INDEX IF NOT EXISTS pair_link ON pairs(link_id)")
            db.execute("""UPDATE pairs SET link_id=lower(hex(randomblob(16))), bound_at=?
                WHERE accepted=1 AND link_id IS NULL""", (now(),))
        db.execute("INSERT OR IGNORE INTO secrets VALUES ('server',?)", (secrets.token_bytes(32),))
        app.extensions["server_key"] = db.execute("SELECT value FROM secrets WHERE name='server'").fetchone()[0]
        app.extensions["dummy_hash"] = PASSWORDS.hash(secrets.token_urlsafe(32))

    @app.before_request
    def check_request():
        g.ip = ip_digest()
        if request.headers.get("X-Forwarded-Proto", request.scheme) != "https":
            raise Invalid("请通过 HTTPS 访问", 403)
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = "https://" + request.host
            if (request.headers.get("Origin") != origin
                    or (app.config["PUBLIC_ORIGIN"] and origin not in app.config["PUBLIC_ORIGIN"].split(","))
                    or request.headers.get("Sec-Fetch-Site") not in (None, "same-origin", "none")):
                raise Invalid("请求来源不正确", 403)
            if request.endpoint == "logout" and not request.content_length:
                g.body = {}
                return
            if request.mimetype != "application/json":
                raise Invalid("请使用 JSON 格式提交", 415)
            try:
                g.body = request.get_json()
                # Reject lone surrogates, non-finite numbers and excessive nesting.
                json.dumps(g.body, ensure_ascii=False, allow_nan=False).encode()
            except (ValueError, RecursionError):
                raise Invalid("提交的内容格式不正确") from None
            if not isinstance(g.body, dict):
                raise Invalid("请提交 JSON 对象")

    @app.after_request
    def private(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        if request.blueprint == "moderator" or request.path.startswith("/manage-"):
            response.headers["Referrer-Policy"] = "strict-origin"
            response.headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
            response.headers["X-Frame-Options"] = "DENY"
        return response

    @app.errorhandler(Invalid)
    def invalid(exc):
        return jsonify(error=str(exc)), exc.status

    @app.errorhandler(HTTPException)
    def http_error(exc):
        messages = {400:"请求格式有误", 404:"接口不存在", 405:"不支持的请求方法", 413:"提交的内容过大"}
        return jsonify(error=messages.get(exc.code, "请求失败")), exc.code

    @app.errorhandler(Exception)
    def unexpected(exc):
        if app.testing:
            raise exc
        app.logger.error("API error at %s (%s)", request.endpoint, type(exc).__name__)
        return jsonify(error="服务暂时不可用，请稍后重试"), 500

    app.add_url_rule("/api/captcha.png",view_func=captcha_file,methods=["GET"])
    for route in (captcha, register, login, logout, me, pair, record, data, set_nickname):
        app.add_url_rule("/api/" + route.__name__, view_func=route,
                         methods=["GET" if route in (captcha, me) else "POST"])
    from moderation import install
    install(app)
    from daily import install as install_daily
    install_daily(app)
    from rooms import install as install_rooms
    from space import install as install_space
    from grove import install as install_grove
    install_rooms(app)
    install_space(app)
    install_grove(app)
    return app
