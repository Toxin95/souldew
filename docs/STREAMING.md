# Streaming with souldew

OBS overlays, the coffee pop-up, Pokélink themes and the overlay API. Back to the [README](../README.md).
Building your own layout? The **[open stream API](STREAM_API.md)** has the run's data, live events and sprites.

## Streamer mode

**Streamer mode** (Stream page): one switch covers invite codes (also in the "copied" toast), folders and file names, the Discord webhook and locks the spoiler tab. A LIVE badge shows next to "souldew".

## OBS overlays

Each widget has a live preview, its own URL and **Drag into OBS** (the browser source gets the right size via `layer-width`/`layer-height`).

**One set of links for every run.** By default the links follow the **current run** (`/overlay?run=current&w=…`): the
run open in souldew, else the one played last. Start a new run, join one or open another and every overlay switches
by itself within a moment – OBS keeps the same browser sources, nothing to re-import. The **Run** menu on the Stream
page can pin the links to one run instead (`?run=<id>`); links made before 2.3.1 carry their run ID and keep showing
that run.

**Fixed size.** Every widget fills exactly the size of its browser source, from the first catch to a full team: the
team strip and the team card keep six places (free ones wait as faint empty slots), the counters keep a place for the
badges, "You are here" keeps one plate per player, and long names are shortened instead of widening anything. So a
widget never grows or moves in your scene – place it once. The size comes from the link (`layer-width`/`-height`); a
run with more players than the source was made for is scaled down to fit inside it, and a browser source smaller than
that size (OBS's default 800 × 600) scales the widget down instead of cutting it off.

The widgets:

- **Team strip** – one column per linked group with level, HP, status, shiny sparkle; dead groups turn grey.
- **Team card** – one player in detail with HP numbers, badges and play time.
- **Counters** – alive, graveyard, caught, badges per player.
- **You are here** – each player's location and current battle.
- **Alerts** – death (with the whole linked group and the opponent), catch, badge, evolution, every 10th level, run over; optional chiptune sound.
- **Stats bar.**

**Challenge mode widgets** (3.1) – listed on the Stream page while the run uses challenge modes:

- **Challenge modes** – a strip with every mode that is on and what it is doing: the roulette's pick, the bomb's
  carrier, the drawn type(s), the lives left, a boss battle on the line.
- **Roulette wheel** – spins live the moment the host's app draws, in step with the app (a draw that is a few seconds
  old when the overlay gets it spins for the rest of the time), then shows the group whose fall ends the run and the
  badge after which it spins again. Opened later, it shows where it landed.
- **Bomb** – the carrier with its group, the bomb hopping over after every battle and the explosion when its carrier
  falls; below, what the explosion costs.
- **Type wheel** – the type lottery's wheel (one reel per player with "each their own"), spinning live like the
  roulette, then the type the team has to keep to.
- **Boss on the line** – invisible until a player is in a boss battle with Boss sudden death on, then a red plate with
  the boss's Pokémon.
- **Blame account** – SoulLink with several players: per player the deaths their own Pokémon set off, and at the end
  of the run whose death ended it.

The **Alerts** widget also announces the roulette's pick, the bomb going off (with the lives it cost), a Random link
victim and which mode ended the run. All of them use the look, size and language options like the other widgets; with
reduced motion (or `&anim=0`) nothing spins or moves. They show no invite codes, file names, seeds or spoilers – a type
lottery's result is the run's rule, not a spoiler.

**Coffee pop-up** – when someone meets a legendary or mythical Pokémon while live tracking runs, there's a 25 % chance
(once per species and run, at most every 20 minutes) that the Alerts overlay shows a toast with a joke about that very
Pokémon, the "Buy me a coffee" link and a QR code, for about 12 seconds. On by default; Settings › About switches it
off.

Options per widget (layout, players, nicknames/HP/area names) and for all (glass/solid/minimal look, 75–150 % size, language). Overlays get changes pushed instantly, show "reconnecting …" if the app goes away and keep the last picture. "Test alert" sends a sample to every open overlay, and the page shows which widgets are live in OBS right now. Old links (`/overlay?run=…`) keep working. Changing a widget's layout, players or nickname/HP options changes its size – drag it into OBS again (or set the size shown under it).

## Overlay API

The endpoints below feed souldew's own overlays. For your own layout use the versioned [open stream API](STREAM_API.md) (`/api/v1`) – it is documented, stable and has CORS.

Everything runs on this computer only (`127.0.0.1`), read-only, without room keys, file names, device IDs or spoilers. The app port is normally `47390`; if that's taken the app picks a free one (the Stream page shows the real addresses).

**Snapshot** – `GET /api/runs/<id>/overlay?lang=en` (run ID from the Stream page, or `current` for the current run – 404 while there is none; language `de|en|fr|es|it`):

```json
{ "v": 1, "id": "aaaa0004", "name": "Robin & Kim", "mode": "soullink", "gen": 4, "slots": ["p1", "p2"],
  "players": { "p1": { "name": "Robin" } },
  "doc": {
    "live:p1":  { "badges": 3, "playTime": { "h": 4, "m": 7 }, "party": [{ "key": "…", "area": "route-29", "species": 155, "nick": "EMBER",
                  "level": 20, "hp": 30, "maxHp": 34, "status": 0, "shiny": false }], "at": 1761000000000 },
    "party:p1": ["starter", "route-29"],
    "enc:route-29:p1": { "outcome": "caught", "species": 161, "level": 3, "nickname": "", "shiny": false },
    "pair:route-29": { "state": "alive" },
    "where:p1": { "gen": 4, "id": 177, "name": "Route 29", "fight": { "kind": "wild", "species": 16, "level": 3 } },
    "feed:…":   { "at": 1761000000000, "type": "catch", "slot": "p1", "area": "route-29", "species": 161 }
  },
  "species": { "155": "Cyndaquil" }, "areas": { "route-29": "Route 29" }, "at": 1761000000000 }
```

`status` is the game's status word (Gen 3/4: bits 0–2 sleep, 3 poison, 4 burn, 5 freeze, 6 paralysis, 7 toxic) or a short code; `hp` 0 means fainted, `pair:<area>.state` `dead` means in the graveyard. Field names and meaning: `shared/overlay.mjs`.

A run with challenge modes also has `modes` (the stream API's `modes` without the area names, see
[STREAM_API.md](STREAM_API.md#challenge-modes)) and, with the type lottery, `typeNames` (every type's name in the
overlay's language); `where:<slot>.fight.boss` is `true` in a boss battle with Boss sudden death on.

**Live** – `GET /api/runs/<id>/overlay/events?lang=en` is a Server-Sent Events stream: an `event: snapshot` with the same JSON right away, then a new one on every change (about 150 ms after it is saved); `event: test` for "Test alert", `event: gone` when the run was deleted. With `current` instead of an ID the stream follows the current run: when another run becomes current, the next `snapshot` is that run's (a different `id`), and `event: norun` says there is no run (yet). Pages of other websites get a 403 – an OBS browser source (no `Origin`) or a local script may read.

## Pokélink themes

Switch on the **Pokélink bridge** on the Stream page. souldew then also listens on `127.0.0.1:3000` (port configurable) and speaks the socket.io protocol the themes from [pokelink-web-sources](https://github.com/pokelinkapp/pokelink-web-sources) expect (socket.io-client 2.x, Engine.IO 3). Open a theme with the ending shown on the Stream page instead of its own `?user=…`, e.g. `index.html?user=Robin&server=http://127.0.0.1&port=3000`; `user` is the player's name or `p1`–`p4`. Like the overlays it follows the current run, unless a run is pinned in the Stream page's **Run** menu. Events:

- `client:players:list` on connect: `[{ id, username, party: [{ slotId: 1–6, pokemon | null }], trainer: { name, game: { id: "POKEMON HG", friendlyName, generation }, badges: [{ name: "Zephyr", value: 0|1 }] } }]`
- `client:party:updated` `{ id, username, update: { party } }` and `player:trainer:updated` `{ id, username, trainer }` when something changes for that player
- `player:party:death` `{ username, pokemon }` when a Pokémon goes to the graveyard
- `pokemon`: `pid, species, speciesName` (English – themes build the sprite name from it), `nickname, level, hp: { current, max }, isShiny, isEgg, isFemale, isGenderless` (0/1), `heldItem` (the game's item ID), `status: { psn, slp, par, frz, brn }`, `dead, types: [{ label }], move1`–`move4: { name, type }, locationMet` (area name). Values souldew doesn't read (EXP, nature, ability, IVs/EVs, Pokérus) come empty or 0.

Allowed are themes opened from disk (`file://`, or OBS's **Local file** – how OBS runs a downloaded or custom theme) and from Pokélink's own sites (`*.pokelink.xyz`, `pokelink.app`, `pokelinkapp.github.io`); other websites get no readable answer. A theme served by another web server on this computer (`http://localhost:<port>`, e.g. a theme you develop with a local dev server) needs the switch **Also themes from another web server on this computer** on the Stream page – off by default, so other programs' local web pages can't read your teams. If Pokélink itself is running, port 3000 is taken – close it or pick another port in souldew.

What the bridge hands out is meant for the stream: names, teams (in a randomized run that shows what each player got), levels, HP, moves, items, badges and deaths. Never room keys, invite codes, device IDs, file names or folders.
