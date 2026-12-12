import { html, useState, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { useApp, Modal, Led } from '../lib/ui.mjs';
import { Icon } from '../lib/icons.mjs';
import { t, ago, currentLang } from '../lib/i18n.mjs';
import { api } from '../lib/api.mjs';
import { buildLogText, serverErrorText, javaCrashText } from '../lib/errors.mjs';
import { diag } from '../lib/diag.mjs';
import { catalog, gameById, hackById, gameTitle, patchLabel, patchFits, patchDiag, genFromSystem } from '../lib/data.mjs';
import { PRESETS, DEFAULT_VALUES, localizeRandomizer, randomSeed, sameSettings, withDefaults, fieldActive, fieldEnabled, forGen, buildValues, lockedOptions, valuesForGame } from '/shared/randomizer-options.mjs';
import { Cart, coverOf } from './library.mjs';
import { RestartModal } from './restart.mjs';
import { mySlotIn } from '../lib/restart.mjs';
import { numberedName, baseRomsFor, needsIdenticalRom, pairJoin, joinGameId, isHackRun, ownWorldJoin, sharedSeedOf } from '/shared/restart.mjs';
import { pairMate } from '/shared/pair-titles.mjs';
import { ALL_SLOTS, slotsOf, runMode, runSection, othersOf, defaultRunName } from '/shared/slots.mjs';
import { NewTogether, TogetherJoinStep, TogetherBoard, TogetherIntro } from './playtogether.mjs';
import { NUZLOCKE_RULES, joinNames, shinyNote } from '../lib/run.mjs';
import { NEW_RUN_RULES, MODE_DEFAULTS } from '/shared/rules.mjs';
import { ChallengeModes } from './modes.mjs';
import { withModeRules, bossModeAvailable, MODE_RULE_KEYS } from '/shared/modes.mjs';
import { suggestSlot } from '../lib/invitecode.mjs';
import { Board, InviteBody } from './board.mjs';
import { JoinCode } from './invitecode.mjs';
import { NuzlockeRules, TypeHelpRule, SoulLinkRules, SoulLinkAuto, RulesSummary, BallsRule, LinkRules, GiftRule, RaidRules } from './nuzrules.mjs';
import { RAID_SYSTEMS } from '/shared/live/raidhp.mjs';
import { linkUnavailable } from '/shared/link.mjs';
import { soulLinkRulesFrom, hostSlotOf } from '/shared/hostrules.mjs';
import { rulesWithDefaults } from '/shared/rules.mjs';
import { useAccount, useFriends } from '../lib/account.mjs';
import { acceptInvite } from '../lib/friendinvite.mjs';
import { FindPartnerLink } from './findpartner.mjs';
import { FirstSteps } from './firststeps.mjs';
import { IntroSaveOption, useIntroSave } from './introsave.mjs';
import { SHINY_RATES, NORMAL_RATE, MIN_RATE, cleanShiny, shinyOdds, shinyNeedsHigh } from '/shared/shiny.mjs';
import { applyTemplate, templateFromRules, differsFrom, rulesSummary } from '/shared/ruletemplates.mjs';
import { soulLinkDefaults } from '/shared/hostrules.mjs';
import { hasClock } from '/shared/clock.mjs';
import { familyOfGame } from '/shared/savefile.mjs';
import { prefillFor } from '../lib/hubprefill.mjs';
import { useTemplate } from '../lib/mytemplates.mjs';
import { TemplateBar } from './templatebar.mjs';

/**
 * The SoulLink and the Nuzlocke section – one view, two modes (route `soullink` / `nuzlocke`):
 *   no params        → the overview of that mode's runs (never straight into the last board)
 *   ?run=<id>        → that run's board
 *   ?new=<gameId>[&hack=<hackId>][&rom=<library ROM id>] → the new-run wizard of that mode (`new=` with no game: pick
 *   one; `rom=` starts with that ROM – a ROM marked as a hack the catalog doesn't know)
 *   ?new=&from=<id>  → a new attempt of a run, in the mode of that run
 *   ?join=1          → join a SoulLink with a code (SoulLink only)
 *   ?new=…&prefill=<key> → the wizard filled from the Community Hub (a lobby, a template, the weekly challenge –
 *   web/lib/hubprefill.mjs)
 * A run opened under the other mode's route (old links, restarts, the board's "Play" round trip) moves to its own
 * section in place.
 */
export function SoulLinkView({ mode = 'soullink' }) {
  const { route, runId, setRunId, manifest, missingRun, navigate } = useApp();
  const p = route.params;
  useEffect(() => {
    if (p.run && p.run !== runId) setRunId(p.run);
  }, [p.run]);
  // (`home`: the board's "All runs" – the overview of the section the open run belongs to)
  // (a Play together lives in the SoulLink section: runSection)
  const own = useOwnSection(mode, p.join !== undefined || p.together !== undefined ? 'soullink'
    : p.home !== undefined && !p.run ? manifest && runSection(manifest)
      : p.run && p.new === undefined && manifest?.id === p.run ? runSection(manifest) : null);
  if (!own) return null;
  if (p.together !== undefined) return html`<${NewTogether} key=${p.rom || 'together'} romPick=${p.rom || null} />`;
  if (p.new !== undefined && p.from) return html`<${RestartRun} key=${p.from} from=${p.from} mode=${mode} />`;
  if (p.new !== undefined) {
    // from the hub: a lobby's, template's or challenge's game – a ROM hack by its base game
    const pf = prefillFor(p.prefill);
    const pfHack = pf?.gameId ? hackById(pf.gameId) : null;
    return html`<${NewRun} key=${`${mode}:${p.prefill || ''}`} mode=${mode} gameId=${pfHack ? pfHack.baseGameId : p.new} hackId=${p.hack || pfHack?.id} patchPick=${p.patch} romPick=${p.rom}
      friendPick=${p.friend} prefill=${pf} />`;
  }
  if (p.join !== undefined) return html`<${JoinRun} />`;
  if (!p.run) return html`<${RunsHome} key=${mode} mode=${mode} />`;
  if (!manifest && missingRun === p.run) {
    return html`<div class="panel empty-state"><${Icon} name=${mode === 'nuzlocke' ? 'ball' : 'link'} size=${56} /><h2>${mode === 'nuzlocke' ? t('runs.notFoundSolo', 'Nuzlocke not found') : t('runs.notFound', 'SoulLink not found')}</h2>
      <p class="muted">${t('runs.notFoundText', 'This run doesn’t exist anymore – it may have been deleted.')}</p>
      <button class="btn primary" onClick=${() => navigate(mode)}>${mode === 'nuzlocke' ? t('runs.toListSolo', 'All Nuzlockes') : t('runs.toList', 'All SoulLink runs')}</button></div>`;
  }
  if (!manifest || manifest.id !== p.run) return html`<div class="empty-state"><p class="muted">${t('common.loading', 'Loading …')}</p></div>`;
  if (!Object.keys(manifest.outputs || {}).length && manifest.imported) return html`<${JoinRun} />`;
  return runMode(manifest) === 'together' ? html`<${TogetherBoard} />` : html`<${Board} />`;
}

export const NuzlockeView = () => html`<${SoulLinkView} mode="nuzlocke" />`;

/** want: the section a run (or page) belongs to. Elsewhere → the same address under that section, without a new
 * history entry (Back must not land on the redirect again). Returns whether this view is the right one. */
function useOwnSection(mode, want) {
  const wrong = !!want && want !== mode;
  useEffect(() => {
    if (wrong) location.replace(location.hash.replace(/^#\/[a-z]+/, `#/${want}`));
  }, [wrong, want]);
  return !wrong;
}

// ---- run lists ------------------------------------------------------------------------
const LIVE_MS = 120000;
export const runState = (r) => r.summary?.status?.state || 'active';
export const stateLabel = (s) => ({ active: t('runs.stActive', 'active'), failed: t('runs.stFailed', 'failed'), won: t('runs.stWon', 'won'), ended: t('runs.stEnded', 'ended') }[s] || s);

/** Run lists show live dots → refresh the status (summaries) while a list is on screen. */
export function useStatusPoll() {
  const { reloadStatus } = useApp();
  useEffect(() => {
    reloadStatus();
    const id = setInterval(reloadStatus, 30000);
    return () => clearInterval(id);
  }, []);
}

/** Players live in a run: recent live:<slot> timestamps; for the open run the doc + link are fresher. */
function liveOf(r, { runId, doc, me, onlineSlots }) {
  const cur = r.id === runId && doc ? doc : null;
  return slotsOf(r).map((s) => {
    const at = cur ? cur.get(`live:${s}`)?.at : r.summary?.live?.[s];
    const playing = !!at && Date.now() - at < LIVE_MS;
    const online = !!cur && s !== me && !!onlineSlots?.has(s);
    const name = (cur && cur.get(`player:${s}`)?.name) || r.summary?.names?.[s] || r.players?.[s]?.name || s.toUpperCase();
    return playing || online ? { slot: s, name, playing } : null;
  }).filter(Boolean);
}

/** "Nuzlocke" / "SoulLink · 3" – how a run is played, for lists. */
export const modeLabel = (r) => (runMode(r) === 'nuzlocke' ? t('runs.modeSolo', 'Solo Nuzlocke')
  : runMode(r) === 'together' ? t('pt.modeShort', 'Play together · {n}', { n: slotsOf(r).length })
    : t('runs.modeLink', 'SoulLink · {n}', { n: slotsOf(r).length }));

function RunCaption({ r }) {
  const app = useApp();
  const st = runState(r);
  const s = r.summary || {};
  const who = slotsOf(r).map((x) => r.summary?.names?.[x] || r.players?.[x]?.name || x.toUpperCase()).join(', ');
  return html`<div class="run-cap">
    <span class="tiny muted ellipsis" title=${who}><b>${modeLabel(r)}</b> · ${who}</span>
    ${runMode(r) === 'together' ? null : html`<div class="row tight"><span class=${`chip run-st ${st}`}>${stateLabel(st)}</span>
      <span class="tiny muted"><b class="alive-t">${s.alive || 0}</b> ${t('board.alive', 'alive')} · <b class="dead-t">${s.dead || 0}</b> ${t('board.dead', 'dead')}</span></div>`}
    ${liveOf(r, app).map((x) => html`<span class="tiny live-tag"><${Led} on color="green" blink=${!x.playing} />${x.playing ? t('runs.live', '{name} live', { name: x.name }) : t('runs.online', '{name} online', { name: x.name })}</span>`)}
  </div>`;
}

/** Cartridge + status caption + a small menu (restart / delete); actions: buttons under the caption. */
export function RunCard({ r, sub, onOpen, actions }) {
  const { library, setRunId, navigate } = useApp();
  // a SoulLink with partners restarts from its own page: only there is its live document open, which tells the
  // others that a new attempt is being built (otherwise two players could each build one – issue #6)
  const restartHere = () => {
    if (runMode(r) === 'soullink' && slotsOf(r).length > 1) {
      setRunId(r.id);
      navigate('soullink', { run: r.id, restart: '1' });
    } else setRestart(true);
  };
  const [menu, setMenu] = useState(false);
  const [del, setDel] = useState(false);
  const [restart, setRestart] = useState(false);
  const g = gameById(r.game?.id);
  const h = r.game?.hackId ? hackById(r.game.hackId) : null;
  const st = runState(r);
  // the menu closes when the pointer leaves the card or the keyboard focus leaves the menu
  return html`<div class=${`run-card ${st}`} onMouseLeave=${() => setMenu(false)} onKeyDown=${(e) => e.key === 'Escape' && setMenu(false)}
    onfocusout=${(e) => menu && !(e.currentTarget.contains(e.relatedTarget) && e.relatedTarget.closest('.run-menu, .run-menu-btn')) && setMenu(false)}>
    <${Cart} title=${r.name || (h ? h.name : g ? gameTitle(g) : r.game?.title) || t('runs.untitled', 'Run')} sub=${sub ?? (h ? h.name : g ? gameTitle(g) : r.game?.title || '')} cover=${coverOf(library, { gameId: r.game?.id, hackId: r.game?.hackId })}
      color=${h?.color || g?.color} system=${r.game?.system} hack=${!!h} missing=${st !== 'active'} owned=${st === 'active'} onClick=${onOpen} />
    <button class="run-menu-btn" aria-haspopup="menu" aria-expanded=${menu} aria-label=${t('runs.menu', 'Run options')} onClick=${() => setMenu(!menu)}>⋯</button>
    ${menu && html`<div class="run-menu" role="menu">
      ${st !== 'active' && html`<button role="menuitem" onClick=${() => { setMenu(false); restartHere(); }}><${Icon} name="reset" size=${14} />${t('runs.restart', 'New attempt …')}</button>`}
      <button role="menuitem" class="danger" onClick=${() => { setMenu(false); setDel(true); }}><${Icon} name="close" size=${14} />${t('runs.delete', 'Delete run')}</button>
    </div>`}
    <${RunCaption} r=${r} />
    ${actions && html`<div class="run-actions">${actions}</div>`}
    ${del && html`<${DeleteRunModal} r=${r} onClose=${() => setDel(false)} />`}
    ${restart && html`<${RestartModal} r=${r} onClose=${() => setRestart(false)} />`}
  </div>`;
}

export function DeleteRunModal({ r, onClose }) {
  const { runId, setRunId, reloadStatus, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/runs/${r.id}`, { method: 'DELETE', headers: { 'x-soullink': '1' } });
      if (!res.ok) throw new Error(serverErrorText((await res.json().catch(() => null)) || {}, res.status));
      try { localStorage.removeItem(`sl-doc-${r.id}`); } catch { /* private mode */ }
      if (r.id === runId) setRunId(null);
      await reloadStatus();
      toast({ kind: 'ok', title: t('runs.deleted', 'Run deleted'), text: r.name });
      onClose();
    } catch (e) {
      toast({ kind: 'death', title: t('runs.deleteFailed', 'Could not delete the run'), text: e.message });
      setBusy(false);
    }
  };
  return html`<${Modal} open=${true} onClose=${onClose} title=${t('runs.deleteTitle', 'Delete “{name}”?', { name: r.name })}
    footer=${html`<button class="btn ghost" onClick=${onClose}>${t('common.cancel', 'Cancel')}</button>
      <button class="btn danger" disabled=${busy} onClick=${go}>${t('runs.deleteConfirm', 'Delete run')}</button>`}>
    <p class="muted">${runMode(r) === 'together' ? t('pt.deleteText', 'This removes the run from this computer: its board, its log and the invite. Your game and its save stay – they belong to your library.')
      : t('runs.deleteText', 'This removes the run from this computer: the games built for it, the save files, the board with all encounters and deaths, and the invite.')}</p>
    <p class="small faint">${runMode(r) === 'nuzlocke' ? t('runs.deleteTrashSolo', 'The folder is moved to the trash folder inside the app data (runs/.trash) – you can restore it by hand.')
      : slotsOf(r).length > 2 ? t('runs.deleteTrashGroup', 'The folder is moved to the trash folder inside the app data (runs/.trash) – you can restore it by hand. The copies of the other players are not affected.')
        : t('runs.deleteTrash', 'The folder is moved to the trash folder inside the app data (runs/.trash) – you can restore it by hand. Your partner’s copy is not affected.')}</p>
  <//>`;
}

/** The record of one mode: how many runs, how they ended, losses, the best run so far. */
function RunStats({ runs, mode }) {
  if (!runs.length) return null;
  const n = (s) => runs.filter((r) => runState(r) === s).length;
  const deaths = runs.reduce((a, r) => a + (r.summary?.dead || 0), 0);
  const best = runs.map((r) => ({ r, badges: Math.max(0, ...Object.values(r.summary?.badges || {}).map((b) => b || 0)), alive: r.summary?.alive || 0 }))
    .sort((x, y) => y.badges - x.badges || y.alive - x.alive)[0];
  const stat = (v, label, cls = '') => html`<div class=${`stat center ${cls} ${v === 0 ? 'zero' : ''}`}><b>${v}</b><span>${label}</span></div>`;
  const vars = best && { name: best.r.name, mode: modeLabel(best.r), badges: best.badges, alive: best.alive };
  return html`<section class="panel run-stats" aria-label=${t('runs.statsAria', 'Your record')}>
    <div class="stat-strip">
      ${stat(runs.length, t('play.statRuns', 'runs'))}
      ${stat(n('active'), stateLabel('active'), 'alive')}
      ${stat(n('failed'), stateLabel('failed'), 'dead')}
      ${stat(n('won'), stateLabel('won'))}
      ${n('ended') > 0 && stat(n('ended'), stateLabel('ended'))}
      ${stat(deaths, t('play.statLosses', 'losses'), 'dead')}
    </div>
    ${best && (best.badges > 0 || best.alive > 0) && html`<p class="small muted">${mode === 'nuzlocke' ? t('runs.bestRunSolo', 'Best run: {name} – badges: {badges} · alive: {alive}', vars)
      : t('play.bestRun', 'Best run: {name} ({mode}) – badges: {badges} · alive: {alive}', vars)}</p>`}
  </section>`;
}

/** The game of a run of this section runs right now (full or in the corner): the way back to it. */
function RunningHere({ mode }) {
  const { session, status, navigate, closeSession } = useApp();
  const run = session?.target.runId && (status?.runs || []).find((r) => r.id === session.target.runId);
  if (!run || runSection(run) !== mode) return null;
  return html`<div class="panel row running-banner">
    <${Led} on color="green" /><span class="grow">${t('play.runningNow', 'Running now:')} <b>${session.target.label}</b></span>
    <button class="btn small primary" onClick=${() => navigate('play', session.target.params)}><${Icon} name="play" size=${14} />${t('play.backToGame', 'Back to the game')}</button>
    <button class="btn small ghost" onClick=${() => closeSession()}>${t('play.close', 'Close game')}</button>
  </div>`;
}

/** Overview of one mode (the SoulLink or the Nuzlocke section): record, running game, the runs, and how to start one. */
function RunsHome({ mode }) {
  const { status, navigate, setRunId, session, me, runId } = useApp();
  useStatusPoll();
  const solo = mode === 'nuzlocke';
  const all = (status?.runs || []).filter((r) => runMode(r) === mode);
  // still going first, then the one played last
  const when = (r) => r.summary?.lastPlayed || Date.parse(r.updatedAt) || 0;
  const runs = [...all].sort((a, b) => (runState(a) === 'active' ? 0 : 1) - (runState(b) === 'active' ? 0 : 1) || when(b) - when(a));
  // Play together lives in the SoulLink section: its own shelf, after the SoulLinks (views/playtogether.mjs)
  const togethers = solo ? [] : (status?.runs || []).filter((r) => runMode(r) === 'together').sort((a, b) => when(b) - when(a));
  const startTogether = () => navigate('soullink', { together: '' });
  const board = (r) => { setRunId(r.id); navigate(mode, { run: r.id }); };
  const actions = (r) => {
    const playing = session?.target.runId === r.id;
    // my game of the run: the open run knows my slot, other runs went by the slot stored for them
    const built = Object.keys(r.outputs || {}).length > 0 && (r.id !== runId || !!r.outputs?.[me]);
    if (!built) return html`<button class="btn small" onClick=${() => board(r)}>${solo ? t('runs.buildGame', 'Build your game') : t('runs.finishJoin', 'Finish joining')}</button>`;
    return html`${playing ? html`<button class="btn small primary" onClick=${() => navigate('play', session.target.params)}><${Icon} name="play" size=${14} />${t('play.backToGame', 'Back to the game')}</button>`
      : runState(r) === 'active' && html`<button class="btn small go" onClick=${() => navigate('play', { run: r.id })}><${Icon} name="play" size=${14} />${t('runs.continue', 'Continue')}</button>`}
      <button class="btn small ghost" onClick=${() => board(r)}>${t('runs.board', 'Board')}</button>`;
  };
  const newRun = () => navigate(mode, { new: '' });
  const hostBtn = (big) => html`<button class=${`btn primary ${big ? 'big' : ''}`} onClick=${newRun}><${Icon} name="plus" size=${16} />${solo ? t('runs.newSolo', 'New Nuzlocke') : t('runs.hostLink', 'Host new SoulLink')}</button>`;
  const joinBtn = (big) => html`<button class=${`btn ${big ? 'big' : ''}`} onClick=${() => navigate('soullink', { join: 1 })}><${Icon} name="load" size=${16} />${t('runs.joinCode', 'Join with code')}</button>`;
  return html`<div class="stack-l">
    <div class="topbar"><div class="stack-s" style="gap:2px; margin-right:auto"><h1>${solo ? t('nav.nuzlocke', 'Nuzlocke') : t('nav.soullink', 'SoulLink')}</h1>
        <span class="small muted">${solo ? t('runs.leadSolo', 'Solo runs – just you against the game, tracked live.') : t('runs.leadLink', 'Runs for 2–4 players – the catches of each area are linked.')}</span></div>
      ${(runs.length > 0 || togethers.length > 0) && html`<div class="row">${!solo && joinBtn(false)}
        ${!solo && html`<button class="btn" onClick=${startTogether}><${Icon} name="friends" size=${16} />${t('pt.start', 'Play together')}</button>`}${hostBtn(false)}</div>`}</div>
    <${FirstSteps} mode=${mode} />
    <${RunningHere} mode=${mode} />
    <${RunStats} runs=${all} mode=${mode} />
    ${runs.length > 0 && html`<section class="stack"><h2>${solo ? t('runs.yourSolos', 'Your Nuzlockes') : t('runs.yourLinks', 'Your SoulLinks')}</h2><div class="shelf">
      ${runs.map((r) => {
        const g = gameById(r.game?.id);
        const h = r.game?.hackId ? hackById(r.game.hackId) : null;
        return html`<${RunCard} key=${r.id} r=${r} sub=${[h ? h.name : g ? gameTitle(g) : r.game?.title, ago(when(r))].filter(Boolean).join(' · ')}
          onOpen=${() => board(r)} actions=${actions(r)} />`;
      })}
    </div></section>`}
    ${togethers.length > 0 && html`<section class="stack"><h2>${t('pt.yourRuns', 'Playing together')}</h2><div class="shelf">
      ${togethers.map((r) => html`<${RunCard} key=${r.id} r=${r} sub=${[t('pt.title', 'Play together'), ago(when(r))].join(' · ')} onOpen=${() => board(r)} actions=${actions(r)} />`)}
    </div></section>`}
    ${runs.length === 0 && (solo ? html`<div class="grid-2 entry-choices">
      <section class="panel entry host">
        <div class="row nowrap"><${Icon} name="plus" size=${28} /><h2>${t('runs.soloTitle', 'Start a Nuzlocke')}</h2></div>
        <p class="muted">${t('runs.soloText', 'Just you and the game – no invite, no partner. The app tracks catches and deaths live while you play.')}</p>
        <ol class="small muted steps">
          <li>${t('runs.host1', 'Pick the game, ROM hack and randomizer settings')}</li>
          <li>${t('runs.solo2', 'Choose the rules – Classic, Hardcore or your own')}</li>
          <li>${t('runs.solo3', 'The app builds your game – start playing')}</li>
        </ol>
        ${hostBtn(true)}
      </section>
      <section class="panel entry rules">
        <div class="row nowrap"><${Icon} name="grave" size=${28} /><h2>${t('runs.soloRulesTitle', 'The rules in short')}</h2></div>
        <ul class="small muted steps">
          <li>${t('runs.soloRule1', 'Only the first Pokémon you meet in each area counts.')}</li>
          <li>${t('runs.soloRule2', 'Fainted means dead – it goes to the graveyard.')}</li>
          <li>${t('runs.soloRule3', 'A blackout ends the run. Each rule can be changed when you start.')}</li>
        </ul>
      </section>
    </div>` : html`<div class="grid-2 entry-choices">
      <section class="panel entry host">
        <div class="row nowrap"><${Icon} name="plus" size=${28} /><h2>${t('runs.hostTitleLink', 'Host a new SoulLink')}</h2></div>
        <p class="muted">${t('runs.hostTextLink', 'A SoulLink for 2–4 players: you set it up and invite the others with a code.')}</p>
        <ol class="small muted steps">
          <li>${t('runs.host1', 'Pick the game, ROM hack and randomizer settings')}</li>
          <li>${t('runs.host2Link', 'The app builds the games – for everyone or just for you')}</li>
          <li>${t('runs.host3Link', 'Give the others the 6-digit invite code')}</li>
        </ol>
        ${hostBtn(true)}
      </section>
      <section class="panel entry join">
        <div class="row nowrap"><${Icon} name="load" size=${28} /><h2>${t('runs.joinTitle', 'Got an invite? Join')}</h2></div>
        <p class="muted">${t('runs.joinTextAny', 'Somebody created a SoulLink and gives you an invite code.')}</p>
        <ol class="small muted steps">
          <li>${t('runs.join1Code', 'Enter the 6-digit code (or open an invite file)')}</li>
          <li>${t('runs.join2', 'Add your own copy of the same game to the library')}</li>
          <li>${t('runs.join3', 'The app builds your game and connects you')}</li>
        </ol>
        ${joinBtn(true)}
      </section>
    </div>`)}
    ${!solo && runs.length + togethers.length === 0 && html`<${TogetherIntro} onStart=${startTogether} onJoin=${() => navigate('soullink', { join: 1 })} />`}
  </div>`;
}

/** "Start over" for a failed / ended run: same game & settings, new seeds, new run (and invite) – in its own mode. */
function RestartRun({ from, mode }) {
  const [old, setOld] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    // rules live in the run doc (the partner may have changed them) – fall back to the manifest copy
    Promise.all([api.get(`/api/runs/${from}`), api.get(`/api/runs/${from}/doc`).catch(() => null)])
      .then(([m, doc]) => setOld(doc?.rules?.v ? { ...m, rules: doc.rules.v } : m)).catch((e) => setError(e.message));
  }, [from]);
  const own = useOwnSection(mode, old ? runSection(old) : null);
  if (error) return html`<div class="warning error" role="alert">${error}</div>`;
  if (!old) return html`<div class="empty-state"><p class="muted">${t('common.loading', 'Loading …')}</p></div>`;
  if (!own) return null;
  return html`<${NewRun} gameId=${old.game?.id || ''} hackId=${old.game?.hackId} from=${old} mode=${runMode(old)} />`;
}

/** Why an option can't be had for this game (lockedOptions) – shown under it, greyed out. */
const lockedText = (why) => (why === 'starters' ? t('new.lockStarters', 'Not in this ROM hack: it has its own intro, so its starters stay as they are.')
  : why === 'tutors' ? t('new.lockTutors', 'Not in this ROM hack: its move tutors aren’t where the randomizer writes them, so they stay as they are.')
    : why === 'shops' ? t('new.lockShops', 'Not in this ROM hack: its shops aren’t where the randomizer writes them, so they stay as they are.') : '');

function Field({ f, value, onChange, disabled, values, gen, locked = null }) {
  if (f.type === 'head') return html`<div class="small muted" style="grid-column: 1 / -1; margin: 10px 0 2px; font-weight: 600">${f.label}</div>`;
  const dep = !fieldEnabled(f, values) || !!locked;
  if (locked) disabled = true;
  const help = locked ? lockedText(locked) : f.help;
  if (f.type === 'bool') {
    return html`<label class="check" style=${dep ? 'opacity:.45' : ''}><input type="checkbox" checked=${!!value} disabled=${disabled || dep} onChange=${(e) => onChange(e.target.checked)} />
      <span>${f.label}${help && html`<span class="hint">${help}</span>`}</span></label>`;
  }
  if (f.type === 'int') {
    return html`<label class="field" style=${dep ? 'opacity:.45' : ''}><span>${f.label}</span>
      <input type="number" min=${f.min} max=${f.max} value=${value ?? f.min} disabled=${disabled || dep} onChange=${(e) => onChange(Math.max(f.min, Math.min(f.max, Number(e.target.value) || 0)))} /></label>`;
  }
  // options of other generations stay hidden – unless an old run already uses one
  const options = f.options.filter(([v, , more]) => v === value || forGen(more, gen));
  return html`<label class="field" style=${`grid-column: 1 / -1${dep && !locked ? '; opacity:.45' : ''}`}><span style=${locked ? 'opacity:.45' : ''}>${f.label}</span>
    <select style=${locked ? 'opacity:.45' : ''} value=${value} disabled=${disabled || dep} onChange=${(e) => onChange(f.numeric ? Number(e.target.value) : e.target.value)}>${options.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select>
    ${help && html`<span class="faint small">${help}</span>`}</label>`;
}

/** One-line summary of a saved preset (wild · starters · trainers), from the localized option labels. */
function presetSummary(values, groups) {
  const fields = groups.flatMap((g) => g.fields);
  const parts = ['wildPokemonMod', 'startersMod', 'trainersMod'].map((key) => {
    const f = fields.find((x) => x.key === key);
    const v = values[key];
    if (!f || !v || v === 'UNCHANGED') return null;
    return `${f.label}: ${f.options.find(([o]) => o === v)?.[1] || v}`;
  }).filter(Boolean);
  return parts.length ? parts.join(' · ') : t('new.presetVanilla', 'Wild Pokémon, starters and trainers unchanged');
}

/** "My presets": the user's saved randomizer settings – pick, rename, delete, save the current ones. */
function MyPresets({ presets, setPresets, presetId, basedOn, values, groups, onPick, gen }) {
  const { toast } = useApp();
  const [mode, setMode] = useState(null); // { kind: 'new' | 'rename' | 'delete', id?, name? }
  const [busy, setBusy] = useState(false);
  const current = presetId === 'custom' ? presets.find((p) => p.id === basedOn) : null; // a saved preset, edited since
  async function run(fn, done) {
    setBusy(true);
    try {
      const res = await fn();
      setPresets(res.presets);
      setMode(null);
      if (done) done(res);
    } catch (e) {
      toast({ kind: 'death', title: t('new.presetFailed', 'Could not change the preset'), text: e.message });
    }
    setBusy(false);
  }
  const save = () => run(() => api.post('/api/randomizer/presets', { name: mode.name, values }), (res) => {
    onPick(res.preset);
    toast({ kind: 'ok', title: t('new.presetSavedToast', 'Preset saved'), text: res.preset.name });
  });
  const rename = () => run(() => api.post('/api/randomizer/presets', { id: mode.id, name: mode.name }));
  const remove = () => run(() => api.del(`/api/randomizer/presets/${mode.id}`));
  const nameInput = (onEnter) => html`<input type="text" class="grow" maxLength="40" value=${mode.name} placeholder=${t('new.presetName', 'Preset name')}
    ref=${(el) => el && !el.dataset.focused && (el.dataset.focused = '1', el.focus())}
    onInput=${(e) => setMode({ ...mode, name: e.target.value })} onKeyDown=${(e) => { if (e.key === 'Enter' && mode.name.trim()) onEnter(); if (e.key === 'Escape') setMode(null); }} />`;

  return html`<div class="stack" style="gap:8px">
    ${presets.length > 0 && html`<div class="small muted">${t('new.myPresets', 'My presets')}</div>`}
    ${presets.map((p) => mode?.id === p.id && mode.kind === 'rename'
      ? html`<div class="row nowrap">${nameInput(rename)}
          <button class="btn small" disabled=${busy || !mode.name.trim()} onClick=${rename}>${t('common.save', 'Save')}</button>
          <button class="btn small ghost" onClick=${() => setMode(null)}>${t('common.cancel', 'Cancel')}</button></div>`
      : mode?.id === p.id && mode.kind === 'delete'
        ? html`<div class="row nowrap warning info"><span class="grow">${t('new.presetDeleteAsk', 'Delete the preset “{name}”?', { name: p.name })}</span>
            <button class="btn small danger" disabled=${busy} onClick=${remove}>${t('new.presetDelete', 'Delete')}</button>
            <button class="btn small ghost" onClick=${() => setMode(null)}>${t('common.cancel', 'Cancel')}</button></div>`
        : html`<div class="row nowrap" style="align-items:stretch">
            <button class=${`preset grow ${presetId === p.id ? 'on' : ''}`} role="radio" aria-checked=${presetId === p.id} onClick=${() => onPick(p)}>
              <span class="radio"></span><span><b>${p.name}</b></span><span class="desc">${presetSummary(p.values, groups)}</span></button>
            <div class="stack" style="gap:4px; justify-content:center">
              <button class="btn small ghost" onClick=${() => setMode({ kind: 'rename', id: p.id, name: p.name })}>${t('new.presetRename', 'Rename')}</button>
              <button class="btn small ghost" onClick=${() => setMode({ kind: 'delete', id: p.id })}>${t('new.presetDelete', 'Delete')}</button>
            </div></div>`)}
    ${mode?.kind === 'new'
      ? html`<div class="row nowrap">${nameInput(save)}
          <button class="btn small primary" disabled=${busy || !mode.name.trim()} onClick=${save}>${t('common.save', 'Save')}</button>
          <button class="btn small ghost" onClick=${() => setMode(null)}>${t('common.cancel', 'Cancel')}</button></div>`
      : html`<div class="row">
          <button class="btn small ghost" onClick=${() => setMode({ kind: 'new', name: '' })}><${Icon} name="save" size=${14} />${t('new.presetSave', 'Save current settings as preset')}</button>
          ${current && !sameSettings(current.values, values, gen) && html`<button class="btn small ghost" disabled=${busy}
            onClick=${() => run(() => api.post('/api/randomizer/presets', { id: current.id, name: current.name, values }), (res) => onPick(res.preset))}>${t('new.presetUpdate', 'Update “{name}”', { name: current.name })}</button>`}
        </div>`}
  </div>`;
}

/** A random id for following one build's progress (GET /api/runs/progress/<id>). */
const newProgressId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Polls the progress of the build started with `id` (POST /api/runs/build with `progressId`) while `id` is set. */
function useBuildProgress(id) {
  const [state, setState] = useState(null);
  useEffect(() => {
    setState(null);
    if (!id) return undefined;
    let off = false;
    const tick = () => api.get(`/api/runs/progress/${id}`).then((r) => { if (!off) setState(r); }).catch(() => {});
    const timer = setInterval(tick, 1000);
    tick();
    return () => { off = true; clearInterval(timer); };
  }, [id]);
  return state;
}

/** What a running build is doing, as one line – `name(slot)` gives a player's name. Null before the first step. */
export function progressText(p, name) {
  if (!p?.phase) return null;
  const who = name(p.slot);
  const pct = p.total ? Math.min(100, Math.round((p.done / p.total) * 100)) : null;
  const text = {
    load: () => t('new.progLoad', 'Reading the 3DS game for {name} …', { name: who }),
    randomize: () => t('new.progRandomize', 'Randomizing the game for {name} …', { name: who }),
    write: () => (pct == null ? t('new.progWriteNoPct', 'Writing the new game file for {name} …', { name: who })
      : t('new.progWrite', 'Writing the new game file for {name} … {pct} %', { name: who, pct })),
    finish: () => t('new.progFinish', 'Finishing the new game file for {name} …', { name: who }),
    hash: () => t('new.progHash', 'Checking {name}’s game (checksum) …', { name: who }),
    reuse: () => t('new.progReuse', 'Same world: copying the game for {name} …', { name: who }),
  }[p.phase]?.();
  if (!text) return null;
  return p.count > 1 ? `${t('new.progPlayer', 'Game {i} of {n}', { i: p.index + 1, n: p.count })} · ${text}` : text;
}

/** The running build's step (and, while writing a 3DS game, a bar) – under the build button. */
function BuildProgress({ state, name }) {
  const p = state?.progress;
  const text = progressText(p, name);
  if (!text) return null;
  return html`<div class="stack-s" role="status" aria-live="polite"><span class="small">${text}</span>
    ${p.phase === 'write' && p.total > 0 && html`<progress max=${p.total} value=${p.done} style="width:100%"></progress>`}</div>`;
}

/**
 * Why the build failed – under the build button, where the player clicked (ticket #104: a randomizer that stopped on
 * the game answered 422 'randoFailed', and its text only showed at the top of the long wizard, out of sight – "Create
 * SoulLink" seemed to do nothing). Scrolled into view when it appears; the wizard stays as it was, so another preset
 * or the randomizer switched off is one click away.
 */
export function BuildError({ text }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [text]);
  return html`<div class="warning error" role="alert" ref=${ref}>${text}</div>`;
}

/** Owned ROMs + patches that fit a catalog game (or any owned ROM). */
function useGameChoices(gameId, hackId) {
  const { library } = useApp();
  const cat = catalog();
  const rootOf = (id) => cat.games.find((g) => g.id === id)?.variantOf || id;
  const roms = (library?.roms || []).filter((r) => !gameId || rootOf(r.gameId) === gameId);
  const allRoms = library?.roms || [];
  const patchesFor = (rom) => (library?.patches || []).filter((p) => patchFits(p, rom, cat));
  return { roms: roms.length ? roms : allRoms, patchesFor, preferredPatch: (rom) => patchesFor(rom).find((p) => p.hackId === hackId),
    patchById: (id) => (id && (library?.patches || []).find((p) => p.id === id)) || null,
    // the hack the wizard was opened for (its library page), when none of its patches goes with this ROM: the run would
    // be the original game – said instead of switched silently (#68)
    hackMissing: (rom) => {
      if (!hackId || !rom || rom.hackId === hackId || patchesFor(rom).some((p) => p.hackId === hackId)) return null;
      const own = (library?.patches || []).find((p) => p.hackId === hackId);
      return own && hackById(hackId) ? { hack: hackById(hackId), crc: own.expectedCrc } : null;
    } };
}

/** First step of a new SoulLink: how many play – one card per head count, the player figures show it.
 * (A solo Nuzlocke has its own wizard in the Nuzlocke section.) */
function ShapeCards({ count, onPick }) {
  const hint = {
    2: t('new.modeLink2Hint', 'The classic: two games, the catches of each area are linked as a pair.'),
    3: t('new.modeLink3Hint', 'Three players – the catches of each area form a linked group.'),
    4: t('new.modeLink4Hint', 'Four players, four teams – one fate per area.'),
  };
  return html`<div role="radiogroup" aria-label=${t('new.modeAriaLink', 'Number of players')} style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:10px">
    ${[2, 3, 4].map((n) => {
      const on = n === count;
      return html`<button type="button" role="radio" aria-checked=${on} class=${`theme-card ${on ? 'on' : ''}`} onClick=${() => onPick(n)}>
        <span class="row tight" aria-hidden="true" style="gap:2px">${ALL_SLOTS.slice(0, n).map((s) => html`<span style=${`color:var(--${s}, var(--ink-2))`}><${Icon} name="user" size=${18} /></span>`)}</span>
        <b>${t('new.modeLink', 'SoulLink · {n} players', { n })}</b>
        <span class="hint">${hint[n]}</span></button>`;
    })}
  </div>`;
}

/** Names for a restart: this computer's player first, then the others in their order. */
function namesFrom(from, fallback) {
  const mine = mySlotIn(from);
  const order = [mine, ...othersOf(mine, from)].filter((s) => from.players?.[s]);
  const out = { p1: '', p2: '', p3: '', p4: '' };
  order.forEach((s, i) => { out[ALL_SLOTS[i]] = from.players[s].name || ''; });
  if (!out.p1) out.p1 = fallback;
  return out;
}

/** "1 in 8192" – how a shiny rate reads in the wizard. */
const shinyRateLabel = (rate) => (rate === NORMAL_RATE ? t('new.shinyNormal', 'Normal (1 in 8192)') : t('new.shinyRate', '1 in {n}', { n: rate }));
/** A custom rate starts here – what players asked for most. */
const CUSTOM_RATE = 100;
/** The commonest rate a game without the rewritten compares can take: a threshold of 255 (shared/shiny.mjs). */
const MIN_RATE_8BIT = 257;
/** "99.9" (of "1 in 99.9") – what a threshold gives, with as many decimals as it takes to differ from the rate asked for. */
function effectiveText(o) {
  const d = Number.isInteger(o.effective) ? 0 : Number(o.effective.toFixed(1)) !== o.rate ? 1 : 2;
  return o.effective.toLocaleString(currentLang(), { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
}

/**
 * "1 in N" for a custom shiny rate: a number field that takes its value on Enter or when it loses focus, kept between
 * the commonest rate the game can take (`min`) and 1 in 8192.
 */
function CustomRate({ rate, min, onRate }) {
  const [draft, setDraft] = useState(String(rate));
  useEffect(() => setDraft(String(rate)), [rate]);
  const commit = (text) => {
    const n = Math.round(Number(text));
    const v = Number.isFinite(n) && String(text).trim() !== '' ? Math.max(min, Math.min(NORMAL_RATE, n)) : rate;
    setDraft(String(v));
    if (v !== rate) onRate(v);
  };
  return html`<span class="row shiny-custom" style="gap:6px; flex-wrap:nowrap">
    <span class="small">${t('new.shinyOneIn', '1 in')}</span>
    <input type="number" class="num-in" style="width:84px" min=${min} max=${NORMAL_RATE} step="1" value=${draft} aria-label=${t('new.shinyCustomAria', 'Shiny rate: 1 in how many')}
      onInput=${(e) => setDraft(e.target.value)} onChange=${(e) => commit(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && commit(e.target.value)} />
  </span>`;
}

/**
 * The game's shiny rate (and shiny Pokémon for trainers): offered for the games server/lib/shiny.mjs can patch –
 * `support` is the inspect's { ok, trainers, high, reason } – else shown switched off with the reason. `hack`: a ROM
 * hack is picked (the server only knows the copy isn't an original it recognises – a ROM hack, or a dump the catalog
 * lacks). A preset from the list, or "Custom" with any "1 in N" (shared/shiny.mjs shinyOdds: when the game can't do
 * that exactly, the hint says what it does).
 */
function ShinyOption({ support, gen, solo, hack, rate, trainers, onRate, onTrainers }) {
  const ok = !!support?.ok;
  const min = support?.high ? MIN_RATE : MIN_RATE_8BIT;
  const [custom, setCustom] = useState(() => !SHINY_RATES.includes(rate));
  const odds = custom && ok ? shinyOdds(rate) : null;
  const why = ok ? null
    : support?.reason === 'hack' && hack ? t('new.shinyHack', 'Not for ROM hacks – their code can differ from the original game.')
      : support?.reason === 'hack' || support?.reason === 'code' ? t('new.shinyCode', 'souldew can’t find the shiny check in this copy of the game, so the rate stays as it is.')
        : gen === 1 ? t('new.shinyGen1', 'Gen 1 has no shiny Pokémon.')
          : t('new.shinyGames', 'Only for the original Gen 3–5 games (Game Boy Advance and DS).');
  const trainersOff = ok && !support.trainers;
  return html`<div class="rule-sep stack">
    <div class="grid-2">
      <label class="field"><span>${t('new.shinyLabel', 'Shiny rate')}</span>
        <span class="row" style="gap:8px; flex-wrap:nowrap">
          <select value=${custom && ok ? 'custom' : rate} disabled=${!ok} style="flex:1; min-width:0" onChange=${(e) => {
            const v = e.target.value;
            setCustom(v === 'custom');
            if (v === 'custom') onRate(Math.max(min, CUSTOM_RATE));
            else onRate(Number(v));
          }}>
            ${SHINY_RATES.map((r) => html`<option value=${r}>${shinyRateLabel(r)}</option>`)}
            <option value="custom">${t('new.shinyCustom', 'Custom…')}</option></select>
          ${custom && ok && html`<${CustomRate} rate=${rate} min=${min} onRate=${onRate} />`}
        </span></label>
      ${ok && html`<label class="check" style=${`align-self: end${trainersOff ? '; opacity:.45' : ''}`}>
        <input type="checkbox" checked=${trainers && !trainersOff} disabled=${trainersOff} onChange=${(e) => onTrainers(e.target.checked)} />
        <span>${t('new.shinyTrainers', 'Trainers’ Pokémon can be shiny too')}<span class="hint">${trainersOff
          ? t('new.shinyTrainersGen5', 'Not in Gen 5 games.') : t('new.shinyTrainersHint', 'At the same rate – normally a trainer’s Pokémon is never shiny.')}</span></span></label>`}
    </div>
    <p class="small muted">${[
      ok ? (solo ? t('new.shinyHintSolo', 'How often a Pokémon is shiny – wild ones, gifts and eggs alike. Built into your game.')
        : t('new.shinyHint', 'How often a Pokémon is shiny – wild ones, gifts and eggs alike. Built into every player’s game.')) : why,
      odds && !odds.exact && t('new.shinyRounded', 'The game can do 1 in {n}, the closest to 1 in {rate}.', { n: effectiveText(odds), rate: odds.rate }),
      odds && !support.high && rate === min && t('new.shinyMin8bit', 'This copy of the game goes up to 1 in {n}.', { n: MIN_RATE_8BIT }),
    ].filter(Boolean).join(' ')}</p>
  </div>`;
}

/** The new-run wizard of one mode: a SoulLink (2–4 players, invite at the end) or a solo Nuzlocke (rules step).
 * A restart (`from`) always keeps the mode of the old run. */
function NewRun({ gameId, hackId, patchPick, romPick, friendPick, from, mode: sectionMode, prefill = null }) {
  const { status, navigate, reloadStatus, setRunId, setMe, library } = useApp();
  // souldew friends who play the other seats (signed in only): their name goes in, and they get an invite once it's built
  const acct = useAccount();
  const { data: friendData } = useFriends(!!acct.session?.signedIn);
  const [invited, setInvited] = useState({}); // slot → friend card
  const { roms, patchesFor, preferredPatch, patchById, hackMissing } = useGameChoices(gameId || null, hackId);
  // `patchPick`: started from a patch the catalog doesn't know (library) – its base ROM and that patch come first
  const picked = !from ? patchById(patchPick) : null;
  // `from`: restart of an old run – same game, hack, settings, mode and players; seeds stay fresh.
  const [romId, setRomId] = useState(() => (romPick && roms.find((r) => r.id === romPick))?.id || (from && baseRomsFor(from, roms)[0])?.id || (picked?.baseRomId && roms.find((r) => r.id === picked.baseRomId))?.id || (hackId && !roms.some((r) => preferredPatch(r)) && roms.find((r) => r.hackId === hackId))?.id || (!hackId && roms.find((r) => !r.hackId))?.id || (hackId && roms.find((r) => preferredPatch(r)))?.id || roms.find((r) => !r.hackId)?.id || roms[0]?.id || null);
  const rom = roms.find((r) => r.id === romId) || roms[0];
  const [patchId, setPatchId] = useState(() => (from ? (from.patch ? (patchesFor(rom).find((p) => p.sha1 && p.sha1 === from.patch.sha1) || preferredPatch(rom))?.id || null : null)
    : (picked && patchesFor(rom).some((p) => p.id === picked.id) ? picked.id : preferredPatch(rom)?.id || null)));
  const [inspect, setInspect] = useState(null);
  const [recheck, setRecheck] = useState(0); // "Check again" (a check that ran out of time or memory – #78)
  const [randomize, setRandomize] = useState(from ? from.randomizer?.enabled !== false : true);
  const oldValues = from?.randomizer?.values && Object.keys(from.randomizer.values).length ? from.randomizer.values : null;
  // (the old run's generation: options of other generations – Gen 7's totems – don't decide which preset it was)
  const fromGen = from ? gameById(from.game?.id)?.generation || genFromSystem(from.game) : null;
  const [presetId, setPresetId] = useState(oldValues ? PRESETS.find((p) => sameSettings(p.values, oldValues, fromGen))?.id || 'custom' : 'soullink');
  const [values, setValues] = useState(oldValues || PRESETS[0].values);
  const [myPresets, setMyPresets] = useState([]);
  const [basedOn, setBasedOn] = useState(null); // saved preset the current values came from
  const rnd = localizeRandomizer(t);
  const mode = from ? runMode(from) : sectionMode;
  const solo = mode === 'nuzlocke';
  const [count, setCount] = useState(from && !solo ? Math.max(2, slotsOf(from).length) : prefill?.seats && !solo ? prefill.seats : 2);
  const slots = ALL_SLOTS.slice(0, solo ? 1 : count);
  // a restarted Nuzlocke keeps its rules; a SoulLink's rules don't fit a Nuzlocke (and the other way round)
  const [nzRules, setNzRules] = useState(() => (from && runMode(from) === 'nuzlocke' && from.rules ? { ...NUZLOCKE_RULES, ...from.rules } : { ...NUZLOCKE_RULES }));
  // the battle helper's type matchups (a restart keeps the old run's choice)
  const [typeHelp, setTypeHelp] = useState(() => from?.rules?.typeHelp !== false);
  // nothing counts before the first Poké Balls – on for a new run (a restart keeps an old run's "off")
  const [startAtBalls, setStartAtBalls] = useState(() => (typeof from?.rules?.startAtBalls === 'boolean' ? from.rules.startAtBalls : NEW_RUN_RULES.startAtBalls));
  // the challenge modes – the lives rule and the rest (shared/modes.mjs; off unless switched on; a restarted Nuzlocke
  // keeps the old run's)
  const [lives, setLives] = useState(() => ({
    lives: from?.rules?.lives > 0 ? from.rules.lives : 0, livesPool: from?.rules?.livesPool === 'player' ? 'player' : 'shared',
    ...Object.fromEntries(Object.entries(MODE_DEFAULTS).map(([k, v]) => [k, from && runMode(from) === 'nuzlocke' && from.rules?.[k] !== undefined ? from.rules[k] : v])),
  }));
  // (Tight caps switches level caps on – a Nuzlocke keeps them with its rules)
  const patchSoloModes = ({ levelCaps, ...patch }) => {
    if (levelCaps !== undefined) setNzRules((v) => ({ ...v, levelCaps }));
    setLives((v) => ({ ...v, ...patch }));
  };
  // a SoulLink's rules – every one of them, the host's call for everyone (shared/hostrules.mjs); a new attempt starts
  // with the old run's
  const [slRules, setSlRules] = useState(() => soulLinkRulesFrom(from && runMode(from) === 'soullink' ? from.rules : null));
  const patchSl = (patch) => setSlRules((v) => ({ ...v, ...patch }));
  // rules loaded from a template, a joined lobby or the weekly challenge (templatebar.mjs TemplateBar): where they came
  // from, what was skipped here – { source, template, raw, base, skipped, needsUpdate, honour, host, week, appVersion }
  const [applied, setApplied] = useState(null);
  // another shiny rate for the game (Gen 3–5 originals, patched into every player's game – a restart keeps it)
  const [shinyRate, setShinyRate] = useState(from?.shiny?.rate || NORMAL_RATE);
  const [shinyTrainers, setShinyTrainers] = useState(!!from?.shiny?.trainers);
  // (a restart keeps the old run's seed model – sharedSeedOf: a run from before the flag by its seeds)
  const [seedMode, setSeedMode] = useState(from && sharedSeedOf(from) ? 'shared' : 'separate');
  const [seeds, setSeeds] = useState(() => Object.fromEntries(ALL_SLOTS.map((s) => [s, randomSeed()])));
  const [names, setNames] = useState(() => (from ? namesFrom(from, status?.config?.playerName || '') : { p1: status?.config?.playerName || '', p2: '', p3: '', p4: '' }));
  const [buildFor, setBuildFor] = useState('all');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const [error, setError] = useState(null);
  // a failed build's message, under the build button (BuildError) – the top one is the game check's
  const [buildError, setBuildError] = useState(null);
  const [result, setResult] = useState(null);
  const [progressId, setProgressId] = useState(null);
  const progress = useBuildProgress(progressId);
  // the intro save kept for the picked game (server/lib/introsave.mjs) – the host's game starts from it unless unticked
  const [intro, forgetIntro] = useIntroSave(rom ? `romId=${encodeURIComponent(rom.id)}${patchId ? `&patchId=${encodeURIComponent(patchId)}` : ''}` : null);
  const [fromIntro, setFromIntro] = useState(true);

  useEffect(() => {
    if (!rom) return;
    let off = false;
    setInspect(null);
    setError(null); // an error of the previous pick (e.g. a patch that didn't fit) doesn't apply to this one
    setBuildError(null);
    api.post('/api/rom/inspect', { romId: rom.id, patchId }).then((r) => {
      // diagnostics: why this game can't be randomized (#78 – one message stood for several causes): the check ran out of
      // time or memory, the randomizer couldn't read the game, or its trial run stopped (on what, and where – a report
      // then names the data it choked on); and when the shiny check wasn't found. The patch by what it is (its hack, its
      // checksum), never by its id: a library id is the file's absolute path
      const i = r?.info;
      const shinyOff = r?.shiny?.ok === false && ['code', 'hack'].includes(r.shiny.reason);
      if (i?.unsupported || shinyOff) {
        diag('rando', { type: 'inspect', game: rom.gameId || null, code: rom.code || null, romCode: i?.romCode || null, hack: rom.hackId || null,
          patch: patchDiag(patchesFor(rom).find((p) => p.id === patchId)), reason: i?.unsupported ? i.reason || null : null, missingTool: i?.missingTool || null,
          what: i?.what || null, trace: i?.trace || null, shiny: shinyOff ? r.shiny.reason : null });
      }
      if (!off) setInspect(r);
    })
      .catch((e) => {
        diag('rando', { type: 'inspect', game: rom.gameId || null, code: rom.code || null, patch: patchDiag(patchesFor(rom).find((p) => p.id === patchId)), failed: String(e.code || e.message || e).slice(0, 200) });
        if (!off) { setInspect({ failed: true, info: { unsupported: true } }); setError(e.message); }
      });
    return () => { off = true; };
  }, [rom?.id, patchId, recheck]);

  useEffect(() => {
    let off = false;
    api.get('/api/randomizer/presets').then((r) => {
      if (off) return;
      setMyPresets(r.presets);
      // a restarted run whose settings came from a saved preset
      const mine = presetId === 'custom' && r.presets.find((p) => sameSettings(p.values, values, fromGen));
      if (mine) { setPresetId(mine.id); setBasedOn(mine.id); }
    }).catch(() => {});
    return () => { off = true; };
  }, []);
  const pickPreset = (p, saved) => {
    setPresetId(p.id);
    setValues(withDefaults(p.values));
    setBasedOn(saved ? p.id : null);
  };
  const gen = inspect?.info?.generation || null;
  // what this game can't have (a ROM hack's own intro, tutors, shops – #43): greyed out at their default, built so
  const locked = lockedOptions(inspect?.info);
  const shown = valuesForGame(values, inspect?.info);
  const changedIn = (g) => g.fields.filter((f) => f.type !== 'head' && forGen(f, gen) && fieldActive(f, shown)
    && JSON.stringify(shown[f.key] ?? DEFAULT_VALUES[f.key]) !== JSON.stringify(DEFAULT_VALUES[f.key])).length;

  const game = rom ? gameById(rom.gameId) : null;
  const patch = patchesFor(rom).find((p) => p.id === patchId);
  // (a ROM patched before it was added is recognised by its checksum – server/lib/library.mjs describeRom)
  const hack = patch?.hackId ? hackById(patch.hackId) : !patch && rom?.hackId ? hackById(rom.hackId) : null;
  // a ROM the player marked as a hack the catalog doesn't know (library "This is a ROM hack…")
  const customHack = !patch && !hack && rom?.customHack ? rom.customHack : null;
  const missing = !patchId ? hackMissing(rom) : null;
  // (a hack the catalog says the randomizer can't handle – also an already-patched ROM linked to it in the library)
  const hackNoUpr = hack?.uprCompatible === 'no';
  const canRandomize = inspect && !inspect.info?.unsupported && !hackNoUpr;
  const ctr = inspect?.patched?.system === '3ds';
  // the other title of the game's pair (HeartGold → SoulSilver): partners may play it in any run without a ROM hack –
  // randomized, they get the same settings in a world of their own
  const mate = !solo && game && !hack && !customHack && !patchId ? gameById(pairMate(game.variantOf || game.id)) : null;
  const step = { who: 1, game: 2, randomizer: 3, rules: 4, modes: 5, build: 6 };
  const friends = friendData?.friends || [];
  // "New SoulLink with Kim" (Friends): Kim plays the second seat
  useEffect(() => {
    const f = friendPick && friends.find((x) => x.user.id === friendPick);
    if (f && !invited.p2 && !solo) {
      setInvited((v) => ({ ...v, p2: f.user }));
      setNames((n) => ({ ...n, p2: f.user.name.slice(0, 20) }));
    }
  }, [friendPick, friends.length]);
  const pickFriend = (s, id) => {
    const f = friends.find((x) => x.user.id === id)?.user || null;
    setInvited((v) => ({ ...v, [s]: f }));
    if (f) setNames((n) => ({ ...n, [s]: f.name.slice(0, 20) }));
  };
  const seedSlots = solo || seedMode === 'shared' ? ['p1'] : slots;
  // a randomized 3DS game is rebuilt per world: how many games this computer builds, and their size
  const ctrGames = ctr && randomize && canRandomize ? (solo || buildFor !== 'all' ? 1 : seedMode === 'shared' ? 1 : count) : 0;
  const ctrGb = inspect?.patched?.outputSize ? (inspect.patched.outputSize / 1024 ** 3).toFixed(1) : null;
  const shinyOk = !!inspect?.shiny?.ok;
  // (a copy without the rewritten compares takes up to 1 in 257: a commoner custom rate stops there)
  const rateFits = shinyOk && !inspect.shiny.high && shinyNeedsHigh({ rate: shinyRate }) ? MIN_RATE_8BIT : shinyRate;
  const shiny = shinyOk ? cleanShiny({ rate: rateFits, trainers: shinyTrainers && inspect.shiny.trainers }) : null;

  // ---- rule templates (Community Hub) ----
  const runSystem = inspect?.patched?.system || rom?.system || null;
  const runGameId = game?.variantOf || game?.id || null;
  const canLink = !linkUnavailable({ system: runSystem, hackId: hack?.id, code: inspect?.patched?.header?.code ?? rom?.code, title: inspect?.patched?.header?.title ?? rom?.title });
  /** The rules as they stand, one flat object (what a template saves and compares). */
  const rulesNow = solo ? { ...nzRules, ...lives, typeHelp, startAtBalls } : slRules;
  /** Load `raw` ({ keys, modes, app_version, mode }) into the rules – skipping what this game or run can't have. */
  function loadRules(raw, meta) {
    const r = applyTemplate(raw, {
      mode, appVersion: meta.appVersion || null, gameId: runGameId, system: runSystem, hack: !!(hack || customHack || patchId),
      link: solo ? undefined : canLink, raids: solo ? undefined : RAID_SYSTEMS.includes(runSystem), clock: runSystem ? hasClock(runSystem, familyOfGame(runGameId)) : undefined,
      boss: game?.id ? bossModeAvailable(game.id, { hack: !!(hack || customHack || patchId) }) : undefined,
    });
    if (r.needsUpdate) {
      setApplied({ ...meta, raw, needsUpdate: true, skipped: [] });
      return;
    }
    const k = r.keys;
    if (solo) {
      // (the challenge modes sit with the lives – shared/modes.mjs withModeRules: Tight caps switches level caps on)
      const fixed = withModeRules({ ...NUZLOCKE_RULES, ...MODE_DEFAULTS }, k, 'nuzlocke');
      const nz = { ...NUZLOCKE_RULES };
      for (const [key, v] of Object.entries(k)) if (!['lives', 'livesPool', 'typeHelp', 'startAtBalls', ...MODE_RULE_KEYS].includes(key)) nz[key] = v;
      if (fixed.levelCaps && !nz.levelCaps) nz.levelCaps = fixed.levelCaps;
      setNzRules(nz);
      setLives({ lives: k.lives > 0 ? k.lives : 0, livesPool: k.livesPool === 'player' ? 'player' : 'shared', ...Object.fromEntries(MODE_RULE_KEYS.map((m) => [m, fixed[m]])) });
      setTypeHelp(k.typeHelp !== false);
      setStartAtBalls(typeof k.startAtBalls === 'boolean' ? k.startAtBalls : NEW_RUN_RULES.startAtBalls);
    } else setSlRules(withModeRules(soulLinkDefaults(), k, 'soullink'));
    setApplied({ ...meta, raw, base: { keys: k, modes: r.modes }, skipped: r.skipped, needsUpdate: false });
  }
  const changedFromTemplate = !!applied?.base && differsFrom(applied.base.keys, applied.base.modes, templateFromRules(rulesNow, [], { mode }).keys, []);
  // the hub's prefill: loaded once; again when the game changes (what fits may change) as long as nothing was edited
  useEffect(() => {
    if (!prefill) return;
    if (prefill.randomize) setRandomize(true);
    loadRules({ keys: prefill.keys, modes: prefill.modes, app_version: prefill.appVersion, mode: prefill.source === 'template' ? null : mode }, {
      source: prefill.source, template: prefill.template, host: prefill.host?.name || null, week: prefill.challengeWeek, honour: prefill.honour, lobbyChanged: prefill.changed, appVersion: null,
    });
  }, []);
  useEffect(() => {
    if (applied && !applied.needsUpdate && !changedFromTemplate) loadRules(applied.raw, applied);
  }, [rom?.id, patchId, runSystem]);
  /** "Load template" picked one. */
  const onTemplate = (tpl, appVersion) => {
    loadRules({ keys: tpl.keys, modes: tpl.modes, app_version: tpl.app_version, mode: tpl.mode === 'any' ? null : tpl.mode }, {
      source: 'template', template: { id: tpl.id, name: tpl.name, version: tpl.version }, appVersion: appVersion || null, local: !!tpl.local,
    });
  };
  // the game the hub asked for isn't in the library: said, the wizard still works with another one
  const wantedGame = prefill?.gameId || null;
  const haveWanted = !wantedGame || (library?.roms || []).some((r) => (gameById(r.gameId)?.variantOf || r.gameId) === wantedGame || r.hackId === wantedGame)
    || (library?.patches || []).some((p) => p.hackId === wantedGame);

  /** After the build: which template and weekly challenge the run started from (posted with it when it ends). */
  function noteHubRun(runId) {
    const tplRef = applied && !applied.needsUpdate && applied.template ? applied.template : null;
    if (!tplRef && !prefill?.challengeWeek) return;
    api.post('/api/account/hub/run-meta', { runId, template: tplRef ? { ...tplRef, changed: changedFromTemplate || !!applied.lobbyChanged } : null, challengeWeek: prefill?.challengeWeek || null }).catch(() => {});
    if (tplRef && !applied.local && acct.session?.signedIn && !String(tplRef.id).startsWith('l-')) useTemplate(tplRef.id).catch(() => {});
  }

  async function build() {
    setBusy(true);
    setBuildError(null);
    setLog([]);
    const pid = newProgressId();
    setProgressId(pid);
    const players = Object.fromEntries(slots.map((s, i) => [s, { name: names[s].trim() || `P${i + 1}` }]));
    try {
      const res = await api.post('/api/runs/build', {
        // buildValues: drop what this generation lacks – stored in the run, so the other players build the same
        romId: rom.id, patchId, values: buildValues(valuesForGame(values, inspect?.info), gen), randomize: randomize && canRandomize, mode, progressId: pid,
        seeds: Object.fromEntries(slots.map((s) => [s, seeds[seedSlots.includes(s) ? s : 'p1']])), sharedSeed: !solo && seedMode === 'shared',
        players, buildFor: solo || buildFor === 'all' ? slots : ['p1'],
        gameId: game?.variantOf || game?.id || null, gameTitle: hack?.name || customHack || (game ? gameTitle(game) : rom.title), hackId: hack?.id || null,
        hackName: !hack && customHack ? customHack : undefined,
        name: numberedName(defaultRunName(players, mode), status?.runs),
        rules: solo ? { ...nzRules, ...lives, typeHelp, startAtBalls } : slRules,
        shiny,
        ...(intro && fromIntro ? { introSave: true, introSlot: 'p1' } : {}),
      });
      setLog(res.log);
      noteHubRun(res.manifest.id);
      await reloadStatus();
      setRunId(res.manifest.id);
      setMe('p1', res.manifest.id);
      const full = await api.get(`/api/runs/${res.manifest.id}`);
      setResult(full);
      if (names.p1.trim()) api.post('/api/config', { playerName: names.p1.trim() }).catch(() => {});
    } catch (e) {
      setBuildError(e.message || String(e));
    }
    setProgressId(null);
    setBusy(false);
  }

  if (!roms.length) {
    return html`<div class="panel empty-state"><h2>${t('new.noRoms', 'Add a game first')}</h2>
      <p class="muted">${t('new.noRomsTextRun', 'A run needs a game from your library.')}</p>
      <button class="btn primary" onClick=${() => navigate('library')}>${t('nav.library', 'Library')}</button></div>`;
  }

  if (result) {
    const soloDone = runMode(result) === 'nuzlocke';
    return html`<div class="stack-l">
      <div class="topbar"><h1>${soloDone ? t('new.doneSolo', 'Your Nuzlocke is ready') : t('new.done', 'Your SoulLink is ready')}</h1></div>
      ${soloDone ? html`<section class="panel stack"><p class="muted">${t('new.doneSoloText', 'Your game is built. Start playing – the app files your catches and deaths live, and the board keeps the score.')}</p></section>`
        : html`<section class="panel stack invite-panel"><${InviteBody} manifest=${result} autoFriends=${slotsOf(result).map((s) => invited[s]).filter(Boolean)} /></section>`}
      ${from && !soloDone && html`<p class="warning info">${t('new.restartInviteHint', 'This is a new run – the invite of “{old}” doesn’t work for it. Send the new one.', { old: from.name })}</p>`}
      <div class="row">
        <button class=${`btn ${soloDone ? 'primary big' : ''}`} onClick=${() => navigate('play', { run: result.id })}><${Icon} name="play" size=${16} />${t('new.playNow', 'Start playing')}</button>
        <button class="btn ghost" onClick=${() => navigate(runSection(result), { run: result.id })}>${soloDone ? t('new.toBoardRun', 'Open the board') : t('new.toBoard', 'Open SoulLink board')}</button>
      </div>
    </div>`;
  }

  const others = slots.slice(1).map((s) => names[s].trim() || t('new.playerN', 'Player {n}', { n: s.slice(1) }));
  return html`<div class="stack-l">
    <div class="topbar"><h1>${from ? t('new.restartTitle', 'New attempt') : solo ? t('new.titleSolo', 'New Nuzlocke') : t('new.titleLink', 'New SoulLink')}</h1>
      <span class="small muted">${solo ? t('new.hostHintSolo', 'Just you – no invite needed.')
        : count > 2 ? t('new.hostHintGroup', 'You host this run – at the end you get an invite code for the others.')
          : t('new.hostHint', 'You host this run – at the end you get an invite for the others.')}</span></div>
    ${from && html`<p class="warning info">${runMode(from) === 'nuzlocke'
      ? t('new.restartTextSolo', 'Same game, ROM hack, randomizer settings and rules as “{old}” – but a new seed, so a new world.', { old: from.name })
      : t('new.restartTextAll', 'Same game, ROM hack, randomizer settings and players as “{old}” – but new seeds, so new worlds. Afterwards {names} need the new invite.', { old: from.name, names: others.join(', ') || t('common.partner', 'Partner') })}</p>`}
    ${error && html`<div class="warning error" role="alert">${error}</div>`}
    ${!haveWanted && html`<p class="warning info">${t('tpl.gameMissing', '{game} isn’t in your library yet – add it (Library) to play this run as planned. Until then you can pick another game.', { game: prefill.game || wantedGame })}</p>`}

    <section class="panel stack">
      <h2>${solo ? t('new.stepYou', '{n} · You', { n: step.who }) : t('new.stepWho', '{n} · Who plays', { n: step.who })}</h2>
      ${!solo && html`<${ShapeCards} count=${count} onPick=${setCount} />`}
      <div class="grid-2">
        ${slots.map((s, i) => html`<label class="field" key=${s}><span class="who-label">${!solo && html`<span class="who-mark" style=${`color:var(--${s})`} aria-hidden="true"><${Icon} name="user" size=${13} /></span>`}${i === 0 ? (solo ? t('code.yourName', 'Your name') : t('new.you', 'You'))
          : count === 2 ? t('new.partner', 'Your partner') : t('new.playerN', 'Player {n}', { n: i + 1 })}</span>
          <input type="text" value=${names[s]} maxLength="20" placeholder=${t('new.playerN', 'Player {n}', { n: i + 1 })}
            onInput=${(e) => setNames({ ...names, [s]: e.target.value })} />
          ${i > 0 && friends.length > 0 && html`<select class="who-friend small" aria-label=${t('new.friendFor', 'A souldew friend for this seat')} value=${invited[s]?.id || ''}
            onChange=${(e) => pickFriend(s, e.target.value)}>
            <option value="">${t('new.noFriend', 'Not a souldew friend')}</option>
            ${friends.filter((f) => f.user.id === invited[s]?.id || !Object.values(invited).some((x) => x?.id === f.user.id)).map((f) => html`<option value=${f.user.id}>${t('new.inviteFriendOpt', 'Invite {name}', { name: f.user.name })}</option>`)}</select>`}</label>`)}
      </div>
      ${!solo && Object.values(invited).some(Boolean) && html`<p class="small muted">${t('new.friendsInvited', 'Your friends get the invite in souldew as soon as the run is built.')}</p>`}
      ${!solo && !from && !Object.values(invited).some(Boolean) && html`<${FindPartnerLink} game=${hack?.name || customHack || (game ? gameTitle(game) : rom?.title || '')}
        gameId=${hack?.id || runGameId} partners=${count - 1} mode="soullink"
        rules=${[randomize && canRandomize ? t('hub.fp.randomized', 'Randomized') : null, ...rulesSummary(templateFromRules(slRules, [], { mode }).keys, [], t)].filter(Boolean).join(', ')} />`}
    </section>

    <section class="panel stack">
      <h2>${t('new.stepGame', '{n} · Game', { n: step.game })}</h2>
      <div class="grid-2">
        <label class="field"><span>${t('new.game', 'Game from your library')}</span>
          <select value=${rom?.id} onChange=${(e) => { setRomId(e.target.value); const r = roms.find((x) => x.id === e.target.value); setPatchId(preferredPatch(r)?.id || null); }}>
            ${roms.map((r) => html`<option value=${r.id}>${r.hackId && hackById(r.hackId) ? hackById(r.hackId).name : r.customHack || (gameById(r.gameId) ? gameTitle(gameById(r.gameId)) : r.title || r.name)}</option>`)}
          </select></label>
        <label class="field"><span>${t('new.hack', 'ROM hack (optional)')}</span>
          <select value=${patchId || ''} onChange=${(e) => setPatchId(e.target.value || null)}>
            <option value="">${t('new.noHack', 'Original game')}</option>
            ${patchesFor(rom).map((p, i, all) => html`<option value=${p.id}>${patchLabel(p, all)}</option>`)}
          </select></label>
      </div>
      ${missing && html`<p class="warning">${t('new.hackNoFit', '{hack} doesn’t fit this ROM – its patch needs another copy of the game (CRC32 {crc}). As it is, this run would be the original game.', { hack: missing.hack.name, crc: missing.crc })}</p>`}
      <p class="small muted">${!inspect ? t('new.checking', 'Checking the game …')
        : inspect.failed ? t('new.checkFailed', 'This combination of game and ROM hack doesn’t work – see the message above.')
        // (a hack with a randomizer of its own – Pokémon Quetzal: its new-game options)
        : hackNoUpr && hack?.ownRandomizer ? t('new.ownRandomizer', 'souldew can’t randomize {hack} – but the hack has a randomizer of its own: switch it on in the game’s options when you start a new game.', { hack: hack.name })
        // (a hack the randomizer doesn't know – Boundless Black 2, Unbound …: said by its name, before anything about Java)
        : hackNoUpr ? (solo ? t('new.hackNoRandoSolo', '{hack} can’t be randomized – souldew’s randomizer only knows the original games’ data. You can still play the Nuzlocke without it.', { hack: hack.name })
          : t('new.hackNoRando', '{hack} can’t be randomized – souldew’s randomizer only knows the original games’ data. You can still play a regular SoulLink.', { hack: hack.name }))
        : inspect.info?.missingTool === 'javaCrash' ? javaCrashText(solo ? t('new.javaCrashSolo', 'You can still play the Nuzlocke without the randomizer.') : t('new.javaCrashLink', 'You can still play a regular SoulLink.'))
        : inspect.info?.missingTool === 'java' ? (solo ? t('new.noJavaSolo', 'Java wasn’t found, so the randomizer can’t run. Install Java (e.g. Temurin 21 from adoptium.net) and restart the app – or play the Nuzlocke without the randomizer.')
          : t('new.noJava', 'Java wasn’t found, so the randomizer can’t run. Install Java (e.g. Temurin 21 from adoptium.net) and restart the app – or play a regular SoulLink.'))
        : inspect.info?.missingTool === 'upr' ? (solo ? t('new.noUprSolo', 'The randomizer (Universal Pokémon Randomizer ZX) is missing – you can still play the Nuzlocke without it.')
          : t('new.noUpr', 'The randomizer (Universal Pokémon Randomizer ZX) is missing – or play a regular SoulLink.'))
        : inspect.info?.reason === 'encrypted' ? t('new.ctrEncrypted', 'This 3DS game file is encrypted, so the randomizer can’t read it. It needs a decrypted copy of the game (.3ds, .cci or .cxi) – souldew doesn’t decrypt games.')
        : inspect.info?.reason === 'compressed' ? t('new.ctrCompressed', 'Compressed 3DS files (.zcci, .zcxi) can’t be randomized – add the uncompressed game file (.3ds, .cci or .cxi).')
        : inspect.info?.reason === 'randoCrash' ? (solo ? t('new.randoCrashSolo', 'The randomizer can’t build this game – its data isn’t where the randomizer expects it, as in some ROM hacks and releases. You can still play the Nuzlocke without the randomizer.')
          : t('new.randoCrash', 'The randomizer can’t build this game – its data isn’t where the randomizer expects it, as in some ROM hacks and releases. You can still play a regular SoulLink.'))
        // (the check itself didn't finish: it may work the next time – "Check again" right under it)
        : inspect.info?.reason === 'timeout' && !hackNoUpr ? t('new.checkTimeout', 'Checking the game for the randomizer took too long – this computer may just have been busy. Check again; closing other programs helps.')
        : inspect.info?.reason === 'memory' && !hackNoUpr ? t('new.checkMemory', 'The randomizer ran out of memory while checking the game. Close other programs and check again.')
        : inspect.info?.reason === 'unreadable' && !hackNoUpr ? (solo ? t('new.unreadableSolo', 'The randomizer can’t read this copy of the game – a release or language it doesn’t know, or a changed or damaged file. You can still play the Nuzlocke without the randomizer.')
          : t('new.unreadable', 'The randomizer can’t read this copy of the game – a release or language it doesn’t know, or a changed or damaged file. You can still play a regular SoulLink.'))
        : inspect.info?.unsupported || hackNoUpr ? (solo ? t('new.noRandomizerSolo', 'This game can’t be randomized – you can still play the Nuzlocke without the randomizer.')
          : t('new.noRandomizer', 'This game can’t be randomized – you can still play a regular SoulLink.'))
        : t('new.ok', '{n} Pokémon · randomizer supported', { n: inspect.info.pokemonCount })}${inspect && inspect.info && inspect.info.staticsSupported === false ? ` · ${t('new.noStatics', 'gifts & legendaries stay as in the hack')}` : ''}${inspect?.info?.startersSupported === false ? ` · ${t('new.noStarters', 'starters stay as in the hack')}` : ''}</p>
      ${(inspect?.info?.reason === 'timeout' || inspect?.info?.reason === 'memory') && !hackNoUpr && html`<div class="row"><button class="btn small" onClick=${() => setRecheck((n) => n + 1)}>
        <${Icon} name="reset" size=${14} />${t('new.checkAgain', 'Check again')}</button></div>`}
      ${mate && inspect && html`<p class="small muted">${randomize && canRandomize && seedMode === 'shared'
        ? t('new.pairSameWorld', 'With the same world for everyone, everyone needs {game} – your partners can’t play {mate}.', { game: gameTitle(game), mate: gameTitle(mate) })
        : html`<span class="chip ok">${t('new.pairChip', 'Both editions')}</span> ${randomize && canRandomize
          ? t('new.pairRandom', 'Your partners may also play {mate} – with your randomizer settings, in a world of their own.', { mate: gameTitle(mate) })
          : t('new.pairOk', 'Your partners may also play {mate} – both editions work.', { mate: gameTitle(mate) })}`}</p>`}
      ${inspect && !inspect.failed && html`<${ShinyOption} support=${inspect.shiny} gen=${inspect.info?.generation} solo=${solo} hack=${!!(patch || hack || customHack)}
        rate=${shinyOk ? rateFits : NORMAL_RATE} trainers=${shinyTrainers} onRate=${setShinyRate} onTrainers=${setShinyTrainers} />`}
    </section>

    <section class="panel stack">
      <div class="row"><h2>${t('new.stepRandomizer', '{n} · Randomizer', { n: step.randomizer })}</h2><span class="spacer"></span>
        <label class="check"><input type="checkbox" checked=${randomize && canRandomize} disabled=${!canRandomize} onChange=${(e) => setRandomize(e.target.checked)} /><span>${t('common.on', 'On')}</span></label></div>
      ${randomize && canRandomize && html`<div class="stack">
        ${ctr && html`<p class="small muted">${ctrGb ? t('new.ctrNote', 'Nintendo 3DS: the randomizer rebuilds the whole game for each world – about {gb} GB and a few minutes per game.', { gb: ctrGb })
          : t('new.ctrNoteNoSize', 'Nintendo 3DS: the randomizer rebuilds the whole game for each world – a few GB and a few minutes per game.')}
          ${' '}${t('new.ctrUpdate', 'Playing in Azahar itself? Remove the game’s update there for this run – an installed update replaces parts of the randomized game.')}</p>`}
        <div class="preset-list" role="radiogroup">
          ${rnd.presets.map((p) => html`<button class=${`preset ${presetId === p.id ? 'on' : ''}`} role="radio" aria-checked=${presetId === p.id} onClick=${() => pickPreset(p, false)}>
            <span class="radio"></span><span><b>${p.name}</b>${p.id === 'soullink' ? html` <span class="faint small">${t('new.recommended', 'recommended')}</span>` : ''}</span><span class="desc">${p.description}</span></button>`)}
          <${MyPresets} presets=${myPresets} setPresets=${setMyPresets} presetId=${presetId} basedOn=${basedOn} values=${values} groups=${rnd.groups} gen=${gen}
            onPick=${(p) => pickPreset(p, true)} />
        </div>
        ${!solo && html`<div class="seg">
          <button class=${seedMode === 'separate' ? 'on' : ''} aria-pressed=${seedMode === 'separate'} onClick=${() => setSeedMode('separate')}>${t('new.ownWorld', 'Each player gets their own world')}</button>
          <button class=${seedMode === 'shared' ? 'on' : ''} aria-pressed=${seedMode === 'shared'} onClick=${() => setSeedMode('shared')}>${count > 2 ? t('new.sameWorldAll', 'Same world for everyone') : t('new.sameWorld', 'Same world for both')}</button>
        </div>
        <p class="small muted">${seedMode === 'shared' ? t('new.sameWorldHint', 'Everyone gets the very same randomized game – for fair races.')
          : t('new.ownWorldHint', 'Same settings for everyone, but each player’s randomized game is their own.')}</p>`}
        <details class="group"><summary>${t('new.advanced', 'Advanced settings')}</summary>
          <div class="stack" style="padding:4px 0 6px">
            ${rnd.groups.filter((g) => g.fields.some((f) => f.type !== 'head' && forGen(f, gen))).map((g) => html`<details class="group">
              <summary>${g.title}${changedIn(g) > 0 && html`<span class="faint small">${t('new.changedCount', '{n} changed', { n: changedIn(g) })}</span>`}</summary><div class="group-body">
              ${g.fields.filter((f) => forGen(f, gen)).map((f) => html`<${Field} f=${f} gen=${gen} values=${shown} value=${shown[f.key] ?? DEFAULT_VALUES[f.key]} disabled=${g.id === 'statics' && inspect?.info?.staticsSupported === false} locked=${locked.get(f.key) || null}
                onChange=${(v) => { setValues({ ...values, [f.key]: v }); setPresetId('custom'); }} />`)}
            </div></details>`)}
            <details class="group"><summary>${t('new.tweaks', 'Game tweaks')}</summary><div class="group-body">
              ${Object.entries(rnd.tweaks).filter(([k]) => !inspect?.info?.miscTweaks || inspect.info.miscTweaks.includes(k)).map(([k, label]) => html`<label class="check">
                <input type="checkbox" checked=${(values['@miscTweaks'] || []).includes(k)} onChange=${(e) => {
                  const set = new Set(values['@miscTweaks'] || []);
                  if (e.target.checked) set.add(k); else set.delete(k);
                  setValues({ ...values, '@miscTweaks': [...set] });
                  setPresetId('custom');
                }} /><span>${label}</span></label>`)}
            </div></details>
            <details class="group"><summary>${solo ? t('new.seed', 'Seed') : t('new.seeds', 'Seeds')}</summary><div class="stack" style="padding:4px 14px 12px">
              ${seedSlots.map((s) => html`<div class="row nowrap" key=${s}>
                <span class="small muted ellipsis" style="width:90px">${solo ? t('new.seed', 'Seed') : seedMode === 'shared' ? (count > 2 ? t('new.everyone', 'Everyone') : t('new.both', 'Both'))
                  : names[s].trim() || s.toUpperCase()}</span>
                <input type="text" class="mono grow" value=${seeds[s]} onInput=${(e) => setSeeds({ ...seeds, [s]: e.target.value.replace(/[^\d-]/g, '') })} />
                <button class="btn small ghost" onClick=${() => setSeeds({ ...seeds, [s]: randomSeed() })}>${t('new.reroll', 'Reroll')}</button></div>`)}
            </div></details>
          </div>
        </details>
      </div>`}
    </section>

    <section class="panel stack">
      <h2>${t('new.stepRules', '{n} · Rules', { n: step.rules })}</h2>
      <${TemplateBar} mode=${mode} applied=${applied} current=${rulesNow} game=${hack?.name || customHack || (game ? gameTitle(game) : '')} gameId=${hack?.id || runGameId}
        onLoad=${onTemplate} onClear=${() => setApplied(null)} />
      ${solo ? html`<p class="small muted">${t('new.rulesHint', 'You can change them later on the board (Rules tab).')}</p>
        <${NuzlockeRules} variant="wizard" value=${nzRules} onChange=${(patch) => setNzRules((v) => ({ ...v, ...patch }))} />
        <div class="rule-sep"><${BallsRule} value=${startAtBalls} players=${1} onChange=${setStartAtBalls} /></div>
        <div class="rule-sep"><${TypeHelpRule} value=${typeHelp} solo=${true} onChange=${setTypeHelp} /></div>`
        : html`<p class="small muted">${count > 2 ? t('new.rulesHostGroup', 'You’re the host: these rules apply to all of you, and only you can change them later (board › Rules). Every change shows up in the log for everyone.')
          : t('new.rulesHost', 'You’re the host: these rules apply to both of you, and only you can change them later (board › Rules). Every change shows up in the log for both of you.')}</p>
        <${SoulLinkRules} variant="wizard" value=${slRules} onChange=${patchSl} players=${count} />
        ${!linkUnavailable({ system: inspect?.patched?.system || rom?.system, hackId: hack?.id, code: inspect?.patched?.header?.code ?? rom?.code, title: inspect?.patched?.header?.title ?? rom?.title }) && html`<div class="rule-sep"><${LinkRules} value=${slRules} onChange=${patchSl} /></div>`}
        ${RAID_SYSTEMS.includes(inspect?.patched?.system || rom?.system) && html`<div class="rule-sep"><${RaidRules} value=${slRules} onChange=${patchSl} /></div>`}
        <div class="rule-sep"><${GiftRule} value=${slRules} onChange=${patchSl} /></div>
        <div class="rule-sep"><${BallsRule} value=${slRules.startAtBalls} players=${count} onChange=${(v) => patchSl({ startAtBalls: v })} /></div>
        <div class="rule-sep"><${TypeHelpRule} value=${slRules.typeHelp} onChange=${(v) => patchSl({ typeHelp: v })} /></div>
        <div class="rule-sep stack-s"><b class="small">${t('rules.auto', 'Automatic')}</b><${SoulLinkAuto} value=${slRules} onChange=${patchSl} players=${count} /></div>`}
    </section>

    <section class="panel stack">
      <${ChallengeModes} title=${html`<h2>${t('new.stepModes', '{n} · Challenge modes', { n: step.modes })}</h2>`}
        intro=${solo ? t('new.modesHintSolo', 'Optional twists on top of the rules. You can change them later on the board (Rules tab).')
          : count > 2 ? t('new.modesHintGroup', 'Optional twists on top of the rules. You set them for everyone – the others see them before joining, and only you can change them later.')
            : names.p2.trim() ? t('new.modesHint', 'Optional twists on top of the rules. You set them for everyone – {name} sees them before joining, and only you can change them later.', { name: names.p2.trim() })
              : t('new.modesHintAnon', 'Optional twists on top of the rules. You set them for everyone – your partner sees them before joining, and only you can change them later.')}
        mode=${solo ? 'nuzlocke' : 'soullink'} players=${solo ? 1 : count} partner=${count === 2 ? names.p2.trim() : ''}
        gameId=${game?.id || null} hack=${!!(hack || customHack || patchId)}
        value=${solo ? { ...nzRules, ...lives } : slRules} onChange=${solo ? patchSoloModes : patchSl} />
    </section>

    <section class="panel stack">
      <h2>${t('new.stepBuild', '{n} · Build', { n: step.build })}</h2>
      ${!solo && html`<div class="row small"><span class="muted">${t('new.buildFor', 'Build games for')}</span>
        <div class="seg" role="group" aria-label=${t('new.buildFor', 'Build games for')}><button class=${buildFor === 'all' ? 'on' : ''} aria-pressed=${buildFor === 'all'} onClick=${() => setBuildFor('all')}>${count > 2 ? t('new.forAll', 'All of us') : t('new.forBoth', 'Both of us')}</button>
          <button class=${buildFor === 'me' ? 'on' : ''} aria-pressed=${buildFor === 'me'} onClick=${() => setBuildFor('me')}>${t('new.forMe', 'Only me')}</button></div></div>`}
      <${IntroSaveOption} intro=${intro} forget=${forgetIntro} on=${fromIntro} onChange=${setFromIntro} disabled=${busy} />
      ${ctrGames > 1 && html`<p class="small muted">${t('new.ctrGames', 'This builds {n} 3DS games on this computer{size}. “Only me” builds just yours – the others build their own.', { n: ctrGames, size: ctrGb ? ` (≈ ${(ctrGames * Number(ctrGb)).toFixed(1)} GB)` : '' })}</p>`}
      <div class="row">
        <button class="btn primary big" disabled=${busy || !inspect || inspect.failed} onClick=${build}><${Icon} name=${solo ? 'play' : 'link'} size=${16} />${busy ? t('new.building', 'Building …')
          : solo ? t('new.createSolo', 'Start Nuzlocke') : t('new.create', 'Create SoulLink')}</button>
      </div>
      ${buildError && !busy && html`<${BuildError} text=${buildError} />`}
      ${busy && html`<${BuildProgress} state=${progress} name=${(s) => names[s]?.trim() || s?.toUpperCase() || ''} />`}
      ${(busy ? progress?.log || [] : log).length > 0 && html`<div class="log">${(busy ? progress.log : log).map(buildLogText).join('\n')}</div>`}
    </section>
  </div>`;
}

/** Invite input: drop or pick the .soullink.json file, or paste the copied invite text. */
function InviteDrop({ onText }) {
  const [over, setOver] = useState(false);
  const [text, setText] = useState('');
  const fromFile = (f) => f && f.text().then(onText, () => {}); // (an unreadable file: nothing happens, like a cancelled pick)
  return html`<div class="stack">
    <label class=${`dropzone ${over ? 'over' : ''}`}
      onDragOver=${(e) => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)}
      onDrop=${(e) => { e.preventDefault(); setOver(false); fromFile(e.dataTransfer.files[0]); }}>
      <input type="file" accept=".json,application/json" class="sr-only" onChange=${(e) => fromFile(e.target.files[0])} />
      <${Icon} name="load" size=${32} />
      <p class="px" style="font-size:15px;margin-top:6px">${t('join.drop', 'Drop the invite here or click to open it')}</p>
      <p class="small faint">${t('join.fileHint', 'The file ends with .soullink.json')}</p>
    </label>
    <div class="row"><input type="text" class="grow mono small" value=${text} placeholder=${t('join.pastePh', '… or paste the copied invite')}
      onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && text.trim() && onText(text.trim())} />
      <button class="btn" disabled=${!text.trim()} onClick=${() => onText(text.trim())}>${t('join.paste', 'Use invite')}</button></div>
  </div>`;
}

function JoinRun() {
  const { manifest, reloadStatus, setRunId, setMe, toast, library, navigate, reloadManifest, status, doc, route } = useApp();
  // a friend's invite (souldew account): accepted here, its code goes into the join flow below
  const inviteId = route.params.invite || null;
  const [friendInvite, setFriendInvite] = useState(null);
  useEffect(() => {
    if (!inviteId) return;
    setFriendInvite(null);
    acceptInvite(inviteId).then((inv) => setFriendInvite(inv?.code ? inv : { error: t('join.inviteGone', 'This invite has no code any more – ask for a new one.') }),
      (e) => setFriendInvite({ error: e.message }));
  }, [inviteId]);
  const [pack, setPack] = useState(manifest?.imported && !Object.keys(manifest.outputs || {}).length ? manifest : null);
  // a restart offer already knows our slot – stored for the new run (RestartOffer: setMe), read from there: the app's
  // `me` is still the default p1 while a reload brings the run back (the host's seat – their name overwritten)
  const [slot, setSlot] = useState(pack ? mySlotIn(pack) : null);
  const [taken, setTaken] = useState([]); // slots the host says have somebody already (code invites only)
  // what this player calls themselves – typed with the code, else the name from the settings. It wins over the
  // name the host put into the run for this seat.
  const [myName, setMyName] = useState(status?.config?.playerName || '');
  // An invite imported elsewhere (restart offer) can finish loading after this page opened.
  useEffect(() => {
    if (!pack && manifest?.imported && !Object.keys(manifest.outputs || {}).length) {
      setPack(manifest);
      setSlot(mySlotIn(manifest));
    }
  }, [manifest?.id]);
  const slots = pack ? slotsOf(pack) : [];
  // Without a hint (invite file) the host's seat is taken (P1 in older invites) – the first free player after them is us.
  const mine = slots.includes(slot) ? slot : suggestSlot(pack?.players, [hostSlotOf(pack)]) || slots[0] || 'p1';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [buildError, setBuildError] = useState(null); // under the build button (BuildError)
  const [log, setLog] = useState([]);
  const [progressId, setProgressId] = useState(null);
  const progress = useBuildProgress(progressId);
  const baseCrc = pack?.base?.crc;
  // (by CRC32 – a 3DS game, which has none, by its game: never just the first 3DS file of the library)
  const cat = catalog();
  const rootOf = (id) => cat.games.find((g) => g.id === id)?.variantOf || id;
  // every library ROM this run can be joined with – the exact release first, then other releases and the pair's other
  // title (HeartGold for a SoulSilver run). With both editions at hand the player picks one (one per edition).
  const candidates = pack ? baseRomsFor(pack, library?.roms, rootOf) : [];
  const editions = [];
  for (const r of candidates) if (r.gameId && !editions.some((e) => rootOf(e.gameId) === rootOf(r.gameId))) editions.push(r);
  const [pickedRomId, setPickedRomId] = useState(null);
  const rom = candidates.find((r) => r.id === pickedRomId) || candidates[0];
  // The release behind a CRC32, e.g. "Pokemon - Platinum Version (USA) (Rev 1)" – for messages a person can act on.
  const releaseOf = (crc) => {
    const c = String(crc || '').toUpperCase();
    for (const g of cat.games) for (const d of g.dumps || []) if (String(d.crc32 || '').toUpperCase() === c) return d.noIntroName || g.noIntroName || gameTitle(g);
    return null;
  };
  const otherRelease = rom && baseCrc && String(rom.crc || '').toUpperCase() !== String(baseCrc).toUpperCase();
  // the other title of the run's pair (SoulSilver for a HeartGold run, shared/pair-titles.mjs): { host, yours, randomized }
  // when that's the game we join with – every player catches in their own game; a randomized run builds ours from our
  // own edition with the host's settings and our seat's seed (a world of our own)
  const pair = pack && rom ? pairJoin(pack, rom, rootOf) : null;
  const titleOf = (id) => (gameById(id) ? gameTitle(gameById(id)) : id);
  const hostRoot = pack?.game?.id ? rootOf(pack.game.id) : null;
  const mateId = hostRoot ? pairMate(hostRoot) : null;
  // own copies of this game in another release (shown when the run needs the exact one) – and of the pair's other title
  // (which never fits a ROM hack)
  const ownReleases = pack && needsIdenticalRom(pack) ? (library?.roms || []).filter((r) => !r.hackId && !r.customHack && r.gameId && rootOf(r.gameId) === pack.game?.id) : [];
  const ownMate = pack && mateId && (isHackRun(pack) || (!!pack.randomizer?.enabled && !ownWorldJoin(pack))) && (library?.roms || []).some((r) => !r.hackId && !r.customHack && r.gameId && rootOf(r.gameId) === mateId);
  const patch = pack?.patch ? library?.patches?.find((p) => p.sha1 === pack.patch.sha1) || (baseCrc && library?.patches?.find((p) => p.expectedCrc === baseCrc)) : null;
  // our own intro save for this game (server/lib/introsave.mjs) – nothing of it comes with the invite
  const [intro, forgetIntro] = useIntroSave(rom ? `romId=${encodeURIComponent(rom.id)}${patch ? `&patchId=${encodeURIComponent(patch.id)}` : ''}` : null);
  const [fromIntro, setFromIntro] = useState(true);

  // seat: the host's hint with a code invite – { slot, taken } (see JoinCode); none with an invite file
  const load = async (text, seat = null) => {
    setError(null);
    try {
      const m = await api.post('/api/runs/import', { pack: JSON.parse(String(text).replace(/^\uFEFF/, '').trim()) }); // an editor may have added a BOM
      const s = runMode(m) === 'nuzlocke' ? 'p1'
        : seat?.slot ?? suggestSlot(m.players, seat ? seat.taken || [] : [hostSlotOf(m)], status?.config?.playerName) ?? slotsOf(m).at(-1);
      await reloadStatus();
      setRunId(m.id);
      setMe(s, m.id);
      setSlot(s);
      setTaken(seat?.taken || []);
      if (seat?.name) setMyName(seat.name);
      setPack(m);
    } catch (e) {
      // a cut-off or edited file fails in JSON.parse – the browser's own message (English, "position 5") helps nobody
      setError(e instanceof SyntaxError ? t('join.notJson', 'This invite is incomplete or damaged. Ask for the invite file again, or copy the whole text.')
        : e.code === 'runIsLocal' ? t('join.ownRun', 'You created this run on this computer – it’s already in your runs. The invite is for the other players.')
          : t('join.bad', 'This is not a valid SoulLink invite: {msg}', { msg: e.message }));
    }
  };
  const withMyName = () => (myName.trim() && pack.players?.[mine] ? { ...pack.players, [mine]: { ...pack.players[mine], name: myName.trim() } } : pack.players);
  const build = async () => {
    setBusy(true);
    setError(null);
    setBuildError(null);
    const pid = newProgressId();
    setProgressId(pid);
    try {
      const res = await api.post('/api/runs/build', {
        progressId: pid, runId: pack.id, romId: rom.id, patchId: patch?.id || null, values: pack.randomizer.values, randomize: pack.randomizer.enabled,
        seeds: pack.randomizer.seeds, sharedSeed: pack.randomizer.sharedSeed, players: withMyName(), name: pack.name, mode: runMode(pack),
        // GB / GBA: every player's game too (a few MB) – a link session (trades, battles) runs every seat here, from
        // byte-identical games (docs/MULTIPLAYER.md); not with the pair's other title, nor DS/3DS (large, no link yet)
        // (nor from another release of a randomized run: the others' worlds are built from the host's release)
        buildFor: !pair && !(otherRelease && pack.randomizer?.enabled) && ['gba', 'gb', 'gbc'].includes(pack.game?.system) && slots.length > 1 ? [mine, ...slots.filter((s) => s !== mine)] : [mine],
        // with the pair's other title our run is built for the game we play (live tracking, cover, trophies)
        expectedOutputs: pack.expectedOutputs, rules: pack.rules, gameId: joinGameId(pack, rom, rootOf), hackId: pack.game?.hackId, hackName: pack.game?.hackName || undefined,
        // same file name as the host's ("Robin – Silberne Edition Randomized.gbc", not the raw header title; a hack –
        // also a pre-patched one without a patch file – by its name, as the host's wizard does); our own title on a pair join
        gameTitle: pack.patch?.name || hackById(pack.game?.hackId)?.name || pack.game?.hackName || (pair ? titleOf(pair.yours) : gameById(pack.game?.id) ? gameTitle(gameById(pack.game.id)) : undefined),
        ...(intro && fromIntro ? { introSave: true, introSlot: mine } : {}),
      });
      setLog(res.log);
      setMe(mine, pack.id);
      // The shared doc still has the host's name for this seat. Ours goes in as the newest write, so the sync hands
      // it to everyone – right away when the run's doc is open, else once it opens (app.mjs).
      // With the pair's other title, the game we play goes along: the others' own build of our seat (from their edition)
      // isn't our game – their spoiler view says so.
      const name = myName.trim();
      const game = pair ? pair.yours : null;
      if ((name || game) && doc?.runId === pack.id) doc.set(`player:${mine}`, { ...(doc.get(`player:${mine}`) || {}), ...(name ? { name } : {}), ...(game ? { game } : {}) });
      else if (name || game) try { localStorage.setItem(`sl-joinname-${pack.id}`, JSON.stringify({ slot: mine, name, game })); } catch {}
      await reloadStatus();
      await reloadManifest(pack.id);
      toast({ kind: 'ok', title: t('join.ready', 'You’re in!'), text: t('join.readyText', 'Your game is built – have fun.') });
      navigate('soullink', { run: pack.id });
    } catch (e) {
      setBuildError(e.message || String(e));
    }
    setProgressId(null);
    setBusy(false);
  };

  // Play together: the joining player's own game, any linkable one (views/playtogether.mjs) – then the same as a build
  const togetherJoined = async (seat) => {
    setMe(seat, pack.id);
    const name = myName.trim();
    if (name && doc?.runId === pack.id) doc.set(`player:${seat}`, { ...(doc.get(`player:${seat}`) || {}), name });
    else if (name) try { localStorage.setItem(`sl-joinname-${pack.id}`, JSON.stringify({ slot: seat, name })); } catch {}
    await reloadStatus();
    await reloadManifest(pack.id);
    toast({ kind: 'ok', title: t('join.ready', 'You’re in!'), text: t('pt.joinedText', 'Your game is ready – have fun together.') });
    navigate('soullink', { run: pack.id });
  };
  const together = !!pack && runMode(pack) === 'together';

  return html`<div class="stack-l">
    <div class="topbar"><h1>${together ? t('pt.joinTitle', 'Join Play together') : t('join.title', 'Join a SoulLink')}</h1>
      <button class="btn small ghost" onClick=${() => navigate('soullink', { new: '' })}>${t('join.hostInstead', 'No invite? Host one yourself')}</button></div>
    <p class="muted">${together ? t('pt.joinIntro', 'Pick the game you want to play – your own, with its save. Then the app connects you with the others.')
      : inviteId ? t('join.introFriend', 'A friend invited you. Once they let you in, the app fetches the run, builds the same game from your own copy and connects you.')
      : t('join.introAny', 'Somebody created the run. Enter the code they give you – the app fetches the invite, builds the same game from your own copy and connects you.')}</p>
    ${error && html`<div class="warning error" role="alert">${error}</div>`}
    <section class="panel stack">
      <h2>${pack ? t('join.step1', '1 · Open the invite') : inviteId ? t('join.step1Friend', '1 · Your invite') : t('join.step1Code', '1 · Enter the invite code')}</h2>
      ${pack ? html`<p class="note">${t('join.loaded', 'Invite from {name}: {run}', { name: pack.players?.[hostSlotOf(pack)]?.name || hostSlotOf(pack).toUpperCase(),
          run: runMode(pack) === 'nuzlocke' ? t('runs.modeSolo', 'Solo Nuzlocke')
            : together ? t('pt.loaded', 'Play together with {n} players ({names}) – no challenge rules, everyone plays their own game', { n: slots.length, names: joinNames(slots.map((s) => pack.players?.[s]?.name || s.toUpperCase())) })
            : t('join.loadedLink', 'SoulLink with {n} players ({names})', { n: slots.length, names: joinNames(slots.map((s) => pack.players?.[s]?.name || s.toUpperCase())) }) })}</p>
        ${runMode(pack) === 'soullink' && html`<div class="stack-s join-rules"><b class="small">${t('join.rules', 'The rules of this run')}</b>
          <${RulesSummary} rules=${rulesWithDefaults(pack.rules, 'soullink')} players=${slots.length} />
          <span class="tiny faint">${t('join.rulesHost', '{name} set them as the host – they apply to everyone, and only {name} can change them later.', { name: pack.players?.[hostSlotOf(pack)]?.name || hostSlotOf(pack).toUpperCase() })}</span></div>`}`
        : html`${friendInvite?.error && html`<p class="warning" role="alert">${t('join.inviteFailed', 'The invite couldn’t be opened: {msg}', { msg: friendInvite.error })}</p>`}
          ${inviteId && !friendInvite ? html`<p class="small muted">${t('common.loading', 'Loading …')}</p>`
            : html`<${JoinCode} key=${friendInvite?.code || 'code'} invite=${friendInvite?.code ? friendInvite : null} onPack=${(p, seat) => load(JSON.stringify(p), seat)} />`}
          <details class="group"><summary>${t('join.fileInstead', 'Or use an invite file')}</summary><div style="padding:4px 14px 12px"><${InviteDrop} onText=${load} /></div></details>`}
    </section>
    ${together && html`<${TogetherJoinStep} key=${pack.id} pack=${pack} slots=${slots} mine=${mine} setSlot=${setSlot} taken=${taken} myName=${myName} onJoined=${togetherJoined} />`}
    ${pack && !together && html`<section class="panel stack">
      <h2>${t('join.step2', '2 · Your game')}</h2>
      ${rom && editions.length > 1 && html`<div class="row small"><span class="muted">${t('join.playWith', 'Play with')}</span>
        <div class="seg" role="radiogroup" aria-label=${t('join.playWith', 'Play with')}>${editions.map((e) => {
          const on = rootOf(e.gameId) === rootOf(rom.gameId);
          return html`<button role="radio" aria-checked=${on} class=${on ? 'on' : ''} onClick=${() => setPickedRomId(e.id)}>${titleOf(rootOf(e.gameId))}</button>`;
        })}</div></div>`}
      ${rom ? html`<p class="small"><span class="chip ok">${t('join.found', 'Found in your library')}</span> <span class="mono">${rom.name}</span></p>
        ${pair && html`<p class="small"><span class="chip ok">${t('join.pairChip', 'Other edition')}</span> ${pair.randomized
          ? t('join.pairRando', 'You play {yours} with the host’s randomizer settings – your world is your own.', { yours: titleOf(pair.yours) })
          : t('join.pairTitle', 'You play {yours}, the host plays {host} – that’s fine: everyone catches in their own game.', { yours: titleOf(pair.yours), host: titleOf(pair.host) })}</p>`}
        ${otherRelease && !pair && html`<p class="small muted">${pack.randomizer?.enabled
          ? t('join.otherReleaseRando', 'Another release than the host’s ({host}) – you play it with the host’s randomizer settings, in a world of your own.', { host: releaseOf(baseCrc) || `CRC32 ${baseCrc}` })
          : t('join.otherRelease', 'Another release than the host’s ({host}) – that’s fine: everyone plays their own copy in this run.', { host: releaseOf(baseCrc) || `CRC32 ${baseCrc}` })}</p>`}`
        : html`<p class="warning">${baseCrc && needsIdenticalRom(pack) && !ownWorldJoin(pack) ? t('join.missingExact', 'This run is {kind}, so everyone needs exactly the same release: {release}. Add it to your library first.', {
            kind: pack.patch || pack.game?.hackId || pack.game?.hackName ? t('join.kindPatched', 'a ROM hack') : t('join.kindRandom', 'randomized'), release: releaseOf(baseCrc) || `CRC32 ${baseCrc}` })
            + (ownReleases.length ? ' ' + t('join.youHave', 'You have: {list}.', { list: ownReleases.map((r) => releaseOf(r.crc) || r.name).join(', ') }) : '')
            + (ownMate ? ' ' + (isHackRun(pack) ? t('join.pairNeedsPlain', 'Your copy of {game} only fits a run without ROM hack.', { game: titleOf(mateId) })
              : t('join.pairNeedsOwnWorld', 'Your copy of {game} doesn’t fit here: this run gives everyone the very same world.', { game: titleOf(mateId) })) : '')
          : baseCrc && !gameById(pack.game?.id) ? t('join.missing', 'Add your own copy of the base game (CRC32 {crc}) to the library first.', { crc: baseCrc })
          : mateId && gameById(mateId) && (!needsIdenticalRom(pack) || ownWorldJoin(pack)) ? t('join.missingPair', 'Add your own copy of {game} or {mate} to the library first – both editions work in this run.', { game: titleOf(hostRoot), mate: titleOf(mateId) })
          : t('join.missingGame', 'Add your own copy of {game} to the library first.', { game: gameById(pack.game?.id) ? gameTitle(gameById(pack.game.id)) : pack.game?.title || pack.game?.code || '?' })}</p>
          <div><button class="btn" onClick=${() => navigate('library')}>${t('nav.library', 'Library')}</button></div>`}
      ${pack.patch && (patch ? html`<p class="small"><span class="chip ok">${t('join.patchFound', 'Patch found')}</span> <span class="mono">${patch.name}</span></p>`
        : html`<p class="warning">${t('join.patchMissing', 'Add the patch for {hack} to your library.', { hack: pack.patch.name })}</p>`)}
      ${slots.length > 1 && html`<div class="row small"><span class="muted">${t('join.iAm', 'I am')}</span>
        <div class="seg" role="radiogroup">${slots.map((s) => html`<button role="radio" aria-checked=${mine === s} class=${mine === s ? 'on' : ''} onClick=${() => setSlot(s)}
          title=${taken.includes(s) ? t('join.takenTitle', 'Already in the run') : ''} style=${taken.includes(s) && mine !== s ? 'opacity:.55' : ''}>${pack.players?.[s]?.name || s.toUpperCase()}</button>`)}</div></div>
        ${myName.trim() && pack.players?.[mine]?.name !== myName.trim() && html`<p class="small muted">${t('join.asName', 'You’ll play as {name} – that’s the name the others see.', { name: myName.trim() })}</p>`}
        ${taken.includes(mine) && html`<p class="small warning info">${t('join.takenHint', 'The host’s app says {name} is already in the run. Only pick it if that’s you on another computer.', { name: pack.players?.[mine]?.name || mine.toUpperCase() })}</p>`}`}
      ${shinyNote(pack) && html`<p class="small muted">${t('join.shiny', 'This run changes shinies ({what}) – your game gets the same.', { what: shinyNote(pack) })}</p>`}
      ${pack.game?.system === '3ds' && pack.randomizer?.enabled && html`<p class="small muted">${pair ? t('join.ctrNotePair', 'A randomized 3DS run: your game is rebuilt from your own decrypted copy – a few GB and a few minutes.') : t('join.ctrNote', 'A randomized 3DS run: your game is rebuilt from your own decrypted copy – a few GB and a few minutes. Afterwards souldew checks that it matches the host’s byte for byte.')}</p>`}
      <${IntroSaveOption} intro=${intro} forget=${forgetIntro} on=${fromIntro} onChange=${setFromIntro} disabled=${busy} />
      <div><button class="btn primary big" disabled=${busy || !rom || (pack.patch && !patch)} onClick=${build}>${busy ? t('new.building', 'Building …') : t('join.build', 'Build my game & join')}</button></div>
      ${buildError && !busy && html`<${BuildError} text=${buildError} />`}
      ${busy && html`<${BuildProgress} state=${progress} name=${(s) => pack.players?.[s]?.name || s?.toUpperCase() || ''} />`}
      ${(busy ? progress?.log || [] : log).length > 0 && html`<div class="log">${(busy ? progress.log : log).map(buildLogText).join('\n')}</div>`}
    </section>`}
  </div>`;
}
