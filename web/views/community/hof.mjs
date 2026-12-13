// Community › Archive – "Honours & Obituaries" (as approved): the Hall of Fame and the Graveyard of shared runs side by
// side like a newspaper spread (one column in a narrow window) – say GG to a champion, pay respects (F) to a wipe;
// which runs (this week, friends, all time), game and mode apply to both pages. The weekly challenge's leaderboard is
// the second page of the archive (results come from the runs themselves). Only runs whose owners share them show up.
// Route: tab=hof, sub=graves (the Graveyard first) | challenge.
import { html, useState, useMemo, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { useApp } from '../../lib/ui.mjs';
import { t, ago, currentLang } from '../../lib/i18n.mjs';
import { catalog } from '../../lib/data.mjs';
import { useFriends } from '../../lib/account.mjs';
import { settingsLink } from '../../lib/settingsindex.mjs';
import { hub, useHub, withQuery } from '../../lib/hubapi.mjs';
import { durationText, modeName, resultText, byNewest } from '../../lib/hubview.mjs';
import { HubIcon, Head, MonSprite, HubAvatar, ReactionBar, TemplateTag, Cover, gameLabel, nameOf, crewText } from './parts.mjs';
import { HubState, Empty } from './states.mjs';
import { ChallengeHero } from './home.mjs';

const SUBS = () => [['hof', t('hub.arc.spread', 'Honours & Obituaries')], ['challenge', t('hub.ch.title', 'Weekly challenge')]];
const num = (n) => (Number(n) || 0).toLocaleString(currentLang());
const Team = ({ team = [], dead = false, size = 36 }) => html`<span class="hb-teamrow">${team.slice(0, 6).map((m, i) => html`<${MonSprite} key=${i} dex=${m.dex} form=${m.form} shiny=${m.shiny} dead=${dead} size=${size} title=${m.nick || ''} />`)}</span>`;

/** A champion's entry: the game, who beat it, when, the team, time · deaths · modes, and GG. */
function Honour({ run, top = false }) {
  const head = t('hub.run.beat', '{who} beat {game}', { who: crewText(run), game: gameLabel(run.game_id, run.game) });
  return html`<article class=${`hb-hon ${top ? 'top' : ''}`}>
    <div class="hb-hon-head"><${Cover} gameId=${run.game_id} large=${top} /><div class="hb-hon-tx"><h3 class="hb-ell" title=${head}>${head}</h3>
      <span class="hb-dim small hb-ell">${[modeName(run.mode), run.challenge_week ? t('hub.run.challenge', 'Weekly challenge') : '', run.ended_at ? ago(Date.parse(run.ended_at)) : ''].filter(Boolean).join(' · ')}</span></div></div>
    <${Team} team=${run.team || []} size=${top ? 48 : 36} />
    <div class="hb-hon-foot"><span class="hb-tab">${durationText(run.duration_min)}</span><span class="hb-sep">·</span><span>${t('hub.deathsN', '{count} death|{count} deaths', { count: run.deaths || 0 })}</span>
      <${TemplateTag} rules=${run.rules} />${(run.rules?.modes || []).map((m) => html`<span class="chip hb-mode"><${HubIcon} name="bolt" size=${11} />${m}</span>`)}<span class="spacer"></span>
      <${ReactionBar} kind="run" id=${run.id} reactions=${run.reactions || {}} mine=${run.my_reactions || []} always=${['gg']} /></div>
  </article>`;
}

/** A wipe's obituary: who, game and mode; where it ended and to what; the last team, greyed; F to pay respects. */
function Obituary({ run }) {
  const last = (run.graveyard || []).slice(-1)[0];
  const kicker = [crewText(run), gameLabel(run.game_id, run.game), modeName(run.mode)].filter(Boolean).join(' · ');
  const fell = last?.where ? t('hub.arc.fellAt', 'Fell at {where}', { where: last.where }) : t('hub.run.ended', '{who}’s run ended in {game}', { who: crewText(run), game: gameLabel(run.game_id, run.game) });
  return html`<article class="hb-obit">
    <div class="hb-obit-k hb-ell" title=${kicker}>${kicker}</div>
    <h3>${fell}</h3>
    <p>${[last?.cause ? t('hub.arc.to', 'To {cause}', { cause: last.cause }) : '', t('hub.badgesN', '{count} badge|{count} badges', { count: run.badges || 0 }), durationText(run.duration_min)].filter(Boolean).join(' · ')}</p>
    <${Team} team=${(run.team || []).length ? run.team : (run.graveyard || []).slice(-6)} dead size=${30} />
    <div class="hb-hon-foot"><span class="hb-dim small">${run.ended_at ? ago(Date.parse(run.ended_at)) : ''}</span><span class="spacer"></span>
      <${ReactionBar} kind="run" id=${run.id} reactions=${run.reactions || {}} mine=${run.my_reactions || []} add=${false} only=${['f']} always=${['f']} /></div>
  </article>`;
}

/**
 * The pages after the first of a list (1b: 30 a page, next_cursor): "Show more" adds the next one. Starts over when the
 * filters change; with an older service (no next_cursor) there is nothing more to show.
 */
function useMore(path, first) {
  const [more, setMore] = useState({ runs: [], cursor: null, loading: false, error: null, key: path });
  const reset = more.key !== path;
  const state = reset ? { runs: [], cursor: null, loading: false, error: null, key: path } : more;
  const cursor = state.cursor || (state.runs.length ? null : first?.next_cursor || null);
  const load = async () => {
    if (!cursor || state.loading) return;
    setMore({ ...state, loading: true, error: null });
    try {
      const r = await hub('GET', withQuery(path, { cursor }));
      setMore({ runs: [...state.runs, ...(r.runs || [])], cursor: r.next_cursor || null, loading: false, error: null, key: path, done: !r.next_cursor });
    } catch (error) {
      setMore({ ...state, loading: false, error });
    }
  };
  return { runs: state.runs, can: !!cursor && !state.done, loading: state.loading, error: state.error, load };
}
const MoreButton = ({ more }) => (more.can ? html`<div class="hb-arc-more"><button type="button" class="btn small" disabled=${more.loading} onClick=${more.load}>
  ${more.loading ? t('common.loading', 'Loading …') : more.error ? t('hub.arc.moreAgain', 'Try again') : t('hub.arc.more', 'Show more')}</button></div>` : null);

/** Honours & Obituaries: both pages with the same filters. sub=graves: the Graveyard comes first in one column. */
function Spread({ gravesFirst = false }) {
  const { navigate } = useApp();
  const [scope, setScope] = useState('week');
  const [game, setGame] = useState('');
  const [mode, setMode] = useState('');
  const [order, setOrder] = useState('newest');
  const q = { scope, game_id: game, mode };
  const hof = useHub(withQuery('/hof', q), { every: 120000 });
  const graves = useHub(withQuery('/graveyard', q), { every: 120000 });
  const games = useMemo(() => (catalog().games || []).filter((g) => !g.variantOf), []);
  const moreHof = useMore(withQuery('/hof', q), hof.data);
  const moreGraves = useMore(withQuery('/graveyard', q), graves.data);
  const won = [hof.data?.newest, ...(hof.data?.runs || []), ...moreHof.runs].filter((r, i, all) => r && all.findIndex((x) => x?.id === r.id) === i);
  const allFallen = [...(graves.data?.runs || []), ...moreGraves.runs].filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i);
  const fallen = order === 'respected' ? [...allFallen].sort((a, b) => (b.reactions?.f || 0) - (a.reactions?.f || 0)) : byNewest(allFallen);
  const gy = useRef(null);
  useEffect(() => { if (gravesFirst) gy.current?.scrollIntoView?.({ block: 'nearest' }); }, [gravesFirst]);
  const when = { week: t('hub.hof.week', 'This week'), friends: t('hub.hof.friends', 'Friends'), all: t('hub.hof.all', 'All time') };
  // the real count (1b: this week's for "This week", all time otherwise); an older service: what the list carries
  const count = (list, res) => {
    if (!res.data) return '';
    const c = res.data.counts;
    if (c) return num(scope === 'week' ? c.week : c.all);
    return list.length >= 30 ? '30+' : num(list.length);
  };
  const state = (res) => (res.loading && !res.data ? html`<${HubState} />` : res.error && !res.data ? html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />` : null);
  return html`<div class="hb-archive">
    <div class="hb-arch-head">
      <div><span class="hb-kick">${t('hub.arc.kicker', 'The archive')}</span><h2 class="hb-arch-title">${t('hub.arc.spread', 'Honours & Obituaries')}</h2></div>
      <div class="hb-arch-filters">
        <div class="seg small" role="radiogroup" aria-label=${t('hub.hof.when', 'Which runs')}>${Object.entries(when).map(([id, label]) => html`<button type="button" role="radio" aria-checked=${scope === id} class=${scope === id ? 'on' : ''} onClick=${() => setScope(id)}>${label}</button>`)}</div>
        <select value=${game} aria-label=${t('hub.lb.game', 'Game')} onChange=${(e) => setGame(e.target.value)}><option value="">${t('hub.hof.allGames', 'All games')}</option>${games.map((g) => html`<option value=${g.id}>${gameLabel(g.id)}</option>`)}</select>
        <select value=${mode} aria-label=${t('hub.qs.mode', 'Mode')} onChange=${(e) => setMode(e.target.value)}><option value="">${t('hub.hof.allModes', 'SoulLink & Nuzlocke')}</option><option value="soullink">${modeName('soullink')}</option><option value="nuzlocke">${modeName('nuzlocke')}</option></select>
      </div>
    </div>
    <div class=${`hb-spread ${gravesFirst ? 'graves-first' : ''}`}>
      <section class="hb-page-col hb-hof-col" aria-labelledby="hb-hof-h">
        <div class="hb-col-head"><h3 id="hb-hof-h"><${HubIcon} name="crown" size=${14} />${t('hub.tab.hof', 'Hall of Fame')}</h3><span class="hb-col-n">${count(won, hof)}</span><span class="hb-dim small">${when[scope]}</span></div>
        ${state(hof) || (won.length ? html`${won.map((r, i) => html`<${Honour} key=${r.id} run=${r} top=${i === 0} />`)}<${MoreButton} more=${moreHof} />`
          : html`<${Empty} icon="crown" title=${t('hub.hof.none', 'No champions here yet')} text=${t('hub.hof.noneText', 'Finished runs show up when their owners share their chronicle.')} />`)}
      </section>
      <div class="hb-gutter" aria-hidden="true"></div>
      <section class="hb-page-col hb-gy-col" aria-labelledby="hb-gy-h" ref=${gy}>
        <div class="hb-col-head"><h3 id="hb-gy-h"><${HubIcon} name="grave" size=${14} />${t('hub.gy.title', 'Graveyard')}</h3><span class="hb-col-n">${count(fallen, graves)}</span>
          <div class="seg small" role="radiogroup" aria-label=${t('hub.arc.order', 'Order')}>${[['newest', t('hub.arc.newest', 'Newest')], ['respected', t('hub.gy.respected', 'Most respected')]].map(([id, label]) => html`<button type="button" role="radio" aria-checked=${order === id} class=${order === id ? 'on' : ''} onClick=${() => setOrder(id)}>${label}</button>`)}</div></div>
        ${state(graves) || (fallen.length ? html`${fallen.map((r) => html`<${Obituary} key=${r.id} run=${r} />`)}<${MoreButton} more=${moreGraves} />`
          : html`<${Empty} icon="grave" title=${t('hub.gy.none', 'The graveyard is quiet')} text=${t('hub.gy.noneText', 'Fallen Pokémon of shared runs rest here.')}>
              <button type="button" class="btn small" onClick=${() => navigate('settings', settingsLink('account-privacy'))}>${t('hub.gy.share', 'Share my runs')}</button><//>`)}
      </section>
    </div>
    <p class="hb-colophon"><${HubIcon} name="help" size=${12} /><span>${t('hub.gy.shared', 'Only runs whose owners share them')}</span></p>
  </div>`;
}

function ChallengePage() {
  const res = useHub('/challenge', { every: 120000 });
  const [who, setWho] = useState('all');
  const friends = useFriends(who === 'friends');
  const c = res.data?.challenge;
  if (res.loading && !res.data) return html`<${HubState} />`;
  if (res.error && !res.data) return html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`;
  if (!c) return html`<${Empty} icon="trophy" title=${t('hub.ch.none', 'A new challenge starts on Monday.')} />`;
  const ids = new Set((friends.data?.friends || []).map((f) => f.user?.id));
  const rows = (c.leaderboard || []).filter((r) => who === 'all' || (r.user && ids.has(r.user.id)));
  return html`<div class="stack-l">
    <${ChallengeHero} challenge=${c} top3=${false} />
    <section class="hb-sec"><${Head} title=${t('hub.ch.board', 'Leaderboard')}>
      <div class="seg small" role="radiogroup" aria-label=${t('hub.ch.whose', 'Whose results')}>${[['all', t('hub.ch.everyone', 'Everyone')], ['friends', t('hub.hof.friends', 'Friends')]].map(([id, label]) => html`<button type="button" role="radio" aria-checked=${who === id} class=${who === id ? 'on' : ''} onClick=${() => setWho(id)}>${label}</button>`)}</div><//>
      ${rows.length ? html`<div class="hb-table-wrap"><table class="hb-board"><thead><tr><th><span class="sr-only">${t('hub.ch.rank', 'Rank')}</span></th><th>${t('hub.ch.trainer', 'Trainer')}</th><th>${t('hub.ch.result', 'Result')}</th><th class="num">${t('hub.run.badges', 'Badges')}</th><th class="num">${t('hub.run.deaths', 'Deaths')}</th></tr></thead>
        <tbody>${rows.map((r) => html`<tr key=${`${r.rank}-${r.name}`} class=${r.user && c.mine && r.user.id === c.mine.user_id ? 'me' : ''}><td class="rank">${r.rank}</td>
          <td><span class="who"><${HubAvatar} user=${r.user} size=${26} seed=${r.name} />${r.user ? nameOf(r.user) : r.name}${r.source === 'discord' && html`<span class="hb-discord" title=${t('hub.viaDiscord', 'via Discord')}><${HubIcon} name="discord" size=${11} /></span>`}</span></td>
          <td>${resultText(r)}</td><td class="num">${r.badges ?? '–'}</td><td class="num">${r.deaths}</td></tr>`)}
          ${c.mine && !rows.some((r) => r.user?.id && r.user.id === c.mine.user_id) && html`<tr class="me"><td class="rank">–</td><td><span class="who">${t('hub.ch.you', 'You')}</span></td><td>${resultText(c.mine)}</td><td class="num">${c.mine.badges ?? '–'}</td><td class="num">${c.mine.deaths}</td></tr>`}</tbody></table></div>`
        : html`<p class="small muted">${who === 'friends' ? t('hub.ch.noFriends', 'None of your friends is in yet.') : t('hub.ch.noResults', 'No results yet – be the first.')}</p>`}
      <p class="small muted">${t('hub.ch.ranked', 'Ranked by result, then deaths. Results come straight from the run – the same board as on the souldew Discord.')}</p></section>
  </div>`;
}

export function HofTab({ params = {}, go }) {
  const sub = params.sub === 'challenge' ? 'challenge' : 'hof';
  return html`<div class="stack-l">
    <div class="seg hb-subtabs" role="tablist" aria-label=${t('hub.arc.title', 'Archive')}>${SUBS().map(([id, label]) => html`<button type="button" role="tab" aria-selected=${sub === id} class=${sub === id ? 'on' : ''} onClick=${() => go('hof', { sub: id === 'hof' ? undefined : id })}>${label}</button>`)}</div>
    ${sub === 'challenge' ? html`<${ChallengePage} />` : html`<${Spread} gravesFirst=${params.sub === 'graves'} />`}
  </div>`;
}
