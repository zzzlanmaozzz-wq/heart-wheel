"""Sixth-tier API and atomic migration tests using temporary SQLite files."""
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

from app import connect, create_app
from daily import _migrate_tiers
import test_daily as fixtures


class TierMigrationTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.config = dict(TESTING=True, DATA_DIR=folder.name, ADMIN_PATH="")
        self.path = Path(folder.name) / "heart.sqlite3"

    def seed_legacy(self):
        # Restore the two former column constraints on an otherwise current DB.
        schema = Path(__file__).with_name("schema.sql").read_text(encoding="utf8")
        clause = ("CHECK(tier BETWEEN 0 AND 5)\n"
                  "        CHECK(tier <> 5 OR topic IN ('sm','bdsm','spank','truth'))")
        self.assertEqual(schema.count(clause), 2)
        with closing(sqlite3.connect(self.path, isolation_level=None)) as db:
            db.execute("PRAGMA foreign_keys=ON")
            db.executescript(schema.replace(clause, "CHECK(tier BETWEEN 0 AND 4)"))
            db.executescript("""
                INSERT INTO users VALUES (7,'7234567','fixture',101),(8,'8234567','fixture',102);
                INSERT INTO nicknames VALUES (7,'小七','小七'),(8,'小八','小八');
                INSERT INTO pairs VALUES (8,7,1);
                INSERT INTO stats VALUES (8,'sm',2,0,202);
                INSERT INTO submissions(rowid,id,fingerprint,uid,text,topic,tier,created,changed,status)
                    VALUES (3,'p-one',x'11',7,'今晚一起去看看星星吧','sm',4,103,104,'approved'),
                           (9,'p-two',x'22',NULL,'今天最开心的事是什么','truth',0,105,106,'pending'),
                           (13,'p-three',x'33',8,'这是另一个测试用的问题','kiss',1,107,108,'rejected');
                INSERT INTO task_views VALUES ('p-one',x'1234'),('p-one',x'5678');
                INSERT INTO daily_tasks(rowid,id,uid,day,seq,source,topic,tier,text,drawn,
                                         progress,rating,note,version,finished)
                    VALUES (42,'task-A',8,'2026-01-01',0,'p-one','sm',4,'今晚一起去看看星星吧',
                            200,100,5,'个人笔记',2,202),
                           (46,'task-B',8,'2026-01-01',1,'local','bdsm',3,'本地测试题目',
                            211,70,NULL,'还在继续',1,NULL);
                INSERT INTO cheers VALUES ('task-A',7,'抱抱'),('task-B',7,'加油');
                CREATE INDEX retained_index ON daily_tasks(uid,tier);
                CREATE TABLE fixture_log (post TEXT);
                CREATE TRIGGER retained_trigger AFTER UPDATE OF status ON submissions
                  BEGIN INSERT INTO fixture_log VALUES (new.id); END;
            """)

    def snapshot(self):
        with closing(sqlite3.connect(self.path)) as db:
            return {table: db.execute(f"SELECT {fields} FROM {table} ORDER BY 1,2").fetchall()
                    for table, fields in (
                        ("users", "*"), ("pairs", "applicant,owner,accepted"), ("nicknames", "*"), ("stats", "*"),
                        ("submissions", "rowid,*"), ("daily_tasks", "rowid,*"),
                        ("task_views", "*"), ("cheers", "*"), ("fixture_log", "rowid,*"))}

    def assert_sixth_schema(self, db):
        self.assertEqual(db.execute("PRAGMA foreign_keys").fetchone()[0], 1)
        self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(db.execute("PRAGMA quick_check").fetchone()[0], "ok")
        for table in ("submissions", "daily_tasks"):
            sql = db.execute("SELECT sql FROM sqlite_master WHERE name=?", (table,)).fetchone()[0]
            self.assertIn("tier BETWEEN 0 AND 5", sql)
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("""INSERT INTO submissions VALUES
                ('bad',x'1234',NULL,'这是不能投给本档的内容','kiss',5,1,1,'pending')""")
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute("""INSERT INTO submissions VALUES
                ('bad',x'1234',NULL,'这是测试热度越界的内容','bdsm',6,1,1,'pending')""")

    def test_fresh_schema_and_restart_do_not_rebuild(self):
        app = create_app(self.config)
        with app.app_context():
            db = connect()
            self.assert_sixth_schema(db)
            version = db.execute("PRAGMA schema_version").fetchone()[0]
        with create_app(self.config).app_context():
            db = connect()
            self.assert_sixth_schema(db)
            self.assertEqual(db.execute("PRAGMA schema_version").fetchone()[0], version)

    def test_upgrade_preserves_content_dependencies_and_real_cascades(self):
        self.seed_legacy()
        before = self.snapshot()
        with ThreadPoolExecutor(max_workers=2) as pool:
            apps = list(pool.map(create_app, [self.config, self.config]))
        self.assertEqual(self.snapshot(), before)
        with apps[0].app_context():
            db = connect()
            self.assert_sixth_schema(db)
            schemas = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
            self.assertTrue({"moderation_queue", "publication_order", "daily_source",
                             "daily_recent", "user_posts", "retained_index"} <= schemas)
            version = db.execute("PRAGMA schema_version").fetchone()[0]
            _migrate_tiers()
            self.assertEqual(db.execute("PRAGMA schema_version").fetchone()[0], version)
            db.execute("UPDATE submissions SET status='approved' WHERE id='p-two'")
            self.assertEqual(db.execute("SELECT post FROM fixture_log").fetchone()[0], "p-two")
            db.execute("UPDATE submissions SET tier=5 WHERE id='p-one'")
            db.execute("UPDATE daily_tasks SET tier=5 WHERE id='task-A'")
            with self.assertRaises(sqlite3.IntegrityError):
                db.execute("UPDATE daily_tasks SET topic='massage' WHERE id='task-A'")
            db.execute("DELETE FROM submissions WHERE id='p-one'")
            self.assertEqual(db.execute("SELECT count(*) FROM task_views").fetchone()[0], 0)
            db.execute("DELETE FROM daily_tasks WHERE id='task-A'")
            self.assertEqual(db.execute("SELECT task FROM cheers").fetchone()[0], "task-B")
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_rollback_after_first_rebuild_and_recover_on_next_boot(self):
        self.seed_legacy()
        before = self.snapshot()
        with closing(sqlite3.connect(self.path, isolation_level=None)) as db:
            db.execute("CREATE TABLE _tier6_daily_tasks (sentinel TEXT)")
        with self.assertRaisesRegex(sqlite3.OperationalError, "already exists"):
            create_app(self.config)
        self.assertEqual(self.snapshot(), before)
        with closing(sqlite3.connect(self.path, isolation_level=None)) as db:
            for table in ("submissions", "daily_tasks"):
                ddl = db.execute("SELECT sql FROM sqlite_master WHERE name=?", (table,)).fetchone()[0]
                self.assertIn("tier BETWEEN 0 AND 4", ddl)
            self.assertIsNone(db.execute("SELECT name FROM sqlite_master WHERE name='_tier6_submissions'").fetchone())
            db.execute("DROP TABLE _tier6_daily_tasks")
        with create_app(self.config).app_context():
            self.assert_sixth_schema(connect())
        self.assertEqual(self.snapshot(), before)

    def test_orphaned_reference_aborts_before_commit_and_restores_enforcement(self):
        self.seed_legacy()
        with closing(sqlite3.connect(self.path, isolation_level=None)) as db:
            db.execute("PRAGMA foreign_keys=OFF")
            db.execute("INSERT INTO task_views VALUES ('missing',x'00')")
        before = self.snapshot()
        from flask import Flask
        app = Flask(__name__)
        app.config.update(self.config)
        with app.app_context():
            try:
                with self.assertRaisesRegex(RuntimeError, "Foreign key check"):
                    _migrate_tiers()
                db = connect()
                self.assertFalse(db.in_transaction)
                self.assertEqual(db.execute("PRAGMA foreign_keys").fetchone()[0], 1)
                self.assertEqual(db.execute("SELECT count(*) FROM sqlite_master WHERE type='table' "
                                            "AND sql LIKE '%tier BETWEEN 0 AND 4%'").fetchone()[0], 2)
            finally:
                connect().close()
        self.assertEqual(self.snapshot(), before)


class SixthTierApiTest(unittest.TestCase):
    def setUp(self):
        # Reuse the regular integration fixture without rediscovering its test cases.
        self.api = fixtures.DailyTest()
        self.addCleanup(self.api.doCleanups)
        self.api.setUp()

    def test_sixth_submission_scope_and_shared_account_quota(self):
        api = self.api
        user = api.register("53001", "第六档")
        api.submit(api.guest, "普通问题", "truth", tier=4)
        api.submit(api.guest, "需登录", "truth", tier=5, status=401)
        api.submit(user, "不适用的主题", "hug", tier=5, status=400)
        api.submit(user, "热度越界", "truth", tier=6, status=400)
        for topic in ("truth", "sm", "spank"):
            api.submit(user, topic, topic, tier=5)
        api.submit(user, "再来一次", "bdsm", tier=5, status=429)
        api.submit(user, "常规问题", "truth", tier=3)
        self.assertEqual(api.request(user, "daily")["posted"], 3)
        api.clock += 1
        api.submit(user, "新的一天", "bdsm", tier=5)
        own = api.request(user, "daily/mine")
        self.assertEqual(own["posted"], 1)
        self.assertEqual({r["topic"] for r in own["items"] if r["tier"] == 5},
                         {"sm", "bdsm", "spank", "truth"})
        self.assertEqual(api.request(api.guest, "submissions")["items"], [])

    def test_only_approved_sixth_truth_enters_daily_pool(self):
        api = self.api
        author = api.register("53101", "投稿人")
        reader = api.register("53102", "读者")
        mixed = api.register("53103", "体验者")
        api.submit(author, "普通真心话", "truth", tier=4)
        api.submit(author, "字母圈真心话", "truth", tier=5)
        posts = {row["tier"]: row["id"] for row in api.request(author, "daily/mine")["items"]}
        api.moderate(posts[4])
        queue = api.request(api.admin, fixtures.ADMIN + "posts")
        self.assertEqual([(r["id"], r["tier"]) for r in queue["items"]], [(posts[5], 5)])
        api.draw(reader, 400, kind="community", tier=5)
        api.moderate(posts[5])
        published = api.request(api.guest, "submissions")["items"]
        self.assertEqual({r["tier"] for r in published}, {4, 5})
        api.draw(author, 400, kind="community", tier=5)
        for tier in range(5):
            api.draw(reader, 400, kind="community", tier=tier)
        card = api.draw(reader, kind="community", tier=5)["tasks"][0]
        self.assertEqual((card["tier"], card["topic"], card["community"]), (5, "truth", True))
        with patch("daily.secrets.randbelow", return_value=0):
            self.assertEqual(api.draw(mixed, kind="mix", tier=5)["tasks"][0]["text"], card["text"])
        api.moderate(posts[5], "rejected", "approved")
        self.assertTrue(api.request(reader, "daily")["tasks"][0]["withdrawn"])

    def test_exclusive_daily_kind_and_heat_filtering(self):
        api = self.api
        reader = api.register("53201", "测试玩家")
        # Seed deterministic local cards so this test also runs during bank generation.
        api.app.extensions["sm_bank"] = [
            dict(id=f"local-{topic}-{tier}", topic=topic, tier=tier, text=f"{topic} {tier}")
            for topic in ("sm", "truth", "bdsm", "spank", "kiss") for tier in (4, 5)]
        api.draw(reader, 400, kind="mix", tier=6)
        previous = None
        for kind, tier in (("bdsm", 5), ("spank", 5), ("mix", 5), ("mix", 4)):
            card = api.draw(reader, previous=previous, kind=kind, tier=tier)["tasks"][-1]
            self.assertEqual(card["tier"], tier)
            allowed = {kind} if kind != "mix" else ({"sm", "truth"} if tier == 5 else set(fixtures.TOPICS))
            self.assertIn(card["topic"], allowed)
            previous = card["id"]


if __name__ == "__main__":
    unittest.main()
