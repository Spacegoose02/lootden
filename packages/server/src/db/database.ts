import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

/**
 * Ordered schema migrations. Append only: never edit a migration that has shipped,
 * add a new one instead. user_version tracks how many have run.
 */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE games (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL UNIQUE,
    added_at TEXT NOT NULL,
    removed_at TEXT,
    title_override TEXT,
    kid_safe_override INTEGER,
    controller_override TEXT
  );

  CREATE TABLE metadata (
    game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    name TEXT NOT NULL,
    summary TEXT,
    cover_url TEXT,
    screenshots TEXT NOT NULL DEFAULT '[]',
    genres TEXT NOT NULL DEFAULT '[]',
    themes TEXT NOT NULL DEFAULT '[]',
    game_modes TEXT NOT NULL DEFAULT '[]',
    release_date TEXT,
    rating REAL,
    age_ratings TEXT NOT NULL DEFAULT '[]',
    controller_support TEXT,
    steam_app_id TEXT,
    locked INTEGER NOT NULL DEFAULT 0,
    fetched_at TEXT NOT NULL
  );

  -- Remembers failed lookups so unmatched games are not retried on every scan.
  CREATE TABLE metadata_attempts (
    game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
    attempted_at TEXT NOT NULL,
    error TEXT
  );

  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    email TEXT COLLATE NOCASE,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    avatar TEXT NOT NULL,
    kid_mode INTEGER NOT NULL DEFAULT 0,
    oidc_subject TEXT UNIQUE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    user_agent TEXT
  );

  CREATE TABLE api_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_used_at TEXT
  );

  CREATE TABLE user_games (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    device TEXT NOT NULL,
    installed_at TEXT,
    uninstalled_at TEXT,
    install_path TEXT,
    playtime_seconds INTEGER NOT NULL DEFAULT 0,
    last_played_at TEXT,
    PRIMARY KEY (user_id, game_id, device)
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  `
  -- Downloads sent to torrent/usenet clients, so finished ones can be imported into the library.
  CREATE TABLE downloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client TEXT NOT NULL CHECK (client IN ('qbittorrent', 'sabnzbd')),
    external_id TEXT,
    name TEXT NOT NULL,
    source_url TEXT,
    -- From the mod's manifest.sii, read by the app that added it: its version, and the game versions it's for (JSON array).
    mod_version TEXT,
    compatible TEXT NOT NULL DEFAULT '[]',
    added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    added_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'downloading',
    imported_path TEXT,
    imported_at TEXT,
    error TEXT
  );
  CREATE INDEX downloads_status ON downloads(status);
  `,
  `
  -- Admin-chosen artwork: an http(s) URL, or "upload:<time>" for a file in <data>/artwork.
  ALTER TABLE games ADD COLUMN cover_override TEXT;
  ALTER TABLE games ADD COLUMN background_override TEXT;
  `,
  `
  -- Where a game keeps its saves on a player's PC ("%APPDATA%/Studio/Game" or "{game}/saves").
  ALTER TABLE games ADD COLUMN save_path TEXT;
  -- Save backups uploaded per player, so they can carry progress between devices.
  CREATE TABLE saves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    size INTEGER NOT NULL,
    device TEXT,
    file TEXT NOT NULL
  );
  CREATE INDEX saves_user_game ON saves(user_id, game_id, created_at);
  `,
  `
  -- Downloads meant for the Emulation shelf go to Emulation/<platform>/ instead of the PC games.
  ALTER TABLE downloads ADD COLUMN platform TEXT;
  -- BIOS and firmware files admins upload once for every player's emulators.
  CREATE TABLE bios_files (
    name TEXT PRIMARY KEY,
    emulator TEXT NOT NULL,
    size INTEGER NOT NULL,
    sha1 TEXT NOT NULL,
    uploaded_at TEXT NOT NULL
  );
  `,
  `
  -- Games found in the downloads folder and imported (or tried) from there.
  CREATE TABLE folder_imports (
    name TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    target TEXT,
    error TEXT,
    at TEXT NOT NULL
  );
  `,
  `
  -- The household wishlist: synced from Steam, filled by RSS list feeds or added by hand.
  CREATE TABLE wishlist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    title_key TEXT NOT NULL UNIQUE,
    steam_app_id INTEGER,
    url TEXT,
    image TEXT,
    release_date TEXT,
    date_text TEXT,
    sources TEXT NOT NULL DEFAULT '[]',
    added_at TEXT NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE wishlist_feeds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    checked_at TEXT,
    error TEXT,
    item_count INTEGER NOT NULL DEFAULT 0
  );
  -- Dates people add to the release calendar themselves.
  CREATE TABLE calendar_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    note TEXT,
    url TEXT,
    created_by INTEGER,
    created_at TEXT NOT NULL
  );
  `,
  `
  -- Transmission and Deluge downloads: the client check only allowed qBittorrent and SABnzbd.
  CREATE TABLE downloads_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client TEXT NOT NULL CHECK (client IN ('qbittorrent', 'transmission', 'deluge', 'sabnzbd')),
    external_id TEXT,
    name TEXT NOT NULL,
    source_url TEXT,
    -- From the mod's manifest.sii, read by the app that added it: its version, and the game versions it's for (JSON array).
    mod_version TEXT,
    compatible TEXT NOT NULL DEFAULT '[]',
    added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    added_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'downloading',
    imported_path TEXT,
    imported_at TEXT,
    error TEXT,
    platform TEXT
  );
  INSERT INTO downloads_new (id, client, external_id, name, source_url, added_by, added_at, status, imported_path, imported_at, error, platform)
    SELECT id, client, external_id, name, source_url, added_by, added_at, status, imported_path, imported_at, error, platform FROM downloads;
  DROP TABLE downloads;
  ALTER TABLE downloads_new RENAME TO downloads;
  CREATE INDEX downloads_status ON downloads(status);

  -- Wanted list: wishlist games searched for on a schedule.
  ALTER TABLE wishlist ADD COLUMN monitored INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE wishlist ADD COLUMN searched_at TEXT;
  ALTER TABLE wishlist ADD COLUMN found TEXT;
  ALTER TABLE wishlist ADD COLUMN download_id INTEGER;
  ALTER TABLE wishlist ADD COLUMN released_notified INTEGER NOT NULL DEFAULT 0;
  -- Alerts shown in the web UI (and sent through Apprise).
  CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    created_at TEXT NOT NULL,
    read_at TEXT
  );
  -- Virus scan results; flagged imports wait in .held/ until an admin decides.
  CREATE TABLE scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    path TEXT NOT NULL,
    held_path TEXT,
    status TEXT NOT NULL,
    findings TEXT NOT NULL DEFAULT '[]',
    scanned_at TEXT NOT NULL
  );
  -- Newer versions found for library games.
  CREATE TABLE game_updates (
    game_id TEXT PRIMARY KEY,
    current TEXT,
    latest TEXT,
    source TEXT,
    detail TEXT,
    url TEXT,
    behind INTEGER NOT NULL DEFAULT 0,
    checked_at TEXT NOT NULL
  );
  -- Each profile's backlog status, notes and play journal per game.
  CREATE TABLE journal (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    status TEXT,
    rating INTEGER,
    notes TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, game_id)
  );
  CREATE TABLE journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,
  `
  -- Releases seen in the admin's release sources (Settings, Sources).
  CREATE TABLE source_items (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    date TEXT,
    platform TEXT,
    url TEXT,
    image TEXT,
    summary TEXT,
    details TEXT,
    seen_at TEXT NOT NULL
  );
  CREATE INDEX source_items_source ON source_items(source, seen_at);
  `,
  `
  -- Admin corrections for update and DLC packages: what an entry is, and which game it belongs to ("none" = no game).
  ALTER TABLE games ADD COLUMN kind_override TEXT;
  ALTER TABLE games ADD COLUMN base_game_override TEXT;
  `,
  `
  -- Download Manager: games fetched from file-host links (MediaFire, Datanodes...), one row per game.
  CREATE TABLE direct_packages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    platform TEXT,
    status TEXT NOT NULL,
    error TEXT,
    imported_path TEXT,
    added_by INTEGER,
    added_at TEXT NOT NULL,
    finished_at TEXT
  );
  CREATE TABLE direct_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    package_id INTEGER NOT NULL REFERENCES direct_packages(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    url TEXT NOT NULL,
    host TEXT NOT NULL,
    file_name TEXT,
    size_bytes INTEGER,
    received_bytes INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    error TEXT
  );
  CREATE INDEX direct_files_package ON direct_files(package_id, position);
  `,
  `
  -- Download links a release source lists for a release (JSON), so Discover can fetch it directly.
  ALTER TABLE source_items ADD COLUMN downloads TEXT;
  `,
  `
  -- Library add-ons: each person's store accounts (Steam, GOG...) and the games they own there.
  CREATE TABLE addon_accounts (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL,
    config TEXT NOT NULL DEFAULT '{}',
    connected_at TEXT NOT NULL,
    last_sync_at TEXT,
    error TEXT,
    PRIMARY KEY (user_id, addon)
  );
  CREATE TABLE store_games (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL,
    external_id TEXT NOT NULL,
    title TEXT NOT NULL,
    cover_url TEXT,
    store_url TEXT,
    launch_url TEXT,
    playtime_seconds INTEGER,
    last_played_at TEXT,
    synced_at TEXT NOT NULL,
    PRIMARY KEY (user_id, addon, external_id)
  );
  `,
  `
  -- Other stores' games: which metadata entry each one matched (shared, it's public data), the
  -- details fetched for it, and each person's own changes (title, artwork, a different match).
  CREATE TABLE store_game_match (
    addon TEXT NOT NULL,
    external_id TEXT NOT NULL,
    provider TEXT,
    provider_id TEXT,
    cover_url TEXT,
    matched_at TEXT NOT NULL,
    PRIMARY KEY (addon, external_id)
  );
  CREATE TABLE store_game_info (
    provider TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    info TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (provider, provider_id)
  );
  CREATE TABLE store_game_custom (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL,
    external_id TEXT NOT NULL,
    title TEXT,
    cover TEXT,
    background TEXT,
    provider TEXT,
    provider_id TEXT,
    PRIMARY KEY (user_id, addon, external_id)
  );
  `,
  `
  -- The xREL and AnkerGames sources are gone: drop what they listed and their settings.
  DELETE FROM source_items WHERE source IN ('xrel', 'ankergames');
  UPDATE settings SET value = json_remove(value, '$.xrel', '$.ankergames') WHERE key = 'sources' AND json_valid(value);
  -- Imports now delete the download once it's in the library; switch existing installs over.
  UPDATE settings SET value = json_set(value, '$.import.mode', 'move')
    WHERE key = 'connectors' AND json_valid(value) AND json_extract(value, '$.import.mode') = 'copy';
  `,
  `
  -- Games people ask for. Approved ones go on the wanted list (wish_id).
  CREATE TABLE game_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    title_key TEXT NOT NULL,
    url TEXT,
    image TEXT,
    steam_app_id INTEGER,
    note TEXT,
    state TEXT NOT NULL DEFAULT 'pending',
    reason TEXT,
    wish_id INTEGER,
    created_at TEXT NOT NULL,
    decided_at TEXT
  );
  CREATE INDEX game_requests_user ON game_requests (user_id);
  `,
  `
  -- Steam Workshop per game: the Steam app to take items from, and the mods folder in the install.
  CREATE TABLE workshop_settings (
    game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
    app_id TEXT,
    mods_path TEXT NOT NULL DEFAULT ''
  );
  `,
  `
  -- The desktop app's web browser per person: kid-safe or open (NULL: kid-safe for kid profiles), and site lists as JSON.
  CREATE TABLE browser_policy (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    mode TEXT,
    allowed TEXT NOT NULL DEFAULT '[]',
    blocked TEXT NOT NULL DEFAULT '[]'
  );
  `,
  `
  -- What's inside packed games: whether an archive holds an installer or disc image, so the
  -- library can say so without unpacking. Re-checked when the file's size or date changes.
  CREATE TABLE archive_peeks (
    path TEXT PRIMARY KEY,
    size INTEGER NOT NULL,
    modified_at TEXT NOT NULL,
    result TEXT NOT NULL
  );
  `,
  `
  -- Family features. Every finished play session, so play time can be counted per day and week.
  CREATE TABLE play_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    device TEXT NOT NULL,
    seconds INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL
  );
  CREATE INDEX play_sessions_user ON play_sessions (user_id, ended_at);
  -- Play time limits and bedtime per person (JSON, see PlayLimits).
  CREATE TABLE play_limits (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    limits TEXT NOT NULL
  );
  -- Bonus time: asked for by a kid (pending) or granted straight away by an admin (approved).
  CREATE TABLE time_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    minutes INTEGER NOT NULL,
    note TEXT,
    day TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    decided_at TEXT,
    seen_at TEXT
  );
  CREATE INDEX time_requests_user ON time_requests (user_id, day);
  -- Achievements as they unlock; seen_at is set once the person has had their celebration.
  CREATE TABLE achievements (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement TEXT NOT NULL,
    unlocked_at TEXT NOT NULL,
    seen_at TEXT,
    PRIMARY KEY (user_id, achievement)
  );
  -- Small per-person tallies (roulette spins...).
  CREATE TABLE user_counters (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    counter TEXT NOT NULL,
    value INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, counter)
  );
  -- A requested game's arrival, celebrated once on the requester's next visit.
  ALTER TABLE game_requests ADD COLUMN celebrated_at TEXT;
  -- Requests from before celebrations: settled on first look (no party for games already in).
  UPDATE game_requests SET celebrated_at = 'legacy';
  -- Admin's play-together tags (JSON array); NULL means worked out from metadata.
  ALTER TABLE games ADD COLUMN together_override TEXT;
  -- Shelves: anyone's own, or household shelves an admin puts on everyone's Home.
  CREATE TABLE shelves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    emoji TEXT,
    description TEXT,
    household INTEGER NOT NULL DEFAULT 0,
    on_home INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE shelf_games (
    shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    PRIMARY KEY (shelf_id, game_id)
  );
  `,
  `
  -- Bandit, the AI helper. allowed: an admin's switch (NULL: on for grown-ups, off for kids);
  -- enabled: the person's own switch; daily_limit: messages a day for this person (NULL: the server's).
  CREATE TABLE helper_access (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    allowed INTEGER,
    enabled INTEGER NOT NULL DEFAULT 1,
    daily_limit INTEGER
  );
  -- What Bandit was used for, per person per day: messages, tokens and the estimated cost in US dollars.
  CREATE TABLE helper_usage (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
  );
  `,
  `
  -- Admin's version for a game whose file and folder names don't say one; NULL means read from the names.
  ALTER TABLE games ADD COLUMN version_override TEXT;
  `,
  `
  -- Roblox experiences an admin picked for the library, with Roblox's own details for them.
  CREATE TABLE roblox_games (
    universe_id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    creator TEXT,
    icon_url TEXT,
    thumbnail_url TEXT,
    age_rating TEXT,
    genre TEXT,
    max_players INTEGER,
    everyone INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    refreshed_at TEXT NOT NULL
  );
  -- Who sees each one (when it isn't shown to everyone).
  CREATE TABLE roblox_access (
    universe_id TEXT NOT NULL REFERENCES roblox_games(universe_id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (universe_id, user_id)
  );
  `,
  `
  -- Bandit's web searches per person per day (each one is billed by Anthropic).
  ALTER TABLE helper_usage ADD COLUMN searches INTEGER NOT NULL DEFAULT 0;
  `,
  `
  -- Mods for the truck games (ATS, ETS2), kept on the server so every PC can add them. One row per game and file name:
  -- a newer download of the same file replaces the old one.
  CREATE TABLE truck_mods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game TEXT NOT NULL,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL COLLATE NOCASE,
    file TEXT NOT NULL,
    size INTEGER NOT NULL,
    source_url TEXT,
    -- From the mod's manifest.sii, read by the app that added it: its version, and the game versions it's for (JSON array).
    mod_version TEXT,
    compatible TEXT NOT NULL DEFAULT '[]',
    added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    added_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (game, file_name)
  );
  `,
  `
  -- The household's PCs the desktop app runs on: for Wake-on-LAN, free space and streaming.
  CREATE TABLE pcs (
    name TEXT PRIMARY KEY,
    macs TEXT NOT NULL DEFAULT '[]',
    addresses TEXT NOT NULL DEFAULT '[]',
    platform TEXT,
    app_version TEXT,
    disks TEXT NOT NULL DEFAULT '[]',
    sunshine INTEGER NOT NULL DEFAULT 0,
    moonlight INTEGER NOT NULL DEFAULT 0,
    last_seen TEXT NOT NULL,
    last_user INTEGER REFERENCES users(id) ON DELETE SET NULL
  );
  `,
  `
  -- Family game nights: who plays, what, when; a Den Duty family goal can be what earned it.
  CREATE TABLE game_nights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    day TEXT NOT NULL,
    time TEXT NOT NULL,
    players TEXT NOT NULL DEFAULT '[]',
    game_id TEXT,
    game_title TEXT,
    note TEXT,
    goal_id TEXT,
    goal_title TEXT,
    goal_icon TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX game_nights_day ON game_nights(day);
  `,
  `
  -- The family screenshot wall: pictures people took while playing, and emoji reactions.
  CREATE TABLE screenshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT,
    game_title TEXT,
    caption TEXT,
    file TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    -- Kid profiles see it: taken by a kid, or in a game known to be kid-safe.
    kid_safe INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX screenshots_created ON screenshots(created_at);
  CREATE TABLE screenshot_reactions (
    screenshot_id INTEGER NOT NULL REFERENCES screenshots(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji TEXT NOT NULL,
    PRIMARY KEY (screenshot_id, user_id, emoji)
  );
  `,
  `
  -- LootDen games each PC streams with Sunshine.
  ALTER TABLE pcs ADD COLUMN stream_games TEXT NOT NULL DEFAULT '[]';
  `,
  `
  -- LootDen games installed on each PC with the version it knows they're at, to spot PCs with newer copies.
  ALTER TABLE pcs ADD COLUMN copies TEXT NOT NULL DEFAULT '[]';
  `,
  `
  -- The household's list of truck game mods (ATS, ETS2): where each comes from, the versions written
  -- down for it, its files, and what the last check of its page found (JSON, see ModLinkCheck).
  CREATE TABLE truck_mod_list (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game TEXT NOT NULL,
    name TEXT NOT NULL,
    source_url TEXT,
    workshop_id TEXT,
    category TEXT,
    game_version TEXT,
    mod_version TEXT,
    notes TEXT,
    files TEXT NOT NULL DEFAULT '[]',
    extra TEXT NOT NULL DEFAULT '[]',
    retired INTEGER NOT NULL DEFAULT 0,
    link_check TEXT,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX truck_mod_list_game ON truck_mod_list(game);
  -- In-game load orders kept for every PC: the active mods, top of the Mod Manager first (JSON).
  CREATE TABLE truck_load_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game TEXT NOT NULL,
    name TEXT NOT NULL COLLATE NOCASE,
    mods TEXT NOT NULL DEFAULT '[]',
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (game, name)
  );
  `,
  `
  -- Game achievements (Steam, RetroAchievements, Xbox) as last looked up, per person and game.
  CREATE TABLE achievement_cache (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT NOT NULL,
    link TEXT,
    data TEXT NOT NULL,
    unlocked INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    last_unlocked_at TEXT,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (user_id, source, source_id)
  );
  CREATE INDEX play_sessions_user_game ON play_sessions(user_id, game_id, ended_at);
  `,
  `
  -- Each person's favourites, hidden games, tags and custom fields; smart shelves' rules.
  CREATE TABLE game_marks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_key TEXT NOT NULL,
    favourite INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    tags TEXT NOT NULL DEFAULT '[]',
    fields TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, game_key)
  );
  ALTER TABLE shelves ADD COLUMN rules TEXT;
  `,
  `
  -- ProtonDB and Steam Deck ratings per Steam app; wishlist prices from IsThereAnyDeal.
  CREATE TABLE compat_cache (
    app_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );
  CREATE TABLE wish_prices (
    wish_id INTEGER PRIMARY KEY REFERENCES wishlist(id) ON DELETE CASCADE,
    itad_id TEXT,
    itad_slug TEXT,
    price REAL,
    regular REAL,
    cut INTEGER NOT NULL DEFAULT 0,
    shop TEXT,
    url TEXT,
    currency TEXT,
    low REAL,
    target REAL,
    alerted REAL,
    checked_at TEXT,
    error TEXT
  );
  `,
  `
  -- Saves made by a recomp (a native PC version of a console game) instead of the game's emulator.
  ALTER TABLE saves ADD COLUMN runner TEXT;
  `,
  `
  -- An admin's own cover for a Roblox game: "<content type>@<time>", the file under roblox-covers/.
  ALTER TABLE roblox_games ADD COLUMN custom_cover TEXT;
  `,
  `
  -- Yamtrack is now called Watchmask; list feeds named after it follow (entries pick it up on the next sync).
  UPDATE wishlist_feeds SET name = 'Watchmask' WHERE lower(trim(name)) = 'yamtrack';
  UPDATE wishlist_feeds SET name = replace(name, ' - Yamtrack', ' - Watchmask') WHERE name LIKE '% - Yamtrack';
  `,
  `
  -- Wishlist covers move from Steam's old fixed header URL (wide, and missing for newer games) to
  -- the tall library cover; clearing them lets the next sync fill them in again.
  UPDATE wishlist SET image = NULL WHERE image LIKE 'https://cdn.cloudflare.steamstatic.com/steam/apps/%/header.jpg';
  `,
  `
  -- No-Intro and Redump DATs for checking emulated games' ROMs, and what each check found.
  CREATE TABLE rom_dats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    version TEXT,
    uploaded_at TEXT NOT NULL
  );
  CREATE TABLE rom_dat_roms (
    dat_id INTEGER NOT NULL REFERENCES rom_dats(id) ON DELETE CASCADE,
    game TEXT NOT NULL,
    rom TEXT NOT NULL,
    size INTEGER NOT NULL,
    crc TEXT,
    sha1 TEXT
  );
  CREATE INDEX rom_dat_roms_sha1 ON rom_dat_roms(sha1);
  CREATE INDEX rom_dat_roms_crc ON rom_dat_roms(crc, size);
  CREATE INDEX rom_dat_roms_dat ON rom_dat_roms(dat_id);
  CREATE TABLE rom_checks (
    game_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    matched TEXT,
    dat TEXT,
    files TEXT NOT NULL DEFAULT '[]',
    stamp TEXT NOT NULL DEFAULT '',
    checked_at TEXT NOT NULL
  );
  `,
  `
  -- LAN copies: the port each PC's app shares installed games on, and the key the server signs
  -- tickets for that PC with, so another PC in the house can copy a game from it.
  ALTER TABLE pcs ADD COLUMN peer_port INTEGER;
  ALTER TABLE pcs ADD COLUMN peer_key TEXT;
  `,
  `
  -- Two-step sign-in: an authenticator app (secret encrypted with the server's key), one-time
  -- recovery codes (hashed), and passkeys.
  CREATE TABLE user_mfa (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    totp_secret TEXT,
    totp_pending TEXT,
    totp_step INTEGER NOT NULL DEFAULT -1,
    recovery TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE passkeys (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    public_key TEXT NOT NULL,
    alg INTEGER NOT NULL,
    sign_count INTEGER NOT NULL DEFAULT 0,
    rp_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_used_at TEXT
  );
  CREATE INDEX passkeys_user ON passkeys(user_id);
  `,
  `
  -- Web Push: browsers (the installed app on phones, or a desktop browser) that turned notifications on.
  CREATE TABLE push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    created_at TEXT NOT NULL
  );
  `,
  `
  -- Batch 8: power use per PC (from a smart plug over MQTT), energy per play session, game night
  -- reminders, and games a kid earns in Den Duty before playing.
  CREATE TABLE pc_energy (
    device TEXT NOT NULL,
    -- The start of a five-minute slot, YYYY-MM-DDTHH:MM (UTC).
    hour TEXT NOT NULL,
    wh REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (device, hour)
  );
  ALTER TABLE play_sessions ADD COLUMN energy_wh REAL;
  ALTER TABLE game_nights ADD COLUMN reminded_at TEXT;
  CREATE TABLE earned_games (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    PRIMARY KEY (user_id, game_id)
  );
  CREATE TABLE game_unlocks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    until TEXT NOT NULL,
    reason TEXT,
    PRIMARY KEY (user_id, game_id)
  );
  `,  `
  -- The TinyAuth (forward-auth or OIDC) username an account is linked to, so that sign-in finds it.
  ALTER TABLE users ADD COLUMN sso_username TEXT COLLATE NOCASE;
  CREATE UNIQUE INDEX users_sso_username ON users(sso_username);
  `,
  `
  -- The household's Stardew Valley mod set (SMAPI mods): one row per mod zip, with what its manifest.json files say
  -- (JSON array) and whether an admin has it on. Each PC's Mods folder is made to match it.
  CREATE TABLE stardew_mods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file TEXT NOT NULL,
    size INTEGER NOT NULL,
    folder TEXT NOT NULL COLLATE NOCASE,
    enabled INTEGER NOT NULL DEFAULT 0,
    manifests TEXT NOT NULL DEFAULT '[]',
    source_url TEXT,
    added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    added_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  -- What each PC's Mods folder last had on (JSON array of { uniqueId, name, version }).
  CREATE TABLE stardew_pc_reports (
    device TEXT PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    mods TEXT NOT NULL DEFAULT '[]',
    reported_at TEXT NOT NULL
  );
  `,
  `
  -- Admin's word on whether a PC game needs setting up: 'disc', 'installer' or 'none'; NULL means check its files.
  ALTER TABLE games ADD COLUMN setup_override TEXT;
  -- Installed games that carry disc images as data were taken for discs: check every archive again.
  DELETE FROM archive_peeks WHERE result IN ('disc', 'installer');
  `,
  `
  -- Store and Xbox console games started from LootDen, so Continue playing has them without waiting for the store's own sync.
  CREATE TABLE store_game_plays (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addon TEXT NOT NULL,
    external_id TEXT NOT NULL,
    title TEXT,
    played_at TEXT NOT NULL,
    PRIMARY KEY (user_id, addon, external_id)
  );
  `,
  `
  -- DLC each PC has installed outside LootDen, so admins can share it with the other PCs.
  ALTER TABLE pcs ADD COLUMN dlc TEXT NOT NULL DEFAULT '[]';
  `,
  `
  -- A PC's name is held by the app that has its key: set once the app sends the key back.
  ALTER TABLE pcs ADD COLUMN key_bound INTEGER NOT NULL DEFAULT 0;
  `,
  `
  -- Guides and links on a game's page: shared ones an admin adds (user_id NULL) and each
  -- profile's own. A link has a url; a written guide has a body; one can have both.
  CREATE TABLE game_guides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT,
    body TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX game_guides_game ON game_guides (game_id);
  `,
];

export function openDatabase(file: string): Db {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  migrate(db);
  return db;
}

function migrate(db: Db): void {
  const { user_version: version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[i]!);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
}

export function now(): string {
  return new Date().toISOString();
}

export function json<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
