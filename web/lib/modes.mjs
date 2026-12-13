// The challenge modes in the running app (shared/modes.mjs holds the rules): the host's draws, what every app tells the
// others, and the "Spin now" buttons.
//
// The host's computer draws (a SoulLink: the computer that created the run – canEditRules; a solo run: its own app):
// it watches the run document and, when a mode needs a draw – the roulette's first spin once the teams are full and
// after each badge, the bomb's placement and its jump after each battle, the type lottery once every player's pool is
// known, a Random link death – draws with a fresh seed and writes the result signed (web/lib/hostrules.mjs
// writeHostDraw). Everybody else shows what it drew. A host that is offline draws when it is back: the board says
// what waits for it meanwhile.
//
// Every 3.1 app writes `app:<slot>` ({ modes: 1 }) when it opens a run – the board lets the host switch a mode on mid-run
// only when every player's app knows them – and, while the type lottery waits for its draw, `wild:<slot>`: the types
// its own game has early (shared/modes.mjs earlyTypes – from the randomizer's data, else the ROM's encounter tables,
// server/lib/wildtypes.mjs).
import { api } from './api.mjs';
import { writeHostDraw } from './hostrules.mjs';
import { modeStateOf, logLine, msg, slotsOf, runMode, isTogether, canEditRules, profileOf, live, encounter } from './run.mjs';
import {
  DRAW_KEYS, LINK_PREFIX, rouletteDue, drawRoulette, bombDue, drawBomb, typesDue, drawTypes, drawLink, linkWrites, linkActive, linkedTeam,
  newSeed, modeOn, earlyTypes,
} from '/shared/modes.mjs';
import { baseCap } from '/shared/caps.mjs';

/** The app's announcement that it knows the challenge modes (`app:<slot>`). */
export const APP_MODES = 1;

/** Do all players' apps know the challenge modes? → the slots whose app doesn't (yet). */
export function modesUnknownTo(doc, manifest) {
  return slotsOf(manifest).filter((s) => !(Number(doc.get(`app:${s}`, null)?.modes) >= APP_MODES));
}

/** Tell the others this app knows the modes (once per run – idempotent). */
export function announceModes(doc, me) {
  if (!me) return;
  const cur = doc.get(`app:${me}`, null);
  if (!(Number(cur?.modes) >= APP_MODES)) doc.set(`app:${me}`, { ...(cur || {}), modes: APP_MODES });
}

/** Does this computer draw for the run? The host's computer of a SoulLink (with its key), a solo run's own app. */
export function drawsHere(doc, manifest) {
  if (!doc || !manifest || isTogether(manifest)) return false;
  if (runMode(manifest) === 'nuzlocke') return true;
  return canEditRules(manifest) && !!doc.hostKey;
}

const busy = new WeakMap(); // doc → Set of draw keys being signed right now

async function draw(doc, manifest, key, value) {
  const set = busy.get(doc) || new Set();
  busy.set(doc, set);
  if (set.has(key)) return null;
  set.add(key);
  try {
    return await writeHostDraw(doc, manifest, key, value);
  } catch (e) {
    console.warn('[modes] draw', key, e?.message || e);
    return null;
  } finally {
    set.delete(key);
  }
}

/** The names of a group's Pokémon for a log line: { name: { species } } of the first player who has one. */
function groupName(doc, manifest, area) {
  for (const s of slotsOf(manifest)) {
    const e = encounter(doc, area, s);
    if (e?.species) return e.nickname || { species: e.species };
  }
  return { area };
}

/** Spin the roulette now (the host's "Spin now", or due). → the drawn value, or null. */
export async function spinRoulette(doc, manifest, reason = 'manual') {
  const st = modeStateOf(doc, manifest);
  const v = drawRoulette(st, newSeed(), { reason });
  if (!v) return null;
  const out = await draw(doc, manifest, DRAW_KEYS.roulette, v);
  if (out) {
    const solo = runMode(manifest) === 'nuzlocke';
    logLine(doc, manifest, { type: 'mode', mode: 'roulette', area: v.area, msg: solo
      ? msg('feed.roulettePickSolo', 'Hardcore Roulette: {area} – if this Pokémon falls, the run is over', { area: { area: v.area } })
      : msg('feed.roulettePick', 'Hardcore Roulette: {area} – if this group falls, the run is over', { area: { area: v.area } }) }, `roulette-${out.seq}`);
  }
  return out;
}

/** Draw the type lottery now (the host's "Spin now", or due). */
export async function spinTypes(doc, manifest) {
  const st = modeStateOf(doc, manifest);
  if (st.draws.types?.types) return null;
  const v = drawTypes(st, newSeed());
  const out = await draw(doc, manifest, DRAW_KEYS.types, v);
  if (out) {
    const each = Object.keys(v.types).filter((k) => k !== 'all');
    const names = Object.fromEntries(slotsOf(manifest).map((s) => [s, doc.get(`player:${s}`, null)?.name || s.toUpperCase()]));
    if (!each.length) logLine(doc, manifest, { type: 'mode', mode: 'typeLottery', msg: msg('feed.typesAll', 'Type lottery: {type} – only {type} Pokémon may be in the team', { type: { type: v.types.all } }) }, 'types');
    else {
      for (const s of each) logLine(doc, manifest, { type: 'mode', mode: 'typeLottery', slot: s, msg: msg('feed.typesEach', 'Type lottery: {name} plays {type}', { name: names[s], type: { type: v.types[s] } }) }, `types-${s}`);
    }
  }
  return out;
}

async function moveBomb(doc, manifest, kind) {
  const st = modeStateOf(doc, manifest);
  const v = drawBomb(st, newSeed(), { kind });
  if (!v) return null;
  const out = await draw(doc, manifest, DRAW_KEYS.bomb, v);
  if (out && kind === 'place') {
    logLine(doc, manifest, { type: 'mode', mode: 'bomb', area: v.area, msg: msg('feed.bombPlaced', 'Bomb: it sits on {name} ({area}) – it jumps after every battle', { name: groupName(doc, manifest, v.area), area: { area: v.area } }) }, `bomb-${out.seq}`);
  }
  return out;
}

async function resolveLink(doc, manifest, area) {
  const st = modeStateOf(doc, manifest);
  const v = drawLink(st, area, newSeed());
  if (!v) return null;
  const out = await draw(doc, manifest, `${LINK_PREFIX}${area}`, v);
  if (!out) return null;
  applyLink(doc, manifest, out);
  const names = Object.fromEntries(slotsOf(manifest).map((s) => [s, doc.get(`player:${s}`, null)?.name || s.toUpperCase()]));
  const vs = Object.entries(v.victims);
  if (!vs.length) logLine(doc, manifest, { type: 'mode', mode: 'randomLink', area, msg: msg('feed.linkNone', 'Random link: nobody else in the team – the link takes its partners as usual') }, `link-${area}-${String(v.diedAt)}`);
  for (const [s, x] of vs) {
    logLine(doc, manifest, { type: 'mode', mode: 'randomLink', area, slot: s, msg: msg('feed.linkVictim', 'Random link: {name}’s {victim} ({from}) died instead – {partner} is linked with {survivor} now', {
      name: names[s], victim: x.xEnc?.nickname || { species: x.xEnc?.species }, from: { area: x.area }, partner: x.bEnc?.nickname || { species: x.bEnc?.species }, survivor: groupName(doc, manifest, x.area),
    }) }, `link-${area}-${s}-${String(v.diedAt)}`);
  }
  return out;
}

/** Put a link draw's moves into the doc (idempotent: the repair after a sync wrote over one of them). → wrote any? */
function applyLink(doc, manifest, rec) {
  const w = linkWrites(modeStateOf(doc, manifest), rec);
  if (!Object.keys(w).length) return false;
  doc.batch(w);
  return true;
}

/** The director's brake: more repairs than this within the window is a logic error – it stops instead of freezing the app. */
const GUARD_WRITES = 200;
const GUARD_MS = 5000;

/**
 * The host's side (drawsHere): watch the doc and draw what is due. Returns a function that stops it. Draws only while
 * the run goes on; each draw at most once at a time (the signing is a request to this computer's server).
 * It looks again on a timer (never a microtask: a loop of those never lets the page draw – 3.3.1's freeze), not for
 * the changes it writes itself, and stops with a warning when it writes far too often.
 */
export function startDirector(doc, manifest) {
  if (!drawsHere(doc, manifest)) return () => {};
  let timer = null;
  let stopped = false;
  let own = false; // (the director is writing: those changes are no reason to look again)
  let since = 0;
  let writes = 0;
  const repair = (rec) => {
    own = true;
    let wrote = false;
    try {
      wrote = applyLink(doc, manifest, rec);
    } finally {
      own = false;
    }
    if (!wrote) return;
    const now = Date.now();
    if (now - since > GUARD_MS) {
      since = now;
      writes = 0;
    }
    if (++writes > GUARD_WRITES) {
      stopped = true;
      console.warn(`[modes] director stopped: ${writes} Random link repairs within ${GUARD_MS} ms (reopen the run to start it again)`);
    }
  };
  const step = () => {
    timer = null;
    if (stopped) return;
    let st = modeStateOf(doc, manifest);
    if (st.status) return;
    const r = st.rules;
    const mode = runMode(manifest);
    if (modeOn(r, 'randomLink', mode)) {
      for (const [area, p] of Object.entries(st.pairs)) {
        if (stopped) return;
        if (p.state !== 'dead') continue;
        const rec = st.draws.links[area];
        if (linkActive(st, rec)) repair(rec);
        else if (p.relink === 'pending') resolveLink(doc, manifest, area);
      }
      // (the others below see the moved Pokémon – the director doesn't look again for its own writes)
      st = modeStateOf(doc, manifest);
    }
    const due = rouletteDue(st);
    if (due) spinRoulette(doc, manifest, due);
    const b = bombDue(st);
    if (b) moveBomb(doc, manifest, b);
    if (typesDue(st)) spinTypes(doc, manifest);
  };
  const kick = () => {
    if (timer || stopped) return;
    timer = setTimeout(step, 0);
  };
  kick();
  const RELEVANT = /^(pair:|enc:|party:|live:|bout:|wild:|rules$|run:status$|run:resumed$|draw:)/;
  const unsub = doc.subscribe((keys) => !own && keys.some((k) => RELEVANT.test(k)) && kick());
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsub();
  };
}

// ---- the type lottery's pools -------------------------------------------------------------------------------------

/**
 * The level of the first boss's strongest Pokémon in `slot`'s game (no badges yet) – null when it can't be told. The
 * same cap the board shows before the first badge (shared/caps.mjs: in a randomized run the game's own trainers, else
 * the unmodified game's with the randomizer's level change).
 */
export function firstCap(doc, manifest, slot) {
  if (profileOf(manifest).noCaps) return null;
  return baseCap({ manifest, badges: 0, badgesRead: true, trials: 0, romcaps: doc.get(`romcaps:${slot}`, null) }).cap ?? null;
}

/**
 * While the type lottery waits for its draw: work out this player's pool from their own game and tell the others
 * (`wild:<slot>`, once – a changed cap may refine it). `rd` is the run's data (the randomizer's encounters), the server
 * reads a game without them (GET /api/runs/:id/wild/:slot).
 */
export async function announceWild(doc, manifest, me, rd) {
  if (!me || !doc || !manifest || isTogether(manifest)) return;
  const st = modeStateOf(doc, manifest);
  if (!modeOn(st.rules, 'typeLottery', runMode(manifest)) || st.draws.types?.types) return;
  const cap = firstCap(doc, manifest, me);
  const cur = doc.get(`wild:${me}`, null);
  if (cur && Array.isArray(cur.types) && (cur.cap ?? null) === (cap ?? null)) return;
  let encounters = rd?.romData?.[me]?.encounters || null;
  let own = null; // (the game's own types, as the bridge read them with its encounters)
  if (!encounters) {
    const j = await api.get(`/api/runs/${manifest.id}/wild/${me}`).catch(() => null);
    encounters = Array.isArray(j?.encounters) ? j.encounters : null;
    own = j?.types && typeof j.types === 'object' ? j.types : null;
  }
  if (!encounters?.length) {
    // (no encounter tables at all – the lottery draws from every type; said so on the board)
    if (!cur) doc.set(`wild:${me}`, { types: [], fallback: true, cap: cap ?? null, none: true });
    return;
  }
  const r = earlyTypes(encounters, (sp) => (Array.isArray(own?.[sp]) ? own[sp] : rd ? rd.types(sp, me) : []), cap);
  doc.set(`wild:${me}`, { types: r.types, fallback: r.fallback, cap: cap ?? null });
}

/** The team members a "Spin now" can pick from right now (the roulette – none: the button waits). */
export const spinCandidates = (doc, manifest) => linkedTeam(modeStateOf(doc, manifest));

/** A battle of `me` ended (the play view): counted for the bomb's jump – only while the bomb is on. */
export function countBout(doc, manifest, me) {
  if (!doc || !manifest || !me || !modeOn(modeStateOf(doc, manifest).rules, 'bomb', runMode(manifest))) return;
  const cur = doc.get(`bout:${me}`, null);
  doc.set(`bout:${me}`, { n: (Number(cur?.n) || 0) + 1, at: Date.now() });
}

/** The live team of `slot` as the modes see it (for the markers): its areas. */
export const teamAreas = (doc, slot) => (live(doc, slot)?.party || []).map((m) => m.area).filter(Boolean);
