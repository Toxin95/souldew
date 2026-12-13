// Community › Feed: what friends who share it did – runs that ended (Hall of Fame or Graveyard), badges, someone using
// your rule template – with reactions, and friends' runs that are live right now (watchable: their board and both
// teams, read-only, every 20 s while the page is visible).
import { html, useState } from '/vendor/htm-preact.mjs';
import { useApp } from '../../lib/ui.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t, ago } from '../../lib/i18n.mjs';
import { settingsLink } from '../../lib/settingsindex.mjs';
import { hub, useHub, withQuery, hubTrouble } from '../../lib/hubapi.mjs';
import { durationText, modeName } from '../../lib/hubview.mjs';
import { HubIcon, Head, Cover, MonSprite, HubAvatar, ReactionBar, RunCard, gameLabel, nameOf, rich } from './parts.mjs';
import { HubState, Empty } from './states.mjs';

// ---- live --------------------------------------------------------------------------------------------------------

/** A team in a row of sprites, an HP bar under each when the run sends HP. */
function Team({ team = [], dead = false }) {
  return html`<div class="hb-live-team">${team.slice(0, 6).map((m) => html`<span class="hb-mon">
    <${MonSprite} dex=${m.dex} form=${m.form} shiny=${m.shiny} dead=${dead} title=${[m.nick, m.level ? `Lv ${m.level}` : ''].filter(Boolean).join(' · ')} />
    ${m.hp_max > 0 && html`<span class="hb-hp" aria-hidden="true"><i class=${m.hp / m.hp_max < 0.5 ? 'low' : ''} style=${`width:${Math.round(Math.max(0, Math.min(1, m.hp / m.hp_max)) * 100)}%`}></i></span>`}
  </span>`)}</div>`;
}

/** A friend's live run (the green LCD card): who, where, badges, deaths, time, the team – and Watch. */
export function LiveCard({ live, big = false }) {
  const { navigate } = useApp();
  const who = [nameOf(live.user), live.partner_count ? t('hub.live.plus', '+ {n}', { n: live.partner_count }) : ''].filter(Boolean).join(' ');
  const watch = html`<button type="button" class="btn small" onClick=${() => navigate('community', { tab: 'feed', watch: live.user?.id })}><${HubIcon} name="eye" size=${14} />${t('hub.live.watch', 'Watch')}</button>`;
  return html`<article class="lcd-card hb-live">
    <div class="hb-live-head"><${HubAvatar} user=${live.user} size=${30} /><div class="grow stack-s"><div class="row tight"><span class="led on" aria-hidden="true"></span><span class="px lcd-live">${t('hub.live.live', 'LIVE')}</span></div>
      <b class="px">${who} · ${gameLabel(live.game_id, live.game)}</b></div>${big ? watch : ''}</div>
    <div class="hb-live-meta">${live.location && html`<span>${live.location}</span>`}<span>${t('hub.badgesN', '{count} badge|{count} badges', { count: live.badges || 0 })}</span>
      <span>${t('hub.deathsN', '{count} death|{count} deaths', { count: live.deaths || 0 })}</span><span>${durationText(live.minutes)}</span></div>
    <${Team} team=${live.team || []} />
    ${!big && html`<div class="row"><span class="small grow">${t('hub.live.boardTeams', 'Board and teams, live')}</span>${watch}</div>`}
  </article>`;
}

/** Watching a friend's live run: read-only, refreshed every 20 s while visible. */
export function WatchView({ userId, onBack }) {
  const live = useHub(`/live/${encodeURIComponent(userId)}`, { every: 20000 });
  const d = live.data?.live;
  const back = html`<button type="button" class="btn ghost" onClick=${onBack}><${Icon} name="close" size=${12} />${t('hub.live.stop', 'Stop watching')}</button>`;
  if (live.loading && !d) return html`<${HubState} />`;
  if (!d) {
    const gone = hubTrouble(live.error) === 'gone';
    return html`<div class="stack-l"><div class="row"><span class="spacer"></span>${back}</div>
      ${gone ? html`<${Empty} icon="eye" title=${t('hub.live.over', 'This run isn’t live any more')} text=${t('hub.live.overText', 'They stopped playing or stopped sharing. Their run shows up in the feed when it ends.')} />`
        : html`<${HubState} kind="error" error=${live.error} onRetry=${live.reload} />`}</div>`;
  }
  const sides = [{ user: d.user, team: d.team }, ...(d.partners || [])];
  return html`<div class="stack-l hb-watch">
    <div class="row hb-watch-head"><${Cover} gameId=${d.game_id} large /><div class="stack-s grow"><div class="row tight"><span class="led on" aria-hidden="true"></span><span class="hb-tagline">${t('hub.live.watching', 'Watching live')}</span></div>
      <h1 class="hb-h1">${sides.map((s) => nameOf(s.user) || t('hub.live.partner', 'Partner')).join(' & ')} · ${gameLabel(d.game_id, d.game)}</h1>
      <span class="small muted">${[modeName(d.mode), d.location, t('hub.badgesN', '{count} badge|{count} badges', { count: d.badges || 0 }), t('hub.deathsN', '{count} death|{count} deaths', { count: d.deaths || 0 }), durationText(d.minutes), d.run_name].filter(Boolean).join(' · ')}</span></div>
      ${back}</div>
    <div class=${sides.length > 1 ? 'grid-2 hb-watch-sides' : 'hb-watch-sides'}>${sides.map((s, i) => html`<section class="panel hb-panel-tight stack" key=${i}>
      <div class="row tight"><${HubAvatar} user=${s.user} size=${24} seed=${`partner${i}`} /><b class=${`who-p${i + 1}`}>${nameOf(s.user) || t('hub.live.partner', 'Partner')}</b></div>
      <${Team} team=${s.team || []} /></section>`)}</div>
    <section class="hb-sec"><${Head} title=${t('hub.live.board', 'Board')}><span class="pf-tag">${t('hub.live.readOnly', 'read-only')}</span><//>
      ${(d.board || []).length ? html`<div class="hb-table-wrap"><table class="pf-table hb-board-live"><thead><tr><th>${t('hub.live.area', 'Area')}</th>
          ${sides.map((s, i) => html`<th key=${i}>${nameOf(s.user) || t('hub.live.partner', 'Partner')}</th>`)}<th>${t('hub.live.state', 'State')}</th></tr></thead>
        <tbody>${d.board.map((row, r) => html`<tr key=${r}><td>${row.area}</td>${sides.map((_, i) => html`<td key=${i}>${row.mons?.[i] ? html`<${MonSprite} dex=${row.mons[i]} size=${32} dead=${row.state === 'dead'} />` : html`<span class="faint">–</span>`}</td>`)}
          <td><span class=${`pf-result ${row.state === 'dead' ? 'lost' : 'won'}`}>${row.state === 'dead' ? t('hub.live.fallen', 'Fallen') : row.state === 'boxed' ? t('hub.live.boxed', 'Boxed') : t('hub.live.alive', 'Alive')}</span></td></tr>`)}</tbody></table></div>`
        : html`<p class="small muted">${t('hub.live.noBoard', 'No encounters on the board yet.')}</p>`}
      <p class="small faint">${t('hub.live.refresh', 'Updates every 20 seconds while you watch.')}</p></section>
  </div>`;
}

// ---- feed items --------------------------------------------------------------------------------------------------

/** One feed entry: a line with the names in bold, when and where, the picture, reactions. compact: no reactions. */
export function FeedItem({ item, compact = false }) {
  const [open, setOpen] = useState(false);
  const who = nameOf(item.actor);
  let line;
  let meta;
  let art;
  if (item.kind === 'run' && item.run) {
    const r = item.run;
    const game = gameLabel(r.game_id, r.game);
    const last = (r.graveyard || [])[r.graveyard?.length - 1];
    line = r.result === 'won' ? rich(t('hub.fd.won', '{who} finished {game} – into the Hall of Fame'), { who, game })
      : rich(t('hub.fd.died', '{who}’s run ended at {where}'), { who, where: last?.where || game });
    meta = [r.partners?.length ? t('hub.run.modeWith', '{mode} with {who}', { mode: modeName(r.mode), who: r.partners.map(nameOf).join(', ') }) : modeName(r.mode),
      durationText(r.duration_min), t('hub.deathsN', '{count} death|{count} deaths', { count: r.deaths || 0 }), ago(Date.parse(item.at))].filter(Boolean).join(' · ');
    art = r.result === 'won' ? html`<${Cover} gameId=${r.game_id} />` : last ? html`<${MonSprite} dex=${last.dex} dead />` : html`<${Cover} gameId=${r.game_id} />`;
  } else if (item.kind === 'badge' && item.badge) {
    const b = item.badge;
    line = b.leader ? rich(t('hub.fd.leader', '{who} beat {leader} – badge {n}'), { who, leader: b.leader, n: b.number })
      : rich(t('hub.fd.badge', '{who} earned badge {n}'), { who, n: b.number });
    meta = [gameLabel(b.game_id, b.game), b.run_name, ago(Date.parse(item.at))].filter(Boolean).join(' · ');
    art = html`<span class="hb-badge" aria-hidden="true"><${HubIcon} name="badge" size=${20} /></span>`;
  } else if (item.kind === 'template_used' && item.template) {
    line = rich(t('hub.fd.tpl', '{who} used your rules {name} for a new run'), { who, name: item.template.name });
    meta = ago(Date.parse(item.at));
    art = html`<span class="hb-badge" aria-hidden="true"><${HubIcon} name="scroll" size=${18} /></span>`;
  } else return null;
  return html`<article class=${`hb-fi ${compact ? 'compact' : ''}`}>
    <${HubAvatar} user=${item.actor} size=${compact ? 30 : 36} />
    <div class="hb-fi-body"><div class="hb-fi-line">${line}</div><div class="hb-fi-meta">${meta}</div>
      ${!compact && html`<div class="row tight hb-fi-acts"><${ReactionBar} kind="feed" id=${item.id} reactions=${item.reactions || {}} mine=${item.my_reactions || []} />
        ${item.run && html`<button type="button" class="btn ghost small" aria-expanded=${open} onClick=${() => setOpen(!open)}>${open ? t('hub.fd.less', 'Less') : t('hub.fd.more', 'The whole run')}</button>`}</div>`}
      ${open && item.run && html`<${RunCard} run=${item.run} />`}</div>
    <div class="hb-fi-art">${art}</div>
  </article>`;
}

const FILTERS = () => [['all', t('hub.fd.all', 'Everything')], ['run', t('hub.fd.runs', 'Runs')], ['badge', t('hub.fd.badges', 'Badges')], ['template_used', t('hub.fd.tpls', 'Templates')]];

export function FeedTab() {
  const { navigate } = useApp();
  const [filter, setFilter] = useState('all');
  const [more, setMore] = useState([]);
  const [cursor, setCursor] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const feed = useHub('/feed', { every: 60000 });
  const live = useHub('/live', { every: 60000 });
  const items = [...(feed.data?.items || []), ...more.filter((m) => !(feed.data?.items || []).some((x) => x.id === m.id))];
  const shown = items.filter((i) => filter === 'all' || i.kind === filter);
  const next = cursor === undefined ? feed.data?.next_cursor : cursor;
  const loadMore = async () => {
    if (!next || busy) return;
    setBusy(true);
    try {
      const r = await hub('GET', withQuery('/feed', { cursor: next }));
      setMore((m) => [...m, ...(r.items || [])]);
      setCursor(r.next_cursor || null);
    } catch {
      setCursor(next);
    } finally {
      setBusy(false);
    }
  };
  return html`<div class="hb-home">
    <section class="hb-sec" aria-labelledby="hb-feed-h"><${Head} id="hb-feed-h" title=${t('hub.fd.friends', 'Friends')}>
      <div class="seg small" role="radiogroup" aria-label=${t('hub.fd.show', 'Show')}>${FILTERS().map(([id, label]) => html`<button type="button" role="radio" aria-checked=${filter === id} class=${filter === id ? 'on' : ''} onClick=${() => setFilter(id)}>${label}</button>`)}</div><//>
      ${feed.loading && !feed.data ? html`<${HubState} />` : feed.error && !feed.data ? html`<${HubState} kind="error" error=${feed.error} onRetry=${feed.reload} />`
        : !shown.length ? html`<${Empty} icon="friends" title=${t('hub.fd.empty', 'Nothing from your friends yet')} text=${t('hub.fd.emptyText', 'Runs, badges and templates of friends who share them show up here.')}>
            <button type="button" class="btn small" onClick=${() => navigate('friends')}>${t('hub.fd.toFriends', 'Find friends')}</button><//>`
          : html`<div class="hb-feed">${shown.map((i) => html`<${FeedItem} key=${i.id} item=${i} />`)}</div>`}
      ${next && html`<button type="button" class="btn ghost hb-more-btn" disabled=${busy} onClick=${loadMore}>${busy ? t('common.loading', 'Loading …') : t('hub.fd.older', 'Older')}</button>`}
    </section>
    <div class="hb-col">
      <section class="hb-sec"><${Head} title=${t('hub.live.now', 'Live now')} />
        ${(live.data?.live || []).length ? live.data.live.map((l) => html`<${LiveCard} key=${l.user?.id} live=${l} />`)
          : html`<p class="small muted">${t('hub.live.none', 'No friend is sharing a live run right now.')}</p>`}</section>
      <section class="hb-sec"><${Head} title=${t('hub.fd.what', 'What shows here')} />
        <p class="small muted hb-lede">${t('hub.fd.whatText', 'Moments of friends who turned on “Share my runs in the feed”. Yours show only when you turn it on too.')}</p>
        <button type="button" class="btn ghost small hb-start" onClick=${() => navigate('settings', settingsLink('account-privacy'))}>${t('hub.fd.privacy', 'Settings › Account › Privacy')}</button></section>
    </div>
  </div>`;
}

