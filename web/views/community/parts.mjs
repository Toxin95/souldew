// Community Hub – the pieces every hub screen (and the profile) shares: a run card, the reaction pills (GG, F to pay
// respects, a heart …), the report dialog, a comment thread, a player's chip with their souldew+ look (nameplate,
// frame, badges – looks only, never an advantage) and a Pokémon sprite. Everything another player wrote is text
// (Preact escapes it), never HTML; pictures only ever come from the local server.
import { html, useState, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { useApp, Modal, Sprite, openExternal } from '../../lib/ui.mjs';
import { Icon, pixelIconPath } from '../../lib/icons.mjs';
import { t, ago } from '../../lib/i18n.mjs';
import { api } from '../../lib/api.mjs';
import { catalog } from '../../lib/data.mjs';
import { blockUser } from '../../lib/account.mjs';
import { shortGameName } from '/shared/social.mjs';
import { Frame, Nameplate } from '../../lib/cosmetics/components.mjs';
import { Badges } from '../social.mjs';
import { hub, hubErrorText } from '../../lib/hubapi.mjs';
import { toggleReaction, shownReactions, REACTIONS, durationText, modeName, HELP_LINKS } from '../../lib/hubview.mjs';

// ---- small pieces ------------------------------------------------------------------------------------------------

// a few icons on the app's 16×16 pixel grid that only the hub needs (the rest: lib/icons.mjs)
const EXTRA = {
  chat: ['................', '..###########...', '.#...........#..', '.#...........#..', '.#..##.##.##.#..', '.#..##.##.##.#..', '.#...........#..', '.#...........#..', '..######.####...', '.......#.#......', '.......##.......', '.......#........', '................', '................', '................', '................'],
  flag: ['................', '...#............', '...#########....', '...#.......#....', '...#......#.....', '...#.....#......', '...#......#.....', '...#.......#....', '...#########....', '...#............', '...#............', '...#............', '...#............', '..###...........', '................', '................'],
  shield: ['................', '.......##.......', '.....##..##.....', '...##......##...', '...#........#...', '...#........#...', '...#........#...', '...#........#...', '....#......#....', '....#......#....', '.....#....#.....', '......#..#......', '.......##.......', '................', '................', '................'],
  hourglass: ['................', '...##########...', '...#........#...', '....#......#....', '.....#....#.....', '......#..#......', '.......##.......', '.......##.......', '......#..#......', '.....#.##.#.....', '....#.####.#....', '...#.######.#...', '...##########...', '................', '................', '................'],
  share: ['................', '...........##...', '..........#..#..', '..........#..#..', '...........##...', '.........##.....', '...##..##.......', '..#..##.........', '..#..##.........', '...##..##.......', '.........##.....', '...........##...', '..........#..#..', '..........#..#..', '...........##...', '................'],
  more: ['................', '................', '................', '................', '................', '................', '..##...##...##..', '..##...##...##..', '................', '................', '................', '................', '................', '................', '................', '................'],
  reply: ['................', '................', '.....#..........', '....##..........', '...#########....', '..##........#...', '...#####.....#..', '....##..#....#..', '.....#...#...#..', '..........#..#..', '...........#.#..', '................', '................', '................', '................', '................'],
  mute: ['................', '.......#........', '......##........', '.....#.#........', '.###...#..#...#.', '.#.....#...#.#..', '.#.....#....#...', '.#.....#...#.#..', '.###...#..#...#.', '.....#.#........', '......##........', '.......#........', '................', '................', '................', '................'],
  block: ['................', '.....######.....', '....#......#....', '...#......#.#...', '..#......#...#..', '..#.....#....#..', '..#....#.....#..', '..#...#......#..', '..#..#.......#..', '...##.......#...', '....#......#....', '.....######.....', '................', '................', '................', '................'],
  cal: ['................', '...#......#.....', '..##########....', '..#........#....', '..##########....', '..#........#....', '..#.##.##..#....', '..#........#....', '..#.##.##..#....', '..#........#....', '..##########....', '................', '................', '................', '................', '................'],
  send: ['................', '................', '..##............', '..#.###.........', '...#...###......', '...#......###...', '....#.......##..', '....#####.###...', '....#....##.....', '...#...###......', '...#.###........', '..###...........', '................', '................', '................', '................'],
  copy: ['................', '.....########...', '.....#......#...', '..########.#....', '..#......#.#....', '..#......#.#....', '..#......#.#....', '..#......#.#....', '..#......#.##...', '..#......#......', '..########......', '................', '................', '................', '................', '................'],
  edit: ['................', '...........##...', '..........#..#..', '.........#..#...', '........#..#....', '.......#..#.....', '......#..#......', '.....#..#.......', '....#..#........', '...####.........', '...###..........', '...##...........', '................', '................', '................', '................'],
  trash: ['................', '......####......', '..############..', '................', '...##########...', '...#.#.##.#.#...', '...#.#.##.#.#...', '...#.#.##.#.#...', '...#.#.##.#.#...', '...#.#.##.#.#...', '...#........#...', '...##########...', '................', '................', '................', '................'],
};
const extraPath = {};
function pathOf(name) {
  if (!EXTRA[name]) return pixelIconPath(name);
  if (extraPath[name]) return extraPath[name];
  let d = '';
  EXTRA[name].forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] === '#') { let w = 1; while (row[x + w] === '#') w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w; } else x++;
    }
  });
  return (extraPath[name] = d);
}

/** A pixel icon – the app's set plus the hub's few (chat, flag, shield, hourglass, share, more, reply, mute, block …). */
export function HubIcon({ name, size = 14 }) {
  if (!EXTRA[name]) return html`<span class="hb-ico"><${Icon} name=${name} size=${size} /></span>`;
  return html`<span class="hb-ico"><svg viewBox="0 0 16 16" width=${size} height=${size} shape-rendering="crispEdges" aria-hidden="true"><path d=${pathOf(name)} fill="currentColor" /></svg></span>`;
}

/** A section head: title, the rule line, something on the right. */
export function Head({ title, children, id }) {
  return html`<div class="pf-head"><h2 id=${id}>${title}</h2><span class="pf-rule"></span>${children}</div>`;
}

/** A game's cover by its catalog id (variants show their base game's). */
export function Cover({ gameId, large = false }) {
  const games = catalog().games || [];
  const g = games.find((x) => x.id === gameId);
  const id = g?.variantOf || g?.id || null;
  if (!id) return html`<span class=${`hb-cover hb-cover-blank ${large ? 'lg' : ''}`} aria-hidden="true"><${Icon} name="ball" size=${large ? 22 : 16} /></span>`;
  return html`<img class=${`hb-cover ${large ? 'lg' : ''}`} src=${`/covers/${id}.png`} alt="" loading="lazy" />`;
}

/** A game's short name: the catalog's, else what the server sent. */
export function gameLabel(gameId, fallback = '') {
  const g = (catalog().games || []).find((x) => x.id === gameId);
  return g ? shortGameName(g.title) : (fallback || '');
}

/**
 * A sentence with some words in bold: rich('{who} beat {game}', { who: 'Lou', game: 'Platinum' }) → the text with the
 * values as <b>. The template is translated, the values are text (never HTML).
 */
export function rich(template, vars = {}) {
  return String(template).split(/(\{\w+\})/).filter((x) => x !== '').map((part) => {
    const m = /^\{(\w+)\}$/.exec(part);
    if (!m || vars[m[1]] === undefined || vars[m[1]] === null) return part;
    return html`<b>${String(vars[m[1]])}</b>`;
  });
}

/** "via Discord" and friends. */
export const DiscordTag = ({ text }) => html`<span class="hb-discord"><${Icon} name="discord" size=${11} />${text || t('hub.viaDiscord', 'via Discord')}</span>`;

/** The badge pips (8 boxes, 16 for a game with two regions). */
export function Pips({ n = 0 }) {
  const count = n > 8 ? 16 : 8;
  return html`<span class="pf-pips" role="img" aria-label=${t('hub.badgesN', '{count} badge|{count} badges', { count: n })}>
    ${Array.from({ length: count }, (_, i) => html`<i class=${i < n ? 'on' : ''}></i>`)}</span>`;
}

// ---- a player ----------------------------------------------------------------------------------------------------

function hashOf(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const PALETTE = ['#d49a2a', '#e0784f', '#9a7fd1', '#7fa36a', '#4fa3b8', '#5aa9a0', '#c98bbf', '#7f9ddb', '#e1b05a', '#6fb39b', '#e88aa8', '#b3c770', '#a993e6', '#dc7268', '#8fb3ff', '#c9a46b'];
const idCache = new Map();
/** A small mirrored pixel face from a name – for players without a picture (and Discord people). */
export function identicon(seed) {
  const key = String(seed || '?');
  if (idCache.has(key)) return idCache.get(key);
  let h = hashOf(`${key}souldew`);
  const acc = PALETTE[h % PALETTE.length];
  let rects = '';
  for (let y = 1; y < 7; y++) {
    for (let x = 0; x < 3; x++) {
      if (h & 1) rects += `<rect x="${1 + x}" y="${y}" width="1" height="1"/><rect x="${6 - x}" y="${y}" width="1" height="1"/>`;
      h = ((h >>> 1) | ((h & 1) << 31)) ^ 0x9e3779b9;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><rect width="8" height="8" fill="#1d1c23"/><g fill="${acc}">${rects}<rect x="3" y="2" width="2" height="1"/></g></svg>`;
  const src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  idCache.set(key, src);
  return src;
}

/** A player's name as the hub shows it (cleaned card: name; raw: display_name / handle). */
export const nameOf = (u) => (u && (u.name || u.display_name || u.handle)) || '';

/** The avatar box: the picture from the local server's proxy, else a pixel face; the souldew+ frame round it. */
export function HubAvatar({ user, size = 32, seed }) {
  const src = user?.avatar && String(user.avatar).startsWith('/api/account/avatar?') ? user.avatar : null;
  return html`<span class="av-wrap hb-avwrap"><${Frame} id=${size >= 20 ? user?.frame || null : null} size=${size} class=${`av av-${size}`}>
    <img class="hb-av" style=${`--s:${size}px`} src=${src || identicon(user?.id || seed || nameOf(user))} alt="" width=${size} height=${size} loading="lazy" decoding="async" referrerpolicy="no-referrer" />
  <//></span>`;
}

/**
 * A player: avatar, name on their nameplate, small badges. user: the cleaned card ({ id, name, handle, avatar, frame,
 * nameplate, badges }) or a Discord author ({ name }). `sub`: a quiet line under the name.
 */
export function UserChip({ user, size = 28, sub = null, plain = false }) {
  const name = nameOf(user) || t('hub.formerTrainer', 'A former trainer');
  const nameEl = html`<span class="hb-uc-name">${name}</span>`;
  return html`<span class=${`hb-uc ${plain ? 'plain' : ''}`}>
    <${HubAvatar} user=${user} size=${size} seed=${name} />
    <span class="hb-uc-text">
      <span class="hb-uc-line">${user?.nameplate ? html`<${Nameplate} id=${user.nameplate} class="hb-uc-plate">${nameEl}<//>` : nameEl}
        ${!plain && user?.badges?.length > 0 && html`<${Badges} badges=${user.badges} />`}</span>
      ${sub && html`<span class="hb-uc-sub">${sub}</span>`}
    </span></span>`;
}

// ---- a Pokémon ---------------------------------------------------------------------------------------------------

/** A Pokémon's sprite (its generation's set), greyed out when it fell. */
export function MonSprite({ dex, form = 0, shiny = false, dead = false, size = 40, title = '' }) {
  const gen = dex <= 386 ? 3 : dex <= 493 ? 4 : dex <= 649 ? 5 : 9;
  return html`<span class=${`hb-mon-spr ${dead ? 'dead' : ''}`} style=${`--sz:${size}px`} title=${title || undefined}><${Sprite} id=${dex} form=${form} shiny=${shiny} size=${size} gen=${gen} alt=${title} /></span>`;
}

// ---- reactions ---------------------------------------------------------------------------------------------------

const REACT_LABEL = () => ({
  gg: t('hub.react.gg', 'Good game'), f: t('hub.react.f', 'Pay respects'), heart: t('hub.react.heart', 'Love it'),
  wow: t('hub.react.wow', 'Wow'), laugh: t('hub.react.laugh', 'Funny'),
});
/** What a reaction shows: GG and F as key caps (F = pay respects), a heart, "!?" and "HA". */
export function ReactionMark({ r }) {
  if (r === 'heart') return html`<${HubIcon} name="heart" size=${12} />`;
  return html`<span class="kbd">${{ gg: 'GG', f: 'F', wow: '!?', laugh: 'HA' }[r] || '?'}</span>`;
}

/**
 * The reaction pills under a run, a message, a comment or a feed entry: counted ones and mine, and "+" for the rest.
 * only / always: limit to some reactions / show some at 0 (the graveyard's F).
 * Toggling is optimistic; the server's answer ({ reactions, my_reactions }) goes to onChange.
 */
export function ReactionBar({ kind, id, reactions = {}, mine = [], onChange, add = true, readOnly = false, only = null, always = [] }) {
  const { toast } = useApp() || {};
  const [state, setState] = useState({ reactions, my_reactions: mine });
  const [picking, setPicking] = useState(false);
  const busy = useRef(false);
  useEffect(() => setState({ reactions, my_reactions: mine }), [JSON.stringify(reactions), (mine || []).join()]);
  const labels = REACT_LABEL();
  const toggle = async (r) => {
    setPicking(false);
    if (busy.current || readOnly) return;
    busy.current = true;
    const before = state;
    const next = toggleReaction(state.reactions, state.my_reactions, r);
    setState(next);
    try {
      const on = next.my_reactions.includes(r);
      const res = await hub(on ? 'PUT' : 'DELETE', `/reactions/${kind}/${encodeURIComponent(id)}/${r}`);
      const done = res?.reactions ? { reactions: res.reactions, my_reactions: res.my_reactions || next.my_reactions } : next;
      setState(done);
      onChange?.(done);
    } catch (e) {
      setState(before);
      toast?.({ kind: 'warn', title: t('hub.react.failed', 'That reaction didn’t go through'), text: hubErrorText(e) });
    } finally {
      busy.current = false;
    }
  };
  // only: just these (the graveyard: F); always: shown even at 0 (a grave's "F" to start with)
  const shown = REACTIONS.filter((r) => (shownReactions(state.reactions, state.my_reactions).includes(r) || always.includes(r)) && (!only || only.includes(r)));
  const rest = REACTIONS.filter((r) => !shown.includes(r) && (!only || only.includes(r)));
  return html`<div class="hb-reacts" role="group" aria-label=${t('hub.react.group', 'Reactions')}>
    ${shown.map((r) => {
      const on = state.my_reactions.includes(r);
      const n = Number(state.reactions[r]) || 0;
      return html`<button type="button" class=${`hb-react ${on ? 'on' : ''}`} aria-pressed=${on} disabled=${readOnly}
        title=${labels[r]} aria-label=${`${labels[r]} · ${n}`} onClick=${() => toggle(r)}><${ReactionMark} r=${r} />${n}</button>`;
    })}
    ${add && !readOnly && rest.length > 0 && html`<span class="hb-react-add-wrap">
      <button type="button" class="hb-react add" aria-expanded=${picking} aria-label=${t('hub.react.add', 'React')} title=${t('hub.react.add', 'React')} onClick=${() => setPicking(!picking)}>+</button>
      ${picking && html`<span class="hb-react-pick" role="menu" onKeyDown=${(e) => { if (e.key === 'Escape') { e.stopPropagation(); setPicking(false); } }}>
        ${rest.map((r, i) => html`<button type="button" role="menuitem" class="hb-react" title=${labels[r]} aria-label=${labels[r]} data-pad-first=${i === 0 ? '' : undefined}
          ref=${i === 0 ? (el) => el && requestAnimationFrame(() => el.focus()) : undefined} onClick=${() => toggle(r)}><${ReactionMark} r=${r} /></button>`)}</span>`}
    </span>`}
  </div>`;
}

// ---- reporting ---------------------------------------------------------------------------------------------------

/** The reasons a player picks from (docs/HUB.md §10) with a hint each – the codes go to the mod team as they are. */
export const REPORT_REASONS = () => [
  ['spam', t('hub.rep.spam', 'Spam or ads'), ''],
  ['harassment', t('hub.rep.harassment', 'Mean or bullying'), t('hub.rep.harassmentHint', 'harassment, threats against a player')],
  ['hate', t('hub.rep.hate', 'Hateful'), t('hub.rep.hateHint', 'slurs, attacks on who someone is')],
  ['personal_info', t('hub.rep.personal', 'Shares someone’s personal info'), t('hub.rep.personalHint', 'names, places, socials')],
  ['sexual', t('hub.rep.sexual', 'Sexual content'), ''],
  ['violence', t('hub.rep.violence', 'Violent or gory'), ''],
  ['self_harm', t('hub.rep.selfHarm', 'Someone may hurt themselves'), t('hub.rep.selfHarmHint', 'the mods look at these first')],
  ['piracy', t('hub.rep.piracy', 'Piracy or cheating links'), ''],
  ['illegal', t('hub.rep.illegal', 'Something illegal'), ''],
  ['other', t('hub.rep.other', 'Something else'), ''],
];
const TARGET_LABEL = () => ({
  message: t('hub.rep.tMessage', 'Report this message'), comment: t('hub.rep.tComment', 'Report this comment'), run: t('hub.rep.tRun', 'Report this run'),
  lobby: t('hub.rep.tLobby', 'Report this lobby'), template: t('hub.rep.tTemplate', 'Report this rule template'), profile: t('hub.rep.tProfile', 'Report this player'),
  pin: t('hub.rep.tPin', 'Report this pinboard block'),
});

/**
 * Report something (DSA-friendly): what it is (preview), a reason, an optional note, what happens next, the quieter
 * way out (mute or block, the other side isn't told) and help outside souldew (Nummer gegen Kummer, JUUUPORT, …). target: message|comment|run|lobby|template|profile|pin, refId: its id,
 * userId: who wrote it, preview: { author, where, text }, context: a short line for the mods (the channel …).
 */
export function ReportDialog({ target = 'message', refId, userId, preview = null, context = '', onClose }) {
  const { toast } = useApp() || {};
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const who = preview?.author || t('hub.rep.someone', 'this player');
  const send = async () => {
    if (!reason || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await api.post('/api/account/reports', { target, refId, userId: userId || undefined, reason, note: [note.trim(), context].filter(Boolean).join('\n').slice(0, 300) || undefined });
      toast?.({ kind: 'ok', title: t('hub.rep.sent', 'Thanks – the mod team will look at it'), text: t('hub.rep.sentText', 'Usually within a day. You won’t see a reply here unless they need you.') });
      onClose?.(true);
    } catch (e) {
      setErr(hubErrorText(e));
      setBusy(false);
    }
  };
  const quiet = async (how) => {
    if (!userId) return;
    try {
      if (how === 'mute') await hub('PUT', `/mutes/${encodeURIComponent(userId)}`);
      else await blockUser(userId);
      toast?.({ kind: 'ok', title: how === 'mute' ? t('hub.muted', 'Muted {name}', { name: who }) : t('hub.blocked', 'Blocked {name}', { name: who }), text: t('hub.notTold', 'They won’t be told.') });
    } catch (e) {
      toast?.({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  return html`<${Modal} open onClose=${() => onClose?.(false)} title=${TARGET_LABEL()[target] || TARGET_LABEL().message}
    footer=${html`${userId && html`<button type="button" class="btn ghost small" onClick=${() => quiet('mute')}><${HubIcon} name="mute" />${t('hub.muteName', 'Mute {name}', { name: who })}</button>
        <button type="button" class="btn ghost small" onClick=${() => quiet('block')}><${HubIcon} name="block" />${t('hub.blockName', 'Block {name}', { name: who })}</button>`}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" onClick=${() => onClose?.(false)}>${t('common.cancel', 'Cancel')}</button>
      <button type="button" class="btn danger" disabled=${!reason || busy} onClick=${send}>${busy ? t('hub.rep.sending', 'Sending …') : t('hub.rep.send', 'Report')}</button>`}>
    <div class="stack hb-report">
      ${preview && html`<div class="hb-quote"><span class="small muted"><b class="hb-ink">${preview.author || ''}</b>${preview.where ? ` · ${preview.where}` : ''}</span>
        ${preview.text && html`<span class="hb-quote-text">${preview.text}</span>`}</div>`}
      <fieldset class="hb-reasons"><legend class="sr-only">${t('hub.rep.why', 'What’s wrong with it?')}</legend>
        ${REPORT_REASONS().map(([id, label, hint], i) => html`<label class=${`hb-reason ${reason === id ? 'on' : ''}`}>
          <input type="radio" name="hb-report-reason" value=${id} checked=${reason === id} data-pad-first=${i === 0 ? '' : undefined} onChange=${() => setReason(id)} />
          <span class="hb-reason-text"><span>${label}</span>${hint && html`<small>${hint}</small>`}</span></label>`)}
      </fieldset>
      <input type="text" maxlength="280" value=${note} placeholder=${t('hub.rep.note', 'Anything the mods should know? (optional)')} aria-label=${t('hub.rep.noteLabel', 'Note for the moderators')} onInput=${(e) => setNote(e.target.value)} />
      <p class="small muted">${t('hub.rep.next', 'The souldew mod team sees it, what came right before it and what you picked. {name} never sees who reported. If they take it down, {name} gets the reason and can appeal.', { name: who })}
        ${userId ? ` ${t('hub.rep.quiet', 'You can also mute or block {name} – they won’t be told.', { name: who })}` : ''}</p>
      <p class="small faint hb-help">${t('hub.rep.help', 'Worried or hurt by something? Talk to someone you trust. Free, independent help in Germany:')}
        ${HELP_LINKS.map((h, i) => html`${i ? html`<span aria-hidden="true"> · </span>` : ' '}<button type="button" class="hb-more" onClick=${() => openExternal(h.url)}>${h.name}</button>`)}.
        ${' '}${t('hub.rep.emergency', 'In an emergency: 112.')}</p>
      ${err && html`<p class="warning small" role="alert">${err}</p>`}
    </div>
  <//>`;
}

// ---- comments ----------------------------------------------------------------------------------------------------

/**
 * Comments under a run or on a wall: each with its author, the time, reactions, Delete (mine, or my wall) and Report.
 * Held ones: "Only you can see this for now"; removed ones: a tombstone. canPost: a box to write one (onPost(body) →
 * a promise; it throws to keep the text).
 */
export function CommentThread({ comments = [], canPost = false, onPost, onDelete, onReport, placeholder, me = null }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const post = async (e) => {
    e?.preventDefault?.();
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await onPost?.(text);
      setBody('');
    } catch (x) {
      setErr(hubErrorText(x));
    } finally {
      setBusy(false);
    }
  };
  return html`<div class="hb-wall">
    ${canPost && html`<form class="hb-wall-compose" onSubmit=${post}>
      ${me && html`<${HubAvatar} user=${me} size=${32} />`}
      <div class="hb-compose"><input type="text" maxlength="500" value=${body} placeholder=${placeholder || t('hub.cmt.write', 'Write a comment')} aria-label=${placeholder || t('hub.cmt.write', 'Write a comment')} onInput=${(e) => setBody(e.target.value)} />
        <button type="submit" class="btn small" disabled=${!body.trim() || busy} aria-label=${t('hub.cmt.post', 'Post')} title=${t('hub.cmt.post', 'Post')}><${HubIcon} name="send" /></button></div></form>`}
    ${err && html`<p class="warning small" role="alert">${err}</p>`}
    ${!comments.length && !canPost && html`<p class="small muted">${t('hub.cmt.none', 'No comments yet.')}</p>`}
    ${comments.map((c) => {
      if (c.state === 'removed' || c.state === 'hidden') {
        return html`<div class="hb-cmt removed" key=${c.id}><span class="hb-cmt-ghost"><${HubIcon} name="shield" size=${14} /></span><p class="small muted">${t('hub.removedComment', 'A comment was removed by the moderators.')}</p></div>`;
      }
      return html`<div class=${`hb-cmt ${c.state === 'held' ? 'held' : ''}`} key=${c.id}>
        <${HubAvatar} user=${c.author} size=${32} />
        <div class="hb-cmt-main"><div class="hb-msg-head"><b>${nameOf(c.author) || t('hub.formerTrainer', 'A former trainer')}</b><time class="small faint" datetime=${c.at}>${ago(Date.parse(c.at))}</time>
          ${c.edited_at && html`<span class="small faint">${t('hub.edited', '(edited)')}</span>`}</div>
          <p>${c.body}</p>
          ${c.state === 'held' && html`<div class="hb-held"><${HubIcon} name="hourglass" size=${12} /><span><b>${t('hub.held', 'Only you can see this for now.')}</b> ${t('hub.heldText', 'A moderator checks it first – usually a few minutes.')}</span></div>`}
          <div class="hb-cmt-foot">${c.state === 'visible' && html`<${ReactionBar} kind="comment" id=${c.id} reactions=${c.reactions || {}} mine=${c.my_reactions || []} />`}
            <span class="spacer"></span>
            ${(c.can_delete || c.mine) && onDelete && html`<button type="button" class="btn ghost small" onClick=${() => onDelete(c)}><${HubIcon} name="trash" size=${12} />${t('common.delete', 'Delete')}</button>`}
            ${!c.mine && onReport && html`<button type="button" class="btn ghost small" onClick=${() => onReport(c)} aria-label=${t('hub.rep.tComment', 'Report this comment')}><${HubIcon} name="flag" size=${12} />${t('hub.report', 'Report')}</button>`}</div>
        </div></div>`;
    })}
  </div>`;
}

// ---- runs --------------------------------------------------------------------------------------------------------

/** "Lou & Bea" – the owner and up to two partners, "+ 2" for more. */
export function crewText(run) {
  const names = [nameOf(run?.owner), ...(run?.partners || []).map(nameOf)].filter(Boolean);
  const extra = Math.max(0, (run?.partner_count || 0) - (run?.partners || []).length);
  const shown = names.slice(0, 3).join(' & ');
  return extra ? `${shown} + ${extra}` : shown;
}

/** The headline of a finished run: "Lou & Bea beat Platinum" / "Tim’s run ended in FireRed". */
export function runHeadline(run) {
  const game = gameLabel(run.game_id, run.game);
  return run.result === 'won' ? t('hub.run.beat', '{who} beat {game}', { who: crewText(run), game }) : t('hub.run.ended', '{who}’s run ended in {game}', { who: crewText(run), game });
}

/** The template a run or lobby used: its name, "changed" when the host tweaked it. */
export function TemplateTag({ rules }) {
  if (!rules?.template?.name) return null;
  return html`<span class="chip hb-tpl-tag" title=${t('hub.tpl.usedTitle', 'Rules from the template “{name}”', { name: rules.template.name })}><${Icon} name="scroll" size=${11} />${rules.template.name}
    ${rules.changed && html`<span class="hb-changed">${t('hub.tpl.changed', 'changed')}</span>`}</span>`;
}

/**
 * A run (docs/HUB.md §2 RunCard): game, who, result, the team (Hall of Fame team when won, the last team otherwise),
 * the graveyard, badges, time, rules, reactions and comments. compact: the Hall of Fame grid's smaller card.
 */
export function RunCard({ run, compact = false, onChange, onReport }) {
  const { toast } = useApp() || {};
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState(null);
  const [count, setCount] = useState(run?.comments || 0);
  const [reporting, setReporting] = useState(null);
  if (!run) return null;
  const won = run.result === 'won';
  const when = run.ended_at ? ago(Date.parse(run.ended_at)) : '';
  const mode = modeName(run.mode);
  const graves = run.graveyard || [];
  const last = graves[graves.length - 1];
  const loadComments = async () => {
    try {
      const r = await hub('GET', `/runs/${encodeURIComponent(run.id)}/comments`);
      setComments(r?.comments || []);
    } catch (e) {
      setComments([]);
      toast?.({ kind: 'warn', title: t('hub.cmt.loadFailed', 'Comments didn’t load'), text: hubErrorText(e) });
    }
  };
  const report = (what) => (onReport ? onReport(what) : setReporting(what));
  const reportRun = () => report({ target: 'run', refId: run.id, userId: run.owner?.id, preview: { author: nameOf(run.owner), where: gameLabel(run.game_id, run.game), text: run.name } });
  const reactions = html`<${ReactionBar} kind="run" id=${run.id} reactions=${run.reactions || {}} mine=${run.my_reactions || []}
    onChange=${(r) => onChange?.({ ...run, ...r })} />`;
  const dialog = reporting && html`<${ReportDialog} ...${reporting} onClose=${() => setReporting(null)} />`;
  if (compact) {
    return html`<article class="panel hb-hof">
      <div class="hb-hof-head"><${Cover} gameId=${run.game_id} /><div class="grow"><b>${runHeadline(run)}</b>
        <span class="small muted">${[mode, run.challenge_week ? t('hub.run.challenge', 'Weekly challenge') : '', when].filter(Boolean).join(' · ')}</span></div></div>
      <div class="hb-team">${(run.team || []).slice(0, 6).map((m) => html`<${MonSprite} dex=${m.dex} form=${m.form} shiny=${m.shiny} title=${m.nick || ''} />`)}</div>
      <div class="hb-run-meta"><span><${HubIcon} name="clock" size=${12} />${durationText(run.duration_min)}</span><span title=${t('hub.run.deaths', 'Deaths')}><${HubIcon} name="grave" size=${12} />${run.deaths}</span>
        <${TemplateTag} rules=${run.rules} /></div>
      ${reactions}${dialog}
    </article>`;
  }
  return html`<article class=${`panel hb-run ${won ? 'won' : 'lost'}`}>
    <div class="hb-run-head"><${Cover} gameId=${run.game_id} /><div class="grow"><b>${run.name || runHeadline(run)}</b>
      <span class="small muted">${[gameLabel(run.game_id, run.game), (run.partners || []).length ? t('hub.run.modeWith', '{mode} with {who}', { mode, who: run.partners.map(nameOf).join(', ') }) : mode, when].filter(Boolean).join(' · ')}</span></div>
      ${won ? html`<span class="pf-result won"><${HubIcon} name="heart" size=${11} />${t('hub.run.won', 'Won')}</span>` : html`<span class="pf-result lost"><${HubIcon} name="grave" size=${11} />${t('hub.run.wiped', 'Wiped')}</span>`}</div>
    ${!won && last && html`<p class="small hb-cause">${[last.nick, last.cause, last.where].filter(Boolean).join(' – ')}</p>`}
    <div class="hb-run-cols">
      <div><span class="hb-tagline">${won ? t('hub.run.hofTeam', 'Hall of Fame team') : t('hub.run.lastTeam', 'Last team')}</span>
        <div class="hb-team">${(run.team || []).slice(0, 6).map((m) => html`<${MonSprite} dex=${m.dex} form=${m.form} shiny=${m.shiny} dead=${!won} title=${[m.nick, m.level ? `Lv ${m.level}` : ''].filter(Boolean).join(' · ')} />`)}</div></div>
      <div><span class="hb-tagline">${t('hub.run.graveyard', 'Graveyard · {n}', { n: graves.length })}</span>
        <div class="hb-graves">${graves.slice(0, 8).map((g) => html`<${MonSprite} dex=${g.dex} dead size=${32} title=${[g.nick, g.cause].filter(Boolean).join(' – ')} />`)}
          ${graves.length > 8 && html`<span class="more">+${graves.length - 8}</span>`}${!graves.length && html`<span class="small muted">${t('hub.run.noGraves', 'Nobody fell')}</span>`}</div></div>
    </div>
    <div class="hb-run-meta"><span><${Pips} n=${run.badges || 0} />${run.badges || 0}</span><span><${HubIcon} name="clock" size=${12} />${durationText(run.duration_min)}</span>
      <span title=${t('hub.run.deaths', 'Deaths')}><${HubIcon} name="grave" size=${12} />${run.deaths}</span>
      <${TemplateTag} rules=${run.rules} />
      ${(run.rules?.modes || []).map((m) => html`<span class="chip hb-mode"><${HubIcon} name="bolt" size=${11} />${m}</span>`)}</div>
    <div class="hb-run-foot">${reactions}<span class="spacer"></span>
      ${!run.mine && html`<button type="button" class="btn ghost small" onClick=${reportRun} aria-label=${t('hub.rep.tRun', 'Report this run')} title=${t('hub.rep.tRun', 'Report this run')}><${HubIcon} name="flag" size=${12} /></button>`}
      <button type="button" class="btn ghost small" aria-expanded=${open} onClick=${() => { const next = !open; setOpen(next); if (next && !comments) loadComments(); }}>
        <${HubIcon} name="chat" size=${12} />${t('hub.cmt.count', '{count} comment|{count} comments', { count })}</button></div>
    ${open && html`<div class="hb-run-cmts">${comments === null ? html`<p class="small muted">${t('common.loading', 'Loading …')}</p>` : html`<${CommentThread} comments=${comments} canPost
      onPost=${async (body) => { const r = await hub('POST', `/runs/${encodeURIComponent(run.id)}/comments`, { body }); setComments((cs) => [...(cs || []), r.comment].filter(Boolean)); setCount((n) => n + 1); }}
      onDelete=${async (c) => { try { await hub('DELETE', `/comments/${encodeURIComponent(c.id)}`); setComments((cs) => cs.filter((x) => x.id !== c.id)); setCount((n) => Math.max(0, n - 1)); } catch (e) { toast?.({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) }); } }}
      onReport=${(c) => report({ target: 'comment', refId: c.id, userId: c.author?.id, preview: { author: nameOf(c.author), where: run.name, text: c.body } })} />`}</div>`}
    ${dialog}
  </article>`;
}
