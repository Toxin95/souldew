# Privacy: what souldew sends

souldew collects no personal data and has no tracking – the only usage numbers are the anonymous counts below (the daily one only if you switch it on). Your games, save files and runs stay on your computer;
between players only tracker data travels, encrypted with the key from your invite. The privacy policy:
<https://souldew.app/privacy.html> (the website's, German and legally binding: <https://souldew.app/datenschutz.html>).

souldew sends two things by itself, and both can be switched off: the anonymous **“playing now”** count (below) and the
**update check** (see [Other connections](#other-connections)). On Windows the installer shows this before it installs
anything – see [The Windows installer](#the-windows-installer). The **daily usage count** (below) is on by default too
and can be switched off.

## “Playing now”

The souldew Discord shows how many people are playing in souldew right now – the locked channel
“🎮 Playing now: N” and the bot's status (“Watching 42 trainers play souldew”). The team sees the same totals by
system, mode and version, to see how busy it gets and to plan for it.

### When

Only while a game **actually runs** in souldew's own players – the fast player, the 3DS player or the browser
player – from the moment the game has started (not while it loads) until it closes. Not in the library, not in a run's
board, not while an external emulator (mGBA, melonDS, Azahar) runs on its own.

- Once when the game has started, then once a minute (the bot may ask for a slower beat, up to every 15 minutes).
- Once more, “stopped”, when you close the game, switch the setting off, or quit souldew (at most 1.5 seconds; a
  crash or a lost connection simply means no more heartbeats – the bot forgets the game after 3 minutes).
- Offline, or when the bot can't be reached: nothing happens. No retry queue, no error, no log entry.

### What

The local souldew server (on your computer, not the page) sends one request:

```http
POST https://api.souldew.app/presence
Content-Type: application/json

{"sid":"3q2-7wZbQ0m0Zb5n9mCk4A","system":"gba","mode":"soullink","v":"2.7.4"}
```

| Field    | What it is                                                                                              |
|----------|---------------------------------------------------------------------------------------------------------|
| `sid`    | 16 random bytes (base64url), made when the game starts. New for every game, never written to disk, not derived from anything – not from your computer, your name, the run or the game. |
| `system` | `gb` (Game Boy and Game Boy Color), `gba`, `nds` or `3ds`.                                               |
| `mode`   | `solo` (a game from the library), `nuzlocke`, `soullink` or `together` (Play together).                  |
| `v`      | the souldew version, e.g. `2.7.4`.                                                                       |

When the game closes: `{"sid":"…","stop":true}`. If `api.souldew.app` gives no answer at all (some DNS filters), the
same request goes to the bot's older address `souldew-discord-bot.sweeparena.workers.dev` – the same bot.

**Never sent:** your name or player name, a Discord account, the game's title or code, the ROM or anything about it,
file paths, run names, partners, Pokémon, progress, settings, or anything about your computer beyond what every
internet request carries (your IP address, see below).

### What the bot keeps

The bot is a Cloudflare Worker with a Cloudflare D1 database, run by the souldew team:

- **Per running game:** the `sid`, `system`, `mode`, `v` and the time of the last heartbeat. Deleted once the game has
  sent nothing for 3 minutes (the cleanup runs every 5 minutes), or at once with the “stopped” message.
- **History:** only totals – how many games ran, by system and by mode – one entry per 5 minutes, kept 90 days.
- **Not kept:** your IP address. Cloudflare necessarily sees it to deliver the request; the bot doesn't store it and
  doesn't log request bodies. To stop floods it allows each address 30 heartbeats a minute, using Cloudflare's
  in-memory rate limiter keyed by a hash of the address – nothing is written down.
- There are no profiles: a `sid` can't be linked to a person, and a new game gets a new one.

Anyone can read the totals: <https://api.souldew.app/presence> →
`{"online":42,"bySystem":{…},"byMode":{…},"byVersion":{…},"updated":"…","window":180}`.

### Switching it off

Settings › Online › **“Count me in ‘playing now’ (anonymous)”** – on by default (also in the welcome tour and on the
Windows installer's privacy page). Off applies at once: a running game
sends “stopped” right away and nothing more. The setting is stored in your local `config.json` as `"presence": false`.

The code: [`web/lib/presence.mjs`](../web/lib/presence.mjs) (when a game runs) and
[`server/lib/presence.mjs`](../server/lib/presence.mjs) (the request).

## Daily usage count

**On unless you switch it off** (since 3.3.1 – Settings › Online › “Help with anonymous daily usage statistics”; an
install that switched it off, or answered the 3.3.0 question with “No thanks”, stays off). While it is on, once a day
souldew counts that it was used – so the team can see how many people use it, which versions and systems, and whether
people come back. There is no id for your computer or for you. Legal basis: legitimate interest (Art. 6(1)(f) GDPR);
switching it off is the objection and deletes the file below.

### When

Once a day, the first time souldew runs that day (a little after start; if it can't reach the bot it tries again the
next hour – nothing is queued). Only the installed app sends it, never a development build.

### What

```http
POST https://api.souldew.app/usage
Content-Type: application/json

{"day_id":"Jb3x1kz0QmW8bC2yT5nV0A","v":"3.0.1","os":"mac","arch":"arm64","first_week":"2026-W47","active7":3,"active28":9,"new":false,"cohort":true}
```

| Field        | What it is                                                                                          |
|--------------|-----------------------------------------------------------------------------------------------------|
| `day_id`     | 16 random bytes, made for that day only and kept in memory only – so a retry the same day isn't counted twice. Tomorrow's is a new one; they can't be linked. |
| `v`          | the souldew version.                                                                                |
| `os`, `arch` | `mac`, `win` or `linux`; `x64` or `arm64`.                                                          |
| `first_week` | the calendar week souldew was first used on this computer (e.g. `2026-W47`) – to see how many people come back after their first week. |
| `active7`    | on how many of the last 7 days souldew ran here (today included), 1–7; `active28` the same for 28 days. |
| `new`        | `true` on the day of the first use.                                                                 |
| `cohort`     | `true` when souldew was new on this computer when it started counting (so `first_week` is exact), `false` for an install from before. |

To work these out, souldew keeps a small file next to `config.json`, `usage.json`, on your computer: the first-use date
and the dates (no times) souldew ran in the last 28 days. It never leaves your computer as such. Nothing is recorded
in it while the switch is off, and the file is deleted when you switch it off – and at every start while it is off (so
a file left by 3.0.1–3.1 goes too).

### What the bot keeps

Only totals per day: how many apps sent the ping, how many were new, by version, system and processor, and per
first-use week how many were active that day (plus the sums the weekly and monthly estimates are made from). Kept 400
days. The `day_id` is kept two days (only to count a retry once), then deleted. No IP address is stored, no body is
logged, and nothing links one day's ping to another's. The team sees these totals on a password-protected page.

### Switching it off

Settings › Online › **“Help with anonymous daily usage statistics”** – off (the default): nothing is sent and
`usage.json` is deleted. It is stored in your local `config.json` as `"usageCount": true` only while it is on. The code:
[`server/lib/usage.mjs`](../server/lib/usage.mjs).

## Other connections

For completeness – none of these carry anything about you beyond the request itself:

- **Updates:** at start and every four hours the desktop app downloads the signed `latest.json` of the newest release
  to see whether there is a new version. Since 3.3 it asks `api.souldew.app/update/latest.json?v=…&os=…&arch=…&k=start|poll`
  first – the bot passes on GitHub's signed file unchanged and keeps only daily totals by version, system, processor
  and kind (no IP, no id, no single requests; 400 days; Art. 6(1)(f) GDPR) – and GitHub
  (`github.com/souldewapp/souldew/releases/latest/download/latest.json`) when that doesn't answer or doesn't verify. Switch: Settings › About › **“Check for updates automatically”** (`"updateCheck": false` in `config.json`;
  also in the welcome tour and on the Windows installer's page). Off: souldew only asks when you click “Check for
  updates”; a download only ever starts when you click “Update”.
- **Playing together:** SoulLink apps find each other over public Nostr relays and then connect directly (WebRTC),
  with a public MQTT broker as a fallback. Only encrypted tracker data – never games or saves.
- **Pictures:** Pokémon sprites and game covers are loaded from public GitHub repositories (PokeAPI,
  libretro-thumbnails, `raw.githubusercontent.com`) and cached – the default sprites once in the background after the
  first start, so boards work offline. The souldew+ preview pictures (the library's handheld tile, the souldew+ page)
  come from `accounts.souldew.app/v1/previews`, signed, at most every 10 minutes – no sign-in, nothing about you.
- **Your souldew account, only once you sign in:** `accounts.souldew.app` – the session, your profile, friends and
  their online status, invites, souldew+ (also the 7-day souldew+ trial: the service remembers, as a keyed hash of
  your Discord id, that your Discord account used it – so it can't be started twice). Signed out, nothing goes there.
- **“Find a SoulLink partner”, only when you post:** what you type in the form (game, partners, language and time
  zone, when you play, rules) goes through `accounts.souldew.app` to the souldew Discord bot, which posts it in
  #find-a-partner under your Discord name – like the bot's own form on Discord.
- **Community hub, only once you open it:** `accounts.souldew.app` – see [Community hub](#community-hub).
- **Discord, only if you set it up:** a Discord webhook you enter for a run, or Live runs (Settings › Discord), which
  post the events you share.
- **Your Discord status (“Playing souldew”):** while souldew runs, the desktop app tells the **Discord app on the same
  computer** – over its local socket, not over the internet – what to show in your status: the game (a ROM hack by its
  name), the mode (SoulLink, Nuzlocke, Play together, with how many of the run's players are online), the area and your
  badges, when the game started, and the console; in the menus just “In the menus”. Discord then shows it to the people
  who can see your status, like any game's. Never a run's name, an invite code, a file path or another player's name;
  with streamer mode on, a game souldew doesn't know by name is called by its console only. The pictures come from
  `souldew.app/assets/img/discord/` (Discord loads them). Nothing happens when Discord isn't running. Switch: Settings ›
  Online › Discord › **“Show what I'm playing on Discord”** (on by default; `"discordActivity": false` in
  `config.json`), and **“Show the area”** (`"discordArea": false`). Off: the status is cleared at once. The code:
  [`web/lib/discordactivity.mjs`](../web/lib/discordactivity.mjs), [`server/lib/discordactivity.mjs`](../server/lib/discordactivity.mjs),
  [`server/lib/discordipc.mjs`](../server/lib/discordipc.mjs).

## Community hub

The hub in the desktop app (runs, comments, feed, lobbies, rule templates, live watching, the souldew Discord's
channels) talks only to `accounts.souldew.app`, through the local server, and only while you are signed in and use it.
The iPhone app has no hub. The API: the accounts repo's `docs/HUB.md`; the rules and moderation:
<https://souldew.app/hub-rules.html>; the binding text: privacy policy section 3.9 / Datenschutzerklärung 6.1.

### Before it opens

You give an age band (`13_15` or `16_plus`, self-declared, not checked) and accept the hub's terms of use
(<https://souldew.app/terms.html>) and the community rules – stored with the time and the version of the terms; a newer
version asks for a new acceptance (the service answers `rules_accepted: false` with `terms.update: true`, and the app
shows the rules step again with a note that they changed – DSA Art. 14(2)). `under_13` is refused and nothing is stored
at the service; the app only keeps the time of that answer in its local storage for 24 hours and shows the "not yet"
page instead of the age question meanwhile (nothing is sent). With `13_15` nothing can be public
(public wall, public pinboard and the public web profile are refused) and the pinboard takes no pictures, and **the
features that rest on consent are not offered** (run chronicle, trophy list, feed, live watching, weekly-challenge
leaderboard): under Art. 8 GDPR a consent under 16 needs the parents (Germany kept 16). The accounts service enforces it
(`403 age_consent`), not only the app.

### What the accounts service stores – only for what you use

| What | When | Kept |
|------|------|------|
| Run chronicle: name, game, system, mode, result, times, badges, deaths, team, graveyard (dex, nickname, level, cause, place), rules, friend partners, challenge week | when a run ends, only while the chronicle is on (16+; default off; friends or public) | until you delete the run or the account |
| Trophy list (achievement ids) | only while the chronicle is on | replaced on each upload; with the account |
| Comments, reactions | when you write / react | until deleted (by you, the wall's or run's owner, or a moderator) or the account |
| Pinboard blocks: text, ASCII art, picture/GIF caption, order | when you add one (default visible to friends; only me / everyone from 16 with a profile visible to everyone) | until you delete the block or the account |
| Pinboard pictures (PNG, JPEG, WebP, GIF ≤ 2 MB, ≤ 1024 px) in a private Cloudflare R2 bucket, rebuilt without EXIF/GPS, XMP, ICC, comments; size, type, SHA-256 | when you upload one (16+, accounts older than 7 days) | with the block; an upload never pinned: 1 hour; removed by a moderator: deleted at once, its SHA-256 kept 180 days so it can't be uploaded again |
| Feed events (badges, "used your rules") | only while the feed is on (16+; default off) | 180 days; with the account |
| Lobbies and members | when you open / join one (posted to Discord #lfg only for hosts 16+ with a linked Discord account; hosts 13–15: never) | closed after the start day or 7 days, deleted 30 days after closing; with the account |
| Rule templates (own, saved copies), versions, start/finish/win counts | when you save or share one | until deleted; a shared one others saved stays in their copies as "a former trainer" |
| Channel messages you write, read markers | when you post (needs a linked Discord account) | with the account; posted to Discord by the bot under your souldew name and picture |
| Copy of the bridged Discord channels: Discord name, Discord id, picture, text, attachment names | as Discord members write (not for members who used `/hub optout` on the souldew Discord) | 30 days (Discord is the archive); edits and deletes on Discord applied; `/hub optout` deletes a member's copies |
| Live snapshot: run name, game, mode, place, badges, deaths, minutes, teams, board | every ~20 s while you play, only with live watching on (16+; default off; friends, or everyone – then listed under Live now) | latest only; deleted on stop or 5 minutes after the last one |
| Live viewers: viewer account + time (only to show "N watching", never who) | when someone opens a live run | 10 minutes; deleted when live watching goes off |
| Moments of open runs for "Right now": a badge; a death of a Pokémon of level ≥ 20 (dex, nickname, level, place, cause); challenge-mode events | only with the chronicle **public** (16+, community-visible) | 14 days |
| Weekly challenge progress: badges, deaths (with the Discord id, to the bot's leaderboard) | while a challenge run is going, only with the chronicle on (16+) and a linked Discord account | in the bot's leaderboard for the week |
| Mutes | when you mute someone | until you unmute / the account |
| Held / hidden items with the classifier verdict | when the filter or the classifier holds a text, or reports hide it | until a moderator decides – nothing is removed by time |
| Moderation actions (held/removed/restored/hidden/timeout) with reason (statement of reasons), moderator as keyed hash (`discord` / `auto` for a ban or timeout on the Discord server); for reporters the outcome of their report (upheld/rejected) | on each action | with the account; after deletion 180 days under a keyed hash (like reports) |
| Discord bans and timeouts (from the bot's gateway): the banned member's Discord id; a linked account's timeout end and whether the gateway set it automatically | when the gateway sees a ban, unban or timeout on the souldew Discord server | a ban until it is lifted; a timeout until it ends (the notice: as moderation actions) |
| Reports: the item and, for messages, the 5 messages before it | when someone reports | 180 days after they are resolved |
| DSA web notices: url or a description of where the content is, reason, explanation, optional name and email, receipt time, decision with reasons | when someone sends the form on hub-rules.html | 180 days |
| Public web profile `souldew.app/u/<handle>` | only `16_plus`, only when switched on (default off) | shown while on |

Counts only, no table of their own: the number of people online on the hub's home page (from the account presence of
people whose status is visible, last 3 minutes), HoF/Graveyard counts, template "used by" counts. Everything
community-wide is limited to people who opted in, are 16+, aren't suspended, banned on Discord or set to "nobody",
and never shown to someone they muted or blocked (or who blocked them).

### The automated check

Messages, comments, lobby and template texts that pass the word filter go to the interface of Anthropic, PBC (USA),
Claude Haiku 5.5 (`claude-haiku-5-5`) on the Anthropic Messages API: the text, its kind and for messages up to 5 earlier
lines (also by other people) – no account id, name or IP. The answer is strict JSON, allow or hold plus a reason; people
decide on held items. Anthropic is our processor; by its own account it doesn't store API content by default and
doesn't train on it; content its automated safety systems flag can be kept for up to 2 years. The transfer to the USA
rests on the EU standard contractual clauses (with a transfer impact assessment). No key, a timeout or an error → nothing
is decided by the model: new accounts' texts are held, older accounts' texts shown and checked again later. In the hub
the model never removes anything and nobody is timed out or banned by it – moderators decide on what it holds.

### Automatic protection on the Discord server

The souldew Discord bot's gateway acts on its own on messages written **on Discord** (never on webhook messages, so
never on what is posted from the app) – without a person deciding first:

| Trigger | Action |
|---|---|
| Known scam pattern | message deleted, **1-hour timeout** |
| Spam wave: the same message in 3+ channels within 60 s, or 6 messages within 10 s | messages deleted, **10-minute timeout** |
| Link from a new Discord account (younger than 7 days or joined less than an hour ago) | message deleted, a notice to the member, no timeout |
| AI check (Claude Haiku 5.5 at Anthropic, the text only) of the first 5 messages of members who joined in the last 24 hours: spam, scam, harassment or sexual with confidence ≥ 0.9 | message deleted; scam: **1-hour timeout** too |

After a scam or spam action the member's further messages in the next 30 s are deleted too. Bans are never automatic (only moderators, also through the #mod-log Ban button). Every action is posted to the private
#mod-log with Remove timeout / Ban / Reviewed buttons – a moderator can lift a timeout there, but there is no forced
review of each one. A message the gateway acted on is not relayed to the app; earlier messages of a spam wave that were
relayed are deleted from the app's copy with the Discord delete. **Effect in the hub:** the gateway reports bans,
unbans and timeouts (`POST /internal/hub/member-event`, its own timeouts with `auto: true`): a timeout pauses the linked
account's posting in the hub until it ends (`403 hub_muted`); while banned the account can't post in the hub at all
(`403 discord_banned` – messages, comments, lobbies, shared templates, pinboard, reactions), its Discord messages are
hidden and it doesn't appear community-wide; the unban restores it. The linked account gets a notice each time (an
automatic timeout says so, `by: "automatic"`).
Numbers and cost: the accounts repo's `docs/HUB-MODERATION.md` (OpenRouter is no longer used for anything in the hub;
the bot's separate ticket assistant still uses it and never sees hub data).

### The pinboard: no automated check

Pinboard texts and pictures are **not** sent to Anthropic or any other AI service (no running API costs): texts pass
the local word filter (and links, domains and mentions are refused), pictures only the server's own file check. A
block three people report (one, for sexual content) is hidden and shown to the moderators in the souldew Discord's private #mod-log –
its text, and for a picture only a link: **the picture is not uploaded to Discord**. The link (HMAC-signed, 24 hours,
only that picture, only while the item waits for a decision, never for Discord's link-preview crawler) opens the
picture from the accounts service in the moderator's browser.
Pictures are served only by the accounts service to people allowed to see the block; the app loads them through its
local server, never from another address.

### Deleting

Every run, comment, message, lobby, template and pinboard block can be deleted on its own; messages you posted are deleted on Discord
too. Deleting the account deletes all hub data as in the table (messages also on Discord); moderation records and
reports stay 180 days under a keyed hash. The account's data export includes the hub data, the pinboard's pictures
included (as base64).

### Notices and reports

Three reports by different people (accounts at least 7 days old) hide an item until a moderator looks; a report as
illegal content goes to #mod-log at once. Every reporter gets the decision as an in-app notice with the way to appeal
(DSA Art. 16(5)). The web form (`POST /v1/dsa/notice`) answers with a confirmation and a reference number; the decision
goes to the email address given (sent by hand until the e-mail service is set up).

### Your right to object

Processing based on legitimate interest (word filter, automated check, reports, the copy of the Discord channels, the
viewer and online counts) can be objected to at any time at support@souldew.app (Art. 21 GDPR) – Discord members whose
messages are mirrored included; for them `/hub optout` on the souldew Discord does it at once.

### Switching it off

In the hub's settings: chronicle, feed and live watching off (default; under 16 always off), wall off/friends, pinboard only me/friends, public profile off. Off applies to
what others see at once; delete runs or the account to remove what was stored.

## The Windows installer

Before it installs anything, the Windows installer shows a **Privacy** page: the text above in short (what souldew
sends by itself, what it sends only when you use a feature, and what the installer changes on your PC), a link to the
privacy policy, and a checkbox for each of the two automatic connections – “Count me in ‘playing now’ (anonymous)” and
“Check for updates automatically”. Both are ticked as your settings have them (on, unless you switched them off in
the app). What you change there goes into `installer-choices.json` in your data folder; souldew applies it once at
its next start and deletes the file. The in-app update runs the installer silently (`/S --updated`): no page, your
settings stay as they are. (The code: [`build/installer.nsh`](../build/installer.nsh),
[`electron/installerchoices.mjs`](../electron/installerchoices.mjs).)

What the installer changes on your PC: souldew goes into `%LOCALAPPDATA%\Programs\souldew`, for your Windows user only
and without administrator rights; the Start menu gets “souldew” and “souldew (safe graphics)”, the desktop a shortcut,
and Settings › Apps an entry to uninstall it. No file types, no web links (URL protocols), no services, no autostart.
Your data lives in `%APPDATA%\SoulLink Studio`.

Uninstalling (Settings › Apps, or “Uninstall souldew.exe” in the install folder) asks whether your data folder should
go too – “No” is the default and keeps your runs, saves, settings, trophies and library for a later installation –
and removes the program, both Start menu entries, the desktop shortcut and the entry in Settings › Apps. An update
never asks and never deletes anything.
