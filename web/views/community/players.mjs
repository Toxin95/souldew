// Community › Find players: type what you look for ("Emerald SoulLink, German, tonight" – lib/hubsearch.mjs turns it
// into filters), pick a playstyle, and the open lobbies show on a departures board (tonight, then later; the 0 on the
// flaps slashed) – from the app and from #lfg on the souldew Discord. A
// lobby shows its host's reliability (runs finished, counted by souldew), the seats, and its rules in full before you
// join; joining opens the new-run wizard with exactly those rules. Opening a lobby starts with the rules: pick one of
// your templates (or a saved or popular one), tweak it if you like – the lobby then says "changed from template".
import { html, useState, useEffect, useRef, useMemo } from '/vendor/htm-preact.mjs';
import { useApp, Modal, openExternal } from '../../lib/ui.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t, currentLang } from '../../lib/i18n.mjs';
import { catalog } from '../../lib/data.mjs';
import { hub, useHub, withQuery, hubErrorText, hubTrouble, hubCode } from '../../lib/hubapi.mjs';
import { parseFindQuery, lobbyQuery, isEmptyQuery } from '../../lib/hubsearch.mjs';
import { seatsOf, reliabilityText, whenText, tzLabel, localOffset, langName, LOBBY_LANGS, modeName, dayName, youngJoinNote, lobbyOnDiscord } from '../../lib/hubview.mjs';
import { departures } from '../../lib/hubweek.mjs';
import { applyTemplate, rulesSummary, differsFrom, skippedText } from '/shared/ruletemplates.mjs';
import { bossModeAvailable } from '/shared/modes.mjs';
import { useMyTemplates, browseTemplates } from '../../lib/mytemplates.mjs';
import { openWizardWithPrefill } from '../../lib/hubprefill.mjs';
import { HubIcon, Head, Cover, HubAvatar, UserChip, DiscordTag, ReportDialog, TemplateTag, gameLabel, nameOf } from './parts.mjs';
import { HubState, Empty } from './states.mjs';
import { RulesEditor, RulesList, ruleLabel, appVersionOf } from './templates.mjs';

// ---- pieces ------------------------------------------------------------------------------------------------------

/** The seats as little squares: taken filled, free outlined, "1 free". */
export function Seats({ lobby }) {
  const s = seatsOf(lobby);
  return html`<span class="hb-seats" aria-label=${t('hub.lb.seatsSr', '{taken} of {seats} seats taken', s)}>
    ${Array.from({ length: s.taken }, (_, i) => html`<i class="hb-seat" key=${`t${i}`}></i>`)}${Array.from({ length: s.free }, (_, i) => html`<i class="hb-seat free" key=${`f${i}`}></i>`)}
    <span aria-hidden="true">${s.free ? t('hub.lb.free', '{n} free', { n: s.free }) : t('hub.lb.full', 'full')}</span></span>`;
}

/** The host's reliability: a bar of their last runs (finished / not), "9 of 11 finished" – or "New host · no runs yet". */
export function Reliability({ rel }) {
  const text = reliabilityText(rel);
  if (!text) return html`<span class="hb-rel">${t('hub.lb.newHost', 'New host · no runs yet')}</span>`;
  const total = Math.min(rel.total, 16);
  const done = Math.round((rel.finished / rel.total) * total);
  return html`<span class="hb-rel" title=${t('hub.lb.relTitle', 'Runs finished vs. not – counted by souldew from the runs themselves')}>
    <span class="hb-rel-bar" aria-hidden="true">${Array.from({ length: total }, (_, i) => html`<i class=${i < done ? '' : 'o'} key=${i}></i>`)}</span>${text}</span>`;
}


/** A lobby the moderators haven't checked yet – only its host sees it until then. */
export const isHeld = (l) => !!(l && (l.held || l.state === 'held'));

// ---- the departures board ----------------------------------------------------------------------------------------

/** Split-flap letters (the 0 slashed, so it never reads as an 8); the words for screen readers stay plain. */
export function Flap({ text, tone = '', label }) {
  return html`<span class=${`hb-flap ${tone}`} role="img" aria-label=${label || text}>${[...String(text)].map((ch, i) => html`<i key=${i}>${ch === ' ' ? '\u00a0' : ch}</i>`)}</span>`;
}

const STATUS_WORD = () => ({ open: t('hub.dep.open', 'OPEN'), boarding: t('hub.dep.boarding', 'BOARDING'), full: t('hub.dep.full', 'FULL'), held: t('hub.dep.held', 'CHECK'), closed: t('hub.dep.closed', 'CLOSED') });
const STATUS_HINT = () => ({ open: t('hub.dep.openHint', 'Seats free'), boarding: t('hub.dep.boardingHint', 'Starts within 30 minutes'), full: t('hub.dep.fullHint', 'Every seat taken'), held: t('hub.dep.heldHint', 'Only you see it until a moderator checks it'), closed: t('hub.dep.closedHint', 'Closed') });

/** "Tonight", "Tomorrow", "Tue", "any day" – under the time flap. */
export function dayText(day) {
  if (day.key === 'tonight') return t('hub.qs.tonight', 'Tonight');
  if (day.key === 'today') return t('hub.today', 'Today');
  if (day.key === 'tomorrow') return t('hub.dep.tomorrow', 'Tomorrow');
  if (day.key === 'weekday') return dayName(day.weekday);
  return t('hub.dep.any', 'any day');
}

/**
 * A lobby on the departures board (row = lib/hubweek.mjs departureOf + the lobby): time, run and host, game and mode,
 * languages and time zone, seats, status – the whole row opens the lobby (rules in full, Join). mini: Home's slice.
 */
export function DepRow({ row, mini = false, onOpen }) {
  const l = row.lobby;
  const s = seatsOf(l);
  const words = STATUS_WORD();
  const status = html`<${Flap} text=${words[row.status] || ''} tone=${row.status} label=${STATUS_HINT()[row.status]} />`;
  const host = nameOf(l.host) || l.host_name || '';
  const fromDiscord = l.source === 'discord';
  if (mini) {
    return html`<button type="button" role="listitem" class="hb-dep mini" onClick=${onOpen}>
      <${Flap} text=${row.time} label=${`${dayText(row.day)} ${row.time}`} />
      <span class="hb-dep-run"><b title=${l.title}>${l.title}</b>
        <small><span class=${`hb-st ${row.status}`}>${words[row.status]}</span><${Cover} gameId=${l.game_id} /><span class="hb-ell">${[(l.langs || []).map(langName)[0], s.free ? t('hub.lb.free', '{n} free', { n: s.free }) : t('hub.lb.full', 'full')].filter(Boolean).join(' · ')}</span></small></span>
    </button>`;
  }
  const rel = reliabilityText(l.reliability) || t('hub.lb.newHostShort', 'new host');
  return html`<button type="button" role="row" class=${`hb-dep ${l.mine ? 'mine' : ''} ${isHeld(l) ? 'held' : ''}`} onClick=${onOpen}>
    <span class="hb-dep-t" role="cell"><${Flap} text=${row.time} label=${`${dayText(row.day)} ${row.time}`} /><small>${dayText(row.day)}</small></span>
    <span class="hb-dep-run" role="cell"><b title=${l.title}>${l.title}</b>
      <small><${HubAvatar} user=${l.host} size=${16} seed=${l.host_name} /><span class="hb-ell hb-host" title=${host}>${host}</span><span class="hb-sep">·</span><span class="hb-ell" title=${t('hub.lb.relTitle', 'Runs finished vs. not – counted by souldew from the runs themselves')}>${rel}</span>
        ${l.mine && html`<em class="hb-tag ok">${t('hub.lb.yours', 'Your lobby')}</em>`}${l.joined && !l.mine && html`<em class="hb-tag ok">${t('hub.lb.joined', 'You’re in')}</em>`}</small></span>
    <span class="hb-dep-g" role="cell"><${Cover} gameId=${l.game_id} /><span><span class="hb-ell" title=${gameLabel(l.game_id, l.game)}>${gameLabel(l.game_id, l.game)}</span>
      <small><span class="hb-ell">${[modeName(l.mode), l.style === 'hardcore' ? t('hub.lb.hardcore', 'Hardcore') : t('hub.lb.chill', 'Chill')].join(' · ')}</span>${(fromDiscord || l.discord_url) && html`<${Icon} name="discord" size=${11} />`}</small></span></span>
    <span class="hb-dep-l" role="cell"><span class="hb-ell" title=${(l.langs || []).map(langName).join(', ')}>${(l.langs || []).map(langName).join(', ')}</span><small>${tzLabel(l.tz_offset)}</small></span>
    <span class="hb-dep-s" role="cell"><${Seats} lobby=${l} /></span>
    <span class="hb-dep-st" role="cell">${status}</span>
    <span class="hb-dep-go" role="cell" aria-hidden="true">›</span>
  </button>`;
}

/** The board: a clock, the column heads, tonight's departures, then the later ones. */
function Board({ lobbies, onOpen, matchText }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(id); }, []);
  const board = departures(lobbies, now);
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return html`<section class="hb-dboard screen" aria-label=${t('hub.dep.title', 'Departures')}>
    <div class="hb-db-head"><span class="hb-db-title"><${HubIcon} name="clock" size=${14} />${t('hub.dep.title', 'Departures')}</span>
      <span class="hb-db-note"><${Icon} name="discord" size=${12} />${t('hub.dep.mirrors', 'Mirrors #lfg on the souldew Discord')}</span>
      <${Flap} text=${clock} tone="clock" label=${t('hub.dep.now', 'Now {time}', { time: clock })} /></div>
    <div class="hb-db-grid" role="table" aria-label=${t('hub.dep.title', 'Departures')}>
      <div class="hb-dep cols" role="row"><span role="columnheader">${t('hub.dep.time', 'Time')}</span><span role="columnheader">${t('hub.dep.run', 'Run · host')}</span><span role="columnheader">${t('hub.lb.game', 'Game')}</span>
        <span role="columnheader">${t('hub.qs.language', 'Language')}</span><span role="columnheader">${t('hub.dep.seats', 'Seats')}</span><span role="columnheader">${t('hub.dep.status', 'Status')}</span><span></span></div>
      ${board.tonight.length > 0 && html`<div class="hb-db-sec" role="row"><span role="cell">${matchText ? html`<b>${board.tonight.length}</b> ${t('hub.dep.tonightMatch', 'tonight')}` : t('hub.qs.tonight', 'Tonight')}</span></div>
        ${board.tonight.map((r) => html`<${DepRow} key=${r.lobby.id} row=${r} onOpen=${() => onOpen(r.lobby)} />`)}`}
      ${board.later.length > 0 && html`<div class="hb-db-sec" role="row"><span role="cell">${t('hub.dep.later', 'Later')}</span></div>
        ${board.later.map((r) => html`<${DepRow} key=${r.lobby.id} row=${r} onOpen=${() => onOpen(r.lobby)} />`)}`}
    </div>
  </section>`;
}

// ---- a lobby's page ----------------------------------------------------------------------------------------------

/**
 * Before a 13- to 15-year-old joins (S10 of the legal pre-check): strangers, no personal data or contacts, Report – and
 * what Discord has to do with it. note: lib/hubview.mjs youngJoinNote.
 */
function YoungJoinNote({ note }) {
  const discordLine = note.discord ? t('hub.lb.youngDiscord', 'This lobby lives on Discord: answering opens a thread there with people you don’t know – the same rules apply.')
    : note.notOnDiscord ? t('hub.lb.youngNotOnDiscord', 'This lobby isn’t posted on Discord – you meet in souldew.')
      : t('hub.lb.youngOwn', 'Lobbies you open aren’t posted on Discord while you’re under 16, so there’s no private Discord thread with strangers.');
  return html`<div class="hb-young" role="note">
    <b>${t('hub.lb.youngTitle', 'Before you join')}</b>
    <ul class="hb-rules-short">
      <li><${HubIcon} name="user" size=${14} />${t('hub.lb.youngStrangers', 'You’ll play with people you may not know.')}</li>
      <li><${HubIcon} name="lock" size=${14} />${t('hub.lb.youngPrivate', 'Never share personal info or contacts – real name, school, address, phone number, other apps.')}</li>
      <li><${HubIcon} name="flag" size=${14} />${t('hub.lb.youngReport', 'Something feels wrong? Leave and press Report – nobody learns who reported.')}</li>
      <li><${Icon} name="discord" size=${14} />${discordLine}</li>
    </ul></div>`;
}

function LobbyDetail({ id, onBack, ageBand = null }) {
  const { navigate, toast } = useApp();
  const res = useHub(`/lobbies/${encodeURIComponent(id)}`, { every: 30000 });
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const l = res.data?.lobby;
  const crumbs = html`<nav class="pf-crumbs small hb-crumbs"><button type="button" class="hb-more" onClick=${onBack}>${t('hub.tab.players', 'Find players')}</button><span aria-hidden="true">›</span><span>${l ? t('hub.lb.whose', '{name}’s lobby', { name: nameOf(l.host) || l.host_name }) : ''}</span></nav>`;
  if (res.loading && !l) return html`${crumbs}<${HubState} />`;
  if (!l) return html`${crumbs}${hubTrouble(res.error) === 'gone' ? html`<${Empty} icon="search" title=${t('hub.lb.gone', 'This lobby is gone')} text=${t('hub.lb.goneText', 'It was closed or it expired.')} />` : html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`}`;
  const s = seatsOf(l);
  const act = async (what) => {
    if (busy) return;
    setBusy(true);
    try {
      if (what === 'join') {
        let r;
        try {
          r = await hub('POST', `/lobbies/${encodeURIComponent(l.id)}/join`);
        } catch (e) {
          // a lobby from #lfg is answered on Discord: the hub says so and hands its thread (409 discord_lobby)
          const url = hubCode(e) === 'discord_lobby' && (e.vars?.url || l.discord_url);
          if (!url) throw e;
          toast({ kind: 'warn', title: t('hub.lb.onDiscordTitle', 'This lobby lives on Discord'), text: hubErrorText(e), action: { label: t('hub.lb.openDiscord', 'Answer on Discord'), run: () => openExternal(url) } });
          return;
        }
        openWizardWithPrefill({ ...(r.prefill || {}), lobby_id: l.id }, navigate);
        return;
      }
      const r = what === 'kick' ? null : await hub('POST', `/lobbies/${encodeURIComponent(l.id)}/${what}`);
      if (r?.lobby) res.setData({ lobby: r.lobby });
      toast({ kind: 'ok', title: what === 'leave' ? t('hub.lb.left', 'You left the lobby') : t('hub.lb.closed', 'Lobby closed') });
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
      res.reload();
    } finally {
      setBusy(false);
    }
  };
  const kick = async (u) => {
    try {
      const r = await hub('DELETE', `/lobbies/${encodeURIComponent(l.id)}/members/${encodeURIComponent(u.id)}`);
      if (r?.lobby) res.setData({ lobby: r.lobby });
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  const members = l.members?.length ? l.members : l.host ? [l.host] : [];
  const sameZone = Number(l.tz_offset) === localOffset();
  const open = l.state === 'open';
  const held = isHeld(l);
  const young = youngJoinNote(ageBand, l);
  return html`${crumbs}<div class="hb-detail">
    <div class="stack-l">
      ${held && html`<div class="hb-held hb-held-banner"><${HubIcon} name="hourglass" size=${14} /><span><b>${t('hub.lb.heldTitle', 'Only you can see this lobby for now.')}</b> ${t('hub.lb.heldText', 'A moderator checks new lobbies first – usually a few minutes. It shows up under Find players and in #lfg after that.')}</span></div>`}
      <div class="hb-detail-head"><${Cover} gameId=${l.game_id} large /><div class="stack-s grow"><span class="hb-tagline">${[t('hub.lb.lobby', 'Lobby'), modeName(l.mode), t('hub.lb.playersN', '{n} players', { n: s.seats })].join(' · ')}</span>
        <h1 class="hb-h1">${l.title}</h1>
        <div class="row tight"><span class=${`chip hb-style ${l.style === 'hardcore' ? 'hard' : 'chill'}`}>${l.style === 'hardcore' ? t('hub.lb.hardcore', 'Hardcore') : t('hub.lb.chill', 'Chill')}</span>
          ${l.discord_url && html`<${DiscordTag} text=${l.source === 'discord' ? t('hub.lb.fromLfg', 'from #lfg') : t('hub.lb.mirrored', 'mirrored in #lfg')} />`}
          ${!l.discord_url && lobbyOnDiscord(l) === false && html`<span class="chip">${t('hub.lb.notOnDiscord', 'not posted to Discord')}</span>`}
          ${!open && !held && html`<span class="chip bad">${l.state === 'full' ? t('hub.lb.full', 'full') : t('hub.lb.isClosed', 'closed')}</span>`}</div></div></div>
      ${l.rules_text && html`<p class="hb-quoteline">“${l.rules_text}”</p>`}
      <section class="hb-sec"><${Head} title=${t('hub.lb.whenWhere', 'When & where')} />
        <dl class="hb-kv"><dt>${t('hub.lb.starts', 'Starts')}</dt><dd>${whenText(l)}</dd>
          <dt>${t('hub.lb.language', 'Language')}</dt><dd>${(l.langs || []).map(langName).join(', ')} · ${sameZone ? t('hub.lb.sameZone', '{name} is on {tz} (same as you)', { name: nameOf(l.host) || l.host_name, tz: tzLabel(l.tz_offset) }) : t('hub.lb.zone', '{name} is on {tz} – you’re on {mine}', { name: nameOf(l.host) || l.host_name, tz: tzLabel(l.tz_offset), mine: tzLabel(localOffset()) })}</dd>
          <dt>${t('hub.lb.game', 'Game')}</dt><dd>${t('hub.lb.ownCopy', '{game} – each of you needs your own copy', { game: gameLabel(l.game_id, l.game) || '–' })}</dd></dl></section>
      <section class="hb-sec"><${Head} title=${t('hub.tpl.rules', 'Rules')}>${l.rules?.template && html`<button type="button" class="hb-more" onClick=${() => navigate('community', { tab: 'templates', tpl: l.rules.template.id, scope: 'popular' })}>
          ${l.rules.changed ? t('hub.lb.fromTplChanged', 'From “{name}”, changed by the host ›', { name: l.rules.template.name }) : t('hub.lb.fromTpl', 'From “{name}” ›', { name: l.rules.template.name })}</button>`}<//>
        <${RulesList} keys=${l.rules?.keys || {}} modes=${l.rules?.modes || []} /></section>
    </div>
    <aside class="stack-l">
      <section class="panel hb-panel-tight stack"><span class="hb-tagline">${t('hub.lb.seats', 'Seats')}</span>
        <div class="hb-seatlist">${members.map((u, i) => html`<div class="hb-seatrow" key=${u.id || i}><${HubAvatar} user=${u} size=${28} /><span class="grow"><b>${nameOf(u)}</b>${i === 0 ? html` <span class="small muted">· ${t('hub.lb.host', 'host')}</span>` : ''}</span>
            ${l.mine && i > 0 && html`<button type="button" class="btn ghost small" onClick=${() => kick(u)} aria-label=${t('hub.lb.kick', 'Remove {name}', { name: nameOf(u) })}><${Icon} name="close" size=${10} /></button>`}<span class="chip">P${i + 1}</span></div>`)}
          ${Array.from({ length: Math.max(0, s.seats - members.length) }, (_, i) => html`<div class="hb-seatrow free" key=${`free${i}`}><${HubIcon} name="user" size=${16} /><span class="grow">${t('hub.lb.freeSeat', 'Free seat')}</span><span class="chip ok">P${members.length + i + 1}</span></div>`)}</div>
        ${young && html`<${YoungJoinNote} note=${young} />`}
        ${l.source === 'discord' ? html`<button type="button" class="btn go big" data-pad-first onClick=${() => openExternal(l.discord_url)}><${Icon} name="discord" size=${14} />${t('hub.lb.openDiscord', 'Answer on Discord')}</button>`
          : l.mine ? html`<button type="button" class="btn big" disabled=${busy || !(open || held)} onClick=${() => act('close')}>${t('hub.lb.close', 'Close the lobby')}</button>`
            : l.joined ? html`<button type="button" class="btn go big" data-pad-first disabled=${busy} onClick=${() => act('join')}>${t('hub.lb.toWizard', 'Open the wizard again')}</button><button type="button" class="btn ghost small" disabled=${busy} onClick=${() => act('leave')}>${t('hub.lb.leave', 'Leave the lobby')}</button>`
              : html`<button type="button" class="btn go big" data-pad-first disabled=${busy || !s.free || !open} onClick=${() => act('join')}><${HubIcon} name="link" size=${14} />${t('hub.lb.joinRun', 'Join this run')}</button>`}
        <p class="small muted">${l.source === 'discord' ? t('hub.lb.discordNote', 'This lobby was posted on the souldew Discord – answer there.') : l.mine ? t('hub.lb.hostNote', 'Whoever joins gets these rules filled into their new-run wizard. You let them in and start together.') : t('hub.lb.joinNote', 'Opens the new-run wizard with these rules filled in. You check them, {name} lets you in, and you start together.', { name: nameOf(l.host) || l.host_name })}</p>
      </section>
      <section class="panel hb-panel-tight stack"><span class="hb-tagline">${t('hub.lb.host', 'host')}</span>
        <div class="row">${l.host ? html`<${UserChip} user=${l.host} size=${40} sub=${l.host.handle ? `@${l.host.handle}` : null} />` : html`<b>${l.host_name}</b>`}</div>
        <${Reliability} rel=${l.reliability} />
        ${l.reliability?.total > 0 && html`<p class="small muted">${t('hub.lb.relText', 'Counted by souldew from the runs themselves – nobody can type it in.')}</p>`}
        <div class="row tight">${l.host?.id && html`<button type="button" class="btn ghost small" onClick=${() => navigate('profile', { id: l.host.id })}>${t('hub.lb.profile', 'Profile')}</button>`}<span class="spacer"></span>
          ${!l.mine && html`<button type="button" class="btn ghost small" onClick=${() => setReporting(true)}><${HubIcon} name="flag" size=${12} />${t('hub.report', 'Report')}</button>`}</div>
      </section>
    </aside>
    ${reporting && html`<${ReportDialog} target="lobby" refId=${l.id} userId=${l.host?.id} preview=${{ author: nameOf(l.host) || l.host_name, where: t('hub.tab.players', 'Find players'), text: [l.title, l.rules_text].filter(Boolean).join(' – ') }} onClose=${() => setReporting(false)} />`}
  </div>`;
}

// ---- opening a lobby ---------------------------------------------------------------------------------------------

/** Step 1 of opening a lobby: which rules – one of your templates, a saved one, a popular one, or none. */
function TemplatePicker({ mode, gameId, picked, onPick, appVersion, signedIn }) {
  const [scope, setScope] = useState('mine');
  const mine = useMyTemplates({ scope: scope === 'saved' ? 'saved' : 'mine', enabled: scope !== 'popular' });
  const [pop, setPop] = useState(null);
  useEffect(() => {
    if (scope !== 'popular' || pop) return;
    browseTemplates({ scope: 'popular', mode, gameId }).then(setPop).catch(() => setPop({ templates: [] }));
  }, [scope]);
  const list = (scope === 'popular' ? pop?.templates : mine.data?.templates) || [];
  const fits = (tpl) => applyTemplate(tpl, { mode: mode === 'nuzlocke' ? 'nuzlocke' : 'soullink', appVersion, gameId, boss: gameId ? bossModeAvailable(gameId) : undefined });
  return html`<div class="stack hb-picker">
    <div class="seg small" role="radiogroup" aria-label=${t('hub.tpl.which', 'Which templates')}>
      ${[['mine', t('hub.tpl.mine', 'My templates')], ['saved', t('hub.tpl.saved', 'Saved')], ['popular', t('hub.tpl.popular', 'Popular')]].filter(([id]) => signedIn || id === 'mine')
        .map(([id, label]) => html`<button type="button" role="radio" aria-checked=${scope === id} class=${scope === id ? 'on' : ''} onClick=${() => setScope(id)}>${label}</button>`)}</div>
    <div class="hb-pick-list" role="radiogroup" aria-label=${t('hub.lb.pickRules', 'Rules for the lobby')}>
      <label class=${`hb-pick ${!picked ? 'on' : ''}`}><input type="radio" name="hb-tpl-pick" checked=${!picked} onChange=${() => onPick(null)} />
        <span class="grow"><b>${t('hub.lb.noTpl', 'No template')}</b><span class="small muted">${t('hub.lb.noTplHint', 'The wizard’s standard rules – say the rest in words below')}</span></span></label>
      ${(scope !== 'popular' ? mine.loading && !mine.data : !pop) ? html`<p class="small muted">${t('common.loading', 'Loading …')}</p>`
        : !list.length ? html`<p class="small muted">${scope === 'mine' ? t('hub.tpl.noneMine', 'No templates yet') : t('hub.tpl.noneHere', 'Nothing here yet')}</p>`
          : list.map((tpl) => {
            const f = fits(tpl);
            const sum = rulesSummary(tpl.keys, tpl.modes, t);
            return html`<label class=${`hb-pick ${picked?.id === tpl.id ? 'on' : ''} ${f.needsUpdate ? 'off' : ''}`} key=${tpl.id}>
              <input type="radio" name="hb-tpl-pick" checked=${picked?.id === tpl.id} disabled=${f.needsUpdate} onChange=${() => onPick(tpl, f)} />
              <span class="grow"><b>${tpl.name}</b><span class="small muted">${f.needsUpdate ? t('hub.tpl.newerShort', 'Made with a newer souldew – update the app to use it') : sum.slice(0, 4).join(' · ') || t('hub.tpl.defaultsShort', 'Standard rules')}</span></span>
              ${f.skipped.length > 0 && !f.needsUpdate && html`<span class="chip" title=${f.skipped.map((s) => skippedText(s, t, ruleLabel)).join('\n')}>${t('hub.tpl.skipsN', '{count} doesn’t fit|{count} don’t fit', { count: f.skipped.length })}</span>`}
            </label>`;
          })}
    </div></div>`;
}

const tomorrowEvening = () => { const d = new Date(); d.setHours(d.getHours() >= 19 ? 24 + 19 : 19, 0, 0, 0); return d; };
const localInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/**
 * Open a lobby. Step 1 – the rules (template picker, then tweak), step 2 – game, seats, languages, when, a line about it.
 * seed: what the search or "Find a partner" already said ({ game_id, mode, lang, style, title, seats, rules_text }).
 */
export function LobbyForm({ seed = {}, onClose, onOpened, signedIn = true }) {
  const { toast, status } = useApp();
  const appVersion = appVersionOf(status);
  const games = useMemo(() => (catalog().games || []).filter((g) => !g.variantOf), []);
  const [step, setStep] = useState(1);
  const [f, setF] = useState(() => ({
    title: seed.title || '', game_id: seed.game_id && games.some((g) => g.id === seed.game_id) ? seed.game_id : '', game: seed.game || '',
    mode: ['soullink', 'nuzlocke', 'together'].includes(seed.mode) ? seed.mode : 'soullink', seats: Math.max(2, Math.min(4, Number(seed.seats) || 2)),
    langs: seed.lang ? [seed.lang] : [LOBBY_LANGS.includes(currentLang()) ? currentLang() : 'en'], style: seed.style === 'hardcore' ? 'hardcore' : 'chill',
    start: localInput(tomorrowEvening()), useStart: true, repeat: [], schedule_text: '', rules_text: seed.rules_text || '',
  }));
  const [tpl, setTpl] = useState(null); // { template, fit }
  const [keys, setKeys] = useState({});
  const [tweak, setTweak] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const pick = (template, fit) => {
    setTpl(template ? { template, fit } : null);
    setKeys(template ? { ...(fit?.keys || template.keys || {}) } : {});
    if (template?.mode === 'nuzlocke' || template?.mode === 'soullink') set({ mode: template.mode });
    if (template?.game_id && !f.game_id) set({ game_id: template.game_id });
  };
  const changed = !!tpl && differsFrom(tpl.fit?.keys || tpl.template.keys, tpl.template.modes, keys, tpl.fit?.modes || tpl.template.modes);
  const gameName = f.game_id ? gameLabel(f.game_id) : f.game.trim();
  const canOpen = f.title.trim() && gameName && f.langs.length;
  const submit = async () => {
    if (!canOpen || busy) return;
    setBusy(true);
    setErr(null);
    const startAt = f.useStart && f.start ? new Date(f.start) : null;
    const body = {
      title: f.title.trim().slice(0, 60), game: gameName.slice(0, 60), ...(f.game_id ? { game_id: f.game_id } : {}), mode: f.mode, seats: f.mode === 'nuzlocke' ? 2 : f.seats,
      langs: f.langs.slice(0, 3), tz_offset: localOffset(), style: f.style, ...(startAt && !Number.isNaN(+startAt) ? { start_at: startAt.toISOString() } : {}),
      ...(f.repeat.length ? { repeat_days: [...f.repeat].sort() } : {}), ...(f.schedule_text.trim() ? { schedule_text: f.schedule_text.trim().slice(0, 100) } : {}),
      rules: { ...(tpl ? { template_id: tpl.template.id } : {}), keys, modes: tpl?.fit?.modes || [] }, ...(f.rules_text.trim() ? { rules_text: f.rules_text.trim().slice(0, 300) } : {}),
    };
    try {
      const r = await hub('POST', '/lobbies', body);
      // under 16 the lobby stays in souldew (no #lfg post, no private Discord thread) – the service says so with discord_mirror
      const offDiscord = lobbyOnDiscord(r?.lobby) === false;
      toast({ kind: 'ok', title: t('hub.lb.opened', 'Your lobby is open'), text: offDiscord ? t('hub.lb.openedTextApp', 'It shows up here under Find players – not on Discord, while you’re under 16.') : t('hub.lb.openedText', 'It shows up here and in #lfg on the souldew Discord.') });
      onOpened?.(r?.lobby || null);
    } catch (e) {
      setErr(hubErrorText(e));
      setBusy(false);
    }
  };
  const toggleLang = (code) => set({ langs: f.langs.includes(code) ? f.langs.filter((x) => x !== code) : [...f.langs, code].slice(0, 3) });
  const toggleDay = (d) => set({ repeat: f.repeat.includes(d) ? f.repeat.filter((x) => x !== d) : [...f.repeat, d] });
  const footer = step === 1
    ? html`<span class="small muted grow">${t('hub.lb.step1', 'Step 1 of 2 · Rules')}</span><button type="button" class="btn ghost" onClick=${onClose}>${t('common.cancel', 'Cancel')}</button>
        <button type="button" class="btn primary" onClick=${() => setStep(2)}>${t('hub.next', 'Next')}</button>`
    : html`<span class="small muted grow">${t('hub.lb.step2', 'Step 2 of 2 · Who & when')}</span><button type="button" class="btn ghost" onClick=${() => setStep(1)}>${t('hub.back', 'Back')}</button>
        <button type="button" class="btn primary" disabled=${!canOpen || busy} onClick=${submit}>${busy ? t('hub.lb.opening', 'Opening …') : t('hub.lb.open', 'Open the lobby')}</button>`;
  return html`<${Modal} open wide onClose=${onClose} title=${t('hub.lb.openTitle', 'Open a lobby')} footer=${footer}>
    ${step === 1 ? html`<div class="stack">
      <p class="small muted">${t('hub.lb.rulesFirst', 'Start with the rules – the people who join see all of them before they decide, and the wizard opens with exactly these.')}</p>
      <div class="field"><span id="hb-lf-mode">${t('hub.lb.kind', 'Kind of run')}</span><div class="seg small" role="radiogroup" aria-labelledby="hb-lf-mode">
        ${['soullink', 'nuzlocke', 'together'].map((m) => html`<button type="button" role="radio" aria-checked=${f.mode === m} class=${f.mode === m ? 'on' : ''} onClick=${() => set({ mode: m })}>${modeName(m)}</button>`)}</div></div>
      <${TemplatePicker} mode=${f.mode} gameId=${f.game_id} picked=${tpl?.template || null} onPick=${pick} appVersion=${appVersion} signedIn=${signedIn} />
      ${tpl && html`<div class="panel hb-panel-tight stack-s hb-picked">
        <div class="row tight"><${TemplateTag} rules=${{ template: tpl.template, changed }} /><span class="spacer"></span>
          <button type="button" class="btn ghost small" aria-expanded=${tweak} onClick=${() => setTweak(!tweak)}>${tweak ? t('hub.lb.doneTweak', 'Done') : t('hub.lb.tweak', 'Tweak the rules')}</button></div>
        <span class="small">${rulesSummary(keys, tpl.fit?.modes, t).join(' · ') || t('hub.tpl.defaultsShort', 'Standard rules')}</span>
        ${tpl.fit?.skipped?.length > 0 && html`<ul class="hb-skips small">${tpl.fit.skipped.map((s) => html`<li>${skippedText(s, t, ruleLabel)}</li>`)}</ul>`}
        ${tweak && f.mode !== 'together' && html`<${RulesEditor} mode=${f.mode} keys=${keys} onChange=${setKeys} />`}
      </div>`}
    </div>` : html`<div class="stack">
      <label class="field"><span>${t('hub.lb.titleLabel', 'A title')}</span><input type="text" maxlength="60" value=${f.title} data-pad-first placeholder=${t('hub.lb.titlePh', 'Emerald SoulLink – chill evenings')} onInput=${(e) => set({ title: e.target.value })} /></label>
      <div class="grid-2">
        <label class="field"><span>${t('hub.lb.game', 'Game')}</span><select value=${f.game_id} onChange=${(e) => set({ game_id: e.target.value })}>
          <option value="">${t('hub.lb.otherGame', 'Another game or a ROM hack …')}</option>${games.map((g) => html`<option value=${g.id}>${gameLabel(g.id)}</option>`)}</select>
          ${!f.game_id && html`<input type="text" maxlength="60" value=${f.game} placeholder=${t('hub.lb.gamePh', 'Which game?')} aria-label=${t('hub.lb.gamePh', 'Which game?')} onInput=${(e) => set({ game: e.target.value })} />`}</label>
        ${f.mode !== 'nuzlocke' && html`<div class="field"><span id="hb-lf-seats">${t('hub.lb.players', 'Players')}</span><div class="seg small" role="radiogroup" aria-labelledby="hb-lf-seats">
          ${[2, 3, 4].map((n) => html`<button type="button" role="radio" aria-checked=${f.seats === n} class=${f.seats === n ? 'on' : ''} onClick=${() => set({ seats: n })}>${n}</button>`)}</div></div>`}
      </div>
      <div class="grid-2">
        <div class="field"><span id="hb-lf-style">${t('hub.lb.style', 'Playstyle')}</span><div class="seg small" role="radiogroup" aria-labelledby="hb-lf-style">
          ${['chill', 'hardcore'].map((s) => html`<button type="button" role="radio" aria-checked=${f.style === s} class=${f.style === s ? 'on' : ''} onClick=${() => set({ style: s })}>${s === 'hardcore' ? t('hub.lb.hardcore', 'Hardcore') : t('hub.lb.chill', 'Chill')}</button>`)}</div></div>
        <div class="field"><span id="hb-lf-langs">${t('hub.lb.languages', 'Languages (up to 3)')}</span><div class="hb-chips" role="group" aria-labelledby="hb-lf-langs">
          ${LOBBY_LANGS.map((c) => html`<button type="button" class=${`chip hb-chip-btn ${f.langs.includes(c) ? 'on' : ''}`} aria-pressed=${f.langs.includes(c)} onClick=${() => toggleLang(c)}>${langName(c)}</button>`)}</div></div>
      </div>
      <div class="grid-2">
        <label class="field"><span>${t('hub.lb.startLabel', 'First session ({tz})', { tz: tzLabel(localOffset()) })}</span>
          <input type="datetime-local" value=${f.start} disabled=${!f.useStart} onInput=${(e) => set({ start: e.target.value })} />
          <label class="small hb-inline-check"><input type="checkbox" checked=${!f.useStart} onChange=${(e) => set({ useStart: !e.target.checked })} />${t('hub.lb.noStart', 'No fixed start')}</label></label>
        <div class="field"><span id="hb-lf-days">${t('hub.lb.repeat', 'Then every')}</span><div class="hb-chips" role="group" aria-labelledby="hb-lf-days">
          ${[1, 2, 3, 4, 5, 6, 0].map((d) => html`<button type="button" class=${`chip hb-chip-btn ${f.repeat.includes(d) ? 'on' : ''}`} aria-pressed=${f.repeat.includes(d)} onClick=${() => toggleDay(d)}>${dayName(d)}</button>`)}</div>
          <input type="text" maxlength="100" value=${f.schedule_text} placeholder=${t('hub.lb.schedulePh', 'or in words: “weekends, after 18:00”')} aria-label=${t('hub.lb.scheduleLabel', 'When, in words')} onInput=${(e) => set({ schedule_text: e.target.value })} /></div>
      </div>
      <label class="field"><span>${t('hub.lb.about', 'A line about it (optional)')}</span><textarea rows="2" maxlength="300" value=${f.rules_text} placeholder=${t('hub.lb.aboutPh', 'Relaxed runs, lots of chatting. Voice optional.')} onInput=${(e) => set({ rules_text: e.target.value })}></textarea>
        <span class="small muted">${t('hub.lb.aboutHint', 'No links or contact details – people reach you through the lobby.')}</span></label>
      ${err && html`<p class="warning small" role="alert">${err}</p>`}
    </div>`}
  <//>`;
}

// ---- the tab -----------------------------------------------------------------------------------------------------

const KEY_LABEL = () => ({ game_id: t('hub.qs.game', 'Game'), mode: t('hub.qs.mode', 'Mode'), lang: t('hub.qs.language', 'Language'), when: t('hub.qs.when', 'When'), style: t('hub.qs.style', 'Style') });
const valueText = (k, v) => (k === 'game_id' ? gameLabel(v) : k === 'mode' ? modeName(v) : k === 'lang' ? langName(v)
  : k === 'when' ? ({ tonight: t('hub.qs.tonight', 'Tonight'), week: t('hub.qs.week', 'This week'), any: t('hub.qs.any', 'Any time') }[v] || v)
    : v === 'hardcore' ? t('hub.lb.hardcore', 'Hardcore') : t('hub.lb.chill', 'Chill'));

export function PlayersTab({ params = {}, me, prefill, go }) {
  const games = catalog().games || [];
  const [text, setText] = useState(params.q || '');
  const [filters, setFilters] = useState(() => parseFindQuery(params.q || '', { games }));
  const [style, setStyle] = useState(() => filters.style || 'any');
  const [sugg, setSugg] = useState(false);
  const [form, setForm] = useState(() => (params.open ? { seed: seedFrom(prefill, filters) } : null));
  const input = useRef(null);
  const query = withQuery('/lobbies', { ...lobbyQuery({ ...filters, style: null }, style) });
  const lobbies = useHub(query, { every: 30000, enabled: !params.lobby });
  useEffect(() => { if (params.open && !form) setForm({ seed: seedFrom(prefill, filters) }); }, [params.open, params.prefill]);
  useEffect(() => {
    const id = setTimeout(() => setFilters(parseFindQuery(text, { games })), 450);
    return () => clearTimeout(id);
  }, [text]);
  const ageBand = me?.settings?.age_band || null;
  if (params.lobby) return html`<${LobbyDetail} id=${params.lobby} ageBand=${ageBand} onBack=${() => go('players', { q: text || undefined })} />`;
  const submit = (e) => { e?.preventDefault?.(); setFilters(parseFindQuery(text, { games })); setSugg(false); };
  const drop = (k) => { if (k === 'style') setStyle('any'); setFilters((p) => ({ ...p, [k]: null })); };
  const list = lobbies.data?.lobbies || [];
  const chips = ['game_id', 'mode', 'lang', 'when'].filter((k) => filters[k]);
  const labels = KEY_LABEL();
  const variant = (patch) => { setFilters((p) => ({ ...p, ...patch })); setSugg(false); };
  return html`<div class="hb-find">
    <div class="stack-s">
      <form class=${`hb-qs big ${sugg ? 'open' : ''}`} role="search" onSubmit=${submit}
        onfocusout=${(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSugg(false); }} onKeyDown=${(e) => { if (e.key === 'Escape' && sugg) { e.preventDefault(); e.stopPropagation(); setSugg(false); } }}>
        <${HubIcon} name="search" size=${16} />
        <input ref=${input} type="search" value=${text} data-pad-first placeholder=${t('hub.qs.placeholder', 'Find players – “Emerald SoulLink, German, tonight”')} aria-label=${t('hub.qs.label', 'Find players')}
          aria-expanded=${sugg} aria-controls="hb-sugg" onFocus=${() => setSugg(true)} onInput=${(e) => { setText(e.target.value); setSugg(true); }} />
        <span class="kbd" aria-hidden="true">/</span>
        ${sugg && !isEmptyQuery(parseFindQuery(text, { games })) && html`<div class="hb-sugg" id="hb-sugg">
          <button type="button" onClick=${submit}><${HubIcon} name="search" size=${14} /><span>${chipLine(parseFindQuery(text, { games }))}</span><small>${t('hub.qs.search', 'Search')}</small></button>
          ${filters.lang && html`<button type="button" onClick=${() => variant({ lang: null })}><${HubIcon} name="globe" size=${14} /><span>${chipLine({ ...filters, lang: null })} · <span class="hb-dim">${t('hub.qs.anyLang', 'any language')}</span></span><small></small></button>`}
          ${filters.when === 'tonight' && html`<button type="button" onClick=${() => variant({ when: 'week' })}><${HubIcon} name="cal" size=${14} /><span>${chipLine({ ...filters, when: null })} · <span class="hb-dim">${t('hub.qs.week', 'This week')}</span></span><small></small></button>`}
          <h4>${t('hub.qs.nobody', 'Nobody fits?')}</h4>
          <button type="button" onClick=${() => { setSugg(false); setForm({ seed: seedFrom(null, parseFindQuery(text, { games })) }); }}><${HubIcon} name="plus" size=${14} /><span>${t('hub.qs.openOwn', 'Open your own lobby with these settings')}</span><small>${t('hub.qs.alsoLfg', 'also posts to #lfg')}</small></button>
        </div>`}
      </form>
      <div class="hb-tokens"><span class="small muted">${t('hub.qs.lookingFor', 'Looking for')}</span>
        ${chips.length ? chips.map((k) => html`<span class="hb-token" key=${k}><span class="hb-dim">${labels[k]}</span>${valueText(k, filters[k])}
          <button type="button" aria-label=${t('hub.qs.remove', 'Remove {what}', { what: valueText(k, filters[k]) })} onClick=${() => drop(k)}><${Icon} name="close" size=${10} /></button></span>`)
          : html`<span class="small faint">${t('hub.qs.anything', 'anything – type above to narrow it down')}</span>`}
        ${filters.rest && html`<span class="hb-token hb-token-rest" title=${t('hub.qs.restHint', 'Words the search didn’t understand – they don’t filter')}><span class="hb-dim">${t('hub.qs.words', 'Words')}</span>${filters.rest}</span>`}
        <span class="spacer"></span>
        <div class="seg small" role="radiogroup" aria-label=${t('hub.lb.style', 'Playstyle')}>${[['any', t('hub.lb.any', 'Any')], ['chill', t('hub.lb.chill', 'Chill')], ['hardcore', t('hub.lb.hardcore', 'Hardcore')]].map(([id, label]) => html`<button type="button" role="radio" aria-checked=${style === id} class=${style === id ? 'on' : ''} onClick=${() => setStyle(id)}>${label}</button>`)}</div>
      </div>
    </div>
    <div class="stack">
      <div class="row"><span class="small muted grow" role="status">${lobbies.data ? [t('hub.lb.matchN', '{count} lobby matches|{count} lobbies match', { count: list.length }), lobbies.data.other_langs > 0 && filters.lang ? t('hub.lb.otherLangsN', '{count} more in other languages|{count} more in other languages', { count: lobbies.data.other_langs }) : ''].filter(Boolean).join(' · ') : ''}</span>
        <button type="button" class="btn" onClick=${() => setForm({ seed: seedFrom(null, filters) })}><${HubIcon} name="plus" size=${14} />${t('hub.lb.openA', 'Open a lobby')}</button></div>
      ${lobbies.loading && !lobbies.data ? html`<${HubState} />` : lobbies.error && !lobbies.data ? html`<${HubState} kind="error" error=${lobbies.error} onRetry=${lobbies.reload} />`
        : list.length ? html`<${Board} lobbies=${list} matchText=${chips.length > 0} onOpen=${(l) => go('players', { lobby: l.id, q: text || undefined })} />`
          : html`<${Empty} icon="search" title=${t('hub.lb.none', 'No lobby fits yet')} text=${t('hub.lb.noneText', 'Open your own with these settings – it shows up here and in #lfg, and you get a ping when someone joins.')}>
              <button type="button" class="btn small primary" onClick=${() => setForm({ seed: seedFrom(null, filters) })}>${t('hub.lb.openA', 'Open a lobby')}</button><//>`}
      <p class="hb-note"><${Icon} name="discord" size=${14} /><span>${t('hub.lb.footnote', 'Lobbies show up in #lfg on the souldew Discord as well, and Discord posts show up here. Joining opens the new-run wizard with the lobby’s rules filled in.')}</span></p>
    </div>
    ${form && html`<${LobbyForm} seed=${form.seed} onClose=${() => setForm(null)} onOpened=${(l) => { setForm(null); if (l?.id) go('players', { lobby: l.id }); else lobbies.reload(); }} />`}
  </div>`;
}

/** "Emerald · SoulLink · Deutsch · Tonight" for a suggestion row. */
function chipLine(p) {
  return ['game_id', 'mode', 'lang', 'when', 'style'].filter((k) => p[k]).map((k) => valueText(k, p[k])).join(' · ') || p.rest || '';
}

/** The lobby form's start from the search filters, or from "Find a partner" (its game, partners, rules in words). */
function seedFrom(prefill, filters = {}) {
  const p = prefill && typeof prefill === 'object' ? prefill : {};
  const games = catalog().games || [];
  const byName = p.game ? parseFindQuery(String(p.game), { games }).game_id : null;
  return {
    game_id: p.game_id || byName || filters.game_id || '', game: typeof p.game === 'string' ? p.game : '',
    mode: p.mode || filters.mode || 'soullink', lang: p.lang || filters.lang || null, style: p.style || filters.style || null,
    seats: p.seats || (Number.isFinite(Number(p.partners)) ? Number(p.partners) + 1 : null), title: p.title || '', rules_text: typeof p.rules === 'string' ? p.rules : p.rules_text || '',
  };
}
