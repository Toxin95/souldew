// Community › Home (hub-v2 "D2b", as approved): community first. On top the "Right now" ticker (the community's
// moments – champions, wipes, badges, deaths of note, challenge results – and live runs; "All moments" opens the feed);
// then the weekly challenge as the one loud thing – its pixel scene drawn from the week's rules (lib/hubscene.mjs,
// lib/hubweek.mjs), the challenge card, Start, the field by badges (by deaths with an older service) and the top 3;
// then calm tiles, each with its icon, name, a quiet count and the way into its tab: the main column Live now · This
// week · Archive, the side column Find players (the departures board) · Channels (the last message of each) · Rule
// templates (the template of the week). Friends are one line, not a section.
import { html, useState, useEffect, useMemo } from '/vendor/htm-preact.mjs';
import { useApp } from '../../lib/ui.mjs';
import { t, ago, currentLang } from '../../lib/i18n.mjs';
import { typeLabel, speciesName } from '../../lib/data.mjs';
import { useHub, withQuery } from '../../lib/hubapi.mjs';
import { openWizardWithPrefill } from '../../lib/hubprefill.mjs';
import { browseTemplates } from '../../lib/mytemplates.mjs';
import { endsIn, sortChannels, resultText, durationText, modeName } from '../../lib/hubview.mjs';
import { sceneFor, sceneParams } from '../../lib/hubscene.mjs';
import { challengeLook, fieldOf, barHeight, weekDigest, tickerItems, liveList, isoWeekOf, weekSpan, departures } from '../../lib/hubweek.mjs';
import { HubIcon, Cover, HubAvatar, MonSprite, ReactionBar, gameLabel, nameOf, crewText } from './parts.mjs';
import { HubState } from './states.mjs';
import { DepRow } from './players.mjs';

// ---- small pieces --------------------------------------------------------------------------------------------------

/** One line that never wraps: cut with "…", the whole text in the tooltip. */
const Ell = ({ text, cls = '', tag = 'span' }) => (tag === 'b'
  ? html`<b class=${`hb-ell ${cls}`} title=${text}>${text}</b>`
  : html`<span class=${`hb-ell ${cls}`} title=${text}>${text}</span>`);

/** A count the way the board writes it: 1.234 / 1,234 (never squeezed). */
const num = (n) => (Number(n) || 0).toLocaleString(currentLang());

/** Light skins paint the scene by day, dark ones by night – follows the skin while the page is open. */
function useDaylight() {
  const read = () => {
    try { return /^\s*light\b/.test(getComputedStyle(document.documentElement).colorScheme || ''); } catch { return false; }
  };
  const [day, setDay] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setDay(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin', 'class', 'style'] });
    return () => mo.disconnect();
  }, []);
  return day;
}

/**
 * The week’s scene: the painting is 480 × 84 pixels, drawn at a whole multiple (3×, 2× in a narrow box) with crisp
 * edges; CSS anchors it right (the landmark), so the calm stretch on the left runs under the card.
 */
function Scene({ look }) {
  const day = useDaylight();
  const s = useMemo(() => sceneFor({ biome: look.biome, seed: look.seed, accent: look.accent, look: day ? 'day' : 'night' }), [look.biome, look.seed, look.accent, day]);
  return html`<div class="hb-scene" aria-hidden="true" style=${`--sky:${s.sky}`} data-biome=${s.biome}>
    <svg class="hb-scene-svg" viewBox=${`0 0 ${s.width} ${s.height}`} preserveAspectRatio="none" shape-rendering="crispEdges" focusable="false">
      ${s.parts.base.map(([c, d]) => html`<path key=${c} fill=${c} d=${d} />`)}
      ${s.parts.layers.map((l, i) => html`<g key=${i} class=${l.cls} style=${l.style}>${l.paths.map(([c, d]) => html`<path key=${c} fill=${c} d=${d} />`)}</g>`)}
    </svg></div>`;
}

/** A tile: icon, name, a quiet count, and "Open ›" into its tab. */
function Tile({ id, icon, title, meta = null, metaTitle = '', open, onOpen, children }) {
  return html`<section class=${`panel hb-tile hb-tile-${id}`} aria-labelledby=${`hb-tile-${id}`}>
    <header class="hb-th"><span class="hb-ti" aria-hidden="true"><${HubIcon} name=${icon} size=${16} /></span><h2 id=${`hb-tile-${id}`}>${title}</h2>
      ${meta && html`<span class="hb-tm" title=${metaTitle || undefined}>${meta}</span>`}
      <button type="button" class="hb-open" onClick=${onOpen}>${open || t('hub.open', 'Open ›')}</button></header>
    ${children}
  </section>`;
}

/** A kicker line over a piece of a tile ("Run of the week", "Graveyard · newest"). */
const Kick = ({ icon, tone = '', children }) => html`<span class=${`hb-kick ${tone}`}>${icon && html`<${HubIcon} name=${icon} size=${11} />`}${children}</span>`;

/** A team in a row of sprites (the fallen greyed). */
const TeamRow = ({ team = [], dead = false, size = 36 }) => html`<span class="hb-teamrow">${team.slice(0, 6).map((m, i) => html`<${MonSprite} key=${i} dex=${m.dex} form=${m.form} shiny=${m.shiny} dead=${dead} size=${size} title=${m.nick || speciesName(m.dex) || ''} />`)}</span>`;

// ---- right now -----------------------------------------------------------------------------------------------------

const TICK_ICON = { hof: 'crown', grave: 'grave', badge: 'badge', live: 'signal', template: 'scroll', death: 'grave', mode: 'dice', challenge: 'trophy' };
/** A challenge-mode event's words (server/lib/accounts/hub-auto.mjs modeMoments), else the plain ids. */
const MODE_WORDS = {
  'roulette:pick_died': () => t('hub.tk.modeRoulette', 'lost the roulette’s pick – run over'),
  'bomb:exploded': () => t('hub.tk.modeBomb', 'was hit by the bomb'),
  'random-link:victim': () => t('hub.tk.modeLink', 'lost a Pokémon to Random link'),
  'boss:ended_run': () => t('hub.tk.modeBoss', 'fell to a boss – run over'),
};
function modeEventText(m) {
  const said = MODE_WORDS[`${m.mode}:${m.event}`]?.();
  return said || t('hub.tk.modeEvent', '{mode}: {event}', { mode: m.mode.replace(/[-_]/g, ' '), event: m.event.replace(/_/g, ' ') });
}
function tickText(x) {
  if (x.kind === 'death') {
    const d = x.death;
    const who = d.nick || speciesName(d.dex) || '';
    const head = d.level ? t('hub.tk.diedLv', 'lost {mon} (Lv. {level})', { mon: who, level: d.level }) : t('hub.tk.died', 'lost {mon}', { mon: who });
    return [head, d.where, d.count > 1 ? t('hub.tk.andMore', '+{n} more', { n: d.count - 1 }) : ''].filter(Boolean).join(' · ');
  }
  if (x.kind === 'mode') return [modeEventText(x.mode), x.mode.dex ? speciesName(x.mode.dex) : '', gameLabel(x.mode.game_id, x.mode.game), x.mode.count > 1 ? `×${x.mode.count}` : ''].filter(Boolean).join(' · ');
  if (x.kind === 'challenge') {
    const c = x.challenge;
    return [c.result === 'won' ? t('hub.tk.chWon', 'beat the weekly challenge') : t('hub.tk.chWiped', 'wiped in the weekly challenge'), t('hub.deathsN', '{count} death|{count} deaths', { count: c.deaths || 0 }), t('hub.viaDiscord', 'via Discord')].join(' · ');
  }
  if (x.kind === 'live') return [t('hub.tk.live', 'is live'), gameLabel(x.live.game_id, x.live.game), x.live.location].filter(Boolean).join(' · ');
  if (x.kind === 'hof') return t('hub.tk.beat', 'beat {game}', { game: gameLabel(x.run.game_id, x.run.game) });
  if (x.kind === 'grave') {
    const last = (x.run.graveyard || []).slice(-1)[0];
    return [t('hub.tk.wiped', 'wiped in {game}', { game: gameLabel(x.run.game_id, x.run.game) }), last?.where].filter(Boolean).join(' – ');
  }
  if (x.kind === 'badge') return t('hub.tk.badge', 'won badge {n} in {game}', { n: x.badge.number, game: gameLabel(x.badge.game_id, x.badge.game) });
  return t('hub.tk.template', 'used your rules “{name}”', { name: x.template?.name || '' });
}

/** The thin strip of what just happened; it drifts slowly (stands still with reduced motion) and pauses on hover. */
function Ticker({ items, onAll }) {
  if (!items.length) return null;
  const row = (dup) => items.map((x, i) => html`<span class=${`hb-tk-item k-${x.kind}`} key=${`${dup}${x.key}`}>
    ${i > 0 && html`<span class="hb-tk-sep" aria-hidden="true"></span>`}<${HubIcon} name=${TICK_ICON[x.kind] || 'star'} size=${12} /><b>${nameOf(x.who) || x.name || '?'}</b><span>${tickText(x)}</span>
    ${x.kind !== 'live' && x.at && html`<span class="hb-tk-t">${ago(Date.parse(x.at))}</span>`}</span>`);
  const moving = items.length > 2;
  return html`<div class="hb-ticker" role="region" aria-label=${t('hub.tk.label', 'Right now in the community')}>
    <span class="hb-tk-label"><span class="led red on" aria-hidden="true"></span>${t('hub.tk.now', 'Right now')}</span>
    <div class="hb-tk-track"><div class=${`hb-tk-run ${moving ? 'moving' : ''}`} style=${`--tk-dur:${Math.max(40, items.length * 9)}s`}>
      <span class="hb-tk-set">${row('a')}</span>${moving && html`<span class="hb-tk-set" aria-hidden="true">${row('b')}</span>`}</div></div>
    <button type="button" class="hb-tk-more" onClick=${onAll}>${t('hub.tk.all', 'All moments ›')}</button>
  </div>`;
}

// ---- the weekly challenge ------------------------------------------------------------------------------------------

const TWIST_ICON = { mono: 'repel', items: 'lock', caps: 'bolt', center: 'heart', unevolved: 'star', random: 'dice', dupes: 'ball', party: 'user', tm: 'scroll', set: 'move' };
const twistIcon = (id = '') => Object.entries(TWIST_ICON).find(([k]) => id.toLowerCase().includes(k))?.[1] || 'bolt';

/** The card on the scene: the week, its type, the title and the twists – LCD in every skin. */
function Plate({ c, look }) {
  const twists = c?.twists || [];
  const title = twists[0]?.name || gameLabel(c?.game_id, c?.game);
  return html`<div class="hb-plate screen">
    <div class="hb-kickline"><span class="led on" aria-hidden="true"></span><span>${t('hub.ch.weekN', 'Weekly challenge · week {n}', { n: c.number || isoWeekOf().week })}</span>
      ${look.type && html`<span class="hb-type" style=${`--t-accent:${look.accent}`}>${typeLabel(look.type)}</span>`}</div>
    <h2 class="hb-plate-title">${title}</h2>
    <div class="hb-twists"><span><${HubIcon} name="ball" size=${12} />${gameLabel(c.game_id, c.game)}</span>
      ${c.difficulty > 0 && html`<span title=${t('hub.ch.difficultyHint', 'How hard this week is, from 1 to 10')}><${HubIcon} name="bolt" size=${12} />${t('hub.ch.difficulty', 'Difficulty {n}/10', { n: c.difficulty })}</span>`}
      ${twists.slice(1).map((tw) => html`<span key=${tw.id || tw.name} title=${(tw.text || '').replace(/\*\*/g, '')}><${HubIcon} name=${twistIcon(tw.id)} size=${12} />${tw.name}</span>`)}</div>
  </div>`;
}

/** The bars of the field: everyone still going, by deaths so far; the champions apart, in gold. */
function Field({ c }) {
  const f = fieldOf(c);
  const byBadges = f.by === 'badges';
  const max = Math.max(1, ...f.cols.map((x) => x.n));
  return html`<div class="hb-field">
    <div class="hb-bh"><span>${t('hub.ch.field', 'The field')}</span><span class="hb-bh2">${t('hub.ch.fieldNums', '{going} going · {wiped} wiped', { going: num(f.going), wiped: num(f.wiped) })}</span></div>
    <div class="hb-bars" role="img" aria-label=${byBadges ? t('hub.ch.fieldSrBadges', '{going} runs still going, by badges so far; {won} finished', { going: f.going, won: f.won }) : t('hub.ch.fieldSr', '{going} runs still going, by deaths so far; {won} finished', { going: f.going, won: f.won })}>
      ${f.cols.map((x) => html`<div class=${`hb-fcol ${x.champ ? 'champ' : ''} ${x.lead ? 'lead' : ''}`} title=${x.champ ? t('hub.ch.champs', 'Finished') : byBadges ? t('hub.ch.badgesCol', '{label} badges', { label: x.label }) : t('hub.ch.deathsCol', '{label} deaths', { label: x.label })}>
        <span class="hb-fcol-n">${x.n ? num(x.n) : ''}</span><span class="hb-bar" style=${`--h:${barHeight(x.n, max)}px`}></span>
        <span class="hb-fcol-l">${x.champ ? html`<${HubIcon} name="crown" size=${11} />` : x.label}</span></div>`)}
    </div>
    <div class="hb-bars-cap">${byBadges ? t('hub.ch.byBadges', 'badges so far') : t('hub.ch.byDeaths', 'deaths so far')}${byBadges && f.unknown > 0 ? html` · <span title=${t('hub.ch.unknownHint', 'Joined on Discord or not reported yet')}>${t('hub.ch.unknownN', '{n} without a count', { n: num(f.unknown) })}</span>` : ''}</div>
  </div>`;
}

/**
 * The weekly challenge: the scene with its card, and the board under it – Start (or "You're in"), how many are in and
 * when it ends, the field and the top 3 ("All ›" opens the leaderboard in the Archive). board=false: just the scene;
 * top3=false: no top 3 (the leaderboard page shows the whole board under it).
 */
export function ChallengeHero({ challenge: c, loading = false, error = null, board = true, top3 = true }) {
  const { navigate } = useApp();
  const look = challengeLook(c);
  if (!c) {
    return html`<section class="hb-hero2 quiet" aria-label=${t('hub.ch.title', 'Weekly challenge')} data-biome=${sceneParams({ biome: look.biome }).biome}>
      <div class="hb-stage"><${Scene} look=${look} />
        <div class="hb-plate screen"><div class="hb-kickline"><span class=${`led ${loading ? '' : 'on'}`} aria-hidden="true"></span><span>${t('hub.ch.titleCaps', 'WEEKLY CHALLENGE')}</span></div>
          <p class="hb-plate-note">${loading ? t('common.loading', 'Loading …') : error ? t('hub.ch.cantLoad', 'The weekly challenge didn’t load – it’s still on the souldew Discord.') : t('hub.ch.none', 'A new challenge starts on Monday.')}</p></div></div>
    </section>`;
  }
  const left = endsIn(c.ends_at);
  const top = (c.leaderboard || []).slice(0, 3);
  const start = () => openWizardWithPrefill({ challenge: c, mode: 'nuzlocke' }, navigate);
  const toBoard = () => navigate('community', { tab: 'hof', sub: 'challenge' });
  const ends = c.ends_at ? new Date(c.ends_at).toLocaleString(currentLang(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  return html`<section class="hb-hero2" aria-label=${t('hub.ch.title', 'Weekly challenge')} style=${`--t-accent:${look.accent}`} data-biome=${sceneParams({ biome: look.biome }).biome}>
    <div class="hb-stage"><${Scene} look=${look} /><${Plate} c=${c} look=${look} /></div>
    ${board && html`<div class=${`hb-cboard ${top3 ? '' : 'no-top'}`}>
      <div class="hb-cta">
        ${c.mine ? html`<span class="hb-in">${t('hub.ch.youreIn', 'You’re in · {result}', { result: resultText(c.mine) })}</span>`
          : left ? html`<button type="button" class="btn primary big" data-pad-first onClick=${start}>${t('hub.ch.start', 'Start this challenge')}</button>`
            : html`<span class="hb-in off">${t('hub.ch.ended', 'ended')}</span>`}
        <p class="hb-meta">${t('hub.ch.inN', '{n} trainer in|{n} trainers in', { count: c.joined || 0, n: num(c.joined || 0) })}<br />
          ${left ? html`${t('hub.ch.endsIn', 'ends in {time}', { time: left })}${ends && html` · <span class="hb-nowrap">${ends}</span>`}` : t('hub.ch.fair', 'results come straight from the run, no screenshots')}</p>
      </div>
      <${Field} c=${c} />
      ${top3 && html`<div class="hb-top3">
        <div class="hb-bh"><span>${t('hub.ch.board', 'Leaderboard')}</span>
          <button type="button" class="hb-bh2 hb-lcd-link" onClick=${toBoard}>${t('hub.ch.allN', 'All {n} ›', { n: num(c.joined || (c.leaderboard || []).length) })}</button></div>
        ${top.length ? html`<ol class="hb-lb">${top.map((r) => html`<li key=${`${r.rank}-${r.name}`} class=${r.result === 'going' ? 'live' : ''}>
            <span class="hb-rk">${r.rank}</span><${HubAvatar} user=${r.user} size=${22} seed=${r.name} /><${Ell} tag="b" text=${r.user ? nameOf(r.user) : r.name} />
            <span class="hb-res">${resultText(r)}</span><span class="hb-ds">${r.badges != null && html`<span class="hb-d" title=${t('hub.run.badges', 'Badges')}>${num(r.badges)}<${HubIcon} name="badge" size=${10} /></span>`}<span class="hb-d" title=${t('hub.run.deaths', 'Deaths')}>${num(r.deaths)}<${HubIcon} name="grave" size=${10} /></span></span></li>`)}</ol>`
          : html`<p class="hb-lb-none">${t('hub.ch.noResults', 'No results yet – be the first.')}</p>`}
      </div>`}
    </div>`}
  </section>`;
}

// ---- tiles ---------------------------------------------------------------------------------------------------------

/** A friend's live run as a small LCD card – Watch on click. */
function LiveMini({ live }) {
  const { navigate } = useApp();
  const name = [nameOf(live.user), live.partner_count ? t('hub.live.plus', '+ {n}', { n: live.partner_count }) : ''].filter(Boolean).join(' ');
  const where = live.location || gameLabel(live.game_id, live.game);
  return html`<button type="button" class="hb-lv" onClick=${() => navigate('community', { tab: 'home', watch: live.user?.id })}
    aria-label=${t('hub.live.watchWho', 'Watch {name}’s run', { name })}>
    <span class="hb-lv-scr screen">
      <span class="hb-lv-top"><span class="hb-lv-on"><span class="led red on" aria-hidden="true"></span>${t('hub.live.live', 'LIVE')}</span><span class="hb-lv-time">${durationText(live.minutes)}</span></span>
      <span class="hb-lv-team">${(live.team || []).slice(0, 6).map((m, i) => html`<${MonSprite} key=${i} dex=${m.dex} form=${m.form} shiny=${m.shiny} size=${40} />`)}</span>
      <span class="hb-lv-foot"><${HubIcon} name="map" size=${11} /><${Ell} text=${where} /></span>
    </span>
    <span class="hb-lv-body"><span class="hb-lv-who"><${HubAvatar} user=${live.user} size=${22} /><${Ell} tag="b" text=${name} />
        ${live.friend && html`<span class="hb-lv-friend" title=${t('hub.live.friend', 'Friend')}><${HubIcon} name="friends" size=${11} /></span>`}
        ${live.viewers > 0 && html`<span class="hb-lv-eyes" title=${t('hub.live.watchingN', '{count} watching|{count} watching', { count: live.viewers })}><${HubIcon} name="eye" size=${11} />${num(live.viewers)}</span>`}</span>
      <span class="hb-lv-meta"><${Cover} gameId=${live.game_id} /><${Ell} text=${[gameLabel(live.game_id, live.game), modeName(live.mode)].filter(Boolean).join(' · ')} />
        <span class="hb-lv-deaths" title=${t('hub.run.deaths', 'Deaths')}><${HubIcon} name="grave" size=${11} />${num(live.deaths)}</span></span></span>
  </button>`;
}

/**
 * Live now: the community's live runs (shared with everyone) and the friends' – friends first, then the most watched;
 * the friends are one line under it. The meta counts everyone live and, when the service knows, who is online.
 */
function LiveTile({ live, community, pulse, onOpen }) {
  const list = liveList(live.data, community.data);
  const total = Math.max(list.length, (community.data?.total || 0) + list.filter((l) => l.friend && !(community.data?.live || []).some((c) => c.user?.id === l.user?.id)).length);
  const friends = list.filter((l) => l.friend);
  const online = pulse.data?.online || 0;
  const meta = [total ? t('hub.home.liveAllN', '{count} live|{count} live', { count: total, n: num(total) }) : '', online ? t('hub.home.onlineN', '{count} online|{count} online', { count: online, n: num(online) }) : ''].filter(Boolean).join(' · ');
  const failed = live.error && community.error;
  return html`<${Tile} id="live" icon="signal" title=${t('hub.live.now', 'Live now')} onOpen=${onOpen} open=${t('hub.tk.all', 'All moments ›')}
    meta=${meta || null} metaTitle=${online ? t('hub.home.onlineHint', 'Signed in with souldew open in the last few minutes') : ''}>
    ${list.length ? html`<div class="hb-lvs">${list.slice(0, 3).map((l) => html`<${LiveMini} key=${l.user?.id} live=${l} />`)}</div>
      ${list.length > 3 && html`<p class="hb-line">${list.slice(3, 6).map((l) => html`<${HubAvatar} key=${l.user?.id} user=${l.user} size=${18} />`)}<span>${t('hub.home.moreLiveAll', '{count} more run is live|{count} more runs are live', { count: total - 3 })}</span></p>`}
      ${friends.length > 0 && html`<p class="hb-line small hb-dim"><${HubIcon} name="friends" size=${12} /><span>${t('hub.home.friendsLiveN', '{count} of them is your friend|{count} of them are your friends', { count: friends.length })}</span></p>`}`
      : html`<p class="hb-line muted">${failed ? t('hub.live.cant', 'Live runs didn’t load.') : t('hub.live.noneAll', 'Nobody is sharing a live run right now.')}</p>`}
  <//>`;
}

/** "Nov 30 – Dec 6" for the week's issue. */
const spanText = (d = new Date()) => {
  const { start, end } = weekSpan(d);
  const f = (x) => x.toLocaleDateString(currentLang(), { day: 'numeric', month: 'short' });
  return `${f(start)} – ${f(end)}`;
};

function WeekTile({ week, onOpen }) {
  const d = week;
  const run = d.run;
  const mvp = run && (run.team || []).reduce((best, m) => ((m.level || 0) > (best?.level || 0) ? m : best), null);
  const recLabel = { fastest: t('hub.wk.fastest', 'Fastest finish'), fewest: t('hub.wk.fewest', 'Fewest deaths in a win'), furthest: t('hub.wk.furthest', 'Most badges before a wipe') };
  const recValue = (r) => (r.id === 'fastest' ? durationText(r.value) : num(r.value));
  return html`<${Tile} id="week" icon="star" title=${t('hub.wk.title', 'This week')} onOpen=${onOpen} open=${t('hub.wk.open', 'Archive ›')}
    meta=${t('hub.wk.issue', 'Week {n} · {span}', { n: isoWeekOf().week, span: spanText() })}>
    ${run ? html`<article class="hb-wk-run">
        <${Kick} icon="star" tone="warn">${run.challenge_week ? t('hub.wk.runChallenge', 'Run of the week · weekly challenge') : t('hub.wk.run', 'Run of the week')}<//>
        <h3 class="hb-wk-hl">${t('hub.wk.beat', '{who} beat {game}', { who: crewText(run), game: gameLabel(run.game_id, run.game) })}</h3>
        <p class="hb-wk-deck">${[modeName(run.mode), durationText(run.duration_min), t('hub.deathsN', '{count} death|{count} deaths', { count: run.deaths || 0 }), run.ended_at ? ago(Date.parse(run.ended_at)) : ''].filter(Boolean).join(' · ')}</p>
        <figure class="hb-wk-plate screen">
          <div class="hb-wk-plate-top"><span>${t('hub.wk.hofCaps', 'HALL OF FAME')} · ${gameLabel(run.game_id, run.game).toUpperCase()}</span><span>${durationText(run.duration_min)}</span></div>
          <div class="hb-wk-team">${(run.team || []).slice(0, 6).map((m, i) => html`<div class=${`hb-wk-mon ${m === mvp ? 'mvp' : ''}`} key=${i}>
            <${MonSprite} dex=${m.dex} form=${m.form} shiny=${m.shiny} size=${64} /><${Ell} text=${m.nick || speciesName(m.dex) || ''} /></div>`)}</div>
        </figure>
        <div class="hb-wk-foot"><${HubAvatar} user=${run.owner} size=${22} /><${Ell} text=${[nameOf(run.owner), gameLabel(run.game_id, run.game)].filter(Boolean).join(' · ')} />
          <${ReactionBar} kind="run" id=${run.id} reactions=${run.reactions || {}} mine=${run.my_reactions || []} only=${['gg']} always=${['gg']} add=${false} /></div>
      </article>`
      : html`<p class="hb-line muted">${t('hub.wk.noRun', 'No champion yet this week – the first finished run lands here.')}</p>`}
    ${(d.wipe || d.records.length > 0) && html`<div class="hb-wk2">
      ${d.wipe ? html`<article class="hb-wk-wipe">
          <${Kick} icon="grave" tone="bad">${t('hub.wk.wipe', 'The wipe of the week')}<//>
          <h4>${t('hub.arc.fellAt', 'Fell at {where}', { where: (d.wipe.graveyard || []).slice(-1)[0]?.where || gameLabel(d.wipe.game_id, d.wipe.game) })}</h4>
          <${Ell} cls="hb-dim small" text=${[crewText(d.wipe), gameLabel(d.wipe.game_id, d.wipe.game), modeName(d.wipe.mode)].filter(Boolean).join(' · ')} />
          <${TeamRow} team=${d.wipe.team || []} dead size=${30} />
        </article>` : html`<span></span>`}
      ${d.records.length > 0 && html`<section class="hb-recs" aria-label=${t('hub.wk.records', 'Records this week')}>
        <${Kick}>${t('hub.wk.records', 'Records this week')}<//>
        ${d.records.map((r) => html`<p key=${r.id} title=${[crewText(r.run), gameLabel(r.run.game_id, r.run.game)].filter(Boolean).join(' · ')}><span class="hb-dim">${recLabel[r.id]}</span><b>${recValue(r)}</b></p>`)}
      </section>`}
    </div>`}
  <//>`;
}

function ArchiveTile({ hof, graves, skip, onOpen }) {
  const champ = [hof.data?.newest, ...(hof.data?.runs || [])].find((r) => r && r.id !== skip) || null;
  const grave = (graves.data?.runs || [])[0] || null;
  // the real counts of the week (1b); an older service only says how many the list carries (30 a page → "30+")
  const nH = hof.data?.counts ? hof.data.counts.week : [hof.data?.newest, ...(hof.data?.runs || [])].filter((r, i, all) => r && all.findIndex((x) => x?.id === r.id) === i).length;
  const nG = graves.data?.counts ? graves.data.counts.week : (graves.data?.runs || []).length;
  const plus = (n, res) => (!res.data?.counts && n >= 30 ? '30+' : num(n));
  const allTime = hof.data?.counts && graves.data?.counts ? t('hub.arc.allTime', 'All time: {hof} champions · {graves} wipes', { hof: num(hof.data.counts.all), graves: num(graves.data.counts.all) }) : '';
  return html`<${Tile} id="archive" icon="trophy" title=${t('hub.arc.title', 'Archive')} onOpen=${onOpen} metaTitle=${allTime}
    meta=${t('hub.arc.metaN', '{hof} champions · {graves} wipes this week', { hof: plus(nH, hof), graves: plus(nG, graves) })}>
    ${champ || grave ? html`<div class="hb-arcs">
      ${champ ? html`<article class="hb-arc"><${Kick} icon="crown" tone="warn">${t('hub.arc.newestHof', 'Hall of Fame · newest')}<//>
          <h3><${Ell} text=${t('hub.wk.beat', '{who} beat {game}', { who: crewText(champ), game: gameLabel(champ.game_id, champ.game) })} /></h3>
          <${Ell} cls="hb-dim small" text=${[modeName(champ.mode), durationText(champ.duration_min), t('hub.deathsN', '{count} death|{count} deaths', { count: champ.deaths || 0 }), champ.ended_at ? ago(Date.parse(champ.ended_at)) : ''].filter(Boolean).join(' · ')} />
          <${TeamRow} team=${champ.team || []} size=${36} /></article>` : html`<span></span>`}
      ${grave ? html`<article class="hb-arc"><${Kick} icon="grave" tone="bad">${t('hub.arc.newestGrave', 'Graveyard · newest')}<//>
          <h3><${Ell} text=${t('hub.arc.fell', '{who} fell at {where}', { who: crewText(grave), where: (grave.graveyard || []).slice(-1)[0]?.where || gameLabel(grave.game_id, grave.game) })} /></h3>
          <${Ell} cls="hb-dim small" text=${[gameLabel(grave.game_id, grave.game), t('hub.badgesN', '{count} badge|{count} badges', { count: grave.badges || 0 }), grave.ended_at ? ago(Date.parse(grave.ended_at)) : ''].filter(Boolean).join(' · ')} />
          <${TeamRow} team=${grave.team || []} dead size=${36} /></article>` : html`<span></span>`}
    </div>` : html`<p class="hb-line muted">${hof.error && graves.error ? t('hub.arc.cant', 'The archive didn’t load.') : t('hub.arc.quiet', 'Quiet so far this week – shared runs that end land here.')}</p>`}
  <//>`;
}

function PlayersTile({ lobbies, go }) {
  const board = departures(lobbies.data?.lobbies || []);
  const rows = [...board.tonight, ...board.later].slice(0, 3);
  return html`<${Tile} id="players" icon="clock" title=${t('hub.tab.players', 'Find players')} onOpen=${() => go('players')}
    meta=${board.tonight.length ? t('hub.home.tonightN', '{count} tonight|{count} tonight', { count: board.tonight.length }) : null}>
    ${rows.length ? html`<div class="hb-depmini screen" role="list">${rows.map((r) => html`<${DepRow} key=${r.lobby.id} row=${r} mini onOpen=${() => go('players', { lobby: r.lobby.id })} />`)}</div>`
      : html`<p class="hb-line muted">${lobbies.loading && !lobbies.data ? t('common.loading', 'Loading …') : lobbies.error ? t('hub.lb.cant', 'The lobbies didn’t load.') : t('hub.lb.noneTonight', 'No lobby for tonight in your language yet.')}</p>`}
    <div class="hb-tfoot"><button type="button" class="btn small" onClick=${() => go('players', { open: '1' })}><${HubIcon} name="plus" size=${12} />${t('hub.lb.openA', 'Open a lobby')}</button>
      <span class="hb-dim"><${HubIcon} name="discord" size=${12} />${t('hub.home.mirrors', 'Mirrors #lfg')}</span></div>
  <//>`;
}

function ChannelsTile({ channels, go }) {
  const list = sortChannels(channels?.data?.channels || []).filter((c) => c.kind !== 'lfg');
  if (channels?.data && !list.length) return null; // the Discord bridge is off: no chat channels, no tile
  const unread = list.reduce((s, c) => s + (Number(c.unread) || 0), 0);
  return html`<${Tile} id="channels" icon="chat" title=${t('hub.tab.channels', 'Channels')} onOpen=${() => go('channels')}
    meta=${html`${unread > 0 ? t('hub.home.unreadN', '{count} unread|{count} unread', { count: unread }) : t('hub.home.allRead', 'all read')} · <${HubIcon} name="discord" size=${12} />Discord`}>
    ${list.length ? html`<div class="hb-chs">${list.slice(0, 4).map((ch) => html`<button type="button" key=${ch.key} class=${`hb-ch ${ch.unread > 0 ? 'unread' : ''}`} onClick=${() => go('channels', { ch: ch.key })}>
        <span class="hb-ch-n"><span class="hb-hash" aria-hidden="true">#</span><${Ell} tag="b" text=${ch.name} />
          ${ch.unread > 0 && html`<span class="hb-chbadge" aria-label=${t('hub.ch.unreadN', '{count} new|{count} new', { count: ch.unread })}>${ch.unread > 99 ? '99+' : ch.unread}</span>`}
          ${(ch.last?.at || ch.last_at) && html`<span class="hb-ch-t">${ago(Date.parse(ch.last?.at || ch.last_at))}</span>`}</span>
        ${ch.last ? html`<span class="hb-ch-m hb-ch-last" title=${[ch.last.thread_title, `${ch.last.author_name}: ${ch.last.excerpt}`].filter(Boolean).join(' – ')}><b>${ch.last.author_name}</b><span class="hb-ell">${ch.last.thread_title ? `${ch.last.thread_title} – ` : ''}${ch.last.excerpt}</span></span>`
          : ch.topic && html`<${Ell} cls="hb-ch-m" text=${ch.topic} />`}</button>`)}</div>`
      : html`<p class="hb-line muted">${channels?.error ? t('hub.chn.cant', 'The channels didn’t load.') : t('common.loading', 'Loading …')}</p>`}
    ${channels?.data?.bridge === 'down' && html`<p class="hb-line muted small">${t('hub.home.bridgeDown', 'The Discord bridge is resting – channels are read-only for now.')}</p>`}
  <//>`;
}

/** Rule templates: the template of the week (the most newly used public one, from the service), else the most popular. */
function TemplatesTile({ go }) {
  const { navigate } = useApp();
  const [res, setRes] = useState({ data: null, error: null });
  const ofWeek = useHub('/templates/week', { every: 600000 });
  useEffect(() => { browseTemplates({ scope: 'popular', q: '' }).then((data) => setRes({ data, error: null })).catch((error) => setRes({ data: null, error })); }, []);
  const tow = ofWeek.data?.template || null;
  const list = [tow, ...(res.data?.templates || [])].filter((x, i, all) => x && all.findIndex((y) => y?.id === x.id) === i);
  const top = list[0];
  const use = (tpl) => openWizardWithPrefill({ template: tpl, mode: tpl.mode === 'nuzlocke' ? 'nuzlocke' : 'soullink' }, navigate);
  const open = (tpl) => go('templates', { scope: 'popular', tpl: tpl.id });
  return html`<${Tile} id="templates" icon="scroll" title=${t('hub.tab.templates', 'Rule templates')} onOpen=${() => go('templates', { scope: 'popular' })}>
    ${top ? html`<article class="hb-tow">
        <${Kick} icon="star" tone="warn">${tow ? t('hub.home.tow', 'Template of the week') : t('hub.home.popular', 'Most popular')}<//>
        <h3><button type="button" class="hb-link-title" onClick=${() => open(top)}><${Ell} text=${top.name} /></button></h3>
        <${Ell} cls="hb-dim small" text=${[top.author ? t('hub.tpl.by', 'by {name}', { name: nameOf(top.author) }) : '',
          tow ? t('hub.home.usedWeekN', 'used by {count} this week|used by {count} this week', { count: ofWeek.data?.used_by_week || top.stats?.used_by_week || 0 }) : t('hub.home.usedN', 'used by {count}|used by {count}', { count: top.stats?.used_by || top.stats?.started || 0 }),
          top.game ? gameLabel(top.game_id, top.game) : modeName(top.mode)].filter(Boolean).join(' · ')} />
        <button type="button" class="btn small" onClick=${() => use(top)}>${t('hub.tpl.useThese', 'Use these rules')}</button>
      </article>
      ${list.slice(1, 3).map((x) => html`<button type="button" class="hb-pop" key=${x.id} onClick=${() => open(x)}><${Ell} tag="b" text=${x.name} />
        <span class="hb-used">${t('hub.home.usedN', 'used by {count}|used by {count}', { count: x.stats?.used_by || x.stats?.started || 0 })}</span></button>`)}`
      : html`<p class="hb-line muted">${res.error ? t('hub.tpl.cant', 'The templates didn’t load.') : res.data ? t('hub.tpl.noneHere', 'Nothing here yet') : t('common.loading', 'Loading …')}</p>`}
  <//>`;
}

// ---- the page ------------------------------------------------------------------------------------------------------

export function HomeTab({ channels, go }) {
  const challenge = useHub('/challenge', { every: 300000 });
  const live = useHub('/live', { every: 60000 });
  const community = useHub(withQuery('/live', { scope: 'community' }), { every: 60000 });
  const moments = useHub('/moments', { every: 60000 });
  const pulse = useHub('/pulse', { every: 120000 });
  const feed = useHub('/feed', { every: 120000 });
  const hof = useHub(withQuery('/hof', { scope: 'week' }), { every: 300000 });
  const graves = useHub(withQuery('/graveyard', { scope: 'week' }), { every: 300000 });
  const lobbies = useHub(withQuery('/lobbies', { when: 'tonight', lang: currentLang() }), { every: 60000 });
  const c = challenge.data?.challenge || null;
  const week = useMemo(() => weekDigest({ hof: hof.data, graves: graves.data, challengeWeek: c?.week }), [hof.data, graves.data, c?.week]);
  const ticks = useMemo(() => tickerItems({ feed: feed.data, hof: hof.data, graves: graves.data, live: live.data, moments: moments.data, communityLive: community.data }, 16),
    [feed.data, hof.data, graves.data, live.data, moments.data, community.data]);
  if (challenge.loading && !challenge.data && hof.loading && !hof.data) return html`<${HubState} />`;
  return html`<div class="hb-dash">
    <${Ticker} items=${ticks} onAll=${() => go('feed')} />
    <${ChallengeHero} challenge=${c} loading=${challenge.loading && !challenge.data} error=${challenge.error} />
    <div class="hb-dcols">
      <div class="hb-dmain">
        <${LiveTile} live=${live} community=${community} pulse=${pulse} onOpen=${() => go('feed')} />
        <${WeekTile} week=${week} onOpen=${() => go('hof')} />
        <${ArchiveTile} hof=${hof} graves=${graves} skip=${week.run?.id} onOpen=${() => go('hof')} />
      </div>
      <div class="hb-dside">
        <${PlayersTile} lobbies=${lobbies} go=${go} />
        <${ChannelsTile} channels=${channels} go=${go} />
        <${TemplatesTile} go=${go} />
      </div>
    </div>
    <footer class="hb-colophon"><${HubIcon} name="help" size=${12} /><span>${t('hub.home.colophon', 'The scene is drawn from the week’s rules; every tile opens its tab. Your runs show up here when “Share my runs” is on (Settings › Account › Privacy).')}</span></footer>
  </div>`;
}
