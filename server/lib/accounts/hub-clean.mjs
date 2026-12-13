// The Community Hub's answers (docs/HUB.md on the accounts service), rebuilt before the page sees them – like clean.mjs
// does for the rest of the account API: known fields only, each checked; texts as plain text of their contract's length,
// ids by pattern, enums from their lists, numbers clamped, links only to Discord messages and souldew.app profiles.
// The shapes stay the service's (snake_case, times as ISO strings) – except a UserCard, which is the page's card
// (clean.mjs cleanCard: avatars through this local server).
//
// And the other way: what the page sends is checked here before it goes out (hubBody*: whitelisted fields, the
// contract's limits) – a body the service would refuse is refused here already, with the field it is about.
import { httpError } from '../fsutil.mjs';
import { cleanCard, avatarRef } from './clean.mjs';
import { cleanText, withoutFileNames, oneOf, int, time, id as cleanId } from '../../../shared/social.mjs';
import { KEY_RE, VALUE_RE, MODE_RE, NAME_MAX as TPL_NAME_MAX, DESCRIPTION_MAX } from '../../../shared/ruletemplates.mjs';

export const REACTIONS = ['gg', 'f', 'heart', 'wow', 'laugh'];
export const REACTION_KINDS = ['run', 'message', 'comment', 'feed'];
export const SYSTEMS = ['gb', 'gbc', 'gba', 'nds', '3ds'];
export const RUN_MODES = ['soullink', 'nuzlocke', 'together'];
export const REPORT_TARGETS = ['profile', 'status', 'name', 'message', 'comment', 'run', 'lobby', 'template', 'pin', 'other'];
export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'personal_info', 'sexual', 'violence', 'self_harm', 'piracy', 'illegal', 'impersonation', 'inappropriate', 'other'];
const SPECIES_MAX = 1025;

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const bool = (v) => v === true;
const n0 = (v, max = 1e9) => int(v, 0, max) ?? 0;
/** Badges 0–16, or null when not known (int(null) would be 0). */
const badgesOrNull = (v) => (v === null || v === undefined ? null : int(v, 0, 16));
/** A time of the service → the same instant as an ISO string, or null. */
export const iso = (v) => {
  const ms = time(v);
  return ms === null ? null : new Date(ms).toISOString();
};
const gameId = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,48}$/.test(v) ? v : null);
const form = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,20}$/.test(v) ? v : null);
const week = (v) => (typeof v === 'string' && /^\d{4}-W\d{2}$/.test(v) ? v : null);
const card = (v, service) => (v && typeof v === 'object' ? cleanCard(v, service) : null);
/** Multi-line text: at most `lines` lines of plain text, `max` characters in all. */
export function lines(v, max, n) {
  if (typeof v !== 'string') return '';
  const out = v.replace(/\r\n?/g, '\n').split('\n').map((l) => cleanText(l, max)).slice(0, n).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return Array.from(out).slice(0, max).join('');
}

/** A link the page may open from the hub: a Discord channel or message. */
export const DISCORD_LINK = /^https:\/\/discord\.com\/channels\/\d{15,22}\/\d{15,22}(\/\d{15,22})?$/;
const discordUrl = (v) => (typeof v === 'string' && DISCORD_LINK.test(v) ? v : null);
/** A public web profile (§11): https://souldew.app/u/<handle>. */
/**
 * The public profile page (§11): on souldew.app, on the accounts Worker itself (its default until souldew.app/u points
 * there) or – a local test Worker – on the service this app talks to. Anything else is dropped.
 */
function profileUrl(v, service) {
  if (typeof v !== 'string') return null;
  const m = /^(https:\/\/(?:accounts\.)?souldew\.app|https?:\/\/[^/]+)\/u\/[a-z0-9_.-]{2,32}$/.exec(v);
  if (!m) return null;
  if (/^https:\/\/(?:accounts\.)?souldew\.app$/.test(m[1])) return v;
  try {
    return service && new URL(service).origin === m[1] ? v : null;
  } catch {
    return null;
  }
}

export function cleanReactions(v) {
  const o = obj(v);
  return Object.fromEntries(REACTIONS.map((k) => [k, n0(o[k])]));
}
const myReactions = (v) => [...new Set(arr(v, 5).filter((x) => REACTIONS.includes(x)))];

/** A rule set as it comes with a run, lobby or template: flat keys of the template shape, modes. */
export function cleanKeys(v) {
  const o = obj(v);
  const out = {};
  for (const [k, x] of Object.entries(o).slice(0, 60)) {
    if (!KEY_RE.test(k)) continue;
    if (typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 32 && VALUE_RE.test(x))) out[k] = x;
  }
  return out;
}
export const cleanModes = (v) => [...new Set(arr(v, 12).filter((m) => typeof m === 'string' && MODE_RE.test(m)))];
const tplRef = (v) => {
  const o = obj(v);
  const tid = cleanId(o.id);
  return tid ? { id: tid, name: cleanText(o.name, TPL_NAME_MAX), version: int(o.version, 1, 1e6) ?? 1 } : null;
};
function cleanRules(v) {
  const o = obj(v);
  return { template: tplRef(o.template), changed: bool(o.changed), keys: o.keys && typeof o.keys === 'object' ? cleanKeys(o.keys) : null, modes: cleanModes(o.modes) };
}

const mon = (v) => {
  const o = obj(v);
  const dex = int(o.dex, 1, SPECIES_MAX);
  return dex ? { dex, nick: cleanText(o.nick, 12) || null, level: int(o.level, 1, 100), form: form(o.form), shiny: bool(o.shiny) } : null;
};
const grave = (v) => {
  const o = obj(v);
  const dex = int(o.dex, 1, SPECIES_MAX);
  return dex ? { dex, nick: cleanText(o.nick, 12) || null, level: int(o.level, 1, 100), cause: cleanText(o.cause, 40) || null, where: cleanText(o.where, 40) || null } : null;
};

/** RunCard (§2) or null. */
export function cleanRun(v, service) {
  const o = obj(v);
  const rid = cleanId(o.id);
  if (!rid) return null;
  return {
    id: rid, owner: card(o.owner, service), name: cleanText(o.name, 60) || 'Run', game: cleanText(o.game, 60), game_id: gameId(o.game_id),
    system: oneOf(o.system, SYSTEMS), mode: oneOf(o.mode, RUN_MODES, 'soullink'), result: oneOf(o.result, ['won', 'failed', 'abandoned'], 'failed'),
    started_at: iso(o.started_at), ended_at: iso(o.ended_at), duration_min: n0(o.duration_min, 100000), badges: n0(o.badges, 16), deaths: n0(o.deaths, 100000),
    partners: arr(o.partners, 3).map((u) => card(u, service)).filter(Boolean), partner_count: n0(o.partner_count, 3),
    team: arr(o.team, 6).map(mon).filter(Boolean), graveyard: arr(o.graveyard, 60).map(grave).filter(Boolean),
    rules: cleanRules(o.rules), challenge_week: week(o.challenge_week),
    reactions: cleanReactions(o.reactions), my_reactions: myReactions(o.my_reactions), comments: n0(o.comments), mine: bool(o.mine),
  };
}

export function cleanRecords(v) {
  const o = obj(v);
  return { runs: n0(o.runs), wins: n0(o.wins), longest_min: int(o.longest_min, 0, 1e7), fewest_deaths_win: int(o.fewest_deaths_win, 0, 1e6), most_badges: int(o.most_badges, 0, 16) };
}

const cursor = (v) => (typeof v === 'string' && v.length <= 200 && /^[A-Za-z0-9_.:=-]+$/.test(v) ? v : null);

export const cleanRunList = (v, service) => ({ runs: arr(obj(v).runs, 100).map((r) => cleanRun(r, service)).filter(Boolean), next_cursor: cursor(obj(v).next_cursor), records: cleanRecords(obj(v).records) });

/** Hall of Fame / Graveyard (§2): a page of 30, the cursor of the next one and the counts over all of them (1b; null from an older service). */
export function cleanBoard(v, service, withNewest = false) {
  const o = obj(v);
  const c = o.counts && typeof o.counts === 'object' ? { week: n0(o.counts.week), all: n0(o.counts.all) } : null;
  const out = { runs: arr(o.runs, 30).map((r) => cleanRun(r, service)).filter(Boolean), next_cursor: cursor(o.next_cursor), counts: c && c.all >= c.week ? c : null };
  if (withNewest) out.newest = cleanRun(o.newest, service);
  return out;
}

/** Comment (§3); a removed or hidden one is a tombstone (no body). */
export function cleanComment(v, service) {
  const o = obj(v);
  const cid = cleanId(o.id);
  if (!cid) return null;
  const state = oneOf(o.state, ['visible', 'held', 'removed', 'hidden'], 'visible');
  return {
    id: cid, author: card(o.author, service), body: state === 'removed' || state === 'hidden' ? '' : lines(o.body, 500, 4), at: iso(o.at), edited_at: iso(o.edited_at),
    state, mine: bool(o.mine), can_delete: bool(o.can_delete), reactions: cleanReactions(o.reactions), my_reactions: myReactions(o.my_reactions),
  };
}
export const cleanComments = (v, service) => {
  const o = obj(v);
  return {
    comments: arr(o.comments, 100).map((c) => cleanComment(c, service)).filter(Boolean), next_cursor: cursor(o.next_cursor), can_post: bool(o.can_post),
    ...(o.wall !== undefined ? { wall: oneOf(o.wall, ['off', 'friends', 'public'], 'off') } : {}),
  };
};

/** FeedItem (§4). */
export function cleanFeedItem(v, service) {
  const o = obj(v);
  const fid = cleanId(o.id);
  const kind = oneOf(o.kind, ['run', 'badge', 'template_used']);
  if (!fid || !kind) return null;
  const b = obj(o.badge);
  const item = { id: fid, kind, at: iso(o.at), actor: card(o.actor, service), reactions: cleanReactions(o.reactions), my_reactions: myReactions(o.my_reactions) };
  if (kind === 'run') {
    item.run = cleanRun(o.run, service);
    if (!item.run) return null;
  }
  if (kind === 'badge') item.badge = { game: cleanText(b.game, 60), game_id: gameId(b.game_id), number: int(b.number, 1, 16) ?? 1, leader: cleanText(b.leader, 24) || null, run_name: cleanText(b.run_name, 60) };
  if (kind === 'template_used') {
    const t = tplRef(o.template);
    if (!t) return null;
    item.template = { id: t.id, name: t.name };
  }
  return item;
}

/** Message (§5). */
export function cleanMessage(v, service) {
  const o = obj(v);
  const mid = cleanId(o.id);
  if (!mid) return null;
  const a = obj(o.author);
  const author = a.kind === 'discord'
    ? { kind: 'discord', name: cleanText(a.name, 80) || 'Discord', avatar: avatarRef(a.avatar_url, service), user: card(a.user, service) }
    : { kind: 'app', user: card(a.user, service) };
  const state = oneOf(o.state, ['visible', 'sending', 'held', 'removed', 'hidden'], 'visible');
  const r = o.reply_to && typeof o.reply_to === 'object' ? { id: cleanId(o.reply_to.id), author_name: cleanText(o.reply_to.author_name, 80), excerpt: cleanText(o.reply_to.excerpt, 120) } : null;
  return {
    id: mid, channel_key: cleanText(o.channel_key, 32), thread_id: cleanId(o.thread_id), author,
    body: state === 'removed' || state === 'hidden' ? '' : lines(o.body, 2000, 20), at: iso(o.at), edited_at: iso(o.edited_at),
    reply_to: r?.id ? r : null,
    attachments: arr(o.attachments, 10).map((x) => ({ kind: oneOf(obj(x).kind, ['image', 'file'], 'file'), name: withoutFileNames(obj(x).name, 80) || cleanText(obj(x).kind, 10) })),
    state, mine: bool(o.mine), discord_url: discordUrl(o.discord_url), reactions: cleanReactions(o.reactions), my_reactions: myReactions(o.my_reactions),
  };
}
const channelKey = (v) => (typeof v === 'string' && /^[a-z0-9_-]{1,32}$/.test(v) ? v : null);
const posting = (v) => (v && typeof v === 'object' ? { code: cleanText(v.code, 40), until: iso(v.until) } : null);
export function cleanChannels(v) {
  const o = obj(v);
  return {
    channels: arr(o.channels, 30).map((c) => {
      const x = obj(c);
      const key = channelKey(x.key);
      const l = x.last && typeof x.last === 'object' ? x.last : null;
      const last = l && iso(l.at) ? { author_name: cleanText(l.author_name, 80) || 'Discord', excerpt: cleanText(l.excerpt, 90), at: iso(l.at), thread_title: cleanText(l.thread_title, 80) || null } : null;
      return key ? { key, name: cleanText(x.name, 40) || key, kind: oneOf(x.kind, ['text', 'forum', 'lfg'], 'text'), topic: cleanText(x.topic, 200), unread: n0(x.unread, 9999), last_at: iso(x.last_at), last } : null;
    }).filter(Boolean),
    bridge: oneOf(o.bridge, ['up', 'down'], 'up'), posting: posting(o.posting),
  };
}
export const cleanMessages = (v, service) => ({ messages: arr(obj(v).messages, 50).map((m) => cleanMessage(m, service)).filter(Boolean), has_more: bool(obj(v).has_more) });
export const cleanThreads = (v) => ({
  threads: arr(obj(v).threads, 50).map((x) => {
    const t = obj(x);
    const tid = cleanId(t.id);
    return tid ? { id: tid, title: cleanText(t.title, 80), author_name: cleanText(t.author_name, 80), at: iso(t.at), replies: n0(t.replies), last_at: iso(t.last_at) } : null;
  }).filter(Boolean),
  next_cursor: cursor(obj(v).next_cursor),
});

const langs = (v) => [...new Set(arr(v, 3).filter((l) => typeof l === 'string' && /^[a-z]{2}$/.test(l)))];
const days = (v) => [...new Set(arr(v, 7).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();

/** Lobby (§6). */
export function cleanLobby(v, service) {
  const o = obj(v);
  const lid = cleanId(o.id);
  if (!lid) return null;
  const rel = o.reliability && typeof o.reliability === 'object' ? { finished: n0(o.reliability.finished), total: n0(o.reliability.total) } : null;
  return {
    id: lid, source: oneOf(o.source, ['app', 'discord'], 'app'), host: card(o.host, service), host_name: cleanText(o.host_name, 80), title: cleanText(o.title, 60),
    game: cleanText(o.game, 60), game_id: gameId(o.game_id), mode: oneOf(o.mode, RUN_MODES, 'soullink'), seats: int(o.seats, 2, 4) ?? 2, taken: n0(o.taken, 4),
    members: arr(o.members, 4).map((u) => card(u, service)).filter(Boolean), langs: langs(o.langs), tz_offset: int(o.tz_offset, -720, 840) ?? 0,
    style: oneOf(o.style, ['chill', 'hardcore'], 'chill'), start_at: iso(o.start_at), repeat_days: days(o.repeat_days), schedule_text: cleanText(o.schedule_text, 100),
    rules: cleanRules(o.rules), rules_text: lines(o.rules_text, 300, 6), state: oneOf(o.state, ['open', 'full', 'closed', 'expired', 'held'], 'open'), held: bool(o.held),
    discord_url: discordUrl(o.discord_url), reliability: rel && rel.total >= rel.finished ? rel : null, mine: bool(o.mine), joined: bool(o.joined), at: iso(o.at),
    // posted to the souldew Discord's #lfg? (lobbies of hosts under 16 aren't) – null when the service doesn't say
    discord_mirror: mirrorFlag(o.discordMirror ?? o.discord_mirror),
  };
}
const mirrorFlag = (v) => (v === true || v === false ? v : null);
export function cleanPrefill(v, service) {
  const o = obj(v);
  const r = cleanRules(o.rules);
  return { game: cleanText(o.game, 60), game_id: gameId(o.game_id), mode: oneOf(o.mode, RUN_MODES, 'soullink'), seats: int(o.seats, 2, 4) ?? 2, rules: { ...r, keys: r.keys || {} }, host: card(o.host, service) };
}

/** Template (§7). */
export function cleanTemplate(v, service) {
  const o = obj(v);
  const tid = cleanId(o.id);
  if (!tid) return null;
  const sf = o.saved_from && typeof o.saved_from === 'object' ? o.saved_from : null;
  const st = obj(o.stats);
  return {
    id: tid, author: card(o.author, service), name: cleanText(o.name, TPL_NAME_MAX) || 'Template', description: lines(o.description, DESCRIPTION_MAX, 6),
    game: cleanText(o.game, 60), game_id: gameId(o.game_id), mode: oneOf(o.mode, ['soullink', 'nuzlocke', 'any'], 'any'), keys: cleanKeys(o.keys), modes: cleanModes(o.modes),
    version: int(o.version, 1, 1e6) ?? 1, app_version: typeof o.app_version === 'string' && /^\d+\.\d+\.\d+$/.test(o.app_version) ? o.app_version : '0.0.0',
    visibility: oneOf(o.visibility, ['private', 'friends', 'public'], 'private'), state: oneOf(o.state, ['visible', 'held', 'removed'], 'visible'),
    saved_from: sf && cleanId(sf.id) ? { id: cleanId(sf.id), author: card(sf.author, service), version: int(sf.version, 1, 1e6) ?? 1, current_version: int(sf.current_version, 1, 1e6) ?? 1, updated: bool(sf.updated) } : null,
    stats: { started: n0(st.started), finished: n0(st.finished), won: n0(st.won), saves: n0(st.saves), used_by: n0(st.used_by), used_by_week: n0(st.used_by_week) },
    mine: bool(o.mine), saved_by_me: bool(o.saved_by_me), at: iso(o.at), updated_at: iso(o.updated_at),
  };
}

/** Challenge (§8) or null. */
export function cleanChallenge(v, service) {
  const o = obj(v);
  const w = week(o.week);
  if (!w) return null;
  const mine = o.mine && typeof o.mine === 'object' ? { result: oneOf(o.mine.result, ['won', 'wiped', 'going'], 'going'), deaths: n0(o.mine.deaths, 1e5), badges: badgesOrNull(o.mine.badges) } : null;
  return {
    week: w, number: n0(o.number, 1e5), year: int(o.year, 2020, 2100), game: cleanText(o.game, 60), game_id: gameId(o.game_id), difficulty: n0(o.difficulty, 10),
    twists: arr(o.twists, 12).map((x) => ({ id: cleanText(obj(x).id, 32), name: cleanText(obj(x).name, 60), text: lines(String(obj(x).text || '').replace(/\*\*/g, ''), 300, 4) })).filter((x) => x.id),
    ends_at: iso(o.ends_at), joined: n0(o.joined), results: n0(o.results),
    leaderboard: arr(o.leaderboard, 50).map((x) => {
      const e = obj(x);
      return { rank: n0(e.rank, 1e5), name: cleanText(e.name, 80), result: oneOf(e.result, ['won', 'wiped', 'going'], 'going'), deaths: n0(e.deaths, 1e5), badges: badgesOrNull(e.badges), source: oneOf(e.source, ['app', 'discord'], 'discord'), user: card(e.user, service) };
    }),
    field: cleanField(o.field),
    mine,
  };
}

/** The challenge's field (§8, 1b): counted over all entries, going / wiped split by badges 0–16. Null when missing. */
function cleanField(v) {
  if (!v || typeof v !== 'object') return null;
  const by = (a) => Array.from({ length: 17 }, (_, i) => n0(Array.isArray(a) ? a[i] : 0, 1e6));
  return {
    won: n0(v.won, 1e6), wiped: n0(v.wiped, 1e6), going: n0(v.going, 1e6), going_unknown: n0(v.going_unknown, 1e6), wiped_unknown: n0(v.wiped_unknown, 1e6),
    going_by_badges: by(v.going_by_badges), wiped_by_badges: by(v.wiped_by_badges),
  };
}

/** LiveSummary / LiveDetail (§9). */
export function cleanLive(v, service, detail = false) {
  const o = obj(v);
  const user = card(o.user, service);
  if (!user) return null;
  const out = {
    user, run_name: cleanText(o.run_name, 60), game: cleanText(o.game, 60), game_id: gameId(o.game_id), mode: oneOf(o.mode, RUN_MODES, 'soullink'),
    location: cleanText(o.location, 40) || null, badges: n0(o.badges, 16), deaths: n0(o.deaths, 1e5), minutes: n0(o.minutes, 1e7),
    team: arr(o.team, 6).map(mon).filter(Boolean), partner_count: n0(o.partner_count, 3), updated: iso(o.updated),
    viewers: n0(o.viewers, 1e6), friend: bool(o.friend),
  };
  if (detail) {
    out.partners = arr(o.partners, 3).map((p) => ({ user: card(obj(p).user, service), team: arr(obj(p).team, 6).map(mon).filter(Boolean) }));
    out.board = arr(o.board, 80).map((b) => {
      const x = obj(b);
      return { area: cleanText(x.area, 40), mons: arr(x.mons, 4).map((d) => int(d, 1, SPECIES_MAX)), state: oneOf(x.state, ['alive', 'dead', 'boxed'], 'alive') };
    });
  }
  return out;
}

/** GET/PUT /v1/hub/me (§1). */
export function cleanHubMe(v, service = null) {
  const o = obj(v);
  const s = obj(o.settings);
  return {
    settings: {
      age_band: oneOf(s.age_band, ['13_15', '16_plus']), rules_accepted: bool(s.rules_accepted), chronicle: oneOf(s.chronicle, ['off', 'friends', 'public'], 'off'),
      feed: bool(s.feed), live_watch: oneOf(s.live_watch, ['off', 'friends', 'public'], 'off'), wall: oneOf(s.wall, ['off', 'friends', 'public'], 'friends'),
      pinboard: oneOf(s.pinboard, ['off', 'friends', 'public'], 'friends'), public_profile: bool(s.public_profile),
    },
    // the hub terms the page shows and sends back with accept_rules (Z3); update: an older version was accepted
    terms: { version: termsVersion(obj(o.terms).version), update: bool(obj(o.terms).update) },
    discord_linked: bool(o.discord_linked), posting: posting(o.posting), new_account_until: iso(o.new_account_until), notices_unseen: n0(o.notices_unseen, 9999),
    profile_url: profileUrl(o.profile_url, service),
  };
}
const termsVersion = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
export const hubReady = (me) => !!me?.settings?.age_band && me.settings.rules_accepted === true;

export function cleanNotices(v) {
  const o = obj(v);
  return {
    notices: arr(o.notices, 100).map((x) => {
      const n = obj(x);
      const nid = cleanId(n.id);
      return nid ? {
        id: nid, at: iso(n.at), action: cleanText(n.action, 40), by: oneOf(n.by, ['automatic', 'moderator']), target: { kind: cleanText(obj(n.target).kind, 20), excerpt: cleanText(obj(n.target).excerpt, 200) },
        reason_code: cleanText(n.reason_code, 40), reason: lines(n.reason, 500, 6),
        appeal_url: typeof n.appeal_url === 'string' && /^https:\/\/souldew\.app\/[A-Za-z0-9/_?=&.-]{0,200}(?:#[A-Za-z0-9_-]{1,40})?$/.test(n.appeal_url) ? n.appeal_url : null, seen: bool(n.seen),
      } : null;
    }).filter(Boolean),
    unseen: n0(o.unseen, 9999),
  };
}

// ---- what the page sends ---------------------------------------------------------------------------------------------

const bad = (field, code = 'invalid_field') => httpError(400, `Invalid ${field}`, 'acct', { code, field });
/** A required plain text of 1..max characters. */
function need(v, field, max, min = 1) {
  const s = cleanText(v, max);
  if (Array.from(s).length < min) throw bad(field);
  return s;
}
/** A body text of ≤ max characters and ≤ n lines (not empty). */
function body(v, field, max, n) {
  if (typeof v !== 'string') throw bad(field);
  const raw = v.replace(/\r\n?/g, '\n').trim();
  if (!raw || Array.from(raw).length > max || raw.split('\n').length > n) throw bad(field);
  return lines(raw, max, n);
}

export function hubMeBody(b) {
  const out = {};
  if (b.age_band !== undefined) {
    if (!['13_15', '16_plus', 'under_13'].includes(b.age_band)) throw bad('age_band');
    out.age_band = b.age_band;
  }
  if (b.accept_rules !== undefined) {
    if (b.accept_rules !== true) throw bad('accept_rules');
    out.accept_rules = true;
    // the version of the terms the page showed (the service stores it as proof of what was accepted)
    if (!termsVersion(b.terms_version)) throw bad('terms_version');
    out.terms_version = b.terms_version;
  }
  const pick = (k, list) => {
    if (b[k] === undefined) return;
    if (!list.includes(b[k])) throw bad(k);
    out[k] = b[k];
  };
  pick('chronicle', ['off', 'friends', 'public']);
  pick('live_watch', ['off', 'friends', 'public']);
  pick('wall', ['off', 'friends', 'public']);
  pick('pinboard', ['off', 'friends', 'public']);
  pick('feed', [true, false]);
  pick('public_profile', [true, false]);
  if (!Object.keys(out).length) throw bad('settings');
  return out;
}

export function trophiesBody(b) {
  const ids = [...new Set(arr(b.ids, 1000).filter((x) => typeof x === 'string' && x.length <= 48 && /^[A-Za-z0-9_.:-]+$/.test(x)))].slice(0, 400);
  return { ids };
}

const monOut = (v) => {
  const m = mon(v);
  if (!m) return null;
  const out = { dex: m.dex };
  const nick = withoutFileNames(obj(v).nick, 12);
  if (nick) out.nick = nick;
  if (m.level) out.level = m.level;
  if (m.form) out.form = m.form;
  if (m.shiny) out.shiny = true;
  return out;
};
const graveOut = (v) => {
  const m = monOut(v);
  if (!m) return null;
  delete m.form;
  delete m.shiny;
  const cause = withoutFileNames(obj(v).cause, 40);
  const where = withoutFileNames(obj(v).where, 40);
  if (cause) m.cause = cause;
  if (where) m.where = where;
  return m;
};
export const cleanTeam = (v) => arr(v, 6).map(monOut).filter(Boolean);

function rulesOut(v) {
  const o = obj(v);
  const out = {};
  if (cleanId(o.template_id)) out.template_id = o.template_id;
  if (int(o.template_version, 1, 1e6)) out.template_version = o.template_version;
  const keys = cleanKeys(o.keys);
  if (Object.keys(keys).length) out.keys = keys;
  const modes = cleanModes(o.modes).filter((m) => /^[a-z0-9_-]{1,32}$/.test(m));
  if (modes.length) out.modes = modes;
  if (JSON.stringify(out).length > 8192) throw bad('rules');
  return Object.keys(out).length ? out : undefined;
}

/** POST /v1/hub/runs (§2) – also what the automatic posting builds (hub-auto.mjs). */
export function runBody(b) {
  if (typeof b.client_key !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(b.client_key)) throw bad('client_key');
  const mode = oneOf(b.mode, RUN_MODES);
  const result = oneOf(b.result, ['won', 'failed', 'abandoned']);
  if (!mode) throw bad('mode');
  if (!result) throw bad('result');
  const ended = iso(b.ended_at);
  if (!ended) throw bad('ended_at');
  const out = {
    client_key: b.client_key, name: withoutFileNames(b.name, 60) || 'Run', game: withoutFileNames(b.game, 60) || 'Pokémon', mode, result, ended_at: ended,
    duration_min: int(b.duration_min, 0, 100000) ?? 0, badges: int(b.badges, 0, 16) ?? 0, deaths: int(b.deaths, 0, 100000) ?? 0,
    partner_count: int(b.partner_count, 0, 3) ?? 0, team: cleanTeam(b.team), graveyard: arr(b.graveyard, 60).map(graveOut).filter(Boolean),
  };
  if (gameId(b.game_id)) out.game_id = b.game_id;
  if (oneOf(b.system, SYSTEMS)) out.system = b.system;
  if (iso(b.started_at)) out.started_at = iso(b.started_at);
  const partners = [...new Set(arr(b.partner_ids, 3).map((x) => cleanId(x)).filter(Boolean))];
  if (partners.length) out.partner_ids = partners;
  const rules = rulesOut(b.rules);
  if (rules) out.rules = rules;
  if (week(b.challenge_week)) out.challenge_week = b.challenge_week;
  return out;
}

/** POST /v1/hub/events (§4): a badge, or (1b) a death of note / a challenge-mode event of an open run. */
export function eventBody(b) {
  if (b.kind === 'death' || b.kind === 'mode') {
    const out = { kind: b.kind, game: withoutFileNames(b.game, 60) || 'Pokémon', run_name: withoutFileNames(b.run_name, 60) || 'Run' };
    if (gameId(b.game_id)) out.game_id = b.game_id;
    const dex = int(b.dex, 1, SPECIES_MAX);
    if (b.kind === 'death') {
      if (!dex) throw bad('dex');
      out.dex = dex;
      const nick = withoutFileNames(b.nick, 12);
      if (nick) out.nick = nick;
      if (int(b.level, 1, 100)) out.level = int(b.level, 1, 100);
      for (const k of ['where', 'cause']) {
        const t = withoutFileNames(b[k], 40);
        if (t) out[k] = t;
      }
    } else {
      if (typeof b.mode !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(b.mode)) throw bad('mode');
      if (typeof b.event !== 'string' || !/^[a-z0-9_]{1,32}$/.test(b.event)) throw bad('event');
      out.mode = b.mode;
      out.event = b.event;
      if (dex) out.dex = dex;
    }
    return out;
  }
  return badgeBody(b);
}

export function badgeBody(b) {
  const number = int(b.number, 1, 16);
  if (!number) throw bad('number');
  const out = { kind: 'badge', game: withoutFileNames(b.game, 60) || 'Pokémon', number, run_name: withoutFileNames(b.run_name, 60) || 'Run' };
  if (gameId(b.game_id)) out.game_id = b.game_id;
  const leader = cleanText(b.leader, 24);
  if (leader) out.leader = leader;
  return out;
}

/** PUT /v1/hub/live (§9). */
export function liveBody(b) {
  const mode = oneOf(b.mode, RUN_MODES);
  if (!mode) throw bad('mode');
  const out = {
    run_name: withoutFileNames(b.run_name, 60) || 'Run', game: withoutFileNames(b.game, 60) || 'Pokémon', mode,
    badges: int(b.badges, 0, 16) ?? 0, deaths: int(b.deaths, 0, 100000) ?? 0, minutes: int(b.minutes, 0, 1e7) ?? 0, team: cleanTeam(b.team),
    partners: arr(b.partners, 3).map((p) => ({ ...(cleanId(obj(p).account_id) ? { account_id: obj(p).account_id } : {}), team: cleanTeam(obj(p).team) })),
  };
  if (gameId(b.game_id)) out.game_id = b.game_id;
  const loc = withoutFileNames(b.location, 40);
  if (loc) out.location = loc;
  if (Array.isArray(b.board)) {
    out.board = arr(b.board, 80).map((x) => {
      const a = obj(x);
      const area = withoutFileNames(a.area, 40);
      return area ? { area, mons: arr(a.mons, 4).map((d) => int(d, 1, SPECIES_MAX)), state: oneOf(a.state, ['alive', 'dead', 'boxed'], 'alive') } : null;
    }).filter(Boolean);
  }
  return out;
}

export const commentBody = (b) => ({ body: body(b.body, 'body', 500, 4) });

export function messageBody(b) {
  const out = { body: body(b.body, 'body', 1000, 10) };
  if (b.reply_to !== undefined && b.reply_to !== null) {
    if (!cleanId(b.reply_to)) throw bad('reply_to');
    out.reply_to = b.reply_to;
  }
  if (b.thread_id !== undefined && b.thread_id !== null) {
    if (!cleanId(b.thread_id)) throw bad('thread_id');
    out.thread_id = b.thread_id;
  }
  if (b.title !== undefined && b.title !== null && b.title !== '') out.title = need(b.title, 'title', 80);
  return out;
}

/** POST / PATCH /v1/hub/lobbies (§6). partial: a PATCH (only the fields sent). */
export function lobbyBody(b, partial = false) {
  const out = {};
  const has = (k) => !partial || b[k] !== undefined;
  if (has('title')) out.title = need(b.title, 'title', 60);
  if (has('game')) out.game = need(withoutFileNames(b.game, 60), 'game', 60);
  if (b.game_id !== undefined && b.game_id !== null) {
    if (!gameId(b.game_id)) throw bad('game_id');
    out.game_id = b.game_id;
  }
  if (has('mode')) {
    if (!RUN_MODES.includes(b.mode)) throw bad('mode');
    out.mode = b.mode;
  }
  if (has('seats')) {
    if (!int(b.seats, 2, 4)) throw bad('seats');
    out.seats = b.seats;
  }
  if (has('langs')) {
    const l = langs(b.langs);
    if (!l.length || !Array.isArray(b.langs) || b.langs.length > 3) throw bad('langs');
    out.langs = l;
  }
  if (has('tz_offset')) {
    if (int(b.tz_offset, -720, 840) === null) throw bad('tz_offset');
    out.tz_offset = b.tz_offset;
  }
  if (has('style')) {
    if (!['chill', 'hardcore'].includes(b.style)) throw bad('style');
    out.style = b.style;
  }
  if (b.start_at !== undefined && b.start_at !== null) {
    const at = time(b.start_at);
    if (at === null) throw bad('start_at');
    out.start_at = new Date(at).toISOString();
  }
  if (b.repeat_days !== undefined && b.repeat_days !== null) {
    if (!Array.isArray(b.repeat_days) || b.repeat_days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw bad('repeat_days');
    out.repeat_days = days(b.repeat_days);
  }
  if (b.schedule_text !== undefined && b.schedule_text !== null) out.schedule_text = cleanText(b.schedule_text, 100);
  if (b.rules !== undefined && b.rules !== null) {
    const r = obj(b.rules);
    const rules = {};
    if (cleanId(r.template_id)) rules.template_id = r.template_id;
    if (r.keys !== undefined) rules.keys = cleanKeys(r.keys);
    if (r.modes !== undefined) rules.modes = cleanModes(r.modes);
    if (JSON.stringify(rules).length > 8192) throw bad('rules');
    out.rules = rules;
  }
  if (b.rules_text !== undefined && b.rules_text !== null) out.rules_text = lines(b.rules_text, 300, 6);
  if (partial && !Object.keys(out).length) throw bad('lobby');
  return out;
}

/** POST / PATCH /v1/hub/templates (§7). */
export function templateBody(b, partial = false) {
  const out = {};
  const has = (k) => !partial || b[k] !== undefined;
  if (b.client_key !== undefined) {
    if (typeof b.client_key !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(b.client_key)) throw bad('client_key');
    out.client_key = b.client_key;
  }
  if (has('name')) out.name = need(b.name, 'name', TPL_NAME_MAX);
  if (b.description !== undefined && b.description !== null) out.description = lines(b.description, DESCRIPTION_MAX, 6);
  if (b.game !== undefined && b.game !== null) out.game = withoutFileNames(b.game, 60);
  if (b.game_id !== undefined) {
    if (b.game_id !== null && !gameId(b.game_id)) throw bad('game_id');
    if (b.game_id) out.game_id = b.game_id;
  }
  if (has('mode')) {
    if (!['soullink', 'nuzlocke', 'any'].includes(b.mode)) throw bad('mode');
    out.mode = b.mode;
  }
  if (has('keys')) {
    const raw = obj(b.keys);
    const keys = cleanKeys(raw);
    if (Object.keys(keys).length !== Object.keys(raw).length || Object.keys(raw).length > 60 || JSON.stringify(keys).length > 8192) throw bad('keys');
    out.keys = keys;
  }
  if (b.modes !== undefined) {
    const modes = cleanModes(b.modes);
    if (!Array.isArray(b.modes) || modes.length !== b.modes.length) throw bad('modes');
    out.modes = modes;
  }
  if (b.visibility !== undefined) {
    if (!['private', 'friends', 'public'].includes(b.visibility)) throw bad('visibility');
    out.visibility = b.visibility;
  }
  if (has('app_version')) {
    if (typeof b.app_version !== 'string' || !/^\d+\.\d+\.\d+$/.test(b.app_version)) throw bad('app_version');
    out.app_version = b.app_version;
  }
  if (partial && !Object.keys(out).length) throw bad('template');
  return out;
}

/** A profile report (API.md §7: profile, status, name, other) knows fewer reasons than a hub item's – the closest one. */
const PROFILE_REASON = { spam: 'spam', harassment: 'harassment', hate: 'hate', impersonation: 'impersonation', inappropriate: 'inappropriate', personal_info: 'inappropriate',
  sexual: 'inappropriate', violence: 'inappropriate', self_harm: 'inappropriate', piracy: 'other', illegal: 'other', other: 'other' };
const PROFILE_TARGETS = ['profile', 'status', 'name', 'other'];

export function reportBody(b) {
  const target = oneOf(b.target, REPORT_TARGETS);
  if (!target) throw bad('target');
  const reason = oneOf(b.reason, REPORT_REASONS, 'other');
  if (PROFILE_TARGETS.includes(target)) {
    // about the person, not an item: no ref_id (the service refuses one), the reason in the profile report's words –
    // the one picked goes along in the note when it had to be put more broadly
    if (!cleanId(b.user_id ?? b.ref_id)) throw bad('user_id');
    const out = { target, reason: PROFILE_REASON[reason], user_id: b.user_id ?? b.ref_id };
    const note = [PROFILE_REASON[reason] !== reason ? `(${reason})` : '', lines(b.note, 280, 6) || ''].filter(Boolean).join(' ');
    if (note) out.note = note;
    return out;
  }
  const out = { target, reason };
  if (b.ref_id !== undefined && b.ref_id !== null) {
    if (!cleanId(b.ref_id)) throw bad('ref_id');
    out.ref_id = b.ref_id;
  }
  if (b.user_id !== undefined && b.user_id !== null) {
    if (!cleanId(b.user_id)) throw bad('user_id');
    out.user_id = b.user_id;
  }
  if (!out.ref_id && !out.user_id) throw bad('ref_id');
  const note = lines(b.note, 300, 6);
  if (note) out.note = note;
  return out;
}

const MOMENT_ID = /^[A-Za-z0-9_.:-]{3,80}$/;
/** Moment (§13, 1b): the community's Right now. Only the fields of its kind; null when unusable. */
export function cleanMoment(v, service) {
  const o = obj(v);
  const kind = oneOf(o.kind, ['hof', 'wipe', 'badge', 'death', 'mode', 'challenge']);
  const at = iso(o.at);
  if (!kind || !at || typeof o.id !== 'string' || !MOMENT_ID.test(o.id)) return null;
  const user = card(o.user, service);
  const out = { id: o.id, kind, at, user, name: user?.display_name || cleanText(o.name, 40) || 'Trainer' };
  if (kind === 'hof' || kind === 'wipe') {
    const r = obj(o.run);
    const rid = cleanId(r.id);
    if (!rid) return null;
    out.run = {
      id: rid, name: cleanText(r.name, 60) || 'Run', game: cleanText(r.game, 60), game_id: gameId(r.game_id), mode: oneOf(r.mode, RUN_MODES, 'soullink'),
      badges: n0(r.badges, 16), deaths: n0(r.deaths, 1e5), duration_min: n0(r.duration_min, 1e5), where: cleanText(r.where, 40) || null,
      team: arr(r.team, 6).map(mon).filter(Boolean), challenge_week: week(r.challenge_week),
    };
  } else if (kind === 'badge') {
    const b = obj(o.badge);
    out.badge = { game: cleanText(b.game, 60), game_id: gameId(b.game_id), number: int(b.number, 1, 16) ?? 1, leader: cleanText(b.leader, 24) || null, run_name: cleanText(b.run_name, 60) };
  } else if (kind === 'death') {
    const d = obj(o.death);
    const dex = int(d.dex, 1, SPECIES_MAX);
    if (!dex) return null;
    out.death = {
      game: cleanText(d.game, 60), game_id: gameId(d.game_id), run_name: cleanText(d.run_name, 60), dex, nick: cleanText(d.nick, 12) || null, level: int(d.level, 1, 100),
      where: cleanText(d.where, 40) || null, cause: cleanText(d.cause, 40) || null, count: int(d.count, 1, 999) ?? 1,
    };
  } else if (kind === 'mode') {
    const d = obj(o.mode);
    const m = typeof d.mode === 'string' && /^[a-z0-9_-]{1,32}$/.test(d.mode) ? d.mode : null;
    const e = typeof d.event === 'string' && /^[a-z0-9_]{1,32}$/.test(d.event) ? d.event : null;
    if (!m || !e) return null;
    out.mode = { game: cleanText(d.game, 60), game_id: gameId(d.game_id), run_name: cleanText(d.run_name, 60), mode: m, event: e, dex: int(d.dex, 1, SPECIES_MAX), count: int(d.count, 1, 999) ?? 1 };
  } else {
    const c = obj(o.challenge);
    const w = week(c.week);
    const result = oneOf(c.result, ['won', 'wiped']);
    if (!w || !result) return null;
    out.challenge = { week: w, number: n0(c.number, 1e5), result, deaths: n0(c.deaths, 1e5), badges: badgesOrNull(c.badges) };
  }
  return out;
}
export const cleanMoments = (v, service) => ({ moments: arr(obj(v).moments, 60).map((m) => cleanMoment(m, service)).filter(Boolean), next_cursor: cursor(obj(v).next_cursor) });

/** GET /v1/hub/pulse (§13, 1b): counts only. */
export const cleanPulse = (v) => ({ online: n0(obj(v).online, 1e7), live: n0(obj(v).live, 1e7), at: iso(obj(v).at) });

/** PUT /v1/hub/challenge/progress (§8, 1b). */
export function progressBody(b) {
  if (!week(b.week)) throw bad('week');
  const badges = int(b.badges, 0, 16);
  const deaths = int(b.deaths, 0, 999);
  if (badges === null || badges === undefined) throw bad('badges');
  if (deaths === null || deaths === undefined) throw bad('deaths');
  return { week: b.week, badges, deaths };
}

// ---- the profile pinboard (§14) --------------------------------------------------------------------------------------
// Texts stay text: the page renders them with textContent / a <pre>, never as markup. Here they are cleaned once more
// like the service does (controls, bidi overrides/isolates, zero-width characters out, at most 2 combining marks) and cut
// to the contract's limits; pictures are ids of this account service, loaded through this server (/api/account/hub/media).
export const PIN_LIMITS = { pins: 6, text: 1000, textLines: 20, asciiCols: 80, asciiRows: 40, caption: 120, mediaBytes: 2 * 1024 * 1024 };
export const PIN_KINDS = ['text', 'ascii', 'image', 'gif'];
export const MEDIA_TYPES = ['png', 'jpeg', 'webp', 'gif'];
export const PIN_ID = /^pin_[A-Za-z0-9_-]{22}$/;
export const MEDIA_ID = /^pmd_[A-Za-z0-9_-]{22}$/;
const PIN_STRIP = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff\ufff9-\ufffb]/g;

/** The characters of a pin text, cleaned (line breaks kept, tabs → spaces, ≤ 2 combining marks in a row). */
export function pinChars(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').normalize('NFC').replace(/\t/g, '    ').replace(PIN_STRIP, '').replace(/(\p{M}{2})\p{M}+/gu, '$1');
}
/** A text block: ≤ 1000 characters, ≤ 20 lines. */
export function pinText(v) {
  const s = pinChars(v).split('\n').map((l) => l.replace(/\s+$/u, '')).slice(0, PIN_LIMITS.textLines).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return Array.from(s).slice(0, PIN_LIMITS.text).join('');
}
/** ASCII art: whitespace kept, ≤ 80 columns × 40 rows. */
export function pinAscii(v) {
  const rows = pinChars(v).split('\n').map((l) => Array.from(l.replace(/\s+$/u, '')).slice(0, PIN_LIMITS.asciiCols * 3).join(''));
  while (rows.length && !rows[0].trim()) rows.shift();
  while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
  return rows.slice(0, PIN_LIMITS.asciiRows).join('\n');
}
const pinCaption = (v) => cleanText(pinChars(v), PIN_LIMITS.caption);

function cleanMedia(v) {
  const o = obj(v);
  if (!MEDIA_ID.test(o.id || '') || !MEDIA_TYPES.includes(o.type)) return null;
  return { id: o.id, type: o.type, width: int(o.width, 1, 1024) ?? 1, height: int(o.height, 1, 1024) ?? 1, frames: int(o.frames, 1, 1000) ?? 1, bytes: n0(o.bytes, PIN_LIMITS.mediaBytes) };
}

/** Pin (§14) → { id, kind, text, media, state, position, at, updated_at } or null. */
export function cleanPin(v) {
  const o = obj(v);
  if (!PIN_ID.test(o.id || '') || !PIN_KINDS.includes(o.kind)) return null;
  const state = oneOf(o.state, ['visible', 'hidden', 'removed'], 'visible');
  const gone = state !== 'visible';
  const pic = o.kind === 'image' || o.kind === 'gif';
  const media = !gone && pic ? cleanMedia(o.media) : null;
  if (pic && !gone && !media) return null;
  return {
    id: o.id, kind: o.kind, state, position: n0(o.position, 1e6), at: iso(o.at), updated_at: iso(o.updated_at), media,
    text: gone ? '' : o.kind === 'ascii' ? pinAscii(o.text) : o.kind === 'text' ? pinText(o.text) : pinCaption(o.text),
  };
}

/** The pinboard answer (§14). */
export function cleanPinboard(v) {
  const o = obj(v);
  const l = obj(o.limits);
  return {
    pins: arr(o.pins, 20).map(cleanPin).filter(Boolean), visibility: oneOf(o.visibility, ['off', 'friends', 'public'], 'friends'), mine: bool(o.mine),
    max: int(o.max, 1, 20) ?? PIN_LIMITS.pins,
    limits: { text: int(l.text, 1, 5000) ?? PIN_LIMITS.text, ascii_cols: int(l.ascii_cols, 1, 200) ?? PIN_LIMITS.asciiCols, ascii_rows: int(l.ascii_rows, 1, 200) ?? PIN_LIMITS.asciiRows,
      caption: int(l.caption, 1, 500) ?? PIN_LIMITS.caption, media_bytes: int(l.media_bytes, 1, 20 * 1024 * 1024) ?? PIN_LIMITS.mediaBytes },
    media_allowed: bool(o.media_allowed), media_block: oneOf(o.media_block, ['media_age', 'media_new_account'], null),
  };
}

/** The page's new block → the service's body. kind text/ascii need text; image/gif a media id (+ caption). */
export function pinBody(b, { partial = false } = {}) {
  const out = {};
  if (!partial) {
    if (!PIN_KINDS.includes(b.kind)) throw bad('kind');
    out.kind = b.kind;
  }
  if (b.text !== undefined) {
    if (typeof b.text !== 'string') throw bad('text');
    const ascii = b.kind === 'ascii' || b.ascii === true;
    const raw = pinChars(b.text);
    const rows = raw.split('\n');
    if (ascii ? rows.length > 200 || Array.from(raw).length > PIN_LIMITS.asciiCols * PIN_LIMITS.asciiRows * 2 : Array.from(raw).length > PIN_LIMITS.text * 2) throw bad('text');
    if (!raw.trim()) throw bad('text');
    out.text = raw;
  }
  if (b.caption !== undefined && b.caption !== null) {
    if (typeof b.caption !== 'string' || Array.from(b.caption).length > PIN_LIMITS.caption * 2) throw bad('caption');
    out.caption = pinCaption(b.caption);
  }
  if (b.media_id !== undefined) {
    if (!MEDIA_ID.test(b.media_id || '')) throw bad('media_id');
    out.media_id = b.media_id;
  }
  if (!partial && (out.kind === 'text' || out.kind === 'ascii') && out.text === undefined) throw bad('text');
  if (!partial && (out.kind === 'image' || out.kind === 'gif') && !out.media_id) throw bad('media_id');
  if (partial && !Object.keys(out).length) throw bad('pin');
  return out;
}

