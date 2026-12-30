"""Public submission queue and separately authenticated moderation endpoints."""
import hashlib
import hmac
import re
import secrets
import time
import unicodedata
from pathlib import Path

from argon2.exceptions import VerifyMismatchError
from flask import Blueprint, Response, current_app, g, jsonify, request

from app import (Invalid, PASSWORDS, account, connect, digest, field, now, throttle,
                 transaction, verify_captcha)
from make_admin import load_secret
from daily import CIRCLE_TOPICS, TOPICS as DAILY_TOPICS, post_count


TOPICS = frozenset("""
    kiss hug whisper massage gaze dance touch tease role music snack senses memory
    confession sync date wish lead tantra feet lipstick cinema drinks photo toys
    oral back positions solo truth bdsm spank pose sm
""".split())
STATES = ("pending", "approved", "rejected")
ADMIN_COOKIE = "__Secure-heart-review"
ADMIN_TTL = 4 * 3600
PAGE_SIZE = 20
CONTACT = re.compile(
    r"(?i)https?:|//|www\.|(?:ftp|file|mailto|tel|javascript|data):|@|[<>]|"
    r"(?:[a-z0-9-]+\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)|"
    r"(?:[\u3400-\u9fff]+\.)+(?:[a-z]{2,63}|中国|公司|网络)|"
    r"(?:[0-9]{1,3}\.){3}[0-9]{1,3}|\d{5,}"
)


def millis():
    return time.time_ns() // 1_000_000


def public_items():
    rows = connect().execute("""SELECT id,text,topic,tier FROM submissions
        WHERE status='approved' ORDER BY changed DESC,id DESC LIMIT 300""")
    return jsonify(items=[dict(row) for row in rows])


def submit():
    throttle("submission", 10, 900)
    verify_captcha()
    topic, tier = field("topic"), g.body.get("tier")
    if topic not in TOPICS or type(tier) is not int or tier not in range(6):
        raise Invalid("请选择有效的主题和热度")
    if tier == 5 and topic not in CIRCLE_TOPICS:
        raise Invalid("字母圈仅接受 SM、BDSM、Spank 和真心话")
    text = " ".join(field("text").split())
    if not 8 <= len(text) <= 160:
        raise Invalid("题目长度应为 8 至 160 个字符")
    normalized = unicodedata.normalize("NFKC", text).casefold()
    compact = "".join(normalized.split())
    if (any(unicodedata.category(ch) in ("Cc", "Cf") for ch in text)
            or CONTACT.search(compact.replace("。", "."))):
        raise Invalid("请勿添加网址、联系方式、标记或隐藏字符")
    canonical = "".join(ch for ch in compact if ch.isalnum())
    if not canonical:
        raise Invalid("请填写完整题目")
    fingerprint = hashlib.sha256(canonical.encode()).digest()
    daily_topic = topic in DAILY_TOPICS or tier == 5
    with transaction() as db:
        user = account(db, optional=not daily_topic)
        if daily_topic and post_count(db,user["id"])>=3:
            raise Invalid("今天已提交 3 道 SM 任务，请明天再来",429)
        stamp = millis()
        inserted = db.execute("""INSERT INTO submissions
            (id, fingerprint, uid, text, topic, tier, created, changed)
            VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(fingerprint) DO NOTHING""",
            ("p-" + secrets.token_hex(12), fingerprint, user["id"] if user else None,
             text, topic, tier, stamp, stamp))
        if not inserted.rowcount:
            raise Invalid("这道题已经提交过了，请换一道题目", 409)
    return jsonify(ok=True)


def secret_path():
    return "/" + current_app.config["ADMIN_PATH"] + "/"


def admin_digest(raw_token=None):
    token = raw_token if raw_token is not None else request.cookies.get(ADMIN_COOKIE, "")
    return digest("admin-session", token)


def identity():
    name, hashed = current_app.extensions["admin_credentials"]
    return digest("admin-identity", secret_path() + name + ":" + hashed)


def authorized(db):
    row = db.execute("""SELECT 1 FROM admin_sessions
                      WHERE token=? AND identity=? AND expires>?""",
                     (admin_digest(), identity(), now())).fetchone()
    return row is not None


def require_admin(db):
    if not authorized(db):
        raise Invalid("请先登录审核后台", 401)


moderator = Blueprint("moderator", __name__)


@moderator.get("/", strict_slashes=False)
def home():
    html = Path(__file__).with_name("admin.html").read_text(encoding="utf8")
    response = Response(html.replace("__ADMIN_PATH__", current_app.config["ADMIN_PATH"]),
                        mimetype="text/html")
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
        "img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; "
        "form-action 'self'; base-uri 'none'; object-src 'none'"
    )
    return response


@moderator.get("/admin.css")
def styles():
    return Response(Path(__file__).with_name("admin.css").read_bytes(), mimetype="text/css")


@moderator.get("/admin.js")
def script():
    return Response(Path(__file__).with_name("admin.js").read_bytes(), mimetype="text/javascript")


@moderator.get("/api/me")
def me():
    return jsonify(admin=authorized(connect()))


@moderator.post("/api/login")
def login():
    throttle("admin-login", 5, 900)
    throttle("admin-global", 30, 900, "all")
    username, password = field("username"), field("password")
    expected, hashed = current_app.extensions["admin_credentials"]
    if not 1 <= len(username) <= 64 or not 1 <= len(password) <= 128:
        raise Invalid("管理员账号或密码错误", 401)
    try:
        PASSWORDS.verify(hashed, password)
    except VerifyMismatchError:
        raise Invalid("管理员账号或密码错误", 401) from None
    if not hmac.compare_digest(expected.encode(), username.encode()):
        raise Invalid("管理员账号或密码错误", 401)
    token = secrets.token_urlsafe(32)
    with transaction() as db:
        db.execute("DELETE FROM admin_sessions WHERE expires<=?", (now(),))
        db.execute("DELETE FROM admin_sessions WHERE token=?", (admin_digest(),))
        db.execute("INSERT INTO admin_sessions VALUES (?,?,?)",
                   (admin_digest(token), identity(), now() + ADMIN_TTL))
    response = jsonify(admin=True)
    response.set_cookie(ADMIN_COOKIE, token, max_age=ADMIN_TTL, path=secret_path(),
                        httponly=True, secure=True, samesite="Strict")
    return response


@moderator.post("/api/logout")
def logout():
    with transaction() as db:
        db.execute("DELETE FROM admin_sessions WHERE token=?", (admin_digest(),))
    response = jsonify(admin=False)
    response.delete_cookie(ADMIN_COOKIE, path=secret_path(), httponly=True, secure=True,
                           samesite="Strict")
    return response


@moderator.get("/api/posts")
def posts():
    with transaction(write=False) as db:
        require_admin(db)
        state = request.args.get("status", "pending")
        page = request.args.get("page", "1")
        if state not in STATES or not re.fullmatch(r"[1-9][0-9]{0,7}", page):
            raise Invalid("请检查状态和页码")
        counts = dict.fromkeys(STATES, 0)
        counts.update(db.execute("SELECT status,COUNT(*) FROM submissions GROUP BY status"))
        rows = db.execute("""SELECT s.id,s.text,s.topic,s.tier,s.status,s.created,
                    CASE WHEN u.qq IS NULL THEN '游客'
                         ELSE substr(u.qq,1,1) || '***' || substr(u.qq,-2) END AS author
                    FROM submissions s LEFT JOIN users u ON u.id=s.uid
                    WHERE s.status=? ORDER BY s.created DESC,s.id DESC LIMIT ? OFFSET ?""",
                    (state, PAGE_SIZE, (int(page)-1)*PAGE_SIZE))
        return jsonify(items=[dict(row) for row in rows], total=counts[state], countByStatus=counts)


@moderator.post("/api/moderate")
def moderate():
    with transaction() as db:
        require_admin(db)
        post, previous, state = field("id"), field("from"), field("status")
        if state not in STATES or previous not in STATES or state == previous:
            raise Invalid("审核状态不正确")
        updated = db.execute("""UPDATE submissions SET status=?,changed=?
                             WHERE id=? AND status=?""", (state, millis(), post, previous))
        if not updated.rowcount:
            raise Invalid("题目状态已变化，请刷新后重试", 409)
    return jsonify(ok=True)


def install(app):
    app.add_url_rule("/api/submissions", view_func=public_items, methods=["GET"])
    app.add_url_rule("/api/submissions", view_func=submit, methods=["POST"])
    path = app.config["ADMIN_PATH"]
    if not path:
        return
    if not re.fullmatch(r"manage-[A-Za-z0-9_-]{6,96}", path):
        raise RuntimeError("Invalid private moderation path")
    app.extensions["admin_credentials"] = load_secret(app.config["ADMIN_CREDENTIALS_FILE"])
    app.register_blueprint(moderator, url_prefix="/" + path)
