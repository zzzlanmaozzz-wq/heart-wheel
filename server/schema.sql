PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS secrets (
    name TEXT PRIMARY KEY,
    value BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    qq TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created INTEGER NOT NULL
);
-- These rows must survive account deletion, session expiry and cleanup.
CREATE TABLE IF NOT EXISTS registrations (
    ip BLOB PRIMARY KEY,
    successes INTEGER NOT NULL CHECK (successes BETWEEN 1 AND 3)
);
CREATE TABLE IF NOT EXISTS sessions (
    token BLOB PRIMARY KEY,
    uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY,
    ip BLOB NOT NULL,
    answer BLOB NOT NULL,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS challenge_expiry ON challenges(expires);
CREATE TABLE IF NOT EXISTS captcha_images (
    id TEXT PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE,
    png BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
    bucket BLOB NOT NULL,
    at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_window ON attempts(bucket, at);
CREATE INDEX IF NOT EXISTS rate_expiry ON attempts(at);
CREATE TABLE IF NOT EXISTS invites (
    owner INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    code BLOB UNIQUE NOT NULL,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS invite_expiry ON invites(expires);
-- The player who enters the code makes the request. Its owner must approve.
CREATE TABLE IF NOT EXISTS pairs (
    applicant INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    owner INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted IN (0, 1)),
    CHECK (applicant != owner)
);
CREATE TABLE IF NOT EXISTS stats (
    uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game TEXT NOT NULL,
    rounds INTEGER NOT NULL,
    wins INTEGER NOT NULL,
    last INTEGER NOT NULL,
    PRIMARY KEY(uid, game)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS events (
    uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event BLOB NOT NULL,
    PRIMARY KEY(uid, event)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS progress (
    uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY(uid, key)
) WITHOUT ROWID;
-- Additive moderation migration. No recreation or rewriting of player data.
CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    fingerprint BLOB UNIQUE NOT NULL,
    uid INTEGER REFERENCES users(id) ON DELETE SET NULL,
    text TEXT NOT NULL CHECK(length(text) BETWEEN 8 AND 160),
    topic TEXT NOT NULL,
    tier INTEGER NOT NULL CHECK(tier BETWEEN 0 AND 5)
        CHECK(tier <> 5 OR topic IN ('sm','bdsm','spank','truth')),
    created INTEGER NOT NULL,
    changed INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected'))
);
CREATE INDEX IF NOT EXISTS moderation_queue ON submissions(status, created DESC, id DESC);
CREATE INDEX IF NOT EXISTS publication_order ON submissions(status, changed DESC, id DESC);
CREATE TABLE IF NOT EXISTS admin_sessions (
    token BLOB PRIMARY KEY,
    identity BLOB NOT NULL,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_expiry ON admin_sessions(expires);

-- Names are separate so an existing account can sign in before choosing a name.
CREATE TABLE IF NOT EXISTS nicknames (
    uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display TEXT NOT NULL,
    normalized TEXT UNIQUE NOT NULL
);
CREATE INDEX IF NOT EXISTS user_posts ON submissions(uid,created DESC);
CREATE TABLE IF NOT EXISTS task_views (
    post TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    viewer BLOB NOT NULL,
    PRIMARY KEY(post,viewer)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_tasks (
    id TEXT PRIMARY KEY,
    uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    seq INTEGER NOT NULL CHECK(seq BETWEEN 0 AND 3),
    source TEXT NOT NULL,
    topic TEXT NOT NULL,
    tier INTEGER NOT NULL CHECK(tier BETWEEN 0 AND 5)
        CHECK(tier <> 5 OR topic IN ('sm','bdsm','spank','truth')),
    text TEXT NOT NULL,
    drawn INTEGER NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
    rating INTEGER CHECK(rating BETWEEN 1 AND 5),
    note TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 0,
    finished INTEGER,
    UNIQUE (uid,day,seq),
    UNIQUE (uid,day,source)
);
CREATE INDEX IF NOT EXISTS daily_source ON daily_tasks(source);
CREATE INDEX IF NOT EXISTS daily_recent ON daily_tasks(uid,drawn DESC);
CREATE TABLE IF NOT EXISTS cheers (
    task TEXT PRIMARY KEY REFERENCES daily_tasks(id) ON DELETE CASCADE,
    sender INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reaction TEXT NOT NULL
);

