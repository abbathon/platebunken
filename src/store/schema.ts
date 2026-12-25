/**
 * The approved set, as a schema.
 *
 * ARCHITECTURE.md §5 calls the approval gate "an architectural boundary, not a setting",
 * and PRODUCT.md principle 2 says nothing the child has memorised ever moves. Both are
 * enforced here, in the database, by triggers — not in application code. A rule that lives
 * only in a function is a rule a future code path can walk around.
 *
 * Migrations are ordered and applied by `PRAGMA user_version`. Never edit a shipped entry;
 * append a new one. The crate's positions are the child's only index into his music, and a
 * migration that renumbers them destroys the product for him.
 */
export const MIGRATIONS: readonly string[] = [
  /* v1 ─────────────────────────────────────────────────────────────────── */ `
  -- Who the crate is for. There is one today. There is a second child, seven years older,
  -- and retrofitting this column after positions exist would mean renumbering them — which
  -- the triggers below correctly refuse. So it exists now, unused by the UI.
  --
  -- Ids are opaque and labels come from the environment: no child's name reaches this repo.
  CREATE TABLE profile (
    id          TEXT PRIMARY KEY,
    label       TEXT NOT NULL,
    created_at  TEXT NOT NULL
  ) STRICT;

  -- Everything we know about, approved or not. Not the crate.
  CREATE TABLE album (
    uri             TEXT PRIMARY KEY,   -- the MA handle we actually play
    provider        TEXT NOT NULL,
    item_id         TEXT NOT NULL,
    -- Artist and title are not decoration. A library:// uri is a row id in Music Assistant's
    -- own database; if that library is ever rebuilt, the uri is gone and only these can
    -- re-resolve the album. Losing an approved album silently is worse than any duplicate.
    artist          TEXT NOT NULL,
    title           TEXT NOT NULL,
    year            INTEGER,
    mbid            TEXT,               -- the only provider-independent identity, when known
    -- Null means no artwork, which in a cover-art interface means an invisible album.
    -- Counted, not hidden: it is what the beets pass in ARCHITECTURE.md §5 exists to fix.
    cover_proxy_id  TEXT,
    -- NULL = unknown. Absent is NOT clean (docs/research/03). The CHECK keeps the three
    -- states distinct so no one can collapse unknown into false.
    explicit        INTEGER CHECK (explicit IN (0, 1)),
    first_seen      TEXT NOT NULL
  ) STRICT;

  -- The review queue. One album can arrive from several sources; each is its own row, so a
  -- rejection from one source does not erase the fact that another source also found it.
  CREATE TABLE candidate (
    uri           TEXT NOT NULL REFERENCES album(uri),
    source        TEXT NOT NULL CHECK (source IN ('seed','similar','chart','request')),
    source_detail TEXT,
    suggested_at  TEXT NOT NULL,
    decided_at    TEXT,
    decision      TEXT CHECK (decision IN ('approved','rejected')),
    PRIMARY KEY (uri, source)
  ) STRICT;

  -- Advisory annotations. ARCHITECTURE.md §5: "Annotations are advisory. Nothing is ever
  -- auto-rejected." Burzum's Metal Archives themes read "Mythology, Folklore, Odalism" —
  -- the most notorious case in the genre passes every automated theme filter. Flags sort
  -- the queue. A person decides.
  CREATE TABLE flag (
    uri    TEXT NOT NULL REFERENCES album(uri),
    kind   TEXT NOT NULL,
    detail TEXT,
    source TEXT NOT NULL,
    PRIMARY KEY (uri, kind)
  ) STRICT;

  -- THE CRATE. Append-only, per profile.
  --
  -- position is assigned at RELEASE, not at approval, because the new shelf trickles: a
  -- dozen albums approved at once still arrive one at a time, so there is nearly always a
  -- reason to walk over and look (§4.1). Until released, position is NULL and the album is
  -- approved but not yet in the crate. Positions are 0-based; page = position / 9.
  --
  -- withdrawn_at, never DELETE. If the parent takes an album back, its slot stays empty
  -- forever rather than letting the rest of the crate flow up into it. An empty slot costs
  -- one tile. Re-flowing costs every position the child has memorised after it.
  CREATE TABLE approved (
    profile_id   TEXT NOT NULL REFERENCES profile(id),
    uri          TEXT NOT NULL REFERENCES album(uri),
    approved_at  TEXT NOT NULL,
    position     INTEGER,
    released_at  TEXT,
    withdrawn_at TEXT,
    PRIMARY KEY (profile_id, uri)
  ) STRICT;

  CREATE UNIQUE INDEX approved_position ON approved(profile_id, position);
  CREATE INDEX approved_unreleased ON approved(profile_id, approved_at) WHERE position IS NULL;
  CREATE INDEX candidate_pending ON candidate(suggested_at) WHERE decision IS NULL;

  -- Principle 2, as a constraint. A position may be filled once, from NULL, and after that
  -- it is immutable for the life of the database.
  CREATE TRIGGER approved_position_set_once
  BEFORE UPDATE OF position ON approved
  WHEN OLD.position IS NOT NULL AND (NEW.position IS NULL OR NEW.position <> OLD.position)
  BEGIN
    SELECT RAISE(ABORT, 'crate is append-only: a released position never changes');
  END;

  CREATE TRIGGER approved_identity_frozen
  BEFORE UPDATE OF profile_id, uri ON approved
  WHEN NEW.profile_id <> OLD.profile_id OR NEW.uri <> OLD.uri
  BEGIN
    SELECT RAISE(ABORT, 'crate is append-only: a slot never changes album or owner');
  END;

  CREATE TRIGGER approved_never_deleted
  BEFORE DELETE ON approved
  BEGIN
    SELECT RAISE(ABORT, 'crate is append-only: withdraw sets withdrawn_at, it does not delete');
  END;
  `,

  /* v2 ─────────────────────────────────────────────────────────────────── */ `
  -- The number line (§4.2), and the uri that starts a record part-way through.
  --
  -- These are cached from Music Assistant, not owned here. The alternative was to ask MA
  -- for an album's tracks when the child opens it, and that fails exactly when §10 says it
  -- must not: MA unreachable is supposed to mean "sleepy crate, covers from cache", and a
  -- track list fetched on open would turn it into an album that opens onto nothing.
  --
  -- Unlike a crate position, a track row is NOT append-only. A re-tag can renumber an
  -- album, and freezing the first answer would mean the number line permanently disagreeing
  -- with what actually plays. Positions are what the child memorises; track numbers belong
  -- to the record.
  CREATE TABLE track (
    album_uri TEXT NOT NULL REFERENCES album(uri) ON DELETE CASCADE,
    n         INTEGER NOT NULL,
    title     TEXT NOT NULL,
    -- play_media's documented start_item parameter. NULL falls back to playing the album and
    -- jumping, which is two commands and a brief burst of the wrong track.
    uri       TEXT,
    PRIMARY KEY (album_uri, n)
  ) STRICT;

  -- Every play, appended. The *recent* and *most-played* shelves are built from this and
  -- from nothing else — there is no separate tracking, because what he played is what he
  -- played. Before this table the two shelves lived in page memory and reset on reload,
  -- which on a kiosk that reboots nightly meant they were empty every morning.
  --
  -- A log, not a counter: a counter cannot answer "recent", and it cannot be recomputed if
  -- the shelf rules ever change. Rows are small and a four-year-old is not high-volume.
  CREATE TABLE play (
    profile_id TEXT NOT NULL REFERENCES profile(id),
    uri        TEXT NOT NULL REFERENCES album(uri),
    played_at  TEXT NOT NULL
  ) STRICT;

  CREATE INDEX play_recent ON play(profile_id, played_at DESC);
  CREATE INDEX play_album  ON play(profile_id, uri);
  `,

  /* v3 ─────────────────────────────────────────────────────────────────── */ `
  -- WHICH track he chose, not just which album.
  --
  -- Null for rows written before this column existed, and null is not zero: an unknown track
  -- must not be counted as track 1 and quietly invent a favourite nobody played.
  --
  -- This counts DELIBERATE choices only. Nothing here knows that track 2 started when track 1
  -- ended, because the server does not follow the queue yet. That turns out to be the better
  -- signal for a favourite: a track that played because it came next is not a track he loves,
  -- and a four-year-old who walks back to the screen to press 7 again is telling you something
  -- that autoplay never could. When the queue subscription lands, auto-advanced plays should
  -- be recorded DISTINCTLY rather than folded in here.
  ALTER TABLE play ADD COLUMN track_n INTEGER;

  -- Settings that outlive a reboot.
  --
  -- Until now every setting lived in page memory, so a kiosk that reboots nightly forgot the
  -- theme, the language and the numeral face every morning — and the speaker the parent chose
  -- reverted on every redeploy, which with a container is often.
  --
  -- Deliberately NOT here: VOLUME_CEILING. It is a hearing-safety limit set from an SPL
  -- measurement at the pillow (PRODUCT.md), so it belongs to the deployment and not to a
  -- screen behind a four-digit gate that stops a four-year-old and nobody else. It stays in
  -- the environment and the settings screen shows it read-only.
  --
  -- Values are JSON so a setting can be a number, a flag or an object without a second table
  -- and without every reader guessing at a string.
  CREATE TABLE setting (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  `,

  /* v4 ─────────────────────────────────────────────────────────────────── */ `
  -- A cache for the curation worker, and ONLY a cache.
  --
  -- Every row here can be deleted and refetched. Nothing the parent decided lives in this
  -- table, nothing the child sees depends on it, and no invariant is defended by it — which
  -- is why it is one loose key-value table rather than a modelled one. The things it holds
  -- are answers from three services that must not be asked again on every run:
  --
  --   artist_mbid  an artist name -> its MusicBrainz id. MusicBrainz asks for no more than
  --                one request per second, and the crate's artists do not change hourly.
  --   similar      an MBID -> its ListenBrainz Labs neighbours.
  --   theme_roster Encyclopaedia Metallum's band list for one theme term. MA sets
  --                Crawl-delay: 3 and the National Socialism roster alone is 1256 bands, so
  --                this is fetched monthly and read from here every run.
  --
  -- fetched_at is what makes a row refreshable; there is no TTL column because the policy
  -- belongs to the caller, and the two callers here want very different ones.
  CREATE TABLE curate_cache (
    kind       TEXT NOT NULL,
    key        TEXT NOT NULL,
    value      TEXT NOT NULL,   -- JSON
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (kind, key)
  ) STRICT;
  `,

  /* v5 ─────────────────────────────────────────────────────────────────── */ `
  -- A manual "like", per track, per profile. The product's original rule — no like button,
  -- ever, because a mark he could chase turns listening into a game with a score — is
  -- overridden here on purpose. This is a PREFERENCE, not a record of what happened, which is
  -- why it is deleted on toggle-off rather than append-only like play or approved: there is
  -- nothing here worth keeping evidence of once he changes his mind.
  --
  -- Profile-scoped like play, not global like track: a second child (schema v1's profile
  -- table) must get his own likes on a shared record, not his sibling's.
  CREATE TABLE manual_favourite (
    profile_id TEXT NOT NULL REFERENCES profile(id),
    album_uri  TEXT NOT NULL REFERENCES album(uri) ON DELETE CASCADE,
    track_n    INTEGER NOT NULL,
    set_at     TEXT NOT NULL,
    PRIMARY KEY (profile_id, album_uri, track_n)
  ) STRICT;

  -- The parent pre-selecting which approved album goes out NEXT — a different actor (parent,
  -- not child) and a different granularity (a whole record, not one track) from the table
  -- above. It only ever changes which unreleased row release() picks first: restricted in
  -- application code to rows where position IS NULL, because once a position is spent there
  -- is nothing left to influence, and a flag nothing reads is the toggle-that-does-nothing bug
  -- this codebase has already shipped twice.
  ALTER TABLE approved ADD COLUMN recommended INTEGER NOT NULL DEFAULT 0 CHECK (recommended IN (0,1));
  `,

  /* v6 ─────────────────────────────────────────────────────────────────── */ `
  -- What he actually HEARD, as the server saw it on Music Assistant's queue — alongside, not
  -- instead of, "play". The play log is what he PRESSED and still drives the favourites and the
  -- billboard; this is the other half the parent asked for: time listened, and how much of it
  -- was a track he chose versus one that played on because the one before it ended.
  --
  -- Kept separate on purpose. Folding auto-advanced tracks into "play" would quietly turn "his
  -- favourites" into "whatever comes early on the records he likes" (see v3). Here they are
  -- simply labelled: "deliberate" is 1 when he chose it.
  --
  -- Append-only, like "play". A listen is a thing that happened.
  CREATE TABLE listen (
    profile_id   TEXT NOT NULL REFERENCES profile(id),
    album_uri    TEXT,               -- null when MA had not resolved the album
    track_uri    TEXT,
    track_n      INTEGER,            -- null is unknown, never track 1
    started_at   TEXT NOT NULL,
    heard_sec    INTEGER NOT NULL,   -- time in "playing"; paused time is not heard time
    duration_sec INTEGER,
    completed    INTEGER NOT NULL CHECK (completed IN (0,1)),
    deliberate   INTEGER NOT NULL CHECK (deliberate IN (0,1))
  ) STRICT;

  CREATE INDEX listen_recent ON listen(profile_id, started_at);
  `,

  /* v7 ─────────────────────────────────────────────────────────────────── */ `
  -- Profiles become real: one server, a gate per child (docs/plans/2026-11-29-studio-and-sibling.md
  -- section 5). Additive only. No profile is renamed and no row moves: the crate, plays, likes and
  -- listens were keyed by profile from the start, and approved_identity_frozen would refuse a
  -- rename anyway. The existing child is whatever PROFILE_ID the deployment always used.
  --
  -- The gate policy is a column on the child, not a setting. 'approval' is the existing child's
  -- product: nothing reaches his crate unless a parent approved it. 'open-with-review' is the
  -- older child's: she plays and pins anything clean, and the parent blocks after the fact.
  -- Every existing row becomes 'approval', which is exactly what it has always been.
  ALTER TABLE profile ADD COLUMN gate TEXT NOT NULL DEFAULT 'approval'
    CHECK (gate IN ('approval', 'open-with-review'));

  -- The older child reads. Per-profile, off by default, and not read by the page yet. Neither
  -- switch lets the device ask a question; they only allow words on screen and a search box.
  ALTER TABLE profile ADD COLUMN text_on   INTEGER NOT NULL DEFAULT 0 CHECK (text_on IN (0, 1));
  ALTER TABLE profile ADD COLUMN search_on INTEGER NOT NULL DEFAULT 0 CHECK (search_on IN (0, 1));

  -- How the open gate treats the explicit flag, per child, set by the parent (pb profile).
  -- 'strict': only a record marked clean (explicit = 0). Unmarked counts as explicit, which in
  --           practice hides most of the catalogue: Qobuz only ever says "explicit", never "clean".
  -- 'marked': hide only what a provider marked explicit (explicit = 1). The default, by the
  --           parent's decision ("explicit is not that important"); the block list does the rest.
  -- 'off':    no explicit filtering. The block list still applies in every mode.
  -- A column and not a profile_setting row, so the trigger below can read it. Advisory for an
  -- approval profile, whose door is the review queue: there a person looked at the cover.
  ALTER TABLE profile ADD COLUMN explicit_filter TEXT NOT NULL DEFAULT 'marked'
    CHECK (explicit_filter IN ('strict', 'marked', 'off'));

  -- Settings for every profile EXCEPT the default one, which keeps the v3 setting table. Nothing
  -- is copied: a copy would be two sources for one value, and a rollback to an image that only
  -- knows setting would quietly lose every change made since the upgrade.
  CREATE TABLE profile_setting (
    profile_id TEXT NOT NULL REFERENCES profile(id),
    key        TEXT NOT NULL,
    value      TEXT NOT NULL,   -- JSON, like setting
    updated_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, key)
  ) STRICT;

  -- One block list for both children. key is folded the way the curation worker folds names
  -- (src/store/blocks.ts), so a block on a record also catches its remaster under another uri.
  -- artist, title and uri are what the parent saw when they pressed it, kept for the list.
  -- Deleted on unblock, like a manual like: a preference, not a record of what happened.
  CREATE TABLE block (
    kind       TEXT NOT NULL CHECK (kind IN ('artist', 'album')),
    key        TEXT NOT NULL,
    artist     TEXT NOT NULL,
    title      TEXT,
    uri        TEXT,
    blocked_at TEXT NOT NULL,
    PRIMARY KEY (kind, key)
  ) STRICT;

  -- The approval gate, as a constraint. Until now it lived in approve(), which refuses an album
  -- that was never reviewed. With a second, open gate in the same table, a function is no longer
  -- enough: a pin meant for her, called with his id, must be refused by the database itself.
  -- approve() marks the candidacy approved BEFORE inserting, in one transaction, so it passes.
  CREATE TRIGGER approved_needs_review
  BEFORE INSERT ON approved
  WHEN (SELECT gate FROM profile WHERE id = NEW.profile_id) = 'approval'
   AND NOT EXISTS (SELECT 1 FROM candidate c WHERE c.uri = NEW.uri AND c.decision = 'approved')
  BEGIN
    SELECT RAISE(ABORT, 'approval gate: an album reaches this crate only through the review queue');
  END;

  -- The open gate's explicit rule, as a constraint, in the profile's own mode. explicit is 0 only
  -- when a provider said clean, 1 when it said explicit, NULL when it said nothing. The mode is
  -- a column on profile (above) precisely so this can read it; the gate (server/gate.ts) asks
  -- the same question first, for the answer, and this is the defence. A mode changed later
  -- never touches rows already on a wall: the trigger is on INSERT only, like a gate change.
  CREATE TRIGGER approved_open_needs_clean
  BEFORE INSERT ON approved
  WHEN (SELECT gate FROM profile WHERE id = NEW.profile_id) = 'open-with-review'
   AND CASE (SELECT explicit_filter FROM profile WHERE id = NEW.profile_id)
         WHEN 'strict' THEN COALESCE((SELECT explicit FROM album WHERE uri = NEW.uri), 1) <> 0
         WHEN 'marked' THEN COALESCE((SELECT explicit FROM album WHERE uri = NEW.uri), 0) = 1
         ELSE 0
       END
  BEGIN
    SELECT RAISE(ABORT, 'open gate: this album is explicit for this profile''s filter');
  END;
  `,

  /* v8 ─────────────────────────────────────────────────────────────────── */ `
  -- Her own shelves (plan section 2, Veggen idea 4): rows she names herself under her wall,
  -- "Dansemusikk", "Rolig". Additive only: two new tables, and no existing row is touched.
  --
  -- Tables and not profile_setting rows, because a name she typed and which records are on
  -- which shelf are hers the way a pin is hers: they are backed up and restored with the
  -- crate, and the foreign keys below keep a shelf from pointing at an album or a profile
  -- that does not exist.
  --
  -- id is small and per profile (1, 2, 3...), so it can go in a URL and a data attribute
  -- without escaping. The cap on how many she may have is in store/wallShelves.ts, not here:
  -- it is a parent's number, and raising it should not need a migration.
  CREATE TABLE wall_shelf (
    profile_id TEXT NOT NULL REFERENCES profile(id),
    id         INTEGER NOT NULL,
    name       TEXT NOT NULL,       -- validated on the way in (shelfName); escaped on the way out
    created_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, id)
  ) STRICT;

  -- Which shelf a record is on. One row per record per profile: a record is on one shelf or
  -- on none, so moving it is an update and nothing is ever on two.
  --
  -- This is not the wall. A record taken down keeps its row and is simply not shown
  -- (wallShelves joins the wall), so hanging it up again puts it back on its shelf. Deleted
  -- with its shelf; a preference, like a heart, and unlike a crate position.
  CREATE TABLE wall_shelf_album (
    profile_id TEXT NOT NULL,
    shelf_id   INTEGER NOT NULL,
    uri        TEXT NOT NULL REFERENCES album(uri),
    placed_at  TEXT NOT NULL,
    PRIMARY KEY (profile_id, uri),
    FOREIGN KEY (profile_id, shelf_id) REFERENCES wall_shelf(profile_id, id) ON DELETE CASCADE
  ) STRICT;

  CREATE INDEX wall_shelf_album_shelf ON wall_shelf_album(profile_id, shelf_id);
  `,

  /* v9 ─────────────────────────────────────────────────────────────────── */ `
  -- The studio makes music (plan §9). A chop is the last seconds of a record he was playing,
  -- cut into sixteen pad sounds: the audio is raw mono s16 at its own rate, the cuts are JSON.
  -- It never leaves this server. The newest chop is the one on his bank 2; older ones are kept
  -- only while one of his tracks still plays them (studio.ts removes the rest).
  CREATE TABLE studio_chop (
    id         TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    made_at    TEXT NOT NULL,
    rate       INTEGER NOT NULL CHECK (rate BETWEEN 8000 AND 192000),
    slices     TEXT NOT NULL,
    pcm        BLOB NOT NULL
  ) STRICT;
  CREATE INDEX studio_chop_profile ON studio_chop (profile_id, made_at);

  -- His own tracks: what he played, as timed events, not audio. They are played back by the
  -- same instruments, so a track is a few kilobytes and the record's audio is never in one.
  CREATE TABLE studio_track (
    id         TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    made_at    TEXT NOT NULL,
    chop_id    TEXT REFERENCES studio_chop(id) ON DELETE SET NULL,
    bpm        REAL NOT NULL,
    length_s   REAL NOT NULL,
    events     TEXT NOT NULL
  ) STRICT;
  CREATE INDEX studio_track_profile ON studio_track (profile_id, made_at);
  `,

  /* v10 ────────────────────────────────────────────────────────────────── */ `
  -- His clips (owner, 2026-12-11: "he likes to repeat sections of tracks"). A clip is the bit of
  -- a record he asked to hear again (the JP-1's ‹): the last two bars from the kiosk's tape, raw
  -- mono s16 at its own rate, about 8 s at most. Kept on this server for him alone, never shared,
  -- never in the crate; his newest twelve are kept (studio.ts), and the parent can clear them.
  CREATE TABLE studio_clip (
    id         TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    made_at    TEXT NOT NULL,
    rate       INTEGER NOT NULL CHECK (rate BETWEEN 8000 AND 192000),
    bpm        REAL,
    album_uri  TEXT,
    pcm        BLOB NOT NULL
  ) STRICT;
  CREATE INDEX studio_clip_profile ON studio_clip (profile_id, made_at);
  `,

  /* v11 ────────────────────────────────────────────────────────────────── */ `
  -- Chat on her wall (docs/plans/2026-12-12-kiosk-chat.md). Additive only: new tables, and no
  -- existing row is touched. The fence is here, in triggers, like the approval gate: she can
  -- reach only the people on her list, and nobody else can reach her.
  --
  -- Who she may talk to. Never deleted: removed_at, so old messages keep their sender. A contact
  -- is live only once it can actually answer: the parent at once (he answers from /admin), any
  -- other adult when their one-time Telegram link has been used. Labels are roles typed in
  -- /admin ("Pappa", "Bestemor"); no name reaches this repository.
  CREATE TABLE chat_contact (
    id               TEXT PRIMARY KEY,
    profile_id       TEXT NOT NULL REFERENCES profile(id),
    label            TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 30),
    colour           TEXT NOT NULL CHECK (colour GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'),
    is_parent        INTEGER NOT NULL DEFAULT 0 CHECK (is_parent IN (0, 1)),
    telegram_chat_id TEXT,
    position         INTEGER NOT NULL,
    added_at         TEXT NOT NULL,
    live_at          TEXT,
    removed_at       TEXT
  ) STRICT;
  -- One Telegram chat is one contact: an incoming message must never be ambiguous about who sent it.
  CREATE UNIQUE INDEX chat_contact_telegram ON chat_contact (telegram_chat_id)
    WHERE telegram_chat_id IS NOT NULL AND removed_at IS NULL;

  -- Only a wall with text (Veggen) has chat: never his crate.
  CREATE TRIGGER chat_contact_text_profile BEFORE INSERT ON chat_contact
  WHEN (SELECT text_on FROM profile WHERE id = NEW.profile_id) IS NOT 1
  BEGIN SELECT RAISE(ABORT, 'chat needs a profile with text'); END;

  -- Her ready-made messages, in the order she finds them. A request also becomes a to-do for
  -- the parent (chat_todo). A music preset adds the playing record. Soft-deleted, because a
  -- message keeps the preset it came from.
  CREATE TABLE chat_preset (
    id         INTEGER PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profile(id),
    contact_id TEXT REFERENCES chat_contact(id),
    grp        TEXT NOT NULL CHECK (grp IN ('be', 'praktisk', 'musikk')),
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200),
    is_request INTEGER NOT NULL DEFAULT 0 CHECK (is_request IN (0, 1)),
    is_music   INTEGER NOT NULL DEFAULT 0 CHECK (is_music IN (0, 1)),
    position   INTEGER NOT NULL,
    removed_at TEXT
  ) STRICT;

  -- Every message, both ways, kept until the parent purges (no automatic deletion).
  -- direction: 'in' is to her, 'out' is from her. The id is also the wall's poll cursor.
  -- 4000 is a guard, not a cap she meets: Telegram's own limit is 4096.
  CREATE TABLE chat_message (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id   TEXT NOT NULL REFERENCES profile(id),
    contact_id   TEXT NOT NULL REFERENCES chat_contact(id),
    direction    TEXT NOT NULL CHECK (direction IN ('in', 'out')),
    text         TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 4000),
    preset_id    INTEGER REFERENCES chat_preset(id),
    via          TEXT NOT NULL CHECK (via IN ('wall', 'admin', 'telegram', 'note')),
    created_at   TEXT NOT NULL,
    delivered_at TEXT,
    heard_at     TEXT,
    spoken_at    TEXT,
    spoken_ok    INTEGER CHECK (spoken_ok IN (0, 1)),
    -- out, to Telegram: failed tries, and when the worker gave up (then only /admin says so).
    send_tries   INTEGER NOT NULL DEFAULT 0,
    gave_up_at   TEXT
  ) STRICT;
  CREATE INDEX chat_message_thread ON chat_message (profile_id, contact_id, id);
  CREATE INDEX chat_message_created ON chat_message (profile_id, created_at);

  -- The fence: no message to or from anyone not live on this profile's list right now.
  CREATE TRIGGER chat_message_listed BEFORE INSERT ON chat_message
  WHEN NOT EXISTS (SELECT 1 FROM chat_contact c
                   WHERE c.id = NEW.contact_id AND c.profile_id = NEW.profile_id
                     AND c.removed_at IS NULL AND c.live_at IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'contact not on this profile''s list'); END;

  -- A preset is hers: one profile's preset never stands behind another's message.
  CREATE TRIGGER chat_message_own_preset BEFORE INSERT ON chat_message
  WHEN NEW.preset_id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM chat_preset p WHERE p.id = NEW.preset_id AND p.profile_id = NEW.profile_id)
  BEGIN SELECT RAISE(ABORT, 'preset is not this profile''s'); END;

  -- Her own recent texts, as quick presets. Starred ones stay; the rest are trimmed to the newest
  -- few by store/chat.ts. A text longer than a preset is not kept here.
  CREATE TABLE chat_recent (
    profile_id TEXT NOT NULL REFERENCES profile(id),
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200),
    used_at    TEXT NOT NULL,
    starred    INTEGER NOT NULL DEFAULT 0 CHECK (starred IN (0, 1)),
    PRIMARY KEY (profile_id, text)
  ) STRICT;

  -- What she asked the parent for (a request preset), open until he ticks it in /admin. Kept
  -- when its message is purged: the to-do is his, not part of the thread.
  CREATE TABLE chat_todo (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id TEXT NOT NULL REFERENCES profile(id),
    message_id INTEGER REFERENCES chat_message(id) ON DELETE SET NULL,
    contact_id TEXT NOT NULL REFERENCES chat_contact(id),
    text       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    done_at    TEXT
  ) STRICT;

  -- A one-time Telegram join code: single use, ten minutes, and only the newest one for a contact
  -- counts (store/chat.ts). A contact already linked takes no code: the parent unlinks first.
  CREATE TABLE chat_enrol (
    code       TEXT PRIMARY KEY,
    contact_id TEXT NOT NULL REFERENCES chat_contact(id),
    expires_at TEXT NOT NULL,
    used_at    TEXT
  ) STRICT;

  -- What the parent is told about: a stranger dropped, a contact added or removed, something
  -- that was not text. notified_at: sent to the parent's Telegram, when he has linked one.
  CREATE TABLE chat_event (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id  TEXT,
    kind        TEXT NOT NULL CHECK (kind IN ('stranger', 'added', 'removed', 'linked', 'unlinked', 'not_text', 'purged')),
    detail      TEXT NOT NULL,
    at          TEXT NOT NULL,
    notified_at TEXT,
    tries       INTEGER NOT NULL DEFAULT 0,
    gave_up_at  TEXT
  ) STRICT;
  `,

  /* v12 ────────────────────────────────────────────────────────────────── */ `
  -- His music videos (docs/plans/2026-12-13-music-videos.md §2). Additive only: three new
  -- tables, and no existing row is touched. The videos themselves are read from Jellyfin, never
  -- copied in here.
  --
  -- video_import: the parent's imports from YouTube links, one row per YouTube id, so a video is
  -- never fetched twice. The states are the words /admin shows: venter -> henter -> konverterer
  -- -> i_jellyfin -> til_godkjenning -> paa lista, or feilet with the reason in error. A video
  -- reaches his playlist only when the parent approves it, having seen its frames.
  CREATE TABLE video_import (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    url         TEXT NOT NULL,
    youtube_id  TEXT NOT NULL UNIQUE CHECK (youtube_id GLOB '[A-Za-z0-9_-]*' AND length(youtube_id) = 11),
    title       TEXT,
    channel     TEXT,
    duration_s  INTEGER,
    thumbnail   TEXT,
    state       TEXT NOT NULL DEFAULT 'venter'
                CHECK (state IN ('venter', 'henter', 'konverterer', 'i_jellyfin', 'til_godkjenning', 'på_lista', 'feilet')),
    error       TEXT,
    file_path   TEXT,
    jellyfin_id TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  ) STRICT;
  CREATE INDEX video_import_state ON video_import (state, id);

  -- The parent's choices for one video, by Jellyfin item id, imported or placed by hand.
  -- record_uri: NULL = the record the server matches by artist, '' = none, else an album uri.
  -- picture:    NULL = the video's own thumbnail (YouTube's), else the index of one of its frames.
  -- first_seen: when it first reached his list, for "Nytt!".
  CREATE TABLE video_choice (
    jellyfin_id TEXT PRIMARY KEY,
    record_uri  TEXT,
    picture     INTEGER CHECK (picture IS NULL OR picture BETWEEN 0 AND 31),
    first_seen  TEXT,
    updated_at  TEXT NOT NULL
  ) STRICT;

  -- He watched a video: one row per watch, for his most-watched order. Like the play log.
  CREATE TABLE video_watch (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id  TEXT NOT NULL,
    jellyfin_id TEXT NOT NULL,
    at          TEXT NOT NULL
  ) STRICT;
  CREATE INDEX video_watch_by ON video_watch (profile_id, jellyfin_id);
  `,

  /* v13 ────────────────────────────────────────────────────────────────── */ `
  -- What he makes in the studio's games, kept between visits (2026-12-15). Additive only: three
  -- new tables, no existing row touched. All of it is his alone, served back only to his own
  -- kiosk, and cleared with the rest of the studio from /admin (studio.ts clearStudio).
  --
  -- studio_song: a recording of his, with its audio: a Syng med song ('syng', the record and his
  -- voice as he heard them) or a voice take in Bandet ('voice'). meta is JSON the page wrote
  -- (record, tempo, which cell), checked on the way in. The newest few of each kind are kept.
  CREATE TABLE studio_song (
    id         TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('syng', 'voice')),
    made_at    TEXT NOT NULL,
    rate       INTEGER NOT NULL CHECK (rate BETWEEN 8000 AND 192000),
    meta       TEXT NOT NULL DEFAULT '{}',
    pcm        BLOB NOT NULL
  ) STRICT;
  CREATE INDEX studio_song_profile ON studio_song (profile_id, kind, made_at);

  -- studio_state: small things the studio remembers, as JSON by name: his band ('band': style,
  -- what is in the grid, mutes), the kit on each bank ('kits'), the letters of his name
  -- ('name-letters', set by the parent in /admin). No audio here.
  CREATE TABLE studio_state (
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    key        TEXT NOT NULL CHECK (length(key) BETWEEN 1 AND 40),
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (profile_id, key)
  ) STRICT;

  -- studio_letter: a letter's SOUND ("sss", "mmm") for Bokstavbandet, recorded by the parent in
  -- /admin (a speech voice can only say the letter's name). One per letter and child; audio is
  -- what the parent's browser recorded, with its content type.
  CREATE TABLE studio_letter (
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    letter     TEXT NOT NULL CHECK (length(letter) = 1),
    type       TEXT NOT NULL,
    audio      BLOB NOT NULL,
    made_at    TEXT NOT NULL,
    PRIMARY KEY (profile_id, letter)
  ) STRICT;
  `,

  /* v14 ────────────────────────────────────────────────────────────────── */ `
  -- Where a child is in a game from the games room (2026-12-25, docs/plans/2026-12-25-own-player.md).
  -- Additive only: one new table. One row for each child and game, replaced each time it is kept.
  -- data is what the play page packed (gzip: the console's whole memory and the cartridge's own
  -- battery); core is the emulator that made it, because no other can read it. picture is a small
  -- webp of what was on the screen, for the box on the shelf.
  CREATE TABLE game_save (
    profile_id TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
    game_id    INTEGER NOT NULL,
    core       TEXT NOT NULL CHECK (length(core) BETWEEN 1 AND 60),
    data       BLOB NOT NULL,
    picture    BLOB,
    saved_at   TEXT NOT NULL,
    PRIMARY KEY (profile_id, game_id)
  ) STRICT;
  `,
];
