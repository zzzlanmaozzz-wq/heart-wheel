"""Private, short-lived party rooms. One SQLite transaction per turn."""
import hmac
import io
import json
import re
import secrets
import unicodedata
from collections import Counter
from urllib.parse import urlsplit

from flask import Blueprint, Response, current_app, g, jsonify, request
from app import Invalid, connect, digest, field, now, throttle, transaction


bp = Blueprint("rooms", __name__, url_prefix="/api/rooms")
TTL = 2 * 3600
START_COINS = 100
BID_STEP = 5
GAMES = ("auction", "secret", "forbidden", "masquerade", "king", "spy", "trial",
         "bomb", "likely", "bottle", "signal", "captain")
DEFAULTS = dict(game="auction", capacity=8, heat=0, deck="mix", anonymous=False,
                teams="solo", seconds=60, rounds=5)
RNG = secrets.SystemRandom()

# The host picks both a setting and a ceiling for the available material.
PACKS = {
    "friends": (
        "朋友聚会", "火锅夜 露营地 升职派对 周末早午餐 桌游局 海边烧烤 毕业重聚 跨年倒数",
        "咖啡:奶茶 短信:语音 沙发:躺椅 露营:野餐 朋友:同事 照相:录像 生日:纪念日 派对:婚礼",
        "旅行达人 冷笑话大王 派对策划师 美食评论家 社恐歌手 热心房东 失忆侦探 迷路的游客",
    ),
    "date": (
        "约会情境", "海边日落 雨天书店 第一次约会 深夜电台 周末舞会 情人节晚餐 末班列车 公园长椅",
        "心动:心跳 约会:相亲 情书:日记 拥抱:牵手 玫瑰:郁金香 初恋:暗恋 香水:香薰 晚安:早安",
        "迟到的恋人 浪漫诗人 深夜主播 失恋的歌手 约会顾问 送花的店员 口是心非的追求者 婚礼司仪",
    ),
    "stage": (
        "即兴剧场", "古堡晚宴 侦探事务所 最后一次彩排 穿越时空的列车 午夜剧院 海上邮轮 颁奖礼 魔术秀",
        "导演:编剧 侦探:特工 王冠:王座 彩排:试镜 面具:假发 主角:替身 演唱会:音乐节 掌声:欢呼",
        "傲娇的国王 失手的魔术师 爱唱歌的海盗 时空旅客 过气影星 戏剧导演 卧底侦探 走错片场的厨师",
    ),
}
HEATS = [
    (
        "模仿一个电影开场，向全场介绍自己|给今晚起个片名，再用三个动作演出它|把最近的小确幸编成一句祝酒词|给身边的物品配一段内心独白|只用表情演出一次意外重逢|用一句话推销自己的隐藏技能|用播音腔夸夸今天的自己|用三种不同的心情说「好久不见」",
        "说两次「妙啊」，别让人发现这是任务|让人主动提起一种水果|不动声色地模仿两个人的坐姿|让另一个人也说出「真的吗」|自然地把「星期五」带进聊天里|想办法让大家一起倒数三个数|让一个人介绍最爱吃的东西|称赞一个小细节，让人微笑|用三字短句回应两次|引导大家说出同一种颜色|主动用另一种口音问好|让人说出一部电影的名字",
        "出门旅行会带齐所有人的充电线|最先记住每个人的名字|会把迷路变成一次冒险|最能逗笑一本正经的人|会在散场前张罗下一次聚会|能在十秒内想出一个好借口|能把失误说成惊喜|会临时决定去看日出",
        "朋友迟到半小时，但带来大家最爱的甜点，该原谅吗|忘记生日后补办一场惊喜派对，算弥补了吗|合照只发自己好看的那一张，合理吗|聚会提前离场需要解释原因吗|礼物可以转送给更需要它的人吗|朋友讲过三遍的笑话，还要笑吗",
    ),
    (
        "用一段十秒钟的语音留言演出心动|用三个线索描述你的理想约会|演一场刚要告白却被电话打断的戏|对一把空椅子说一句真诚的情话|说出一个让你忍不住多看两眼的细节|假装收到情书，用表情演出读信过程|为你最心动的一刻取个名字|即兴演一段含蓄的邀约，不说「喜欢」",
        "让一个人说出理想的约会时间|从聊天里套出一种喜欢的花|自然地说两次「有点心动」|让别人主动提到一首情歌的歌名|让一个人讲出最爱看的爱情片|提议大家做一次同步比心|让别人提起一种浪漫的天气|用很认真的语气说句俏皮话|在聊天中自然提到一颗星星|引导某人说出喜欢的甜品|夸一夸今晚的气氛，让人点头|让人说出「下次一起」",
        "会把暗恋写进歌单|会把第一次约会安排在清晨|最会从小细节看出有人心动|最会写含蓄的情书|会在告白前排练十次|最容易被一句晚安打动|能在雨天临时安排一场浪漫约会|会把喜欢藏进玩笑里",
        "第一次约会后应该当晚说想再见吗|收到暗示但不确定，应该直接问吗|表白时照着手机念，算用心吗|约会地点总让对方选，算体贴吗|被放鸽子后还要给第二次机会吗|纪念日要不要提前提醒对方",
    ),
    (
        "用一句大胆的电影台词，把「我想你」藏进去|对着空气演一段只差一厘米的吻戏|用低声耳语和直白告白分别说一次「今晚别急着走」|演出暧昧对象发来深夜邀约时的三种反应|把「能再靠近一点吗」说出三种不同的心情|用最撩人的语气读一段普通的菜单|编一条有点脸红但不会冒犯人的开场白|给一个虚构的恋人留一句让人心跳的晚安",
        "让一个人笑着说出「太会了」|找个机会用耳语说出一句电影台词|引导大家为暧昧选一种颜色|让某人主动聊到约会时的香气|用三次眼神变化演出心动|把「再近一点」巧妙放进故事里|让别人主动说出「心跳」|让人给一封情书取个大胆的标题|让一位玩家夸夸自己的声音|让一个人说出「我愿意」作为电影台词|轻声说出一句双关语，让人听出来|让大家猜一个不说出口的浪漫动作",
        "能把一句普通的晚安说成邀请|会为喜欢的人重新学一支舞|最会在暧昧时反客为主|会主动问「我可以吻你吗」|能把调情说得像念诗|会在快要牵手时先脸红|最会用沉默制造心动|会把暗恋演得像偶遇",
        "第一次约会结束前主动提出接吻，会太早吗|暧昧期是否应该聊清楚彼此的期待|把一次心动藏成多年的秘密，值得吗|主动告白后可以当天反悔吗|暧昧对象突然用亲昵称呼，是好信号吗|约会中途感觉不对，应该当场说清吗",
    ),
]
GESTURES = "摸一下耳垂 轻点桌面两下 假装整理袖口 左手托腮 眨两下眼 双手比个心 食指画个圈 轻轻点头两次".split()
BAN = "然后 真的 就是 感觉 今天 可以 我们 有点 喜欢 非常 一起 哈哈 明天 可能 因为 但是 其实 知道 什么 还是".split()


def require(ok, message="这一步已经结束，请查看最新进度", status=409):
    if not ok:
        raise Invalid(message, status)


def nickname():
    name = unicodedata.normalize("NFKC", field("nickname")).strip()
    require(1 <= len(name) <= 16 and all(c.isalnum() or c in "_-·" for c in name),
            "房间昵称限 1 至 16 个字，可用汉字、字母、数字、下划线、短横线和间隔号", 400)
    return name


def rules():
    cfg = {k: g.body.get(k, v) for k, v in DEFAULTS.items()}
    require(all(type(cfg[k]) is type(v) for k,v in DEFAULTS.items()) and
            cfg["game"] in GAMES and cfg["capacity"] in range(minimum(cfg),16 if cfg["game"]=="trial" else 21) and
            cfg["deck"] in (*PACKS, "mix") and cfg["teams"] in ("solo","random","pairs") and
            cfg["seconds"] in (30,45,60,90,120) and cfg["rounds"] in range(1,13) and
            cfg["heat"] in range(3), "请检查游戏、人数和回合设置", 400)
    return cfg


def minimum(cfg):
    return 3 if cfg["game"] in ("spy","signal","likely","trial") else 2


def add_player(room, name, token):
    players = room["players"]
    require(len(players) < room["settings"]["capacity"], "房间已满")
    name_key = digest("room-name:" + room["code"], name.casefold()).hex()
    require(not any(p.get("nameKey") == name_key or p.get("name","").casefold()==name.casefold()
                    for p in players.values()),
            "房间里已有这个昵称，请换一个")
    ceiling = g.body.get("ceiling", room["settings"]["heat"] if not players else 0)
    require(type(ceiling) is int and ceiling in range(3),"请选择可接受的最高热度",400)
    pid = secrets.token_hex(6)
    room["serial"] += 1
    alias = f'玩家 {room["serial"]:02d}' if room["settings"]["anonymous"] else name
    players[pid] = dict(nameKey=name_key, label=alias, auth=token, score=0, chips=START_COINS, team=0, ceiling=ceiling)
    return pid


def actor(room):
    auth = fingerprint(room["code"], request.cookies.get(cookie(room["code"]), ""))
    return next((pid for pid,p in room["players"].items() if hmac.compare_digest(p["auth"], auth)), None)


def cookie(code):
    return "__Secure-party-" + code


def fingerprint(code, raw):
    return digest("party-key:" + code, raw).hex()


def save(db, room):
    room["rev"] += 1
    db.execute("UPDATE party_rooms SET data=?,expires=? WHERE code=?",
               (json.dumps(room, ensure_ascii=False, separators=(",",":")), now()+TTL, room["code"]))


def load(db, code):
    require(isinstance(code, str) and re.fullmatch("[0-9]{6}", code), "请输入六位房间号", 400)
    row = db.execute("SELECT data FROM party_rooms WHERE code=? AND expires>?", (code, now())).fetchone()
    require(row, "房间不存在或已过期", 404)
    return json.loads(row[0])


def current(db, code):
    require(isinstance(code,str) and re.fullmatch("[0-9]{6}",code) and
            request.cookies.get(cookie(code)), "请先加入房间",403)
    room = load(db, code)
    pid = actor(room)
    require(pid, "请先加入房间", 403)
    return room, pid


def seated(room, pid, raw):
    response = jsonify(view(room, pid))
    response.set_cookie(cookie(room["code"]), raw, max_age=12*3600, httponly=True,
                        secure=True, samesite="Strict", path="/api/rooms/")
    return response


@bp.post("/create")
def create():
    throttle("party-create", 20, 600)
    cfg, name, raw = rules(), nickname(), secrets.token_urlsafe(32)
    with transaction() as db:
        db.execute("DELETE FROM party_rooms WHERE expires<=?", (now(),))
        for _ in range(20):
            code = str(100000 + secrets.randbelow(900000))
            if db.execute("INSERT OR IGNORE INTO party_rooms VALUES (?,?,?)",
                          (code, "{}", now()+TTL)).rowcount:
                break
        else:
            raise Invalid("房间暂时已满，请稍后再试", 503)
        room = dict(code=code, players={}, settings=cfg, rev=0, serial=0, round=0, phase="lobby",
                    deadline=0, history=[], used={})
        room["host"] = pid = add_player(room, name, fingerprint(code,raw))
        save(db, room)
        return seated(room, pid, raw)


@bp.post("/join")
def join():
    throttle("party-join", 40, 600)
    code = field("code")
    with transaction() as db:
        room = load(db,code)
        pid = actor(room)
        if pid:
            return jsonify(view(room,pid))
        require(room["phase"] == "lobby", "游戏进行中，请等房主开启新局")
        raw = secrets.token_urlsafe(32)
        pid = add_player(room, nickname(), fingerprint(code,raw))
        save(db, room)
        return seated(room,pid,raw)


@bp.get("/qr")
def qr():
    code = request.args.get("code")
    current(connect(),code)
    origin = "https://" + request.host
    allowed = current_app.config.get("PUBLIC_ORIGIN", "")
    approved = {s.strip().rstrip("/") for s in allowed.split(",") if s.strip()}
    loopback = urlsplit(origin).hostname in {"127.0.0.1","localhost","::1"}
    require((origin in approved or (not approved and loopback))
            and request.headers.get("Origin",origin)==origin
            and request.headers.get("Sec-Fetch-Site") in (None,"none","same-origin"),
            "访问来源不正确", 403)
    try:
        import qrcode
    except ImportError:
        raise Invalid("暂时无法生成二维码，请分享邀请链接",503) from None
    out = io.BytesIO()
    qrcode.make(origin + "/rooms?code=" + code, box_size=7, border=4).save(out, format="PNG")
    return Response(out.getvalue(), mimetype="image/png",
                    headers={"Cross-Origin-Resource-Policy":"same-origin"})


def install(app):
    with app.app_context():
        connect().executescript("""
          CREATE TABLE IF NOT EXISTS party_rooms(
              code TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS party_expiry ON party_rooms(expires);
        """)
    app.register_blueprint(bp)


def draw(room, key, choices):
    used = room["used"].setdefault(key, [])
    fresh = [item for item in choices if item not in used]
    if not fresh:
        used.clear()
        fresh = list(choices)
    pick = secrets.choice(fresh)
    used.append(pick)
    return pick


def label(room, pid):
    return room["players"][pid]["label"]


def phase(room, name, prompt, choices, secrets_by_id=None, seconds=None):
    room["turn"] = room.get("turn",0) + 1
    room["phase"] = name
    room["deadline"] = now() + (seconds or room["settings"]["seconds"])
    if isinstance(choices, list):
        choices = {pid: choices for pid in room["players"]}
    room["task"] = dict(prompt=prompt, choices=choices, private=secrets_by_id or {}, answers={})


def players_menu(room, action, prefix="", exclude=()):
    return [[action, pid, prefix + label(room,pid)] for pid in room["players"] if pid not in exclude]


DONE = [["done", "", "我完成了"]]


def begin(room):
    cfg, ids = room["settings"], list(room["players"])
    require(len(ids) >= minimum(cfg), f"至少需要 {minimum(cfg)} 位玩家才能开始")
    if not room["round"]:
        # Do not reveal changes as each person joins. Commit the common ceiling
        # once, at start, and never raise it after departures or a rematch.
        cfg["heat"] = min(cfg["heat"], *(p.get("ceiling",0) for p in room["players"].values()))
        team_order = ids[:]
        if cfg["teams"] == "random":
            RNG.shuffle(team_order)
        for i,pid in enumerate(team_order):
            team = 0
            if cfg["teams"] == "random":
                team = i % 2 + 1
            elif cfg["teams"] == "pairs":
                team = min(i//2+1, len(ids)//2)
            room["players"][pid]["team"] = team
    room["round"] += 1
    deck = cfg["deck"]
    if deck == "mix":
        deck = draw(room,"decks",list(PACKS))
    pack, scenes, words, roles = PACKS[deck]
    scene = draw(room, "scene-"+deck, scenes.split())
    room["scene"] = pack + " · " + scene
    challenge, secret, likely, trial = [s.split("|") for s in HEATS[cfg["heat"]]]
    mood = ("自然地","带点暧昧地","用大胆的电影腔")[cfg["heat"]]
    game = cfg["game"]
    info = room["facts"] = {}
    actor_id = draw(room,"lead",ids)
    spotlight = label(room,actor_id)
    info["lead"] = actor_id
    if game == "auction":
        info["lot"] = draw(room,"challenge",challenge)
        if room["round"]>1:
            for p in room["players"].values():
                p["chips"] = min(START_COINS, p["chips"]+10)
        offers = {pid:[["bid",str(n),str(n)] for n in range(BID_STEP,p["chips"]+1,BID_STEP)]
                  for pid,p in room["players"].items() if p["chips"]}
        phase(room,"bid","本轮拍品 · "+info["lot"],offers)
    elif game == "secret":
        pool = list(secret)
        RNG.shuffle(pool)
        if len(ids)>len(pool):
            pool += ["在聊到“"+scene+"”时，"+s for s in challenge]
        phase(room,"play","融入这场聚会，悄悄完成手里的任务。别忘了回来报到。",
              DONE,{pid:pool[i] for i,pid in enumerate(ids)})
    elif game == "forbidden":
        words = dict(zip(ids, RNG.sample(BAN,len(ids))))
        opts = {p:DONE + [["report",p,"我说漏嘴了"]] + [
            ["report",other,label(room,other)+" · "+words[other]] for other in ids if other!=p
        ] for p in ids}
        phase(room,"play",f"{mood}聊聊“{scene}”最难忘的一幕。查看自己的禁词，留意别人有没有说漏嘴。",
              opts,{p:"你的禁词是「"+words[p]+"」。结束时选择完成、自报或指出一位说了禁词的玩家。" for p in ids})
    elif game == "masquerade":
        masks = RNG.sample(roles.split(),4)
        info["mask"] = secrets.choice(masks)
        cast = {pid:[["vote",m,m] for m in masks] for pid in ids}
        cast[actor_id] = [["done","","表演完毕"]]
        hidden={p:f"你是「{secrets.choice(roles.split())}」，与主角在{scene}偶遇。用这个身份向主角提一个问题。" for p in ids}
        hidden[actor_id]=f"你的身份是「{info['mask']}」。在{scene}，"+draw(room,"challenge",challenge)+"。接住其他玩家的提问，不要说出身份名。"
        phase(room,"vote",f"{spotlight} 来演，其他人以自己的秘密身份提问，猜猜主角面具下是谁。",cast,hidden)
    elif game == "king":
        numbers = [p for p in ids if p != actor_id]
        RNG.shuffle(numbers)
        info.update(numbers=numbers, decrees=RNG.sample(challenge,3))
        hidden = {p:f"你是 {i+1} 号，先别告诉别人。" for i,p in enumerate(numbers)}
        hidden[actor_id] = "你是国王！先选一道指令，再点一个神秘号码。"
        phase(room,"decree",f"本轮国王是 {spotlight}，正在挑选指令。",
              {actor_id:[["choose",str(i),text] for i,text in enumerate(info["decrees"])]}, hidden)
    elif game == "spy":
        common, rare = draw(room, "word-"+deck, words.split()).split(":")
        if secrets.randbelow(2):
            common,rare = rare,common
        info.update(common=common, rare=rare)
        phase(room,"vote",f"每个人{mood}用一句话描述自己的词，不要直接说出来。谁拿到了不同的词？",
              {p:players_menu(room,"vote",exclude=[p]) for p in ids},
              {p:"你的词是「"+(rare if p==actor_id else common)+"」。" for p in ids})
    elif game == "trial":
        # Everyone sees the same optional prompts. Never label a ballot with
        # the submitting player or preserve submission order in the public list.
        presets = [["preset",t+"？",t+"？"] for t in RNG.sample(trial,3)]
        phase(room,"ask","写一道能用赞成或反对回答的问题，或选一道现成题。",
              presets+[["ask","","匿名提交"]])
    elif game == "bomb":
        info.update(holder=actor_id, passes=0, played=[])
        phase(room,"play","",{},seconds=RNG.randint(cfg["seconds"]//2,cfg["seconds"]))
        pass_bomb(room, actor_id)
    elif game == "likely":
        phase(room,"vote","谁最有可能"+draw(room,"likely",likely)+"？",
              {p:players_menu(room,"vote",exclude=[p]) for p in ids})
    elif game == "bottle":
        phase(room,"write","写一封匿名漂流信 · "+draw(room,"bottle",[
            "把“"+scene+"”变成一句电影台词。","给今天的陌生朋友一句鼓励。",
            "写下你在“"+scene+"”最想听到的一句话。","给今晚的相遇写一句开场白。",
            ("分享一件能让你笑出来的小事。","写一句让人心跳的开场白。","写下一封大胆但不冒犯的匿名情书。")[cfg["heat"]]]),
              [["send","","投进海里"]])
    elif game == "signal":
        agent = secrets.choice([p for p in ids if p != actor_id])
        gesture = draw(room,"gestures",GESTURES)
        info.update(agent=agent,gesture=gesture)
        hidden = {p:"你是掩护者。发现有人重复做动作时，悄悄模仿一次。" for p in ids}
        hidden[agent] = "你是发令者。聊天时悄悄重复这个动作两次："+gesture+"。"
        hidden[actor_id] = "你是猎人。秘密暗号是「"+gesture+"」。找出最先重复这个动作、带动别人模仿的玩家。"
        phase(room,"hunt",f"围绕“{scene}”{mood}聊天。{spotlight} 来找出发令者。",
              {p:(players_menu(room,"vote",exclude=[p]) if p==actor_id else DONE) for p in ids}, hidden)
    elif game == "captain":
        info.update(commands=RNG.sample(challenge,2),target=1+secrets.randbelow(99))
        phase(room,"guess","我藏了一个 1 到 99 的整数。谁猜得最近，今晚就听谁的！",
              [["guess","","提交猜测"]],seconds=min(30,cfg["seconds"]))
    info["opening"] = room["task"]["prompt"]


def pass_bomb(room, new_holder):
    info, task = room["facts"], room["task"]
    info["holder"] = new_holder
    room["turn"] += 1
    prompts = HEATS[room["settings"]["heat"]][0].split("|")
    task.update(prompt=label(room,new_holder)+" 拿到了炸弹！\n"+draw(room,"challenge",prompts),
                choices={new_holder:players_menu(room,"pass","传给 ",[new_holder])})


def result(room, message, scores=None):
    added = []
    for pid, points in (scores or {}).items():
        if points and pid in room["players"]:
            room["players"][pid]["score"] += points
            added.append([label(room,pid),points])
    room["history"].insert(0,dict(round=room["round"], title=room["facts"]["opening"],
                                  message=message, awards=added))
    room.update(deadline=0,phase="result", turn=room["turn"]+1)
    room.pop("task",None)
    room.pop("facts",None)


def finish_stage(room):
    game = room["settings"]["game"]
    stage = room["phase"]
    info = room["facts"]
    lead = info["lead"]
    raw = room["task"]["answers"]
    active = {p:v for p,v in raw.items() if v[0]!="skip"}
    votes = {p:v[1] for p,v in active.items()}
    if game == "bomb":
        holder = info["holder"]
        return result(room,f'时间到，炸弹停在 {label(room,holder)} 手里！共传递 {info["passes"]} 次。',
                      {p:1 for p in info["played"] if p != holder})
    if game=="forbidden" and stage=="perform":
        return result(room, f"触发禁词挑战 {len(info['hits'])} 人，完成 {len(active)} 人。",info["scores"])
    if not active:
        return result(room,"本轮没有有效回应，大家都可以轻松跳过。")
    if stage == "perform":
        if game == "auction":
            points = 2+info["price"]//20
            return result(room,f'{label(room,info["winner"])} 以 {info["price"]} 枚心币成交，完成挑战！',
                          {info["winner"]:points})
        if game == "king":
            return result(room,f'{info["number"]} 号完成了国王指令。',{info["subject"]:2,lead:1})
        return result(room, f'队长 {label(room,info["captain"])} 带队，{len(active)} 人完成了挑战。',
                      {p:1 for p in active})
    if game == "auction":
        price = max(map(int,votes.values()))
        winner = secrets.choice([pid for pid,n in votes.items() if int(n)==price])
        room["players"][winner]["chips"] -= price
        info.update(price=price,winner=winner)
        return phase(room,"perform",f'{label(room,winner)} 以 {price} 枚心币拍下挑战！\n'+info["lot"],
                     {winner:DONE})
    if game == "secret":
        return result(room,f"{len(active)} 位玩家完成了自己的秘密任务。任务内容仍然保密。",{p:1 for p in active})
    if game == "forbidden":
        reports = Counter(v for v in votes.values() if v)
        hits = [p for p,n in reports.items() if p in active and (n>=len(room["players"])//2 or votes[p]==p)]
        scores = {p:1 for p in active if p not in hits}
        if not hits:
            return result(room,"本轮没有人达到触发票数。",scores)
        info.update(hits=hits,scores=scores)
        extra=draw(room,"challenge",HEATS[room["settings"]["heat"]][0].split("|"))
        return phase(room,"perform","、".join(label(room,p) for p in hits)+" 触发禁词挑战！\n"+extra,
                     {p:DONE for p in hits})
    if game == "masquerade":
        if lead not in active:
            return result(room,"表演者本轮休息，不计分。")
        scores = {p:1 for p,v in votes.items() if v == info["mask"]}
        correct = len(scores)
        if correct:
            scores[lead] = 2
        return result(room,f'面具下是「{info["mask"]}」，{correct} 人猜对！',scores)
    if game == "king":
        if stage=="decree":
            info["command"] = info["decrees"][int(votes[lead])]
            hidden = {p:f"你是 {i+1} 号，先别告诉别人。" for i,p in enumerate(info["numbers"])}
            info["opening"] = "国王 "+label(room,lead)+" 的指令 · "+info["command"]
            return phase(room,"choose",info["opening"]+"。请国王点号。",
                         {lead:[["choose",str(i),f"{i} 号"] for i in range(1,len(info["numbers"])+1)]}, hidden)
        number = int(votes[lead])
        pid = info["numbers"][number-1]
        info.update(number=number,subject=pid)
        return phase(room,"perform",f'国王点中了 {number} 号 · '+info["command"],
                     {pid:DONE},{pid:"就是你！可以接下任务，也可以直接跳过。"})
    if game == "trial":
        if stage=="ask":
            questions = list(dict.fromkeys(votes.values()))
            RNG.shuffle(questions)
            info["questions"] = questions
            return phase(room,"poll","匿名选题 · 你最想听大家讨论哪道题？",
                         [["vote",str(i),text] for i,text in enumerate(questions)])
        if stage=="poll":
            counts=Counter(votes.values())
            best=max(counts.values())
            tied=[key for key,n in counts.items() if n==best]
            winner=info.pop("questions")[int(secrets.choice(tied))]
            info["opening"] = f"匿名入选 · {best} 票 · "+winner
            tag="并列抽签入选" if len(tied)>1 else "最高票匿名提问"
            return phase(room,"vote",f"{tag} · {best} 票\n"+winner,
                         [["vote","yes","赞成"],["vote","no","反对"],["vote","maybe","要看情况"]])
        counts = Counter(votes.values())
        msg = "  ·  ".join(f"{word} {counts[v]} 票" for v,word in
                           [("yes","赞成"),("no","反对"),("maybe","要看情况")])
        return result(room,msg,{p:1 for p in active})
    if game == "bottle":
        if stage == "write":
            if len(active)<2:
                return result(room,"漂流瓶不足两只，本轮不交换。")
            order = list(active)
            RNG.shuffle(order)
            senders = dict(zip(order,order[1:]+order[:1]))
            info["senders"] = senders
            options = [["reply",word,word] for word in ["会心一笑","有点心动","谢谢你的信"]]
            return phase(room,"read","收到一只匿名漂流瓶。读过后选一句回音，只有寄信人会收到。",
                         {p:options for p in order},{p:votes[s] for p,s in senders.items()})
        room["receipts"] = {info["senders"][pid]:v for pid,v in votes.items()}
        return result(room,f"收到 {len(votes)} 份匿名回音。原信已经收起。",{p:1 for p in active})
    if game == "signal":
        if lead not in active:
            return result(room,"猎人本轮没有指认。")
        hit = votes[lead] == info["agent"]
        who = lead if hit else info["agent"]
        return result(room,f'发令者是 {label(room,info["agent"])}，暗号是「{info["gesture"]}」。'+
                      ("猎人猜对了！" if hit else "成功躲过猎人。"),{who:2})
    if game == "captain" and stage == "choose":
        choice = votes[info["captain"]]
        info["opening"] += " · "+choice
        return phase(room,"perform","队长选定了这一项，请每个人都来试试。\n"+choice,DONE)
    if game == "captain" and stage=="guess":
        target=info["target"]
        nearest=min(abs(int(v)-target) for v in votes.values())
        tied=[pid for pid,v in votes.items() if abs(int(v)-target)==nearest]
        captain=info["captain"]=secrets.choice(tied)
        tie="，并列抽签胜出" if len(tied)>1 else ""
        info["opening"] = f"目标数字 {target}，{label(room,captain)} 猜了 {votes[captain]}{tie}"
        return phase(room,"choose",info["opening"]+"。新队长请选择任务！",
                     {captain:[["choose",c,c] for c in info["commands"]]})
    counts = Counter(votes.values())
    high = max(counts.values())
    winners = [p for p,v in counts.items() if v==high]
    if game == "captain":
        captain = info["captain"] = secrets.choice(winners)
        return phase(room,"choose",label(room,captain)+" 当选队长，正在为大家挑任务。",
                     {captain:[["choose",c,c] for c in info["commands"]]})
    if game == "spy":
        caught = winners == [lead]
        scores = ({pid:1 for pid,v in votes.items() if v==lead} if caught else ({lead:2} if lead in active else {}))
        return result(room,f'普通词「{info["common"]}」，异词「{info["rare"]}」。{label(room,lead)} '+
                      ("被找出来了！" if caught else "成功藏到最后。"),scores)
    return result(room,"、".join(label(room,p) for p in winners)+f" 获得最高的 {high} 票！",
                  {p:2 for p in winners})


def view(room, pid):
    """Always project a fresh response. Hidden roles, credentials and ballots stay server-side."""
    players = room["players"]
    task = room.get("task",{})
    answers, choices = task.get("answers",{}), task.get("choices",{})
    responded = pid in answers
    public_settings=dict(room["settings"])
    if not room["round"]:
        public_settings["heat"]=None
    return dict(code=room["code"],settings=public_settings,rev=room["rev"],me=pid,
                host=room["host"],players=[dict(id=p,label=v["label"],score=v["score"],
                chips=v["chips"] if p==pid else None,team=v["team"]) for p,v in players.items()],
                round=room["round"], turn=room.get("turn",0), phase=room["phase"],
                scene=room.get("scene",""),deadline=room["deadline"],now=now(),
                prompt=task.get("prompt",""),private=task.get("private",{}).get(pid,""),
                choices=[] if responded else choices.get(pid,[]), responded=responded,
                canSkip=pid in choices and not responded, replied=len(answers), expected=len(choices),
                receipt=room.get("receipts",{}).get(pid,""), history=room["history"])


def respond(room,pid,act):
    task = room["task"]
    opts = task["choices"]
    answers = task["answers"]
    require(pid in opts and pid not in answers)
    val = g.body.get("value","")
    require(type(val) is str and len(val)<=160, "请检查你的选择",400)
    if act in ("send","ask"):
        require(room["phase"]==("write" if act=="send" else "ask"))
        val = " ".join(val.split())
        canonical = unicodedata.normalize("NFKC",val)
        low = 4 if act=="ask" else 2
        require(low <= len(val) <= 60 and not re.search(r"[<>@:/]|[0-9]{5}|www\.|\.[a-z]{2}",canonical,re.I)
                and not any(unicodedata.category(c).startswith("C") for c in val),
                f"请写 {low} 至 60 字，勿含网址、联系方式或特殊标记",400)
        if act=="ask":
            require(any(c.isalnum() for c in val),"请写下完整的问题",400)
            val=val.rstrip("?？。！! ")+"？"
    elif act=="guess":
        require(room["phase"]=="guess" and re.fullmatch("[1-9][0-9]?",val),
                "请填 1 到 99 的整数",400)
    elif act!="skip":
        require(any(a==act and v==val for a,v,_ in opts[pid]),"本轮没有这个选项",400)
    if act=="pass":
        info = room["facts"]
        if pid not in info["played"]:
            info["played"].append(pid)
        info["passes"] += 1
        pass_bomb(room,val)
        return
    if room["settings"]["game"]=="bomb" and act=="skip":
        return result(room,"这次选择让炸弹熄火，本轮不计分。")
    answers[pid] = [act,val if act!="skip" else ""]
    if len(answers)==len(opts):
        finish_stage(room)


def expired(room):
    return bool(room["deadline"] and room["deadline"] <= now())


@bp.get("/state")
def state():
    code = request.args.get("code")
    db = connect()
    room,pid = current(db,code)
    if expired(room):
        with transaction() as db:
            room,pid = current(db,code)
            if expired(room):
                finish_stage(room)
                save(db,room)
    return jsonify(view(room,pid))


def leave(db, room, pid):
    room["players"].pop(pid)
    if not room["players"]:
        db.execute("DELETE FROM party_rooms WHERE code=?", (room["code"],))
    else:
        if pid==room["host"]:
            room["host"] = next(iter(room["players"]))
        if room["deadline"]:
            result(room,"有人离开了房间，本轮不计分。")
        if room["round"] and len(room["players"]) < minimum(room["settings"]):
            room["phase"] = "done"
        save(db,room)
    response = jsonify(left=True)
    response.delete_cookie(cookie(room["code"]),path="/api/rooms/",secure=True,httponly=True,samesite="Strict")
    return response


@bp.post("/act")
def act():
    throttle("party-action", 240, 60)
    code, action = field("code"),field("action")
    with transaction() as db:
        room,pid = current(db,code)
        if action=="leave":
            return leave(db,room,pid)
        if expired(room):
            finish_stage(room)
            save(db,room)
            return jsonify(view(room,pid))
        require(g.body.get("turn")==room.get("turn",0) and g.body.get("round")==room["round"])
        status = room["phase"]
        if action in ("start","next","settle","end","again","kick"):
            require(pid==room["host"],"只有房主可以操作",403)
            if action=="start":
                require(status=="lobby")
                begin(room)
            elif action=="kick":
                who = field("value")
                require(status=="lobby" and who in room["players"] and who!=pid)
                room["players"].pop(who)
            elif action=="next":
                require(status=="result")
                room.pop("receipts",None)
                if room["round"] >= room["settings"]["rounds"] or len(room["players"]) < minimum(room["settings"]):
                    room["phase"] = "done"
                    room["turn"] += 1
                else:
                    begin(room)
            elif action=="settle":
                require(room["deadline"] and room["settings"]["game"]!="bomb")
                finish_stage(room)
            elif action=="end":
                require(status not in ("lobby","done"))
                if room["deadline"]:
                    result(room,"房主提前结束了本局，本轮不计分。")
                room["phase"] = "done"
                room["turn"] += 1
            else:
                require(status=="done")
                room.update(round=0,phase="lobby",deadline=0,history=[],receipts={},scene="",
                            turn=room["turn"]+1,used={})
                for player in room["players"].values():
                    player.update(score=0,team=0,chips=START_COINS)
        else:
            require(room["deadline"])
            respond(room,pid,action)
        save(db,room)
        return jsonify(view(room,pid))
