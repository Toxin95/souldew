// What the app posts to the Community Hub by itself (docs/HUB.md §1, §2, §4, §9) – each only while the player switched
// it on (Settings › Account › Community), and only for this computer's own player:
//   - a run that ends (won, failed, given up) goes into the run chronicle (chronicle ≠ off) – once: client_key is a hash
//     of the run and the account, so a repeat is a no-op on the service;
//   - a new badge goes to the friends' feed (feed on) and to the community's Right now (runs shared with everyone);
//   - a death of note (a Pokémon of level 20 or more) of an open run goes to the community's Right now (runs shared
//     with everyone – the service checks that again);
//   - so does what a 3.1 challenge mode set off (shared/modes.mjs, same rule): the roulette's pick died, the bomb went
//     off, this player's Pokémon was Random link's victim, a boss battle ended the run;
//   - a run for the weekly challenge reports its badges and deaths while it is going (chronicle ≠ off; the service
//     only passes it on with a linked Discord account);
//   - while a run is open in the play view, a live snapshot every `every` seconds (live watch = friends or everyone),
//     taken down when the run closes or the app quits;
//   - the unlocked trophy ids, for the trophy comparison on profiles (chronicle ≠ off).
// Never a file name, a path, a ROM name, a room key or a partner's account: names go through withoutFileNames, the
// rest are numbers, species and the rule values. Runs and badges from before the hub was switched on are not posted –
// the first look only notes where everything stands.
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { writeFileAtomic } from '../fsutil.mjs';
import { hubPath } from './hub.mjs';
import { hubReady, runBody, badgeBody, eventBody, liveBody, trophiesBody } from './hub-clean.mjs';
import { templateFromRules } from '../../../shared/ruletemplates.mjs';
import { withoutFileNames, shortGameName, cleanText } from '../../../shared/social.mjs';
import { modeState, linkActive, usesNewModes } from '../../../shared/modes.mjs';
import { slotsOf, runMode } from '../../../shared/slots.mjs';

const RESULT = { won: 'won', failed: 'failed', ended: 'abandoned' };
const BADGE_FRESH = 24 * 3600000; // a badge older than this when first noticed isn't news any more
const BADGES_PER_TICK = 3;
const DEATH_LEVEL = 20; // a death "of note" for the community: a Pokémon that had grown with the run
const DEATHS_PER_TICK = 2;
const MODES_PER_TICK = 2;
const MODES_AT_END = 5;
const TROPHIES_EVERY = 10 * 60000;
const LIVE_EVERY = 20; // s – the service says how often it wants them (`every`)
const LIVE_IDLE = 3 * 60000; // no report from the play view for this long: the run isn't open any more
const RUN_ID = /^[a-f0-9]{8}$/;

/** The client_key of a run for an account: stable per run and account, says nothing about either. */
export const runKey = (runId, accountId) => createHash('sha256').update(`souldew-run:${runId}:${accountId}`).digest('base64url').slice(0, 32);

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const iso = (ms) => (Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null);

/** In-game minutes of `slot` in a run doc's entries (live:<slot>.playTime). */
export function playMinutesOf(entries, slot) {
  const pt = entries?.[`live:${slot}`]?.v?.playTime;
  if (typeof pt === 'number' && Number.isFinite(pt)) return Math.floor(pt / 60);
  if (pt && Number.isInteger(pt.h)) return pt.h * 60 + (Number.isInteger(pt.m) ? pt.m : 0);
  return 0;
}
const docValue = (entries, k) => {
  const e = entries?.[k];
  return e && typeof e === 'object' && e.v !== undefined ? e.v : null;
};

/** A digest's team: the tracked party of `me`, else its living catches (highest level first). */
export function teamOf(d) {
  const party = d.lives?.[d.me]?.party || [];
  const list = party.length ? party.map((p) => ({ dex: p.species, level: p.level, nick: p.nick }))
    : d.catches.filter((c) => !c.dead).sort((a, b) => (b.level || 0) - (a.level || 0)).map((c) => ({ dex: c.species, level: c.level, nick: c.nickname, shiny: c.shiny }));
  return list.slice(0, 6).map((m) => ({ dex: m.dex, ...(m.level ? { level: m.level } : {}), ...(m.nick ? { nick: m.nick } : {}), ...(m.shiny ? { shiny: true } : {}) }));
}

/** A digest's fallen: species, nickname, level, what got them (a level and a species) and where. name(dex): English. */
export function graveyardOf(d, name = () => '') {
  return d.catches.filter((c) => c.dead).slice(0, 60).map((c) => {
    const k = c.killer;
    const cause = k?.species ? cleanText(`${k.level ? `Lv. ${k.level} ` : ''}${name(k.species) || ''}`, 40) : '';
    const level = c.deathLevel ?? c.level;
    return { dex: c.species, ...(c.nickname ? { nick: c.nickname } : {}), ...(level ? { level } : {}), ...(cause ? { cause } : {}), ...(c.areaName ? { where: c.areaName } : {}) };
  });
}

/** A run end by a challenge mode (run:status reason) → the moment's mode and event (the app's words: hub.tk.mode.*). */
const MODE_END = { roulette: ['roulette', 'pick_died'], boss: ['boss', 'ended_run'], bomb: ['bomb', 'exploded'] };

/**
 * What the challenge modes set off in a run (its { manifest, entries }), for the community's Right now – only what
 * concerns the whole run or `me`'s own Pokémon: the run ended by the roulette's pick dying, by a boss battle or by the
 * bomb; the bomb going off and costing lives (its log line `feed:bomb-blast-<seq>`); a Random link draw that took one
 * of `me`'s Pokémon (an active `draw:link:<area>` with `me` among the victims). Never a partner's name or slot.
 * → [{ key, at, mode, event, dex? }] oldest first; [] for a run without the 3.1 modes.
 */
export function modeMoments(run, me) {
  const manifest = run?.manifest;
  if (!manifest) return [];
  const entries = run.entries || {};
  const st = modeState(entries, { slots: slotsOf(manifest), mode: runMode(manifest) });
  if (!usesNewModes(st.rules, st.mode)) return [];
  const mine = (area) => {
    const e = st.encs[`${area}:${me}`];
    return e?.outcome === 'caught' && Number.isInteger(e.species) ? e.species : null;
  };
  const out = [];
  const end = st.status?.state === 'failed' ? MODE_END[st.status.reason] : null;
  if (end) out.push({ key: `end:${st.status.reason}`, at: Number(st.status.at) || st.stamp('run:status'), mode: end[0], event: end[1], dex: mine(st.status.area) });
  for (const [k, e] of Object.entries(entries)) {
    if (!k.startsWith('feed:bomb-blast-') || !e?.v || typeof e.v !== 'object') continue;
    out.push({ key: k.slice(5), at: Number(e.v.at) || Number(e.t) || 0, mode: 'bomb', event: 'exploded', dex: mine(e.v.area) });
  }
  for (const rec of Object.values(st.draws.links)) {
    const v = rec?.victims?.[me];
    if (!v || !linkActive(st, rec)) continue;
    out.push({ key: `link:${rec.area}`, at: Number(rec.at) || 0, mode: 'random-link', event: 'victim', dex: Number.isInteger(v.xEnc?.species) ? v.xEnc.species : null });
  }
  return out.filter((m) => m.at > 0).sort((a, b) => a.at - b.at);
}

/**
 * The live board (§9): one row per area with an encounter – the players' Pokémon in slot order, and whether the link
 * is dead, in a team (alive) or boxed. From the run doc's entries.
 */
export function boardOf(entries, slots, me, areaName = (k) => k) {
  const v = (k) => docValue(entries, k);
  const inParty = new Set();
  for (const s of slots) for (const p of v(`live:${s}`)?.party || []) if (p?.area) inParty.add(String(p.area));
  const areas = new Map();
  for (const k of Object.keys(entries || {})) {
    const m = /^enc:(.+):(p[1-4])$/.exec(k);
    if (!m || !slots.includes(m[2])) continue;
    const e = v(k);
    if (!e || e.outcome !== 'caught' || !Number.isInteger(e.species)) continue;
    const row = areas.get(m[1]) || { mons: Object.fromEntries(slots.map((s) => [s, null])), at: num(e.at) ?? Infinity };
    row.mons[m[2]] = e.species;
    row.at = Math.min(row.at, num(e.at) ?? Infinity);
    areas.set(m[1], row);
  }
  return [...areas.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, 80).map(([key, row]) => ({
    area: withoutFileNames(cleanText(v(`area:${key}`)?.name, 40) || areaName(key), 40) || 'Area',
    mons: slots.map((s) => row.mons[s]),
    state: v(`pair:${key}`)?.state === 'dead' ? 'dead' : inParty.has(key) ? 'alive' : 'boxed',
  }));
}

/**
 * file: where the posting state lives (hub-auto.json – which runs and badges were already handled, per account, and
 * each run's template and weekly challenge as the wizard noted them); call(path, opts): an authorized service call
 * (throws the page's error); hubMe: ./hub.mjs createHubMe; signedIn(); accountId(); digests(): every run's digest
 * (server/lib/trophies.mjs runDigests); readRun(id): { manifest, entries } of a run, or null; trophies(): unlocked ids;
 * gameOf(gameId): { title, system }; speciesName(dex); now; setTimer/clearTimer: for tests.
 */
export function createHubAuto({ file, call, hubMe, signedIn, accountId, digests, readRun, trophies = () => [], gameOf = () => ({ title: '', system: null }), speciesName = () => '', now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let state = null;
  let ticking = null;

  function load() {
    if (state) return state;
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      state = { accounts: raw?.accounts && typeof raw.accounts === 'object' ? raw.accounts : {}, runMeta: raw?.runMeta && typeof raw.runMeta === 'object' ? raw.runMeta : {} };
    } catch {
      state = { accounts: {}, runMeta: {} };
    }
    return state;
  }
  function save() {
    mkdirSync(dirname(file), { recursive: true });
    writeFileAtomic(file, JSON.stringify(state));
  }

  /** The wizard's note about a new run: the template it started from and the weekly challenge it is for. */
  function noteRun(runId, { template = null, challengeWeek = null } = {}) {
    if (!RUN_ID.test(runId)) return;
    const meta = {};
    if (template?.id && /^[A-Za-z0-9_-]{3,64}$/.test(template.id)) meta.template = { id: template.id, version: Number.isInteger(template.version) ? template.version : null, changed: template.changed === true };
    if (typeof challengeWeek === 'string' && /^\d{4}-W\d{2}$/.test(challengeWeek)) meta.challengeWeek = challengeWeek;
    const s = load();
    if (Object.keys(meta).length) s.runMeta[runId] = meta;
    else delete s.runMeta[runId];
    save();
  }

  /** The chronicle body of an ended run (its digest + doc). */
  function runPost(d, acc) {
    const run = readRun(d.id);
    const entries = run?.entries || {};
    const rules = docValue(entries, 'rules') || run?.manifest?.rules || {};
    const meta = load().runMeta[d.id] || {};
    const g = gameOf(d.gameId);
    const keys = templateFromRules(rules, [], { mode: d.mode }).keys;
    return runBody({
      client_key: runKey(d.id, acc), name: withoutFileNames(d.name, 60) || 'Run', game: withoutFileNames(g.title, 60) || 'Pokémon', game_id: d.gameId || undefined,
      system: g.system || undefined, mode: run?.manifest?.mode === 'together' ? 'together' : d.mode, result: RESULT[d.status.state],
      started_at: iso(d.createdAt), ended_at: iso(d.status.at) || iso(now()), duration_min: playMinutesOf(entries, d.me), badges: d.badges, deaths: d.deaths.length,
      partner_count: Math.max(0, Math.min(3, (d.players || 1) - 1)), team: teamOf(d), graveyard: graveyardOf(d, speciesName),
      rules: { keys, modes: Array.isArray(rules.modes) ? rules.modes : [], ...(meta.template ? { template_id: meta.template.id, ...(meta.template.version ? { template_version: meta.template.version } : {}) } : {}) },
      ...(meta.challengeWeek ? { challenge_week: meta.challengeWeek } : {}),
    });
  }

  /** One look at every run: post what ended and the new badges, the trophies when they changed. */
  async function tick() {
    if (!signedIn()) return;
    if (ticking) return ticking;
    ticking = (async () => {
      const acc = accountId();
      if (!acc) return;
      let me;
      try {
        me = await hubMe.get();
      } catch {
        return; // offline, or the hub isn't there: next time
      }
      if (!hubReady(me)) return;
      const set = me.settings;
      const shareBadges = set.feed || set.chronicle === 'public';
      const s = load();
      const mine = (s.accounts[acc] ||= { runs: {}, baseAt: null, trophies: null, trophiesAt: 0 });
      const list = digests().filter((d) => !d.archived && d.id);
      const first = !mine.baseAt;
      if (first) mine.baseAt = now();
      let changed = first;
      let badgesLeft = BADGES_PER_TICK;
      for (const d of list) {
        let rec = mine.runs[d.id];
        if (!rec) {
          // first seen: a run already there before the hub (or ended before it) is history, not news
          const old = first || (d.createdAt && d.createdAt < mine.baseAt) || (d.status?.at && d.status.at < mine.baseAt);
          rec = mine.runs[d.id] = { badges: old ? d.badges : 0, ended: old && !!d.status, deathAt: old ? now() : mine.baseAt, modeAt: old ? now() : mine.baseAt };
          changed = true;
        }
        rec.deathAt ??= now(); // a run noted before deaths were posted: from now on
        rec.modeAt ??= now(); // … and before challenge-mode moments were
        let deathsLeft = DEATHS_PER_TICK;
        // new badges → the feed (only while it is on; badges earned while it's off aren't posted later)
        if (d.badges > rec.badges) {
          for (let n = rec.badges + 1; n <= d.badges && shareBadges && badgesLeft > 0; n++) {
            const at = d.badgeAt?.[n];
            if (at && now() - at > BADGE_FRESH) continue;
            badgesLeft--;
            try {
              await call(hubPath('/events'), { method: 'POST', json: badgeBody({ game: gameOf(d.gameId).title, game_id: d.gameId || undefined, number: n, run_name: d.name }) });
            } catch (e) {
              if (e?.code === 'acctOffline' || e?.status >= 500 || e?.status === 429) { badgesLeft = 0; break; }
            }
          }
          if (badgesLeft > 0 || !shareBadges) rec.badges = d.badges;
          changed = true;
        }
        // deaths of note of an open run → Right now (runs shared with everyone; the rest is never sent)
        if (!d.status) {
          const fresh = d.catches.filter((c) => c.dead && c.diedAt && c.diedAt > rec.deathAt && now() - c.diedAt < BADGE_FRESH).sort((a, b) => a.diedAt - b.diedAt);
          if (fresh.length) {
            let upTo = rec.deathAt;
            for (const c of fresh) {
              const level = c.deathLevel ?? c.level;
              if (set.chronicle === 'public' && level >= DEATH_LEVEL) {
                if (deathsLeft <= 0) break;
                deathsLeft--;
                try {
                  const k = c.killer;
                  const cause = k?.species ? cleanText(`${k.level ? `Lv. ${k.level} ` : ''}${speciesName(k.species) || ''}`, 40) : '';
                  await call(hubPath('/events'), { method: 'POST', json: eventBody({
                    kind: 'death', game: gameOf(d.gameId).title, game_id: d.gameId || undefined, run_name: d.name, dex: c.species, nick: c.nickname || undefined,
                    level, where: c.areaName || undefined, cause: cause || undefined,
                  }) });
                } catch (e) {
                  if (e?.code === 'acctOffline' || e?.status >= 500 || e?.status === 429) break;
                }
              }
              upTo = c.diedAt;
            }
            if (upTo !== rec.deathAt) {
              rec.deathAt = upTo;
              changed = true;
            }
          }
        }
        // what a challenge mode set off (open runs and a run that just ended by one) → Right now (runs shared with
        // everyone; with the chronicle not public nothing is read or sent, and what happened meanwhile stays unsent)
        if (!d.status || !rec.ended) {
          if (set.chronicle !== 'public') rec.modeAt = Math.max(rec.modeAt, now()); // (saved with the next change)
          else {
            let upTo = rec.modeAt;
            let left = d.status ? MODES_AT_END : MODES_PER_TICK; // (an ended run gets this one look only)
            let list = [];
            try {
              list = modeMoments(readRun(d.id), d.me).filter((m) => m.at > rec.modeAt);
            } catch {
              list = [];
            }
            for (const m of list) {
              if (now() - m.at < BADGE_FRESH) {
                if (left <= 0) break;
                left--;
                try {
                  await call(hubPath('/events'), { method: 'POST', json: eventBody({
                    kind: 'mode', mode: m.mode, event: m.event, game: gameOf(d.gameId).title, game_id: d.gameId || undefined, run_name: d.name,
                    ...(m.dex ? { dex: m.dex } : {}),
                  }) });
                } catch (e) {
                  if (e?.code === 'acctOffline' || e?.status >= 500 || e?.status === 429) break;
                }
              }
              upTo = m.at;
            }
            if (upTo !== rec.modeAt) {
              rec.modeAt = upTo;
              changed = true;
            }
          }
        }
        // a weekly-challenge run that is going → its badges and deaths on the challenge's leaderboard
        const week = s.runMeta[d.id]?.challengeWeek;
        if (week && !d.status && set.chronicle !== 'off') {
          const sig = `${week}:${d.badges}:${d.deaths.length}`;
          if (rec.progress !== sig && rec.progress !== 'done') {
            try {
              const r = await call(hubPath('/challenge/progress'), { method: 'PUT', json: { week, badges: Math.min(16, d.badges), deaths: Math.min(999, d.deaths.length) } });
              rec.progress = r?.final || r?.reason === 'week_over' ? 'done' : sig;
            } catch (e) {
              if (!(e?.code === 'acctOffline' || e?.status >= 500 || e?.status === 429)) rec.progress = 'done'; // past week, chronicle off …: final
            }
            changed = true;
          }
        }
        // the run ended → the chronicle
        if (d.status && RESULT[d.status.state] && !rec.ended) {
          if (set.chronicle === 'off') rec.ended = true;
          else {
            try {
              await call(hubPath('/runs'), { method: 'POST', json: runPost(d, acc) });
              rec.ended = true;
            } catch (e) {
              // offline, busy or the day's limit: again next time – anything else (chronicle switched off meanwhile, a
              // body the service won't take) is final
              if (!(e?.code === 'acctOffline' || e?.status >= 500 || e?.status === 429)) rec.ended = true;
            }
          }
          changed = true;
        }
      }
      // trophies for the comparison (chronicle on), when they changed
      if (set.chronicle !== 'off' && now() - (mine.trophiesAt || 0) > TROPHIES_EVERY) {
        const body = trophiesBody({ ids: trophies() });
        const hash = createHash('sha256').update(JSON.stringify(body.ids.slice().sort())).digest('base64url');
        if (hash !== mine.trophies) {
          try {
            await call(hubPath('/me/trophies'), { method: 'PUT', json: body });
            mine.trophies = hash;
          } catch {
            // next time
          }
          mine.trophiesAt = now();
          changed = true;
        }
      }
      if (changed) save();
    })().finally(() => { ticking = null; });
    return ticking;
  }

  // ---- live -----------------------------------------------------------------------------------------------------------
  let open = null; // { runId, slot, location, at } – the play view's last report of an open run
  let liveTimer = null;
  let liveUp = false;
  let every = LIVE_EVERY;

  /** The live snapshot of the open run, or null. */
  function snapshot() {
    const run = readRun(open.runId);
    if (!run?.manifest) return null;
    const m = run.manifest;
    const d = digests().find((x) => x.id === open.runId);
    if (!d || d.status) return null; // over: nothing live about it
    const entries = run.entries || {};
    const slots = Object.keys(d.names || {}).filter((s) => /^p[1-4]$/.test(s));
    const me = slots.includes(open.slot) ? open.slot : d.me;
    const partyOf = (s) => (d.lives?.[s]?.party || []).map((p) => ({ dex: p.species, ...(p.level ? { level: p.level } : {}), ...(p.nick ? { nick: p.nick } : {}) }));
    return liveBody({
      run_name: d.name, game: gameOf(d.gameId).title, game_id: d.gameId || undefined, mode: m.mode === 'together' ? 'together' : d.mode,
      location: open.location || undefined, badges: d.badges, deaths: d.deaths.length, minutes: playMinutesOf(entries, me),
      team: partyOf(me), partners: slots.filter((s) => s !== me).slice(0, 3).map((s) => ({ team: partyOf(s) })),
      board: m.mode === 'together' ? undefined : boardOf(entries, slots, me),
    });
  }

  function schedule(ms) {
    clearTimer(liveTimer);
    liveTimer = setTimer(liveBeat, ms);
    liveTimer?.unref?.();
  }
  async function takeDown() {
    if (!liveUp) return;
    liveUp = false;
    try {
      await call(hubPath('/live'), { method: 'DELETE' });
    } catch {
      // the service drops it by itself after 5 minutes without a snapshot
    }
  }
  async function liveBeat() {
    liveTimer = null;
    const me = hubMe.peek();
    const want = signedIn() && open && now() - open.at < LIVE_IDLE && hubReady(me) && me.settings.live_watch !== 'off';
    if (!want) {
      await takeDown();
      return;
    }
    let body = null;
    try {
      body = snapshot();
    } catch {
      body = null;
    }
    if (!body) {
      await takeDown();
      return;
    }
    try {
      const r = await call(hubPath('/live'), { method: 'PUT', json: body });
      liveUp = true;
      if (Number.isFinite(r?.every)) every = Math.max(10, Math.min(120, r.every));
    } catch (e) {
      if (e?.vars?.code === 'live_off') {
        liveUp = false;
        hubMe.get(true).catch(() => {});
        return; // switched off elsewhere: nothing more until the settings say otherwise
      }
    }
    schedule(every * 1000);
  }

  /**
   * The play view's report (index.mjs setReport): `run` { id, slot } while a run is open in it, else null; location
   * as the page reports it. A run that opens starts the live upload (if it's on), a closed one takes it down.
   */
  function report(run, location = null) {
    const valid = run && RUN_ID.test(run.id) && /^p[1-4]$/.test(run.slot);
    const before = open?.runId;
    open = valid ? { runId: run.id, slot: run.slot, location: cleanText(location || '', 40) || null, at: now() } : null;
    if (!signedIn()) return;
    if (open && (!liveTimer || before !== open.runId)) {
      hubMe.get().catch(() => {}).finally(() => schedule(0));
    } else if (!open && liveUp) {
      clearTimer(liveTimer);
      liveTimer = null;
      takeDown();
    }
  }

  /** The hub settings changed (Settings): live watching switched on or off takes effect right away. */
  function settingsChanged(me) {
    if (!open) return;
    const on = me?.settings?.live_watch === 'friends' || me?.settings?.live_watch === 'public';
    if (on && !liveUp) schedule(0);
    else if (!on && liveUp) {
      clearTimer(liveTimer);
      liveTimer = null;
      takeDown();
    }
  }

  /** The app quits (or signs out): the live run comes down. */
  async function stop() {
    clearTimer(liveTimer);
    liveTimer = null;
    open = null;
    await takeDown();
  }
  /** Signed out: nothing more can be sent (the service drops the live run by itself). */
  function reset() {
    clearTimer(liveTimer);
    liveTimer = null;
    liveUp = false;
    open = null;
  }

  return { tick, report, settingsChanged, stop, reset, noteRun, snapshot: () => (open ? snapshot() : null), get liveUp() { return liveUp; } };
}

/** The defaults for the app (index.mjs): the run folders, the catalog and PokeAPI's English names. */
export function appSources({ runDir, catalog, sharedDir }) {
  let names = null;
  return {
    readRun(id) {
      try {
        const dir = runDir(id);
        const manifest = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8'));
        const p = join(dir, 'doc.json');
        return { manifest, entries: existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {} };
      } catch {
        return null;
      }
    },
    gameOf(gameId) {
      const cat = catalog();
      const hack = (cat.hacks || []).find((h) => h.id === gameId);
      if (hack) return { title: cleanText(hack.name, 60), system: hack.system || null };
      const g = (cat.games || []).find((x) => x.id === gameId);
      return g ? { title: cleanText(shortGameName(g.title), 60), system: g.system || null } : { title: '', system: null };
    },
    speciesName(dex) {
      if (!names) {
        try {
          names = JSON.parse(readFileSync(join(sharedDir, 'data', 'pokeapi.json'), 'utf8')).names?.en || [];
        } catch {
          names = [];
        }
      }
      return typeof names[dex] === 'string' ? names[dex] : '';
    },
  };
}
