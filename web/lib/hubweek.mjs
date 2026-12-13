// Community › Home: what the week is about, worked out from the hub's answers (docs/HUB.md). The weekly challenge's
// look (its scene's biome, the type colour, the seed), the field of runners (by badges from the service's count over
// every entry, by deaths from the top 50 with an older one), the week's run, wipe and records (from the Hall of Fame
// and the Graveyard of this week, with their real counts), and the "Right now" ticker (the community's moments, live
// runs, friends' badges, newest first). Pure, so test/hubweek.test.mjs checks it.

// ---- the challenge's look ----------------------------------------------------------------------------------------

/** Pokémon types → the scene's biome. */
const TYPE_BIOME = {
  water: 'coast', ice: 'coast',
  fire: 'volcano', dragon: 'volcano',
  ghost: 'hollow', dark: 'hollow', psychic: 'hollow', poison: 'hollow',
  rock: 'quarry', ground: 'quarry', steel: 'quarry', fighting: 'quarry', electric: 'quarry',
  grass: 'meadow', bug: 'meadow', normal: 'meadow', flying: 'meadow', fairy: 'meadow',
};
export const TYPES = Object.keys(TYPE_BIOME);

/** The type colours, muted to sit on the dark LCD and on daylight alike (never neon). */
export const TYPE_COLOR = {
  normal: '#b8ae8c', fire: '#e8774d', water: '#6fa8d8', grass: '#7fbf6a', electric: '#e2be4a', ice: '#8ccfcb',
  fighting: '#c8634f', poison: '#b071a8', ground: '#d4ae68', flying: '#99a9e0', psychic: '#e07f9c', bug: '#a6b44a',
  rock: '#b49c5a', ghost: '#9486c8', dragon: '#8a78d8', dark: '#8c7666', steel: '#a4adbd', fairy: '#e2a2c4',
};

/** The biome's own accent when the week has no type. */
const BIOME_ACCENT = { coast: '#6fa8d8', volcano: '#e8774d', hollow: '#9fd0cb', quarry: '#e1b05a', meadow: '#7fd08a' };

/** Twists that make a week chaotic – the quarry with its fuse and detonator ("bomb"). */
const CHAOS = /random|bomb|roulette|lottery|chaos|blame|sudden/i;

/** The week's type, lower case ('water'), from a monotype twist ("Monotype Water", id monotype) – or null. */
export function challengeType(c) {
  for (const tw of c?.twists || []) {
    const words = `${tw.id || ''} ${tw.name || ''} ${tw.text || ''}`;
    if (!/mono/i.test(words)) continue;
    const m = /\bmono-?type\b\W*(\w+)/i.exec(`${tw.name || ''} ${tw.text || ''}`);
    const type = m && m[1].toLowerCase();
    if (type && TYPE_BIOME[type]) return type;
    const any = TYPES.find((x) => new RegExp(`\\b${x}\\b`, 'i').test(words));
    if (any) return any;
  }
  return null;
}

/** "2026-W49" → { year: 2026, week: 49 } (null when it isn't one). */
export function parseWeek(key) {
  const m = /^(\d{4})-W(\d{2})$/.exec(String(key || ''));
  return m ? { year: Number(m[1]), week: Number(m[2]) } : null;
}

/** The ISO week of a date (local calendar day): { year, week, key: '2026-W49' }. */
export function isoWeekOf(date = new Date()) {
  const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const year = t.getUTCFullYear();
  const week = Math.ceil(((t - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return { year, week, key: `${year}-W${String(week).padStart(2, '0')}` };
}

/**
 * The weekly challenge → its hero scene: { biome, type (or null), accent, seed, weather? }. A monotype week takes its
 * type's biome and colour; a week with a chaotic twist (randomized …) is the quarry ("bomb"); every other week the
 * meadow. The seed is the ISO week, so a week looks the same on every computer and the next one differently.
 */
export function challengeLook(c, now = new Date()) {
  const type = challengeType(c);
  let biome = type ? TYPE_BIOME[type] : null;
  if (!biome && (c?.twists || []).some((tw) => CHAOS.test(`${tw.id || ''} ${tw.name || ''}`))) biome = 'quarry';
  if (!biome) biome = 'meadow';
  const wk = parseWeek(c?.week) || isoWeekOf(now);
  return { biome, type, accent: type ? TYPE_COLOR[type] : BIOME_ACCENT[biome], seed: wk.year * 100 + wk.week };
}

// ---- the field -----------------------------------------------------------------------------------------------------

/**
 * The challenge's runners as bars, and the champions' bar.
 * With the service's field (1b – counted over every entry): everyone still going by badges so far (0 … 7, 8+), and how
 * many runs have no badge count yet (`unknown`). Without it (an older service): by deaths so far (0 … 7, 8+) from the
 * board's ≤ 50 rows. → { by: 'badges' | 'deaths', cols: [{ n, label, champ?, lead? }], going, won, wiped, unknown }.
 */
export function fieldOf(c) {
  const f = c?.field;
  if (f && Array.isArray(f.going_by_badges)) {
    const buckets = Array.from({ length: 9 }, (_, i) => (i < 8 ? Number(f.going_by_badges[i]) || 0 : f.going_by_badges.slice(8).reduce((a, n) => a + (Number(n) || 0), 0)));
    const going = Number(f.going) || 0;
    const known = buckets.reduce((a, n) => a + n, 0);
    const lead = buckets.reduce((best, n, i) => (n > buckets[best] ? i : best), 0);
    const cols = buckets.map((n, i) => ({ n, label: i === 8 ? '8+' : String(i), lead: known > 0 && i === lead }));
    cols.push({ n: Number(f.won) || 0, label: '', champ: true });
    return { by: 'badges', cols, going, won: Number(f.won) || 0, wiped: Number(f.wiped) || 0, unknown: Math.max(0, Number(f.going_unknown) || 0) };
  }
  const rows = c?.leaderboard || [];
  const buckets = Array.from({ length: 9 }, () => 0);
  let won = 0;
  let wiped = 0;
  let going = 0;
  for (const r of rows) {
    if (r.result === 'won') won++;
    else if (r.result === 'wiped') wiped++;
    else {
      going++;
      buckets[Math.min(8, Math.max(0, Math.floor(Number(r.deaths) || 0)))]++;
    }
  }
  const lead = buckets.reduce((best, n, i) => (n > buckets[best] ? i : best), 0);
  const cols = buckets.map((n, i) => ({ n, label: i === 8 ? '8+' : String(i), lead: going > 0 && i === lead }));
  cols.push({ n: won, label: '', champ: true });
  return { by: 'deaths', cols, going, won, wiped, unknown: 0 };
}

/** A bar's height in px (max → full, a non-zero count never thinner than 3 px). */
export const barHeight = (n, max, full = 44) => (n > 0 ? Math.max(3, Math.round((n / Math.max(1, max)) * full)) : 0);

// ---- the week ------------------------------------------------------------------------------------------------------

/** Monday 00:00 – Sunday of the week `date` is in (local), as Dates. */
export function weekSpan(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() || 7) - 1));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return { start, end };
}

const reacts = (r, k) => Number(r?.reactions?.[k]) || 0;
const newestFirst = (a, b) => String(b.ended_at || '').localeCompare(String(a.ended_at || ''));

/**
 * The week in one look, from this week's Hall of Fame and Graveyard (public runs and friends' runs):
 * → { run (the run of the week: the newest champion, a challenge winner first), wipe (the most respected wipe),
 *     records: [{ id, run, value }] (fastest finish, fewest deaths in a win, most badges in a wipe), champions, wipes }.
 * champions / wipes: the lists' counts over the whole week (1b); from an older service only what the lists carry (≤ 30
 * each) – then `more` says the list was full.
 */
export function weekDigest({ hof = null, graves = null, challengeWeek = null } = {}) {
  const won = [...(hof?.runs || [])];
  if (hof?.newest && !won.some((r) => r.id === hof.newest.id)) won.unshift(hof.newest);
  const failed = [...(graves?.runs || [])];
  const forChallenge = won.filter((r) => challengeWeek && r.challenge_week === challengeWeek).sort(newestFirst);
  const run = forChallenge[0] || hof?.newest || [...won].sort(newestFirst)[0] || null;
  const wipe = [...failed].sort((a, b) => reacts(b, 'f') - reacts(a, 'f') || newestFirst(a, b))[0] || null;
  const records = [];
  const fastest = won.filter((r) => Number(r.duration_min) > 0).sort((a, b) => a.duration_min - b.duration_min)[0];
  if (fastest) records.push({ id: 'fastest', run: fastest, value: fastest.duration_min });
  const fewest = [...won].sort((a, b) => (a.deaths || 0) - (b.deaths || 0) || newestFirst(a, b))[0];
  if (fewest) records.push({ id: 'fewest', run: fewest, value: fewest.deaths || 0 });
  const furthest = failed.filter((r) => Number(r.badges) > 0).sort((a, b) => b.badges - a.badges || newestFirst(a, b))[0];
  if (furthest) records.push({ id: 'furthest', run: furthest, value: furthest.badges });
  const hc = hof?.counts;
  const gc = graves?.counts;
  return {
    run, wipe, records,
    champions: hc ? hc.week : won.length, wipes: gc ? gc.week : failed.length,
    more: { champions: !hc && (hof?.runs || []).length >= 30, wipes: !gc && (graves?.runs || []).length >= 30 },
  };
}

// ---- right now -----------------------------------------------------------------------------------------------------

/** Live runs of friends and of the community as one list: each person once, friends first, then the most watched. */
export function liveList(friends = null, community = null) {
  const out = [];
  const seen = new Set();
  for (const [l, friend] of [...(friends?.live || []).map((x) => [x, true]), ...(community?.live || []).map((x) => [x, false])]) {
    const id = l?.user?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ ...l, friend: friend || l.friend === true });
  }
  return out.sort((a, b) => Number(b.friend) - Number(a.friend) || (Number(b.viewers) || 0) - (Number(a.viewers) || 0) || String(b.updated || '').localeCompare(String(a.updated || '')));
}

const MOMENT_KIND = { hof: 'hof', wipe: 'grave', badge: 'badge', death: 'death', mode: 'mode', challenge: 'challenge' };
const badgeKey = (who, b) => `badge-${who?.id || '?'}-${b?.game_id || b?.game || ''}-${b?.number}`;

/**
 * The ticker's moments, newest first (≤ max): the community's moments (1b: champions, wipes, badges, deaths of note,
 * challenge-mode events and Discord challenge results), live runs (friends and community), this week's champions and
 * wipes, friends' badges and "used your rules". Each run, badge and person live only once.
 * → [{ key, kind: 'hof' | 'grave' | 'badge' | 'death' | 'mode' | 'challenge' | 'live' | 'template', at, who (user|null),
 *      name, run?, badge?, death?, mode?, challenge?, live?, template? }]
 */
export function tickerItems({ feed = null, hof = null, graves = null, live = null, moments = null, communityLive = null } = {}, max = 12) {
  const out = [];
  const seen = new Set();
  const add = (x) => { if (!seen.has(x.key)) { seen.add(x.key); out.push(x); } };
  for (const l of liveList(live, communityLive)) add({ key: `live-${l.user?.id}`, kind: 'live', at: l.updated || new Date().toISOString(), who: l.user, live: l });
  for (const m of moments?.moments || []) {
    const kind = MOMENT_KIND[m.kind];
    if (!kind) continue;
    const base = { kind, at: m.at, who: m.user || null, name: m.name };
    if (m.run) add({ ...base, key: `run-${m.run.id}`, run: { ...m.run, graveyard: m.run.where ? [{ where: m.run.where }] : [] } });
    else if (m.badge) add({ ...base, key: badgeKey(m.user, m.badge), badge: m.badge });
    else if (m.death) add({ ...base, key: `m-${m.id}`, death: m.death });
    else if (m.mode) add({ ...base, key: `m-${m.id}`, mode: m.mode });
    else if (m.challenge) add({ ...base, key: `m-${m.id}`, challenge: m.challenge });
  }
  const won = [...(hof?.runs || [])];
  if (hof?.newest) won.unshift(hof.newest);
  for (const r of won) add({ key: `run-${r.id}`, kind: 'hof', at: r.ended_at, who: r.owner, run: r });
  for (const r of graves?.runs || []) add({ key: `run-${r.id}`, kind: 'grave', at: r.ended_at, who: r.owner, run: r });
  for (const i of feed?.items || []) {
    if (i.kind === 'badge' && i.badge) add({ key: badgeKey(i.actor, i.badge), kind: 'badge', at: i.at, who: i.actor, badge: i.badge });
    else if (i.kind === 'run' && i.run) add({ key: `run-${i.run.id}`, kind: i.run.result === 'won' ? 'hof' : 'grave', at: i.at, who: i.actor, run: i.run });
    else if (i.kind === 'template_used' && i.template) add({ key: `feed-${i.id}`, kind: 'template', at: i.at, who: i.actor, template: i.template });
  }
  const live1 = out.filter((x) => x.kind === 'live');
  const rest = out.filter((x) => x.kind !== 'live').sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  // with the community's moments (1b) the live runs lead with one (Live now shows them all), else up to three
  const lead = (moments?.moments || []).length ? 1 : 3;
  return [...live1.slice(0, lead), ...rest].slice(0, max);
}

// ---- departures (Find players) -------------------------------------------------------------------------------------

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const pad2 = (n) => String(n).padStart(2, '0');

/**
 * A lobby as a row of the departures board: { time: '20:30' | '--:--', day: { key: 'tonight' | 'today' | 'tomorrow' |
 * 'weekday' | 'any', weekday? }, status: 'held' | 'closed' | 'full' | 'boarding' (starts within 30 minutes) | 'open',
 * group: 'tonight' (from now until 4 am) | 'later', at: ms | Infinity }. The board's flaps are 24-hour, like a station's.
 */
export function departureOf(l, now = new Date()) {
  const start = l?.start_at ? new Date(l.start_at) : null;
  const ok = !!start && !Number.isNaN(+start);
  const at = ok ? +start : Infinity;
  let day = { key: 'any' };
  if (ok) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (sameDay(start, now)) day = { key: start.getHours() >= 17 ? 'tonight' : 'today' };
    else if (sameDay(start, tomorrow)) day = { key: 'tomorrow' };
    else day = { key: 'weekday', weekday: start.getDay() };
  } else {
    const days = (l?.repeat_days || []).filter((d) => d >= 0 && d <= 6);
    if (days.length) day = { key: 'weekday', weekday: days.includes(now.getDay()) ? now.getDay() : days[0] };
  }
  const taken = Math.max(1, Number(l?.taken) || 1);
  const seats = Math.max(2, Math.min(4, Number(l?.seats) || 2));
  let status = 'open';
  if (l?.held || l?.state === 'held') status = 'held';
  else if (l?.state === 'closed' || l?.state === 'expired') status = 'closed';
  else if (l?.state === 'full' || taken >= seats) status = 'full';
  else if (ok && at - +now <= 30 * 60000 && at - +now > -3 * 3600000) status = 'boarding';
  const end = new Date(now);
  end.setHours(28, 0, 0, 0);
  const group = ok && at >= +now - 3 * 3600000 && at <= +end ? 'tonight' : 'later';
  return { time: ok ? `${pad2(start.getHours())}:${pad2(start.getMinutes())}` : '--:--', day, status, group, at };
}

/** The board's rows: tonight first, then later; each by start time (no start time last), held ones of mine first. */
export function departures(lobbies = [], now = new Date()) {
  const rows = lobbies.map((lobby) => ({ lobby, ...departureOf(lobby, now) }));
  const by = (a, b) => a.at - b.at || String(a.lobby.title || '').localeCompare(String(b.lobby.title || ''));
  return { tonight: rows.filter((r) => r.group === 'tonight').sort(by), later: rows.filter((r) => r.group === 'later').sort(by) };
}
