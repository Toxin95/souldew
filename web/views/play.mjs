import { html, useState, useEffect, useRef, useCallback } from '/vendor/htm-preact.mjs';
import { useApp, Led, saveDiagnostics, copy } from '../lib/ui.mjs';
import { bridgeState } from '../lib/livebridge.mjs';
import { IS_MAC, IS_WIN, PLATFORM, shortcut } from '../lib/platform.mjs';
import { diag } from '../lib/diag.mjs';
import { Icon } from '../lib/icons.mjs';
import { t, ago } from '../lib/i18n.mjs';
import { api } from '../lib/api.mjs';
import { serverErrorText } from '../lib/errors.mjs';
import { gameById, gameTitle, speciesName, hackById, itemName, moveName, pokeapi } from '../lib/data.mjs';
import { players as getPlayers, live, othersOf, runMode, runSection, runStateId, isTogether, togetherGames, missedQuestion, openAreas, markMissed, locationChoices, areaForCatch, genOfRun, profileOf, rules as getRules, logCheat, logWagerPaid, slotsOf, levelCap, pairState, areaName, dupeOf, areaForPlace, encounter, beforeBalls } from '../lib/run.mjs';
import { findEntry, readLiveParty, readLiveBattle, playerBattle, withBattleHp, confirmFaints, inBattleFlag, LiveTables, expandedEntry, battleEndUnsure, gameLang } from '/shared/live/parse.mjs';
import { systemGeneration } from '/shared/romid.mjs';
import { ctrInstallOnly } from '/shared/ctr.mjs';
import { applyCheat, cheatsFor, cheatBlock, cheatAllowed, bagLayoutKey, CHEATS, readBalls, zCrystals, locateCtrBag, moneyMax } from '/shared/live/cheats.mjs';
import { CheatMenu, cheatConfirmText, cheatDoneText, cheatFailText } from './cheatmenu.mjs';
import { DeathReveal, effectiveSpeed } from '../lib/reveal.mjs';
import { MusicKeyTracker } from '/shared/live/location.mjs';
import { probeGen67, runningVersion, locateCtrParty } from '/shared/live/gen67.mjs';
import { PlayHome } from './playhome.mjs';
import { PartyGrid } from './party.mjs';
import { PartnerScreens, PartnerTiles, usePartnerLayout, useScreenShare } from './partnerscreen.mjs';
import { StatePanel, SaveAge, useSaveGuard, describeState, stateInfo, slotName, SHOT, MANUAL_SLOTS, AUTO_SLOT, otherCoreText, BROWSER_GB_CORE } from './savestates.mjs';
import { RunStrip, LinkedPairs, BattlePanel, RulesDrawer, useBattlePanelPrefs } from './session-info.mjs';
import { LocationSign, readHere, nextHere, areaOfHere, musicInfo, loadRomLocations, romSpeciesNow, romDataReady, romMaps3Now, romOwnNow, romDataNow, resetRomData } from './location.mjs';
import { FeatureCheck, romFeatures } from '/shared/live/features.mjs';
import { gymCapsFamily, hgssCaps, trialsPassed } from '/shared/routes.mjs';
import { hardCapOn, cheatGroups } from '/shared/rules.mjs';
import { hardCapWant, hardCapRomWhy } from '/shared/live/hardcap.mjs';
import { battleTrainerId } from '/shared/live/raidhp.mjs';
import { isBossTrainer } from '/shared/live/bosses.mjs';
import { bossModeAvailable } from '/shared/modes.mjs';
import { countBout } from '../lib/modes.mjs';
import { gbLiveEntry } from '/shared/live/romwram.mjs';
import { gbBaseFromApi } from '/shared/live/selfcheck.mjs';
import { pairRandoOk } from '/shared/restart.mjs';
import { LiveCheck, verifiedTable } from '../lib/livecheck.mjs';
import { ConfidenceNote } from './confidence.mjs';
import { TeamGuard } from '/shared/live/teamguard.mjs';
import { RulesTab, EncounterModal } from './board.mjs';
import { ChoicesTab } from './playtogether.mjs';
import { LaunchStage, insertCover } from './launchstage.mjs';
import { CartInsert } from './cartinsert.mjs';
import { launchConfig, launchRightsNow } from '../lib/handheld/look.mjs';
import { play as playCue } from '../lib/sound.mjs';
import { addSample, typicalReach, offeredSteps, beyondReach, topIsMax, HELD } from '../lib/reach.mjs';
import { SlowWatch, slowTips } from '../lib/slowdown.mjs';
import { FfScaleWatch } from '../lib/ffhint.mjs';
import { MissedTracker, openQuestions, queueQuestions, dropQuestion, missedWait, RECHECK_READS } from '../lib/missed.mjs';
import { gpuBackends } from '/shared/gpu.mjs';
import { CTR_LAYOUTS, ctrLayoutAspect } from '/shared/ctrlayout.mjs';
import { SharedWorld, WorldToggle, WORLD_SYSTEMS, worldEnabled, setWorldEnabled, followEnabled, setFollowEnabled, worldWhyText } from '../lib/sharedworld.mjs';
import { worldWhy, worldWhySlots } from '/shared/worldwhy.mjs';
import { worldFamily } from '/shared/playtogether.mjs';
import { builtGameOf } from '/shared/restart.mjs';
import { rpsFor } from '../lib/worldrps.mjs';
import { leadOf } from '/shared/worldicons.mjs';
import { linkAllowed, linkedText, reasonText as linkReason, linkUnavailable, LinkBar, LINK_ASKS } from './linkplay.mjs';
import { claimPad } from '../lib/padnav.mjs';
import { playPlan, BAR_H, GAP, STRIP_H } from '../lib/playlayout.mjs';
import { LiveStatus, SlowChip, FfScaleChip, AttentionCard, useAttention, useDockFold, useSize, revealIn } from './playdock.mjs';
import { useUndock, useOverviewSync } from '../lib/overview.mjs';
import { Zones, zoneItems, gridStyle, cardLabel, CARD_ICON, useArrange, EditBar, UndockMenu, AwayPill, FoldedStrip, undockGroups } from './playzones.mjs';
import { PartnerRelay } from './partnerrelay.mjs';
import { usePlayLayouts, savePlayLayouts } from '../lib/playlayouts.mjs';
import { arrangementOf, presetFor, withCustom, withoutCustom, applyCustom, groupOfCard } from '/shared/playlayouts.mjs';
import { TURBO_AUDIO, TURBO_AUDIO_EVENT, readTurboAudio, writeTurboAudio } from './settings/play.mjs';
import { settingsLink } from '../lib/settingsindex.mjs';
import { shinyThreshold } from '/shared/shiny.mjs';
import { ctrUpdateNote } from '../lib/ctrupdate.mjs';
import { presenceLoop, presenceBody } from '../lib/presence.mjs';
import { useDiscordPlay, discordGame } from '../lib/discordactivity.mjs';
import { resolveHotkeys, hotkeyOf, keyMatches } from '../lib/controls.mjs';
import { uiScaleKeyDown, setPlayKeys } from '../lib/uiscale.mjs';
import { hotkeyHint, comboLabel } from './guide.mjs';
import { ClockMenu } from './clockmenu.mjs';
import { targetClock, canSetClock, targetHasClock, saveClock, clockLabel } from '../lib/clock.mjs';
import { hostSlotOf } from '/shared/hostrules.mjs';

import { WagerPay } from '../lib/wagerpay.mjs';
import { gameOfEntry, readMoney, moneyText, gameLinked } from '/shared/linkbattle.mjs';
import { worldTable, readCamera } from '/shared/world.mjs';
import { raidFor } from '../lib/raid.mjs';
import { RaidDock, useRaidShown } from './raid.mjs';
import { useTogether, makeBag, gameWhy, giftsAllowed } from '../lib/together.mjs';
import { GiftDialog, WatchModal, BattleStrip, PingButton, giftWhyText } from './together.mjs';
/**
 * What each shortcut of Settings › Controls does (lib/controls.mjs HOTKEYS – one entry each, test/controls.test.mjs
 * checks that none is missing and that the play view acts on no key of its own): `a` = the session's actions.
 */
export const HOTKEY_ACTIONS = {
  ffHold: (a) => a.ffHold(true),
  ffToggle: (a) => a.ffToggle(),
  turbo: (a) => a.turbo(),
  faster: (a) => a.faster(),
  slower: (a) => a.slower(),
  pause: (a) => a.pause(),
  reset: (a) => a.reset(),
  quicksave: (a) => a.quicksave(), // the selected slot (last saved / loaded one)
  quickload: (a) => a.quickload(),
  ...Object.fromEntries([1, 2, 3, 4].flatMap((n) => [[`save${n}`, (a) => a.quicksave(n)], [`load${n}`, (a) => a.quickload(n)]])),
  screenshot: (a) => a.screenshot(),
  mute: (a) => a.mute(),
  louder: (a) => a.louder(),
  quieter: (a) => a.quieter(),
  fullscreen: (a) => a.fullscreen(),
};

let TABLES = null;
async function liveTables() {
  if (TABLES) return TABLES;
  const j = (f) => fetch(`/shared/data/${f}`).then((r) => r.json());
  const [charsetGen1, charsetGen2, charsetGen3, gen1Index, gen3Index, gen4, addresses] = await Promise.all([
    j('charset_gen1.json'), j('charset_gen2.json'), j('charset_gen3.json'), j('gen1_index_to_dex.json'), j('gen3_index_to_dex.json'), j('gen4.json'), j('addresses.json'),
  ]);
  // (Game Boy: the app's base stats check the team's stats where the ROM's own aren't known – shared/live/selfcheck.mjs)
  TABLES = { T: new LiveTables({ charsetGen1, charsetGen2, charsetGen3, gen1Index, gen3Index, gen4, gbBase: gbBaseFromApi(pokeapi()) }), addresses };
  return TABLES;
}

const SPEEDS = [1, 2, 3, 4];
// Settings › "Max" turbo step (config.turboMax): after 4× comes "as fast as this computer can" – no limit at all.
const MAX = Infinity;
const speedText = (s) => (s === MAX ? t('play.speedMax', 'Max') : `${s}×`);
// what you hear while fast-forwarding; 'plain' takes the turbo mixer out of the sound path altogether

/** What to play: a run (slot = me) or a single library game. */
function useTarget() {
  const { route, manifest, runId, setRunId, library, me } = useApp();
  const p = route.params;
  useEffect(() => {
    if (p.run && p.run !== runId) setRunId(p.run);
  }, [p.run]);
  if (p.run && manifest?.id === p.run) {
    const out = manifest.outputs?.[me];
    if (!out) return { error: 'noRom', runId: manifest.id };
    return {
      kind: 'run', key: `run-${manifest.id}-${me}`, system: manifest.game?.system || 'nds', code: manifest.game?.code, title: manifest.game?.title,
      rom: `/api/runs/${manifest.id}/file?inline=1&name=${encodeURIComponent(out.rom)}`, name: out.rom.replace(/\.\w+$/, ''),
      saveUrl: `/api/runs/${manifest.id}/save/${me}`, stateId: runStateId(manifest, me), label: manifest.name, gameId: manifest.game?.id,
      runId: manifest.id, params: { run: manifest.id }, hackId: manifest.game?.hackId || null,
      // the run's game may call more Pokémon shiny (shared/shiny.mjs) – the live reader counts them as the game does
      shinyOdds: shinyThreshold(manifest.shiny),
    };
  }
  if (p.rom) {
    const r = library?.roms?.find((x) => x.id === p.rom);
    if (!r) return library ? { error: 'missing' } : null;
    const id = p.patch ? `${p.rom}|${p.patch}` : p.rom;
    return {
      kind: 'solo', key: id, system: r.system, code: r.code, title: r.title, gameId: r.gameId,
      hackId: (p.patch ? library.patches?.find((x) => x.id === p.patch)?.hackId : r.hackId) || null, // (what souldew was seen reading – verified.json)
      rom: p.patch ? `/api/library/patched?romId=${encodeURIComponent(p.rom)}&patchId=${encodeURIComponent(p.patch)}` : `/api/library/rom?id=${encodeURIComponent(p.rom)}`,
      name: r.name.replace(/\.\w+$/, ''), saveUrl: `/api/saves/solo?id=${encodeURIComponent(id)}`, stateId: id,
      // (a ROM patched before it was added is named after its hack – server/lib/library.mjs describeRom)
      label: p.patch ? library.patches.find((x) => x.id === p.patch)?.name : r.hackId && hackById(r.hackId) ? hackById(r.hackId).name : r.customHack || (gameById(r.gameId) ? gameTitle(gameById(r.gameId)) : r.title),
      params: { rom: p.rom, patch: p.patch || undefined },
    };
  }
  return null;
}

export function PlayView() {
  const { status, navigate, session, route } = useApp();
  const target = useTarget();
  const running = session?.target;
  const home = route.params.home !== undefined;
  // The running game is drawn by the app shell (GameSession), so it keeps going in every other section.
  // (a link session of this run counts as this run's game: web/lib/linksession.mjs)
  if (running && !home && (!target || target.key === running.key || (running.link && running.runId && running.runId === target.runId))) return null;
  if (!target || home) return html`<div class="stack-l">${running && html`<${RunningBanner} />`}<${PlayHome} /></div>`;
  if (target.error === 'noRom') {
    return html`<div class="panel empty-state">
      <${Icon} name="link" size=${64} />
      <h2>${t('play.noRom', 'Your game for this run isn’t built yet')}</h2>
      <p class="muted prose">${t('play.noRomText', 'Open the run to build your game – or to finish joining with the invite.')}</p>
      <div class="row"><button class="btn primary big" onClick=${() => navigate('soullink', { run: target.runId })}>${t('play.openRun', 'Open the run')}</button>
        <button class="btn big" onClick=${() => navigate('play')}>${t('play.pickOther', 'Play something else')}</button></div>
    </div>`;
  }
  if (target.error) return html`<${PlayHome} />`;
  // 3DS: souldew's own player when its 3DS part is there (and Azahar isn't chosen in Settings), else Azahar on its own
  // (ticket #72: no Vulkan on this computer – the page says why, instead of opening Azahar without a word). A .cia is
  // installed in Azahar, the built-in player can't start it: Azahar for it, with how to install it (ext.ciaText).
  if (target.system === '3ds' && (!status?.ctr?.ok || status?.config?.emulatorFor?.['3ds'] === 'azahar' || ctrInstallOnly(target.rom))) {
    return html`<${ExternalPlay} target=${target} emu="azahar" noVulkan=${status?.ctr?.missing === 'vulkan' && status?.config?.emulatorFor?.['3ds'] !== 'azahar'} />`;
  }
  const choice = status?.config?.emulatorFor?.[target.system] || 'builtin';
  if (choice !== 'builtin' && status?.emulators?.[choice]?.installed) return html`<${ExternalPlay} target=${target} emu=${choice} />`;
  if (running) return html`<${SwitchGame} next=${target} />`;
  return html`<${StartGame} target=${target} />`;
}

/** The 3DS layouts' names (shared/ctrlayout.mjs CTR_LAYOUTS). */
function ctrLayoutLabel(id) {
  return {
    tb: t('play.l3dsTb', 'Top screen above the bottom one'),
    lr: t('play.l3dsLr', 'Side by side'),
    large: t('play.l3dsLarge', 'Large top screen, small bottom screen'),
    bt: t('play.l3dsBt', 'Bottom screen above the top one'),
    top: t('play.l3dsTop', 'Top screen only'),
  }[id] || id;
}

/**
 * The built-in 3DS player stopped (its host crashed or gave up – some graphics drivers can't run it): what happened,
 * and one click to play 3DS games in Azahar instead (Settings › Games › Emulators › Nintendo 3DS), which opens this game
 * there – or offers to install Azahar first.
 */
function CtrFailed({ fail, target, onClose }) {
  const { status, reloadStatus, toast, navigate, endSession } = useApp();
  const [busy, setBusy] = useState(false);
  // the game file itself is the problem (encrypted, not a 3DS game, missing): Azahar wouldn't play it either
  const noAzahar = ['ctrEncrypted', 'ctrIncomplete', 'notCtr', 'romNotFound', 'ctrInArchive', 'badRomUrl'].includes(fail.code);
  const toAzahar = async () => {
    setBusy(true);
    try {
      await api.post('/api/config', { emulatorFor: { ...(status?.config?.emulatorFor || {}), '3ds': 'azahar' } });
      await reloadStatus();
      endSession(); // (the game is gone already – nothing left to save)
      navigate('play', target.params);
    } catch (e) {
      toast({ kind: 'death', title: 'Azahar', text: e.message });
      setBusy(false);
    }
  };
  return html`<div class="screen-confirm ctr-failed" role="alertdialog" aria-live="assertive">
    <div class="grow stack-s">
      <b>${t('ctr.failedTitle', 'The 3DS game has stopped')}</b>
      ${fail.message && html`<span class="small">${fail.message}</span>`}
      ${!noAzahar && html`<span class="small muted">${fail.renderer === 'software'
        ? t('ctr.failedSoftwareHint', 'Vulkan doesn’t work with this graphics card or its driver, and without the graphics card the game stopped. Azahar, the free 3DS emulator app, plays the same games – with live tracking – and can use the graphics card with OpenGL (its graphics settings). You can switch back any time in Settings › Games.')
        : t('ctr.failedHint', 'Some graphics cards and drivers can’t run souldew’s built-in 3DS player yet. Azahar, the free 3DS emulator, plays the same games – with live tracking. You can switch back any time in Settings › Games.')}</span>`}
    </div>
    <div class="row">
      ${!noAzahar && html`<button class="btn small primary" data-pad-first disabled=${busy} onClick=${toAzahar}>${t('ctr.useAzahar', 'Play 3DS games in Azahar')}</button>`}
      <button class="btn small ghost" onClick=${() => saveDiagnostics({ ctrFailed: fail })}><${Icon} name="save" size=${14} />${t('play.diag', 'Save diagnostics')}</button>
      <button class="btn small ghost" data-pad-back onClick=${onClose}>${t('play.close', 'Close game')}</button>
    </div>
  </div>`;
}

/** Tells the local server every minute that this game runs (state set) – and once that it stopped (null, or unmounted). */
function usePresence(state) {
  const loop = useRef(null);
  if (!loop.current) loop.current = presenceLoop({ send: (s) => api.post('/api/presence', presenceBody(s)).catch(() => {}) });
  const key = state ? `${state.system}|${state.mode}` : '';
  useEffect(() => { loop.current.set(state); }, [key]);
  useEffect(() => () => loop.current.set(null), []);
}

function StartGame({ target }) {
  const { startSession, linkPlay, linkSessions } = useApp();
  // a link session of this run this page dropped out of: rejoin (or leave it) first – the game would start from a save
  // the link is about to replace (web/lib/linksession.mjs › rejoin)
  const held = !target.link && linkPlay?.phase === 'rejoinable' && linkSessions?.runId === target.runId;
  useEffect(() => {
    if (!held) startSession(target);
  }, [target.key, held]);
  if (!held) return null;
  return html`<div class="panel empty-state stack">
    <p>${t('linkplay.rejoinFirst', 'Your game is still part of a link with the others. Rejoin it – or leave it – before you play on alone.')}</p>
    <div class="row"><button class="btn primary" onClick=${() => linkSessions.rejoin()}>${t('linkplay.rejoin', 'Rejoin')}</button>
      <button class="btn ghost" onClick=${() => linkSessions.leave('left')}>${t('linkplay.dropIt', 'Leave it')}</button></div>
  </div>`;
}

/** Shown on the Play overview while a game keeps running in the corner. */
function RunningBanner() {
  const { session, navigate, closeSession } = useApp();
  return html`<div class="panel row running-banner">
    <${Led} on color="green" /><span class="grow">${t('play.runningNow', 'Running now:')} <b>${session.target.label}</b></span>
    <button class="btn small primary" onClick=${() => navigate('play', session.target.params)}><${Icon} name="play" size=${14} />${t('play.backToGame', 'Back to the game')}</button>
    <button class="btn small ghost" onClick=${() => closeSession()}>${t('play.close', 'Close game')}</button>
  </div>`;
}

/** Another game was picked while one is running – never switch silently. */
function SwitchGame({ next }) {
  const { session, navigate, closeSession } = useApp();
  return html`<div class="panel empty-state">
    <${Icon} name="play" size=${56} />
    <h2>${t('play.switchTitle', '{name} is still running', { name: session.target.label })}</h2>
    <p class="muted prose">${t('play.switchText', 'Close it to start {next}. Your in-game save is kept and the game picks up where you left off next time.', { next: next.label })}</p>
    <div class="row"><button class="btn big" onClick=${() => navigate('play', session.target.params)}>${t('play.backToGame', 'Back to the game')}</button>
      <button class="btn primary big" onClick=${() => closeSession()}>${t('play.switchConfirm', 'Close it & start {next}', { next: next.label })}</button></div>
  </div>`;
}

function hash(u8, step = 7) {
  let h = 2166136261;
  for (let i = 0; i < u8.length; i += step) h = Math.imul(h ^ u8[i], 16777619);
  return `${u8.length}:${h >>> 0}`;
}
// Saves: every byte counts – a sampled hash would miss small changes and skip the upload.
const saveHash = (u8) => hash(u8, 1);
const blank = (u8) => u8.every((b) => b === 0xff) || u8.every((b) => b === 0);

const ls = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      // private mode
    }
  },
};
const GEN = { gb: 1, gbc: 2, gba: 3, nds: 4 };

/**
 * The running game. Mounted by the app shell for as long as the session lasts, so it never stops when
 * you open another section: `mode` "full" fills the Play page, "mini" floats in the corner.
 */
export function GameSession({ session, mode }) {
  const { manifest, doc, me, applySnap, revealDeaths, ballsSeen, toast, docVersion, onlineSlots, navigate, closeSession, reopenSession, link, status, reloadStatus, runData, linkSessions, linkPlay, linkStatus, library, wagerRef, lastMoment } = useApp();
  const payRef = useRef(null); // link battle wagers into this game (web/lib/wagerpay.mjs) – only the player's own run game
  const target = session.target;
  // the launch animation (Settings › Play › Launch animation) – what the membership allows at this moment (shared/
  // handheld.mjs launchRights; a membership that ended keeps the settings and plays what the tier allows now):
  // - Supporter and souldew+: your handheld in 3D (views/launchstage.mjs) over the screen area while the game boots
  //   underneath – it never makes the game wait, and it is silent;
  // - free: the 2D module sliding into the console (views/cartinsert.mjs, never with reduced motion) – it clicks in.
  // Off (or the general "Play animations" switched off): nothing, the module's click sounds when the game appears.
  const launchCfg = launchConfig(status?.config);
  const [three] = useState(() => launchRightsNow().three);
  const [launching, setLaunching] = useState(() => mode === 'full' && !launchCfg.off && three);
  const [inserting, setInserting] = useState(() => mode === 'full' && !launchCfg.off && !three
    && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // The emulator stays invisible until the core has started (and the module is home): no black canvas or RetroArch
  // menu flashing behind the animation. It loads all the while – only its visibility waits.
  const [screenShown, setScreenShown] = useState(mode !== 'full');
  const animated = useRef(launching || inserting); // the 3D launch is silent; the module plays its own click
  const overlaid = useRef(launching); // the picture comes up under the 3D launch: no fade-in of its own
  const game = gameById(target.gameId);
  const frame = useRef(null);
  const [phase, setPhase] = useState('loading'); // loading | running | error
  const [speed, setSpeedState] = useState(1);
  const [realSpeed, setRealSpeed] = useState(null); // measured, when the computer can't keep up with `speed`
  const [paused, setPaused] = useState(false);
  const [volume, setVolumeState] = useState(() => ls.get('sl-volume', 0.6));
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    if (screenShown || inserting) return undefined;
    if (phase === 'running') {
      setScreenShown(true);
      // no animation (reduced motion / turned off): the module still clicks in – when the game appears
      if (!animated.current) playCue('cartInsert', status?.config?.sounds !== false);
      return undefined;
    }
    const late = setTimeout(() => setScreenShown(true), 20000); // the core never started: show what the player says
    return () => clearTimeout(late);
  }, [screenShown, inserting, phase]);
  const [turboAudio, setTurboAudioState] = useState(readTurboAudio);
  // changed in Settings › Play while this game runs in the corner: it switches at once
  useEffect(() => {
    const on = (e) => TURBO_AUDIO.includes(e.detail) && setTurboAudioState(e.detail);
    addEventListener(TURBO_AUDIO_EVENT, on);
    return () => removeEventListener(TURBO_AUDIO_EVENT, on);
  }, []);
  const [soundOpen, setSoundOpen] = useState(false);
  const [cheatOpen, setCheatOpen] = useState(false);
  const raidShownNow = useRaidShown(); // a raid to show in the dock (views/raid.mjs)
  const [confirmCheat, setConfirmCheat] = useState(null); // the cheat waiting for its yes: { id (CHEATS), amount }
  const [cheatAmount, setCheatAmount] = useState(10); // how many of an item the cheats menu adds (CHEAT_AMOUNTS)
  const [slow, setSlow] = useState(null); // { reached, tips } – this computer can't hold full speed (lib/slowdown.mjs)
  const [ffHint, setFfHint] = useState(null); // { target, reached, scale } – the 3DS resolution holds back fast-forward (lib/ffhint.mjs)
  // the cheats this game's bag can take (shared/live/cheats.mjs cheatsFor), comma-joined: a string, so setting the same
  // list again on every reading doesn't render anew
  const [cheatGame, setCheatGame] = useState('');
  const liveRef = useRef({ entry: null, state: null }); // the live reader's game entry and state – the cheats find the bag with them
  const capRead = useRef(null); // the hard level cap: the last read's badges and caps, with the moment of the game it was made in
  const [layout, setLayoutState] = useState(() => ls.get('sl-ds-layout', 'tb')); // tb | lr
  // 3DS screens (shared/ctrlayout.mjs): the player page arranges them, switchable while playing
  const [layout3ds, setLayout3dsState] = useState(() => (CTR_LAYOUTS.includes(ls.get('sl-3ds-layout', 'tb')) ? ls.get('sl-3ds-layout', 'tb') : 'tb'));
  const [layoutOpen, setLayoutOpen] = useState(false);
  // The game clock (views/clockmenu.mjs): the offset this game started with (its player page has it – a change counts
  // from the next start), and the menu
  const [startClock] = useState(() => targetClock(target, { doc, manifest }));
  const [clockOpen, setClockOpen] = useState(false);
  // 3DS: the screens scaled smoothly (linear filtering) instead of crisp pixels – switchable while playing
  const [smooth3ds, setSmooth3dsState] = useState(() => ls.get('sl-3ds-smooth', false) === true);
  const [ctrFail, setCtrFail] = useState(null); // the 3DS player stopped: { message } – offers Azahar instead
  // "Playing now" (lib/presence.mjs, Settings › General): counted only while the game really runs – not while it loads,
  // after the 3DS player stopped, or with the setting off. Only the system and solo / Nuzlocke / SoulLink go out.
  usePresence(status?.config?.presence !== false && phase === 'running' && !ctrFail
    ? { system: target.system, mode: target.kind === 'run' ? runMode(manifest) : 'solo' } : null);
  const [fs, setFs] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [panelPrefs, setPanelPrefs] = useBattlePanelPrefs();
  // the running game's generation, from its memory table entry (a DS game is Gen 4 or 5, a 3DS game 6 or 7) – the system
  // alone until the game is found
  const [liveGen, setLiveGen] = useState(null);
  const [liveGame, setLiveGame] = useState(''); // … and its entry's id (the battle helper's catch chance: Ruby/Sapphire's quirk)
  const [liveBadges, setLiveBadges] = useState(null); // the badges read from the game (Discord: a game outside a run has no run doc)
  const [osd, setOsd] = useState(null);
  const [mine, setMineState] = useState(null); // latest live party read from RAM
  // The live loop reads RAM every 700 ms – only re-render the session when something visible changed.
  const setMine = (m) => setMineState((prev) => (JSON.stringify(prev) === JSON.stringify(m) ? prev : m));
  const [battle, setBattleState] = useState(null); // what's on the other side right now (readLiveBattle)
  const [here, setHere] = useState(null); // where the player is right now (location.mjs readHere)
  // what souldew has confirmed it can read in this game (shared/live/features.mjs) – held items and moves only once
  // they all have names
  const [features, setFeatures] = useState(null);
  const [conf, setConf] = useState(null); // how sure souldew is per feature (web/lib/livecheck.mjs) – the team's line
  const [ctrUpdate, setCtrUpdate] = useState(null); // 3DS: the update the game started with (server/lib/ctrupdate.mjs)
  const setBattle = (b) => setBattleState((prev) => (JSON.stringify(prev) === JSON.stringify(b) ? prev : b));
  const [demo, setDemo] = useState(false); // a catching demo is on (an NPC's battle – not shown, but still a battle)
  const [liveState, setLiveStateRaw] = useState({ status: 'searching' });
  const setLiveState = (x) => setLiveStateRaw((prev) => (prev.status === x.status && prev.entry === x.entry ? prev : x));
  const [pendingLoad, setPendingLoad] = useState(null); // { slot, bytes } – state load waiting for confirmation
  const [statesOpen, setStatesOpen] = useState(false);
  const closeStates = useCallback(() => setStatesOpen(false), []);
  // the dock next to the game (views/playdock.mjs, lib/playlayout.mjs): measured play area, folded or not, the
  // "something happened" card over the game, the partners' tiles and windows
  const bodyRef = useRef(null);
  const area = useSize(bodyRef);
  const barRef = useRef(null);
  const barSize = useSize(barRef);
  // the play view's areas in windows of their own (lib/overview.mjs: "Everything but the game" or one area – on another
  // screen if you like); the cards folded to their strip (⌘I / Ctrl+I, remembered on this computer)
  const undock = useUndock();
  const [folded, setFolded] = useDockFold();
  const attn = useAttention();
  const pl = usePartnerLayout();
  const [statesVer, setStatesVer] = useState(0); // bumped after every save → the open panel reads the list again
  const [sel, setSel] = useState(() => ls.get(`sl-state-sel-${session.target.stateId}`, 1)); // F5 / F8 work on this slot
  const selRef = useRef(sel);
  selRef.current = sel;
  const pickSlot = (n) => {
    if (!MANUAL_SLOTS.includes(n)) return;
    setSel(n);
    ls.set(`sl-state-sel-${session.target.stateId}`, n);
  };
  const shotRef = useRef(null); // recent picture of the game – the state taken on close has no frame left to grab
  const infoRef = useRef(null); // () => team / badges / core for a state's card
  const turboHeld = useRef(false);
  const lastSpeed = useRef(2); // the turbo speed picked last – what the fast-forward hotkeys play at
  // the fast-forward hotkeys (Settings › Controls; Tab held / Shift+Tab unless re-bound, lib/controls.mjs)
  const hotRef = useRef(null);
  hotRef.current = resolveHotkeys(status?.config?.controls);
  const hint = (id) => hotkeyHint(hotRef.current[id]); // " (P)" after a button's name – nothing when it has no key
  const speedRef = useRef(1);
  speedRef.current = speed;
  const isDs = target.system === 'nds';
  // Games with an IR cartridge (HeartGold/SoulSilver, Black/White 1+2) answer the main menu with
  // "A communication error has occurred" in the melonDS core once a save exists (any save, DeSmuME's too – still so in
  // the bundled melonDS 0.9.3, checked 11/2026). DeSmuME runs them fine and is the faster core for them anyway: in town
  // ~10 ms per frame on an M1, the same as "DeSmuME 2015" and with any core option (lib/reach.mjs).
  // (3DS: Azahar in the New 3DS mode – states of another core or mode can't be loaded, and a state of the other mode
  // would stop the game)
  // The fast player (playernative.html, server/lib/native.mjs): DS, GBA and Game Boy run in souldew's native host –
  // melonDS with its JIT, mGBA, SameBoy – at full speed with uncapped fast-forward, unless Settings › "Fast player" is
  // off or its part is missing. When it can't start the game, the session switches to the browser emulator by itself.
  const [nativeOn, setNativeOn] = useState(() => !!target.link || (target.system !== '3ds' && status?.config?.nativeCore !== false && !!status?.native?.cores?.[target.system] && !!status?.native?.ids?.[target.system]));
  // (the browser emulator's Game Boy: mGBA since 3.0.2 – its states have this id; Gambatte's before had none, savestates.mjs)
  const core = target.system === '3ds' ? 'azahar-n3ds' : nativeOn ? status.native.ids[target.system] : isDs && /^(IPK|IPG|IRB|IRA|IRE|IRD)/.test(target.code || '') ? 'desmume' : target.system === 'gb' || target.system === 'gbc' ? BROWSER_GB_CORE : '';
  // What fast-forward really reaches in this game on this computer (lib/reach.mjs), remembered per game and core: the
  // turbo steps it can't reach aren't offered – the highest one then plays as fast as the computer manages.
  // (3DS: "-2" – before 2.7.2 the 3DS player counted the pictures it got, not the frames the game ran, and so measured
  // every fast-forward step as about 1×: the lists remembered then would keep offering only 1× and 4×)
  const reachKey = `sl-reach-${target.system}-${target.code || target.key}-${core || 'default'}${target.system === '3ds' ? '-2' : ''}`;
  const [reachList, setReachList] = useState(() => ls.get(reachKey, []));
  const reach = typicalReach(reachList);
  const reachRef = useRef(reach);
  reachRef.current = reach;
  const steps = offeredSteps(status?.config?.turboMax === true ? [...SPEEDS, MAX] : SPEEDS, reach);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const rulesRef = useRef(false); // the rules drawer owns the keyboard while it is open
  rulesRef.current = rulesOpen && mode === 'full';
  const volRef = useRef(volume); // quick repeated +/- build on each other
  volRef.current = volume;
  const pendingRef = useRef(null);
  const pendingTimer = useRef(null);
  // Missed encounters (solo Nuzlocke and SoulLink): every Pokémon key seen this session (a catch is a new key), the
  // battles that ended without one (web/lib/missed.mjs) and the questions about them waiting for an answer.
  const [questions, setQuestions] = useState([]); // MissedTracker records + their area – the first open one is asked
  const monKeys = useRef(null);
  const missedTr = useRef(null);
  if (!missedTr.current) missedTr.current = new MissedTracker();
  // One more look for the team (ticket #98): X/Y and Omega Ruby/Alpha Sapphire may keep their party where souldew
  // isn't reading while the place it reads still holds the old team – so the live loop searches the game's memory for
  // the party when a wild battle ends, before a question is asked (MissedTracker.recheckReady) and on "I caught it".
  // { can: this game's party can be searched for, want: when a search was asked for, start / done: the last one's }
  const partyCheck = useRef({ can: false, want: 0, start: 0, done: 0 });
  // "I caught it" and souldew still doesn't see it: the board's own manual entry for that area ({ area, species, q, made })
  const [manualFor, setManualFor] = useState(null);
  const liveRead = useRef({ boxes: false, party: 0 }); // does the live read see the PC; party size (a full one sends a catch there)
  const noteMons = (mons) => {
    const known = mons.filter((m) => m?.key);
    if (!monKeys.current) return void (monKeys.current = new Set(known.map((m) => m.key))); // the team we started with
    for (const m of known) {
      if (monKeys.current.has(m.key)) continue;
      monKeys.current.add(m.key);
      if (!m.isEgg) missedTr.current.newMon(Date.now(), m.species || null); // (an egg is never a catch)
    }
  };
  // The long-running loops below must always see the current applySnap (the doc may load later).
  const snapRef = useRef(applySnap);
  snapRef.current = applySnap;
  const resyncRef = useRef(null); // "Re-sync from game" (the live loop sets it while the game runs)
  // Deaths shown when the game shows them (lib/reveal.mjs): the live loop runs every reading through it – the team,
  // the battle helper and the run see a Pokémon go down once the game has shown it; its death is recorded at once
  // (applySnapshot `held`). revealRef: the run reveals the held deaths the play view no longer holds.
  const revealer = useRef(null);
  if (!revealer.current) revealer.current = new DeathReveal();
  const revealRef = useRef(revealDeaths);
  revealRef.current = revealDeaths;
  // "Nothing counts before your first Poké Balls" (lib/run.mjs beforeBalls): the bag is looked at every few seconds
  // until this player's rules have started
  const ballsRef = useRef(null);
  ballsRef.current = { waiting: target.kind === 'run' && !!doc && !!manifest && !!me && beforeBalls(doc, manifest, me), seen: ballsSeen };
  const emu = () => frame.current?.contentWindow?.__emu;
  const isRun = target.kind === 'run';
  // (the hard level cap at the start – the player page boots held then; switched on later, the play view holds it itself.
  // A run whose doc isn't here yet boots held too: the play view lets go as soon as it sees the rule is off)
  const [hardRef0] = useState(() => isRun && (!doc || !manifest || (!isTogether(manifest) && !doc.get('run:status', null) && hardCapOn(getRules(doc, manifest)) && !hardCapRomWhy(manifest))));
  const solo = isRun && runMode(manifest) === 'nuzlocke';
  // Boss sudden death: watch for boss battles (the run's game must be one souldew tells them in – shared/modes.mjs)
  const bossWatch = useRef(false);
  bossWatch.current = isRun && !!doc && !!manifest && getRules(doc, manifest).bossDeath === true && bossModeAvailable(manifest?.game?.id, { hack: !!(manifest?.game?.hackId || manifest?.game?.hackName || manifest?.patch) });
  const bossNow = useRef(false);
  const [bossOn, setBossOn] = useState(false);
  // The bomb (shared/modes.mjs): every battle that ends is counted – the host's app makes the bomb jump
  const battleWas = useRef(false);
  useEffect(() => {
    const now = !!battle?.enemy?.species;
    if (battleWas.current && !now && isRun && doc && manifest && me && !doc.get('run:status', null)) countBout(doc, manifest, me);
    battleWas.current = now;
  }, [!!battle?.enemy?.species]);
  // Where you are and whom you fight, for the stream overlays (shared/overlay.mjs "where:<slot>"): written only
  // when the place or the battle changes, never per frame – the partners get it with the next sync like the rest.
  const whereKey = here ? `${here.gen}.${here.id}.${battle?.kind || ''}.${battle?.enemy?.species || ''}.${bossOn ? 'b' : ''}` : '';
  // `wild`: the last wild Pokémon fought at this place (set when its battle ends, below) – it stays with the place
  // until the player moves on; the board's "Missed" fills it in (lib/run.mjs lastWildAt).
  useEffect(() => {
    if (!isRun || !doc || !me || !here) return;
    // (`boss`: a boss battle under Boss sudden death – the stream overlay lights "on the line")
    const fight = battle?.enemy?.species ? { kind: battle.kind || 'wild', species: battle.enemy.species, level: battle.enemy.level ?? null, ...(bossOn ? { boss: true } : {}) } : null;
    const was = doc.get(`where:${me}`, null);
    const wild = was?.wild && was.gen === here.gen && was.id === here.id ? was.wild : null;
    doc.set(`where:${me}`, { gen: here.gen, id: here.id, name: here.name, at: Date.now(), ...(fight ? { fight } : {}), ...(wild ? { wild } : {}) });
  }, [whereKey, isRun, doc, me]);
  const stateUrl = (slot) => `/api/saves/state?id=${encodeURIComponent(target.stateId)}&slot=${slot}`;

  // a reset or a loaded state: the deaths held for the game to show are shown now
  const revealNow = () => {
    revealer.current.releaseAll();
    revealRef.current?.(null);
  };
  const armLoad = (p) => {
    pendingRef.current = p;
    setPendingLoad(p);
    clearTimeout(pendingTimer.current);
    if (p) pendingTimer.current = setTimeout(() => armLoad(null), 6000);
  };
  useEffect(() => () => {
    clearTimeout(pendingTimer.current);
    clearTimeout(flash.timer);
  }, []);

  const flash = useCallback((text, ms = 1200) => {
    setOsd(text);
    clearTimeout(flash.timer);
    flash.timer = setTimeout(() => setOsd(null), ms);
  }, []);

  // a step's label – the highest one offered says "max" when it plays as fast as this computer manages (lib/reach.mjs)
  const stepText = (s) => (topIsMax(stepsRef.current, s, reachRef.current) ? t('play.speedTopMax', '{set} · max', { set: speedText(s) }) : speedText(s));
  // "▶▶ 4×" – and when this computer usually can't get there in this game, what it does get to
  const turboFlash = (s) => (beyondReach(s, reachRef.current)
    ? flash(t('play.speedReach', '▶▶ {set} – this computer usually manages ≈{n}× in this game', { set: stepText(s), n: reachRef.current }), 2500)
    : flash(`▶▶ ${stepText(s)}`));
  const setSpeedRef = useRef(null);
  const setSpeed = useCallback((s) => {
    speedRef.current = s; // quick repeated clicks build on each other
    emu()?.setSpeed(s);
    setSpeedState(s);
    if (s > 1) lastSpeed.current = s;
    if (s > 1) turboFlash(s);
    else flash('▶ 1×');
  }, []);
  setSpeedRef.current = setSpeed;

  const applyVolume = (v, m = muted) => {
    emu()?.setVolume(m ? 0 : v);
  };

  const actions = {
    pause: () => {
      const e = emu();
      if (!e?.ready) return;
      e.togglePause();
      setPaused(e.paused());
      flash(e.paused() ? t('play.paused', 'Paused') : '▶');
    },
    turbo: () => {
      // the next step up, after the highest back to 1× (the current one may no longer be on offer, lib/reach.mjs)
      setSpeed(stepsRef.current.find((s) => s > speedRef.current) ?? 1);
    },
    // fast-forward while the hotkey (Tab) is held: the turbo speed picked last, back to the set speed on release
    ffHold: (on) => {
      if (on === turboHeld.current) return;
      turboHeld.current = on;
      const ff = lastSpeed.current > 1 ? lastSpeed.current : 3;
      emu()?.setSpeed(on ? ff : speedRef.current);
      if (on) turboFlash(ff);
    },
    // fast-forward on / off (Shift+Tab): between 1× and the turbo speed picked last
    ffToggle: () => setSpeed(speedRef.current > 1 ? 1 : lastSpeed.current > 1 ? lastSpeed.current : 3),
    faster: () => setSpeed(stepsRef.current.find((s) => s > speedRef.current) ?? stepsRef.current.at(-1)),
    slower: () => setSpeed([...stepsRef.current].reverse().find((s) => s < speedRef.current) ?? 1),
    quicksave: async (slot = selRef.current) => {
      if (!emu()?.ready) return;
      let ok = false;
      let shot = null;
      try {
        // (a 3DS state comes from the native host – a promise; EmulatorJS hands it over at once)
        const st = await emu().getState();
        shot = Promise.resolve(emu().snapshot?.(SHOT)).catch(() => null); // the picture for the card, taken with the state
        const res = st ? await fetch(stateUrl(slot), { method: 'PUT', headers: { 'x-soullink': '1' }, body: st }) : null;
        ok = !!res?.ok;
      } catch {
        ok = false;
      }
      if (ok) {
        flash(t('play.stateSaved', 'State {n} saved', { n: slot }));
        pickSlot(slot);
        await describeState(target.stateId, slot, shot, infoRef.current?.());
        setStatesVer((v) => v + 1);
      } else toast({ kind: 'death', title: t('play.stateSaveFailed', 'Couldn’t save state {n}', { n: slot }), text: t('play.stateSaveFailedText', 'The state wasn’t written to disk. Try again in a moment.') });
    },
    // Loading a state throws away everything since then → it needs a second press / click to go through.
    quickload: async (slot = selRef.current) => {
      if (!emu()?.ready) return;
      if (pendingRef.current?.slot === slot) return actions.confirmLoad();
      let r = null;
      let bytes = null;
      try {
        r = await fetch(stateUrl(slot));
        if (r.ok) bytes = new Uint8Array(await r.arrayBuffer());
      } catch {
        bytes = null;
      }
      if (!bytes) {
        armLoad(null);
        return flash(r?.status === 404 ? t('play.noState', 'Slot {n} is empty', { n: slot }) : t('play.stateReadFailed', 'Couldn’t read slot {n}', { n: slot }));
      }
      // a state of another core (or 3DS mode) can't be loaded – as the states panel says (and a 3DS one would stop the game)
      const info = await fetch(`/api/saves/states?id=${encodeURIComponent(target.stateId)}`).then((x) => x.json()).then((l) => l.find((x) => x.slot === slot)?.info).catch(() => null);
      const other = info ? otherCoreText(info.core, core) : null;
      if (other) {
        armLoad(null);
        return flash(other);
      }
      armLoad({ slot, bytes });
    },
    confirmLoad: () => {
      const p = pendingRef.current;
      armLoad(null);
      if (!p || !emu()?.ready) return;
      // the 3DS player answers whether the core took the state (false: another build's or a broken one); EmulatorJS
      // answers nothing – loaded
      Promise.resolve(emu().loadState(p.bytes)).catch(() => false).then((ok) => {
        if (ok === false) return flash(t('play.stateLoadFailed', 'Couldn’t load this state – the game goes on where it was'));
        payRef.current?.restarted(); // (a wager written since isn't in that state)
        revealNow(); // (a death the game was showing is recorded – loading a state doesn't take it back)
        pickSlot(p.slot);
        flash(MANUAL_SLOTS.includes(p.slot) ? t('play.stateLoaded', 'State {n} loaded', { n: p.slot }) : t('states.loaded', '“{name}” loaded', { name: slotName(p.slot) }));
      });
    },
    cancelLoad: () => armLoad(null),
    screenshot: async () => {
      if (!emu()?.ready) return;
      let png;
      try {
        png = await emu().screenshot();
      } catch {
        return flash(t('play.screenshotFailed', 'Couldn’t take a screenshot'));
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      a.download = `${target.name}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      flash(t('play.screenshot', 'Screenshot saved'));
    },
    mute: () => {
      const next = !muted;
      setMuted(next);
      applyVolume(volume, next);
      flash(next ? t('play.muted', 'Sound off') : t('play.unmuted', 'Sound on'));
    },
    volume: (v) => {
      const nv = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
      volRef.current = nv;
      setVolumeState(nv);
      ls.set('sl-volume', nv);
      if (muted && nv > 0) setMuted(false);
      applyVolume(nv, false);
      flash(`♪ ${Math.round(nv * 100)} %`);
    },
    louder: () => actions.volume(volRef.current + 0.1),
    quieter: () => actions.volume(volRef.current - 0.1),
    // what you hear while fast-forwarding – applied by the effect below
    turboAudio: (m) => {
      if (!TURBO_AUDIO.includes(m)) return;
      setTurboAudioState(m);
      writeTurboAudio(m); // Settings › Play › Turbo audio shows the same value
    },
    layout3ds: (id) => {
      if (!CTR_LAYOUTS.includes(id)) return;
      setLayout3dsState(id);
      ls.set('sl-3ds-layout', id);
      emu()?.setOption?.('ctr_layout', id);
    },
    smooth3ds: (on) => {
      setSmooth3dsState(!!on);
      ls.set('sl-3ds-smooth', !!on);
      emu()?.setOption?.('ctr_smooth', !!on);
    },
    layout: () => {
      if (target.system === '3ds') {
        // the key / menu shortcut cycles through the 3DS layouts
        return act.current.layout3ds(CTR_LAYOUTS[(CTR_LAYOUTS.indexOf(layout3ds) + 1) % CTR_LAYOUTS.length]);
      }
      const next = layout === 'tb' ? 'lr' : 'tb';
      setLayoutState(next);
      ls.set('sl-ds-layout', next);
      const e = emu();
      e?.setOption?.('melonds_screen_layout', next === 'lr' ? 'Left/Right' : 'Top/Bottom');
      e?.setOption?.('desmume_screens_layout', next === 'lr' ? 'left/right' : 'top/bottom');
    },
    // Fullscreen covers the whole session (game + your team), not just the game frame.
    // The whole page goes fullscreen (not just the session), so toasts, alerts and the rules drawer stay visible;
    // the session then covers the screen via .is-fs.
    // (only from the big view – the mini player has no fullscreen layout)
    fullscreen: () => {
      if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
      if (modeRef.current === 'full') document.documentElement.requestFullscreen?.()?.catch?.(() => {});
    },
    reset: () => setConfirmReset(true),
    // back to the overview – staying on this game's page would start it again right away
    // (asks first when there is progress since the last in-game save – see closeSession in app.mjs)
    close: () => {
      const full = modeRef.current === 'full';
      // a run's game goes back to its overview (SoulLink / Nuzlocke), free play to the play page
      closeSession(() => full && navigate(isRun ? runSection(manifest) : 'play'));
    },
    expand: () => navigate('play', target.params),
  };

  const act = useRef(actions);
  act.current = actions;

  // the volume and cheat popovers close on Escape and on any click outside them
  useEffect(() => {
    if (!soundOpen && !cheatOpen && !layoutOpen) return;
    const close = () => {
      setSoundOpen(false);
      setCheatOpen(false);
      setLayoutOpen(false);
    };
    const away = (e) => !e.target.closest?.('.sound-wrap, .cheat-wrap, .layout-wrap') && close();
    const esc = (e) => e.key === 'Escape' && close();
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc);
    window.addEventListener('blur', away); // a click into the game frame
    return () => {
      removeEventListener('pointerdown', away);
      removeEventListener('keydown', esc);
      window.removeEventListener('blur', away);
    };
  }, [soundOpen, cheatOpen, layoutOpen]);

  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  // Leaving the big view (another section, the overview): no fullscreen of a page the game no longer covers, and the
  // panels that only exist in the big view don't pop up again on the way back.
  useEffect(() => {
    if (mode === 'full') return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setStatesOpen(false);
    setRulesOpen(false);
    setSoundOpen(false);
  }, [mode]);

  // Keyboard shortcuts – from inside the emulator frame (fromGame) always, from the page only while
  // the game is shown big (in the mini player the page's keys belong to the page).
  const onKey = useCallback((k, fromGame) => {
    const hot = hotRef.current;
    // Releasing the hold key – or focus leaving the game (`blur`) – always ends a held fast-forward (focus may have left
    // the game in between; Shift may be let go first).
    if (!k.down) {
      if (turboHeld.current && (k.blur || keyMatches(k, hot?.ffHold))) act.current.ffHold(false);
      return false;
    }
    // the "Load state?" prompt over the game: Escape says no (as in every prompt – no shortcut of its own)
    if (k.key === 'Escape' && pendingRef.current && !k.ctrl && !k.alt && !k.meta) {
      act.current.cancelLoad();
      return true;
    }
    // ⌘I / Ctrl+I folds or unfolds the dock (views/playdock.mjs); ⌘B / Ctrl+B pressed in the game goes to the sidebar
    // (app.mjs listens on the page, which doesn't see the game frame's keys)
    const mod = (k.ctrl || k.meta) && !k.alt && !k.shift;
    const letter = (k.key || '').toLowerCase();
    if (mod && k.down && !k.repeat && letter === 'i' && modeRef.current === 'full') {
      setFolded((f) => !f);
      return true;
    }
    if (mod && k.down && !k.repeat && letter === 'b' && fromGame) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', metaKey: !!k.meta, ctrlKey: !!k.ctrl, cancelable: true }));
      return true;
    }
    // every other key: a shortcut of Settings › Controls (lib/controls.mjs HOTKEYS) – exactly its key and modifiers
    const id = hotkeyOf(k, hot);
    // none: from inside the game, the interface size's ⌘+ / ⌘− / ⌘0 (lib/uiscale.mjs – the page doesn't see the frame's keys)
    if (!id) return !!fromGame && uiScaleKeyDown(k, { fromGame: true });
    // from inside the game always; from the page only while the game is shown big (in the mini player the page's keys
    // belong to the page) – and never Tab there, which keeps moving the focus between controls
    if (!fromGame && (modeRef.current !== 'full' || k.key === 'Tab')) return false;
    if (id === 'ffHold') act.current.ffHold(true);
    else if (!k.repeat) HOTKEY_ACTIONS[id](act.current);
    return true;
  }, []);

  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'emu-started') setPhase('running');
      // the fast player couldn't start this game: the browser emulator takes over (a new frame) – said once, calmly, so
      // a slower fast-forward has a reason (#84); why it didn't start goes into "Save diagnostics"
      if (e.data?.type === 'emu-native-failed') {
        const why = String(e.data.message || '').slice(0, 300);
        diag('perf', { type: 'nativeFallback', system: target.system, game: target.gameId || target.code || null, message: why });
        setNativeOn(false);
        toast({ kind: 'warn', title: t('play.nativeFellBack', 'Running in the browser emulator'),
          text: t('play.nativeFellBackText', 'The fast player couldn’t start this game, so fast-forward is slower this time. The next start tries the fast player again.'),
          action: { label: t('play.diag', 'Save diagnostics'), run: () => saveDiagnostics() } });
      }
      // the 3DS player stopped (the host crashed or gave up): say so over the game and offer Azahar for 3DS games
      if (e.data?.type === 'emu-error' && target.system === '3ds') {
        const renderer = e.data.renderer ? String(e.data.renderer).slice(0, 20) : null;
        diag('perf', { type: 'ctrFailed', message: String(e.data.message || '').slice(0, 500), detail: String(e.data.detail || '').slice(0, 1000), renderer });
        setCtrFail({ message: String(e.data.message || ''), code: e.data.code ? String(e.data.code) : null, detail: String(e.data.detail || ''), renderer });
      }
      // the 3DS player stepped down to a safer renderer by itself (Settings › About › Troubleshooting › 3DS renderer: Automatic)
      if (e.data?.type === 'emu-renderer' && target.system === '3ds') {
        const labels = { compat: t('set.ctrRendererCompat', 'Vulkan (compatibility)'), software: t('set.ctrRendererSoftware', 'Software') };
        diag('perf', { type: 'ctrRenderer', from: String(e.data.from || ''), to: String(e.data.to || '') });
        // (Software: on most PCs far too slow to play, and Azahar's own Software renderer has crashed there too (#98) – the
        // Azahar app with OpenGL is what plays the game on such a card: the toast leads there)
        const soft = e.data.to === 'software';
        toast({ kind: 'warn', ...(soft ? { ttl: 30000 } : {}), title: t('ctr.rendererSwitched', '3DS player: now with {mode}', { mode: labels[e.data.to] || String(e.data.to) }),
          text: soft ? t('ctr.rendererSoftwareAzahar', 'Vulkan doesn’t work with this graphics card or its driver, so the game now runs without the graphics card – very slow on most computers, and it may stop. To play properly, use the Azahar app for 3DS games (Settings › Games): it plays the same games with live tracking and can use the graphics card with OpenGL.')
            : t('ctr.rendererSwitchedCompat', 'The game stopped right after starting, so souldew started it again in a more compatible Vulkan mode. souldew remembers this for this graphics card; you can change it in Settings › About › Troubleshooting.'),
          action: { label: t('play.slowSettings', 'Open Settings'), run: () => navigate('settings', settingsLink(soft ? 'emulator-for' : 'ctr-renderer')) } });
      }
      // the 3DS game runs but has shown nothing but black for a while (lib/ctrplayer.mjs watchBlack): a cut-off copy of the
      // game or a driver that can't draw it – say what helps, and keep it for "Save diagnostics"
      if (e.data?.type === 'emu-black' && target.system === '3ds') {
        diag('perf', { type: 'ctrBlack', seconds: Number(e.data.seconds) || 0, renderer: String(e.data.renderer || ''), title: String(e.data.title || ''), frames: Number(e.data.frames) || 0, liveMemory: !!e.data.liveMemory });
        toast({ kind: 'warn', ttl: 30000, title: t('ctr.blackTitle', 'The 3DS game shows only a black screen'),
          text: t('ctr.blackText', 'If it stays black, the game file may be incomplete – add the same game file again (Library › Add files) – it replaces the broken copy – or your graphics driver can’t draw it: try Settings › About › 3DS renderer › Software. “Save diagnostics” in the sound menu records what souldew sees.') });
      }
      // the 3DS player's stream to its host (ticket #77): every open and end – with the WebSocket's close code – for
      // "Save diagnostics"; no picture over any way: what can cause it (lib/ctrplayer.mjs tellNoPicture)
      if (e.data?.type === 'emu-stream' && target.system === '3ds') {
        diag('perf', { type: 'ctrStream', event: String(e.data.event || ''), kind: e.data.kind ? String(e.data.kind) : null, n: Number(e.data.n) || 0, frames: Number(e.data.frames) || 0,
          ms: Number(e.data.ms) || null, running: e.data.running ?? null, why: e.data.why ? JSON.parse(JSON.stringify(e.data.why)) : null, next: e.data.next ? String(e.data.next) : null });
      }
      if (e.data?.type === 'emu-nopicture' && target.system === '3ds') {
        diag('perf', { type: 'ctrNoPicture', kind: e.data.kind ? String(e.data.kind) : null, opens: Number(e.data.opens) || 0 });
        toast({ kind: 'warn', ttl: 30000, title: t('ctr.noPictureTitle', 'No picture from the 3DS game'), text: String(e.data.message || '') });
      }
      if (e.data?.type === 'emu-key') onKey(e.data, true);
      if (e.data?.type === 'emu-pad') {
        // controller hotkeys (lib/controls.mjs padActions): ffHold comes pressed and released
        if (['turbo', 'pause', 'ffToggle'].includes(e.data.action)) act.current[e.data.action]();
        else if (e.data.action === 'ffHold') act.current.ffHold(e.data.down !== false);
      }
      // EmulatorJS flushed the battery save by itself (periodic save) – write it to disk now.
      if (e.data?.type === 'emu-saved') window.dispatchEvent(new Event('sl-save-now'));
    };
    // typing in a field, or answering the prompt over the screen (missed encounter) by keyboard: not the game's keys; a
    // dialog (unsaved-progress, death alert …) or the rules drawer is open: its keys, not the game's
    const notGame = (target) => !!target?.closest?.('input,textarea,select,dialog,.rules-drawer,.screen-confirm') || !!rulesRef.current || !!document.querySelector('dialog[open]');
    const down = (e) => {
      if (notGame(e.target)) return;
      if (onKey({ key: e.key, code: e.code, keyCode: e.keyCode, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, down: true, repeat: e.repeat }, false)) e.preventDefault();
    };
    const up = (e) => onKey({ key: e.key, code: e.code, keyCode: e.keyCode, down: false }, false);
    // the hold key released while the window had no focus (alt-tab, a click into another app): end a held turbo anyway
    const blur = () => turboHeld.current && onKey({ key: 'Tab', code: 'Tab', down: false, blur: true }, false);
    // the interface size's shortcuts (lib/uiscale.mjs) leave the page's keys to the game's shortcuts while it is shown
    // big – ⌘+ / ⌘− stay the game speed there, as since 2.8 – the same keys onKey acts on
    const offUi = setPlayKeys((k) => modeRef.current === 'full' && !notGame(k.target) && !!hotkeyOf(k, hotRef.current));
    addEventListener('message', onMsg);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', blur);
    const offMenu = window.sls?.on?.('emu', (a) => act.current[a]?.());
    return () => {
      offUi();
      removeEventListener('message', onMsg);
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', blur);
      offMenu?.();
    };
  }, [onKey]);

  // Once running: load the save from disk, resume where you left off, then poll RAM (live) and persist
  // the battery save.
  useEffect(() => {
    if (phase !== 'running') return;
    let stopped = false;
    let lastSave = null; // hash of what is known to be on disk (set only after a successful PUT/GET)
    let loadedOk = false; // the save on disk was read (or there is none) – until then never upload
    let chain = Promise.resolve();
    const state = { onDiag: (d) => diag('battle', d) }; // the battle reader's decisions (parse.mjs note)
    let entry = null;
    applyVolume(volume, muted);
    const put = (bytes, keepalive = false) => fetch(target.saveUrl, { method: 'PUT', headers: { 'x-soullink': '1' }, body: bytes, keepalive });
    const readSave = () => {
      try {
        const e = emu();
        const bytes = e?.ready ? e.getSave() : null;
        // a never-written cartridge (all 0xFF / 0x00) is not a save – don't put it on disk
        const ok = bytes?.length && !blank(bytes) ? bytes : null;
        // (Gen 2 keeps the PC box chosen in Bill's PC in the cartridge's RAM: the live reader takes it from here –
        // shared/live/parse.mjs readBoxGB2; a catch with a full team is written there at once)
        if (ok) state.gbSram = ok;
        return ok;
      } catch {
        return null; // emulator busy – next round
      }
    };
    // All uploads run one after another, so an older body can never land after a newer one.
    // `given` = bytes read synchronously by the caller (e.g. while the frame is being torn down).
    const persist = (given) => {
      if (target.link?.discard) return chain; // (a link session that fell out of step: its saves don't count)
      chain = chain.then(async () => {
        if (!loadedOk || target.link?.discard) return;
        const bytes = given || readSave();
        if (!bytes) return;
        const h = saveHash(bytes);
        if (h === lastSave) return;
        try {
          const res = await put(bytes);
          if (res.ok) {
            lastSave = h; // otherwise the next round tries again
            guard.saved(h);
            payRef.current?.saved(); // (a wager written into the game is in its save now)
            // fresh in-game save: re-take "where you left off" so it matches the save on disk again
            if (!given) saveAuto(grabState());
          }
        } catch {
          // offline / server busy – the periodic loop retries
        }
      });
      return chain;
    };
    // a link session that falls out of step waits for the uploads already on their way before the run's save goes back
    // (web/lib/linksession.mjs beforeRestore) – one landing after the restore would bring the session's save back
    if (target.link) target.link.settle = () => chain.catch(() => {});
    // "Where you left off": a state next to the battery save. It is only resumed while the save on disk
    // is still the one it was taken with – after an in-game save elsewhere the save wins.
    const autoKey = `sl-auto-${target.stateId}`;
    const saveAuto = (st) => {
      if (!st) return;
      chain = chain.then(async () => {
        if (!loadedOk) return;
        try {
          const body = await st; // (3DS: a promise)
          if (!body) return;
          const res = await fetch(stateUrl(AUTO_SLOT), { method: 'PUT', headers: { 'x-soullink': '1' }, body });
          if (res.ok) {
            ls.set(autoKey, { at: Date.now(), save: lastSave, core });
            // its card picture: a fresh one, or the recent one once the frame is gone (closing)
            const shot = Promise.resolve(stopped ? null : emu()?.snapshot?.(SHOT)).catch(() => null).then((b) => b || shotRef.current);
            await describeState(target.stateId, AUTO_SLOT, shot, infoRef.current?.());
          }
        } catch {
          // best effort
        }
      });
    };
    // 3DS: the host stops the game for a moment to copy the state (~0.1–0.4 s without sound, lib/ctrplayer.mjs getState)
    // – it is taken at the next quiet moment of the game's sound (a scene change, a menu, a fade), or after `within` ms
    // without one. Other systems: right away (their states are small).
    let autoWaiting = false;
    const autoWhenQuiet = async (within) => {
      if (autoWaiting) return; // (the one waiting saves what is current by then)
      autoWaiting = true;
      try {
        await emu()?.quietMoment?.(within);
      } catch {
        // take it anyway
      } finally {
        autoWaiting = false;
      }
      if (!stopped) saveAuto(grabState());
    };
    const grabState = () => {
      try {
        return emu()?.ready ? emu().getState() : null;
      } catch {
        return null;
      }
    };
    const flushNow = () => persist();
    // Page is going away (tab closed, reload, desktop window closed): no time to queue – send now.
    // keepalive bodies are capped at 64 KB, so bigger saves (NDS: 512 KB) are a plain best-effort fetch.
    const onPageHide = () => {
      if (!loadedOk || target.link?.discard) return;
      const bytes = readSave();
      if (!bytes || saveHash(bytes) === lastSave) return;
      try {
        put(bytes, bytes.length < 60000).catch(() => {});
      } catch {
        // ignore
      }
    };
    const onVisibility = () => document.visibilityState === 'hidden' && persist();
    // Closed from the UI (lib/lastmoment.mjs): the last battery save and "where you left off" while the player is still
    // there – the fast player and the 3DS player answer getState through their frame, which the cleanup below is too
    // late for. The close waits for the state's bytes (returned); their upload goes on after the frame is gone.
    // Quitting the app waits for the uploads too (the second function: the chain they are queued on).
    let lastTaken = false;
    const offLast = lastMoment?.set(() => {
      if (stopped || !loadedOk) return null;
      lastTaken = true;
      const bytes = !target.link?.discard ? readSave() : null;
      if (bytes) persist(bytes);
      const st = grabState();
      saveAuto(st);
      return st;
    }, () => chain);
    window.addEventListener('sl-save-now', flushNow);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    let autoTimer = null;
    let songTimer = null;
    let raidTimer = null;
    let offAudio = null; // the mixer's event feed (diagnostics)
    let inBattle = false; // the live battle reader sees a battle (the turbo mixer's 'battle' song key)
    // "Save diagnostics" (ticket #56): was "where you left off" loaded ('loaded' | 'none' | 'olderSave' (the save on disk
    // is newer) | 'otherCore' | 'missing' | 'failed'), and the game file's SHA-1 (a modified or bad dump)
    let resumed = null;
    const romHash = target.system === '3ds' ? Promise.resolve(null)
      : api.get(`/api/diagnostics/romhash?rom=${encodeURIComponent(target.rom)}`).catch(() => null);
    (async () => {
      // 3DS: the game's saves are files in the host's folder, not a battery save handed to the player – what changes
      // when the game saves is their fingerprint (lib/ctrplayer.mjs saveStamp): it stands in for the save's hash.
      if (target.system === '3ds') {
        lastSave = (await emu()?.saveStamp?.()) ?? null;
        if (lastSave) guard.loaded(lastSave);
        loadedOk = true;
        const stampLoop = async () => {
          if (stopped) return;
          const h = await emu()?.saveStamp?.();
          if (h && h !== lastSave) {
            lastSave = h;
            guard.saved(h);
            autoWhenQuiet(30000); // "where you left off" goes with the new save
          }
          if (!stopped) setTimeout(stampLoop, 4000);
        };
        setTimeout(stampLoop, 4000);
      }
      // Read the save on disk first. A failed read must never be followed by uploads – the fresh
      // emulator SRAM would overwrite the real save.
      for (let attempt = 0; attempt < 3 && !loadedOk && !stopped; attempt++) {
        if (attempt) await new Promise((res) => setTimeout(res, attempt * 1500));
        try {
          const r = await fetch(target.saveUrl);
          if (r.status === 404) loadedOk = true; // first time – no save yet
          else if (r.ok) {
            const bytes = new Uint8Array(await r.arrayBuffer());
            if (stopped) return;
            if (bytes.length) {
              // normally the player already booted the core with this save; this is the fallback
              if (emu().bootSave?.() !== 'loaded') emu().loadSave(bytes);
              lastSave = saveHash(bytes);
              guard.loaded(lastSave);
            }
            loadedOk = true;
          }
        } catch {
          // server not reachable – try again
        }
      }
      if (stopped) return;
      if (!loadedOk) {
        toast({ kind: 'death', title: t('play.saveLoadFailed', 'Couldn’t load your save'), text: t('play.saveLoadFailedText', 'Saving to disk is paused so your real save isn’t overwritten. Open the game again to retry.') });
      } else {
        const meta = ls.get(autoKey, null);
        // (for "Save diagnostics", ticket #56: a game that froze and comes back frozen – was it this state?)
        resumed = !meta ? 'none' : meta.save !== lastSave ? 'olderSave' : (meta.core || '') !== core ? 'otherCore' : 'failed';
        if (meta && meta.save === lastSave && (meta.core || '') === core) {
          try {
            const r = await fetch(stateUrl(AUTO_SLOT));
            if (r.ok && !stopped) {
              const ok = await Promise.resolve(emu().loadState(new Uint8Array(await r.arrayBuffer()))).catch(() => false);
              if (ok !== false) {
                resumed = 'loaded';
                flash(t('play.resumed', 'Picked up where you left off'));
              }
            } else if (r.status === 404) resumed = 'missing';
          } catch {
            // start from the save instead
          }
        }
        // (closed while the state above was loading: the cleanup ran already – no timer it can't clear)
        if (!stopped) autoTimer = setInterval(() => document.visibilityState === 'visible' && autoWhenQuiet(180000), 120000);
      }
      // battery save → disk every 5 s when it changed
      const saveLoop = async () => {
        if (stopped) return;
        await persist();
        if (!stopped) setTimeout(saveLoop, 5000);
      };
      setTimeout(saveLoop, 5000);
      let tables = null;
      try {
        tables = await liveTables();
      } catch {
        // offline / missing data file – no live tracking this session
      }
      if (stopped) return;
      if (!tables) return setLiveState({ status: 'unsupported' });
      const { T, addresses } = tables;
      entry = findEntry(addresses, { platform: target.system === 'gbc' ? 'gbc' : target.system, code: target.code, title: target.title, lang: gameLang(target.gameId) });
      // the ROM's own place names and map → location step (randomized games, other languages, hacks, Gen 5)
      if (entry) loadRomLocations(target.rom);
      setLiveState({ status: entry ? 'searching' : 'unsupported', entry: entry?.name });
      liveRef.current = { entry, state };
      setCheatGame(cheatsFor(entry).join(','));
      // the music playing now, for the turbo mixer: a new route's song while fast-forwarding (a few bytes, often);
      // the tracker falls back to the map's music when the song number doesn't follow the game (ROM hacks), and a battle
      // is 'battle' where the key doesn't cover battles (Gen 1–3, the 3DS games' zone)
      const songs = new MusicKeyTracker({ settle: 20 }); // (2 s of readings: the map settles before it is judged)
      const session = { system: target.system, code: target.code || null, title: target.title || null, game: target.gameId || null, core: core || null, live: entry?.name || null, run: !!isRun, resumed };
      // (the hash of a big DS game takes a moment: the entry waits for it, a few seconds at most)
      Promise.race([romHash, new Promise((r) => setTimeout(() => r(null), 8000))])
        .then((h) => diag('session', { ...session, romSha1: h?.sha1 || null, romSize: h?.size ?? null }));
      let lastKey = null;
      let lastSpeed = 1;
      songTimer = setInterval(() => {
        const e = emu();
        if (!e?.ready) return;
        // diagnostics: every mixer decision (which music plays when), the song keys and the speed steps
        if (!offAudio && e.onAudio) offAudio = e.onAudio(({ t: _t, n: _n, ...ev }) => diag('music', ev));
        const sp = e.speed?.() ?? 1;
        if (sp !== lastSpeed) diag('music', { type: 'speed', ratio: (lastSpeed = sp) });
        if (!e.songKey || e.ramInfo().base < 0) return;
        const info = musicInfo(entry, e.read, { state }); // (3DS: the zone, once the live reader found the party)
        const key = songs.next(info, inBattle);
        if (key !== lastKey) {
          lastKey = key;
          diag('music', { type: 'key', key, song: info?.song ?? null, map: info?.map ?? null, expected: info?.expected ?? null, trusted: songs.trusted, battle: inBattle });
        }
        e.songKey(key);
      }, 100); // a few bytes: read often, so the turbo music follows a new song within a moment
      // link battle wagers (web/lib/wagerpay.mjs): this player's own game of the run, alone – the money goes in there
      const ownRun = isRun && !!doc && !!manifest && target.runId === manifest.id && target.saveUrl === `/api/runs/${manifest.id}/save/${me}`;
      const pay = ownRun ? new WagerPay({ doc, me, onPaid: (o) => {
        for (const p of o.pays) if (p.from === me) logWagerPaid(doc, manifest, o.sid, me, p.to, p.amount);
        diag('wager', { sid: o.sid, delta: o.delta, before: o.before, after: o.after });
        flash(o.delta > 0 ? t('wager.got', '+{amount} from the link battle', { amount: moneyText(o.delta) }) : t('wager.paid', '{amount} paid for the lost link battle', { amount: moneyText(-o.delta) }), 3500);
      } }) : null;
      payRef.current = pay;
      const gameNow = () => gameOfEntry(liveRef.current?.entry);
      if (ownRun && wagerRef) wagerRef.current.money = () => (target.link || !emu()?.read ? null : readMoney(gameNow(), (a, n) => emu()?.read(a, n)));
      let world3 = null; // (Gen 3: the Shared World's reader says when the player stands in the overworld)
      // raids (web/lib/raid.mjs): this player's own game of the run – its battle's HP into the shared pool and back. A
      // few bytes three times a second; the writes go in only while the game waits for the player's action.
      let raidTeam = null; // the live team ([{ hp, maxHp }]) – a raid ends for a player whose team is down
      let raidFoe = null; // the opponent out now (National Dex number, from the live battle reader) – shown to the partners
      const raid = ownRun ? raidFor(doc) : null;
      if (raid) {
        raidTimer = setInterval(() => {
          const e = emu();
          const ent = liveRef.current?.entry;
          if (stopped || !e?.ready || !ent || e.ramInfo().base < 0) return;
          const write = (a, b) => (e.writeChecked ? e.writeChecked(a, b) : e.write(a, b));
          raid.gameTick({ entry: ent, read: e.read, write, team: raidTeam, foe: raidFoe, emu: e, ownGame: ownRun, link: !!target.link })
            .then((r) => r && (r.begin || r.out || r.fin) && diag('raid', { begin: !!r.begin, out: r.out?.why || null, fin: !!r.fin }))
            .catch((err) => diag('raid', { error: String(err?.message || err) }));
        }, 330);
      }
      // live loop
      let lastLocate = 0;
      let gbEntry = null; // Game Boy: the entry as the ROM's own data confirms it (romwram.mjs gbLiveEntry)
      const lc = new LiveCheck(); // the session's self-check and confidence (web/lib/livecheck.mjs)
      setConf(null);
      let x3 = null; // (one entry object for the session: liveRef and the cheats compare it)
      const scan3Entry = (en) => (x3?.from === en ? x3.entry : (x3 = { from: en, entry: expandedEntry(en, romMaps3Now(), romOwnNow()?.items?.names) }).entry);
      let expandedMisses = 0; // reads in a battle without a team in an expanded engine (after ~15 s: "not supported")
      // what souldew can read for this game, confirmed poll by poll (shared/live/features.mjs): only what passed is shown,
      // and every change goes into the diagnostics
      let fc = null;
      let fcOwn = null; // the ROM data fc was made from
      const ctrNoTeam = { since: 0, told: false, found: false }; // 3DS: since when memory comes without a team (diagnostics)
      let seenKeys = null; // the Pokémon of the first team read – one that joins later is a catch
      const teamGuard = new TeamGuard();
      let lastTeam = null; // the team the guard let through last
      let lastBalls = 0; // when the bag was last looked at for Poké Balls
      let fightBalls = null; // 3DS: did the bag hold a ball when this wild battle began? (false: no – #78)
      let ballsOut = null; // 3DS: the Poké Balls in the bag, read outside battles every few seconds: { n, at }
      setFeatures(null);
      // "Re-sync from game" (the team panel, #91): the reader starts over as if the game had just been opened – the team,
      // the PC and the places souldew found them at are read anew – and the next snapshot matches the run with them (an
      // encounter entered by hand gets its Pokémon where that is clear – web/lib/run.mjs looseLinker). Nothing the
      // player entered is undone, nothing is filed twice. Also after "Reset" (`why`): the reader's places and its search
      // came from the game before it – Boundless Black 2 kept showing a party that wasn't the player's after a reset (#18)
      resyncRef.current = (why = null) => {
        if (stopped) return false;
        for (const k of Object.keys(state)) if (k !== 'onDiag' && k !== 'gbSram') delete state[k];
        teamGuard.reset();
        lc.reset();
        lastTeam = null;
        seenKeys = null;
        lastLocate = 0;
        diag('live', { type: 'resync', ...(why ? { why } : {}) });
        return true;
      };
      // a change of the self-check's verdict: into the diagnostics, and the team's line in the dock
      const noteSelf = (r) => {
        if (!r?.changed) return;
        diag('selfcheck', { status: r.status, why: r.why });
        setConf(lc.confidence(fc?.status() || null));
      };
      const tick = () => {
        if (stopped) return;
        const e = emu();
        if (e?.ready && entry) {
          if (entry.gen >= 6 && e.update) {
            const u = e.update();
            setCtrUpdate((p) => (p === u ? p : u));
            state.ctrVersion = runningVersion(u); // (the party is looked for at that update's address first)
          }
          const info = e.ramInfo();
          // Searching the heap is costly – slow down after ~1 min without a hit.
          const every = info.tried < 25 ? 2500 : 15000;
          if (info.base < 0 && Date.now() - lastLocate > every) {
            lastLocate = Date.now();
            e.locateRam();
          }
          // A GBA ROM hack on an expanded engine (romspecies.mjs) keeps neither the species numbers nor the RAM layout
          // of the game it was built from: reading it with that game's addresses would show made-up Pokémon. Say so.
          // (so does a DS hack with a game code of its own – shared/hackprofiles.mjs: Boundless Black 2's Pokémon past 649
          // are numbered its own way, read by the names in its ROM – romspecies.mjs gen5Species)
          const sp = entry.gen === 3 || entry.hack ? romSpeciesNow() : null;
          if ((entry.gen <= 3 || entry.hack) && !romDataReady()) {
            // (GB and GBA games are read once the ROM's own data is known – a moment after the start: a hack may keep
            // its variables elsewhere or other Pokémon in the slots)
          } else if (entry.gen === 3 && romOwnNow()?.failed && !romOwnNow()?.vanilla) {
            // the server's scan of this ROM gave up (too slow on a weak PC – ticket #52) and the file isn't a retail one:
            // a hack read as the game it was built from shows no team and a wrong place ("Pallet Town" in Unbound) –
            // nothing is read until the scan worked (web/lib/romdata.mjs asks again)
            setLiveState({ status: 'romdata', entry: entry.name });
            setHere(null);
            setCheatGame('');
          } else if (sp?.engine === 'expanded' && !romSpeciesNow()?.map) {
            // an expanded engine whose species table can't be read: say so
            setLiveState({ status: 'hack', entry: entry.name });
            setHere(null);
            setCheatGame(''); // (the bag isn't where the base game keeps it either)
          } else if (e.ramInfo().base >= 0) {
            // a Game Boy hack built from the disassembly may have moved its RAM variables (Crystal Legacy: 11 bytes); a cart
            // of another language is read only with what its code confirms, a Japanese one not at all (romwram.mjs gbLiveEntry)
            if (entry.gen <= 2 && gbEntry?.from !== romOwnNow()) gbEntry = { from: romOwnNow(), ...gbLiveEntry(entry, romOwnNow(), addresses) };
            // an expanded GBA engine (Run & Bun), or a decomp hack whose RAM moved (romloc.mjs gen3RamMoved): the team is
            // searched for, the place read through SaveBlock1; Rare Candies only where it kept the base game's bag
            const expanded = entry.gen === 3 && (sp?.engine === 'expanded' || !!romMaps3Now()?.moved);
            const ent = entry.gen <= 2 ? gbEntry.entry : expanded ? scan3Entry(entry) : entry;
            if (!ent) {
              if (gbEntry.told !== gbEntry.why) diag('live', { type: 'gbEntry', why: gbEntry.why, header: romOwnNow()?.header || null });
              gbEntry.told = gbEntry.why;
              setLiveState({ status: 'unsupported', entry: entry.name });
              setTimeout(tick, 700);
              return;
            }
            if (expanded) setCheatGame(cheatsFor(ent).join(','));
            if (liveRef.current?.entry !== ent) liveRef.current = { ...liveRef.current, entry: ent }; // (the cheats use it)
            const hereNow = readHere(ent, e.read, state);
            setHere((p) => nextHere(p, hereNow));
            // a hack's own Pokémon in the slots (Light Platinum); an expanded engine's own items and moves (Unbound); the
            // ROM's types and badge flags (the battle's current types, Gen 3 badges)
            const own = romOwnNow();
            const TT = (sp ? T.withSpecies(sp, own) : T).withRom(own).withShinyOdds(target.shinyOdds);
            const read0 = readLiveParty(ent, e.read, TT, state);
            // a team with none of the last team's Pokémon is held back until it has stood outside a battle for a while
            // (shared/live/teamguard.mjs, #89: an opponent's party read as the player's must not end the run)
            // (while one is held, whether a battle runs is asked with the team let through last – the battle readers go by it)
            if (read0?.party && teamGuard.pending && lastTeam) inBattle = !!readLiveBattle(ent, e.read, TT, state, lastTeam);
            const kept = read0?.party ? teamGuard.see(read0.party, { inBattle }) : read0?.party;
            if (kept?.length) lastTeam = kept;
            if (read0?.party && !kept && teamGuard.held === 1) diag('live', { type: 'teamSwapHeld', size: read0.party.length, down: read0.party.filter((m) => m && m.maxHp > 0 && m.hp === 0).length, inBattle });
            const res = read0?.party && !kept ? null : read0;
            // the self-check (shared/live/selfcheck.mjs): reads that keep failing their checks make the team "unsure"
            noteSelf(lc.see({ res: read0, state, gen: entry.gen }));
            // 3DS: the party's address moved to another update's (a copy that stood still, ticket #35)
            for (const ev of state.g67Log?.splice(0) || []) diag('live', { type: 'ctrPartySwitch', ...ev, runs: state.ctrVersion ?? null });
            // (again when the ROM's data came only on a later try – the server couldn't read the file at first)
            if (romDataReady() && (!fc || fcOwn !== romOwnNow())) {
              fcOwn = romOwnNow();
              const rd = romDataNow();
              // (3DS: X/Y, ORAS by badges, Sun/Moon, Ultra Sun/Ultra Moon by trials – a 3DS game isn't checked for changes)
              // (HeartGold/SoulSilver: the unmodified game and Definitive HG – routes.mjs hgssCaps)
              const hg = /^IP[KG]/.test(String(target.code || '')) && (target.kind === 'run' ? !!hgssCaps(manifest) : !!rd?.vanilla);
              const curatedCaps = hg || ((!!rd?.vanilla || rd?.header?.system === '3ds') && !!gymCapsFamily(target.gameId));
              fc = new FeatureCheck(romFeatures(rd, addresses, { curatedCaps }));
              fc.noteTypes(romFeatures(rd, addresses).types);
              lc.setRom(rd, addresses, { curatedCaps, hackId: target.hackId || null, randomized: target.kind === 'run' && pairRandoOk(manifest) });
              verifiedTable().then(() => !stopped && setConf(lc.confidence(fc?.status() || null)));
            }
            // An expanded engine's team is searched for – and there is none before the first Pokémon (Run & Bun's
            // intro takes minutes). Searching never stops: it used to give up after ~30 s without a team, so the
            // starter and every catch after it were never seen. Only a battle without a team proves the search
            // wrong (nobody battles without a Pokémon): then this hack isn't supported – until a team turns up.
            if (expanded && !res?.party?.length && inBattleFlag(ent, e.read) && ++expandedMisses > 20) setLiveState({ status: 'hack', entry: entry.name });
            // 3DS: memory comes in but no team for a minute – what each update's address holds goes into the diagnostics
            // once (ticket #21: a team that wasn't found any more after reopening the game), and when one turns up later
            if (entry.gen >= 6) {
              // Gen 6: the party object searched for in the heap (gen67.mjs locateCtrParty) – when no known address has
              // held a team for a while in the game (the place sign reads), at most every 3 minutes; and once, a while
              // after the first team, to make sure no other party object is the game's (a catch that didn't show, #37).
              // (only in the game: on the title screen the save's team is loaded but the party object isn't set up yet)
              const searchParty = (why, team) => {
                ctrNoTeam.searched = Date.now();
                ctrNoTeam.searches = (ctrNoTeam.searches || 0) + 1;
                locateCtrParty(ent, { read: e.read, watch: e.watch }, state, { team })
                  .then((r) => r && diag('live', { type: 'ctrPartySearch', why, ...r }), () => {});
              };
              // (Gen 7 too since 3.2.3 – gen67.mjs headedPartyAt; not checked in a real Gen 7 game yet)
              const canSearch = entry.gen >= 6 && e.watch && !inBattle && !state.g67Search && !state.ctrBagSearch && (ctrNoTeam.searches || 0) < 6;
              // ticket #98: asked for (a wild battle ended, a question is about to be asked, "I caught it") – searched now,
              // whatever the address read holds; readGen67 moves to a found party that has a Pokémon new to the team
              const pc = partyCheck.current;
              pc.can = entry.gen === 6 && !!e.watch;
              if (pc.can && pc.want > pc.start && Date.now() - pc.start > 8000 && !inBattle && !state.g67Search && !state.ctrBagSearch && hereNow && !e.paused?.()) {
                const start = (pc.start = Date.now());
                ctrNoTeam.searched = start;
                locateCtrParty(ent, { read: e.read, watch: e.watch }, state, { team: lastTeam })
                  .then((r) => r && diag('live', { type: 'ctrPartySearch', why: 'recheck', ...r }), () => {})
                  .finally(() => {
                    if (pc.start === start) pc.done = Date.now();
                  });
              }
              if (res?.party?.length) {
                if (ctrNoTeam.told && !ctrNoTeam.found) diag('live', { type: 'ctrTeamFound', after: Math.round((Date.now() - ctrNoTeam.since) / 1000), version: state.g67 != null ? entry.partyAddrs?.[state.g67]?.version || null : null, found: state.g67Extra?.[0]?.addr && state.g67 >= (entry.partyAddrs?.length || 0) ? state.g67Extra[0].addr : null, runs: state.ctrVersion ?? null });
                ctrNoTeam.found = true;
                ctrNoTeam.since = 0;
                ctrNoTeam.teamAt ||= Date.now();
                if (canSearch && hereNow && !ctrNoTeam.checked && Date.now() - ctrNoTeam.teamAt > 45000) {
                  ctrNoTeam.checked = true;
                  searchParty('check', res.party);
                }
              } else if (!e.paused?.()) {
                ctrNoTeam.since ||= Date.now();
                if (canSearch && hereNow && Date.now() - ctrNoTeam.since > 20000 && Date.now() - (ctrNoTeam.searched || 0) > 180000) searchParty('noTeam', lastTeam);
                if (!ctrNoTeam.told && Date.now() - ctrNoTeam.since > 60000) {
                  ctrNoTeam.told = true;
                  const rd = romDataNow();
                  diag('live', { type: 'ctrNoTeam', title: e.title?.() || null, entry: entry.id, ...probeGen67(entry, e.read), runs: state.ctrVersion ?? null, places: rd?.data?.ctr?.places?.length ?? null, romHeader: !!rd?.header });
                }
              }
            }
            if (res?.party) {
              expandedMisses = 0;
              const seen = readLiveBattle(ent, e.read, TT, state, res.party);
              // a catching demo (an NPC's battle – Wally's, the old man's, the Dude's, Lyra's, Juniper's …) is no battle of
              // the player's: no encounter, no missed encounter, no catch chance, no cause of death – the tracker skips it
              // a 3DS wild battle begun without a ball in the bag can't end in a catch (Omega Ruby / Alpha Sapphire: Birch's
              // rescue on Route 101) – no "not caught?" for it and no catch chance. The bag as read outside battles just
              // before (throwing the last ball leaves none – that battle can still be missed); unknown: as before. (#78)
              const fight0 = playerBattle(seen);
              if (!fight0) {
                fightBalls = null;
                if (ent.platform === '3ds' && isRun && Date.now() - (ballsOut?.at || 0) > 3000) ballsOut = { n: readBalls(ent, e.read, state), at: Date.now() };
              } else if (fightBalls === null) fightBalls = !(fight0.kind === 'wild' && ballsOut?.n === 0 && Date.now() - ballsOut.at < 20000);
              const fight = fight0 && fightBalls === false && !fight0.balls ? { ...fight0, balls: 'none' } : fight0;
              // (a Pokémon at 0 HP counts once two reads in a row say so, in a battle only one that has been out in it –
              // the tracker files deaths from this party)
              const party = confirmFaints(withBattleHp(res.party, fight, state), state, fight);
              raidTeam = party.filter((m) => m && !m.isEgg && m.maxHp > 0).map((m) => ({ hp: m.hp, maxHp: m.maxHp }));
              raidFoe = fight?.kind === 'trainer' ? fight.enemy?.species || null : null;
              // what the player has seen of it: a Pokémon whose fall the game is still showing keeps its HP for now
              const shown = revealer.current.see(party, { speed: effectiveSpeed(e.speed?.() ?? speedRef.current, { paused: !!e.paused?.(), reach: reachRef.current }), gen: entry.gen, battle: fight });
              setMine(shown.party);
              setBattle(shown.battle);
              // (every poll – a stray reading must not decide whether the battle was a wild one)
              missedTr.current.wait = missedWait(entry.gen); // (the 3DS games file a catch only after its Pokédex and nickname screens)
              // (a battle that only left the panel because nothing changed in it – no battle flag for this game yet – is no
              // "not caught": it may still be running, #21)
              const ended = isRun ? missedTr.current.see(fight, Date.now(), hereNow, { unsure: battleEndUnsure(state) }) : null;
              if (ended) wildEndRef.current?.(ended);
              if (ended && entry.gen === 6) partyCheck.current.want = Date.now(); // (the party looked for again – ticket #98)
              setDemo(!!seen && !fight);
              inBattle = !!seen;
              noteMons([...res.party, ...(res.boxes || []), ...(res.box || [])]);
              liveRead.current = { boxes: Array.isArray(res.boxes) || Array.isArray(res.box), party: res.party.length }; // (Gen 1: the box chosen in the PC – where a catch with a full team goes)
              setLiveState({ status: 'live', entry: entry.name });
              if (Number.isInteger(entry.gen)) setLiveGen((g) => (g === entry.gen ? g : entry.gen));
              setLiveGame((g) => (g === entry.id ? g : entry.id || ''));
              if (Number.isInteger(res.badges)) setLiveBadges((b) => (b === res.badges ? b : res.badges));
              // Sun/Moon, Ultra Sun/Ultra Moon have no badges: the trials passed, by their Z-Crystals in the bag (the level cap)
              const trials = entry.gen === 7 && !fight ? trialsPassed(entry.id, zCrystals(ent, e.read, state)) : undefined;
              if (fc) {
                const gen = GEN[target.system] === 4 && entry.gen === 5 ? 5 : entry.gen;
                fc.noteParty(res.party);
                fc.noteNames(res.party, { itemName: (m) => (typeof m.item === 'string' ? m.item : m.itemOwn ? m.itemName || '' : itemName(m.item, gen)), moveName });
                fc.noteLocation(hereNow);
                fc.noteBattle(seen, entry.gen);
                noteSelf(lc.see({ res: null, state: null, fight: seen, gen: entry.gen }));
                const keys = [...res.party, ...(res.boxes || [])].map((m) => m.key);
                if (!seenKeys) seenKeys = new Set(keys);
                const joined = keys.filter((k) => !seenKeys.has(k));
                for (const k of joined) seenKeys.add(k);
                fc.noteCatch(joined.length);
                if ((res.badges !== undefined || trials !== undefined) && (own?.caps || /^IP[KG]/.test(String(target.code || '')) || own?.vanilla || (ent.platform === '3ds' && gymCapsFamily(target.gameId)))) fc.noteCap(0);
                const ch = fc.changed();
                if (ch.changed) {
                  diag('features', { status: ch.status, why: ch.why });
                  setFeatures(ch.status);
                  setConf(lc.confidence(ch.status));
                }
              }
              // the battle goes along: a Pokémon that falls in it gets the opponent as its cause of death; the level caps
              // read from the game go along once its data is known (web/lib/run.mjs files them for the run)
              const romCaps = romDataReady() ? (own?.caps ? { caps: own.caps.caps, leaders: own.caps.leaders, final: own.caps.final } : null) : undefined;
              // the hard level cap: what this read saw, for the moment of the game it was made in (a read from before a
              // state was loaded says nothing about the game after it – web/lib/nativeplayer.mjs capJump)
              const capE = entry.gen === 3 && e.levelCap ? e.levelCap() : null;
              if (capE?.settled && romCaps !== undefined) capRead.current = { epoch: capE.epoch, badges: res.badges, romCaps, entry: entry.id };
              // (a game still in a link room after its session ended – it says so itself: nothing of it is the run's)
              const g0 = isRun && !target.link ? gameOfEntry(ent) : null;
              const linkedGame = !!g0 && gameLinked(g0, e.read, { inBattle: !!seen });
              // Boss sudden death (shared/modes.mjs): a gym leader's, the Elite Four's or the champion's battle – a faint in it
              // ends the run (only in the games where souldew tells them for sure: shared/live/bosses.mjs)
              const boss = isRun && fight?.kind === 'trainer' && bossWatch.current && isBossTrainer(entry.id, battleTrainerId(ent, e.read), own?.bosses);
              if (bossNow.current !== !!boss) {
                bossNow.current = !!boss;
                setBossOn(!!boss);
              }
              const fightB = boss ? { ...fight, boss: true } : fight;
              if (isRun) snapRef.current?.({ source: 'live', party, boxes: res.boxes || null, ...(res.box ? { box: res.box } : {}), game: entry.id, here: hereNow, ...(res.badges !== undefined ? { badges: res.badges } : {}), ...(trials !== undefined ? { trials } : {}), ...(romCaps !== undefined ? { romCaps } : {}), ...(linkedGame ? { linkedGame: true } : {}) }, { battle: fightB, held: shown.held });
              const g = pay && gameNow();
              if (g) {
                if (ent.gen === 3 && world3?.from !== ent) world3 = { from: ent, t: worldTable(ent) };
                pay.tick({ game: g, read: e.read, write: e.write, fresh: e.fresh, busyGame: !!fight || !!target.link, cam: ent.gen === 3 && world3?.t ? readCamera(world3.t, e.read) : undefined })
                  .catch(() => {});
              }
              // (an ended run takes no snapshots: what is held is still revealed as it comes due)
              if (isRun) revealRef.current?.(shown.held);
              // the first Poké Balls in the bag start the run's rules for this player (outside battles: the bag is
              // the game's own then; every 3 s – a few bytes, or a bag block on the 3DS)
              const bw = ballsRef.current;
              if (isRun && bw?.waiting && !fight && Date.now() - lastBalls > 3000) {
                lastBalls = Date.now();
                const balls = readBalls(ent, e.read, state);
                if (balls > 0) bw.seen(party.filter((m) => m?.key && m.maxHp > 0 && m.hp === 0).map((m) => m.key));
                // a 3DS bag that isn't where souldew knows it: searched for nearby, at most once a minute
                else if (balls === null && ent.platform === '3ds' && e.watch && !state.g67Search && Date.now() - (state.ctrBagSearched || 0) > 60000) {
                  state.ctrBagSearched = Date.now();
                  locateCtrBag(ent, { read: e.read, watch: e.watch }, state).then((r) => r && diag('live', { type: 'ctrBagSearch', ...r }), () => {});
                }
              }
            } else if (isRun) {
              // no team in memory (a menu, the title screen after a reset): the held deaths still come when their time is up
              revealRef.current?.(revealer.current.idle({ speed: effectiveSpeed(e.speed?.() ?? speedRef.current, { paused: !!e.paused?.(), reach: reachRef.current }) }));
            }
          }
        }
        setTimeout(tick, 700);
      };
      tick();
    })();
    return () => {
      stopped = true;
      offLast?.();
      if (payRef.current) payRef.current = null;
      if (wagerRef?.current) wagerRef.current.money = null;
      // the game closes: every death held for the game to show is shown now (recorded already)
      revealer.current.releaseAll();
      revealRef.current?.(null);
      resetRomData(); // (this game's types and species names end with its session)
      clearInterval(autoTimer);
      clearInterval(songTimer);
      clearInterval(raidTimer);
      offAudio?.();
      window.removeEventListener('sl-save-now', flushNow);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      // final flush: read now (the frame is about to go), upload after whatever is still in flight
      const bytes = loadedOk && !target.link?.discard ? readSave() : null;
      if (bytes) persist(bytes);
      if (!lastTaken) saveAuto(loadedOk ? grabState() : null); // (closed another way: the window, a link session's end …)
    };
  }, [phase, target.key]);

  // A wild battle ended without a catch → the area of that encounter is spent (solo Nuzlocke; in a SoulLink each
  // player's own encounter – the pair fails, and the partners get it with the next sync). It asks (without stopping the
  // game) and offers the areas still open – the place sign's area first, where the game shows one. No question when
  // the Pokémon was caught after all, a shiny (shiny clause), a dupe (it doesn't count anyway) or when this player's
  // encounter of the place is entered already. Each ended battle waits for its question on its own clock – the next
  // battle starting right away (a route full of grass, fast-forward) no longer drops it – and a question stays until it
  // is answered, hidden while a battle runs (web/lib/missed.mjs).
  const askRef = useRef(null);
  askRef.current = (q) => {
    // (the game shows places, but where this battle was isn't known: no guess – #80)
    if (!doc || !manifest || !me || q.placeLost || isTogether(manifest)) return false; // (Play together: no encounters)
    const seen = liveRead.current;
    return missedQuestion(doc, manifest, runData, me, { foe: q.foe, wild: true, from: q.from, newMonAt: missedTr.current.caughtAt(q), boxes: seen.boxes, partySize: seen.party, here: q.here });
  };
  // the area a question is about (the place sign's), or null
  const areaRef = useRef(null);
  areaRef.current = (q) => (q.here && doc && manifest ? areaOfHere(doc, manifest, genOfRun(manifest, runData), q.here) : null);
  // not asked because it's a dupe: said in passing, where the place's first encounter is still open – so nobody wonders
  // why fleeing there "didn't count"
  const dupeRef = useRef(null);
  dupeRef.current = (q) => {
    if (!doc || !manifest || !me || isTogether(manifest) || doc.get('run:status', null) || missedTr.current.caughtAt(q) || !q.foe?.species || beforeBalls(doc, manifest, me)) return false;
    if (!dupeOf(doc, manifest, runData, q.foe.species, me)) return false;
    const at = q.here ? areaForPlace(doc, manifest, genOfRun(manifest, runData), q.here) : null;
    return !at || !encounter(doc, at, me);
  };
  // (the live loop feeds every poll's battle into missedTr) a wild battle just ended: its Pokémon stays with the place
  // sign until the player moves on – the board's "Missed" fills it in (lib/run.mjs lastWildAt)
  const wildEndRef = useRef(null);
  wildEndRef.current = (r) => {
    if (!doc || !me || !r.here) return;
    const where = doc.get(`where:${me}`, null);
    if (where && where.gen === r.here.gen && where.id === r.here.id) doc.set(`where:${me}`, { ...where, wild: { species: r.foe.species, level: r.foe.level ?? null, at: Date.now() } });
  };
  useEffect(() => {
    if (!isRun) return undefined;
    const id = setInterval(() => {
      const tr = missedTr.current;
      const now = Date.now();
      // (3DS: the question waits for one more search for the team, asked for here when its time comes near – #98)
      const pc = partyCheck.current;
      const from = tr.recheckFrom(now);
      if (from && pc.want < from) pc.want = now;
      const due = tr.due(now, pc);
      const add = due.filter((q) => askRef.current(q));
      const dupe = due.find((q) => !add.includes(q) && dupeRef.current(q));
      if (dupe && modeRef.current === 'full') flash(t('play.missedDupe', 'Wild {species} got away – dupes clause, it doesn’t count.', { species: speciesName(dupe.foe.species) }), 3500);
      setQuestions((qs) => {
        const next = queueQuestions(qs, add, { stillOpen: (q) => askRef.current(q), areaOf: (q) => areaRef.current(q) });
        return next.length === qs.length && next.every((q, i) => q === qs[i]) ? qs : next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isRun]);
  // "I caught it" (any game): the team – and the PC where souldew reads it – is looked at again right away (on the 3DS the
  // party is searched for anew). Found: the catch is filed the usual way and the question goes. → found
  const caughtSaid = (q) => new Promise((resolve) => {
    const t0 = Date.now();
    const pc = partyCheck.current;
    pc.want = t0;
    const id = setInterval(() => {
      const now = Date.now();
      const found = missedTr.current.caughtAt(q) > 0;
      const looked = pc.can ? pc.start >= t0 && pc.done >= pc.start && now - pc.done >= RECHECK_READS : now - t0 >= RECHECK_READS;
      if (!found && !looked && now - t0 < 15000) return;
      clearInterval(id);
      if (found) {
        setQuestions((qs) => qs.filter((x) => x !== q));
        flash(t('play.missedFound', 'Found it – {species} counts.', { species: speciesName(q.foe.species) }), 3000);
      }
      resolve(found);
    }, 250);
  });
  // … not found: the board's manual entry (the same dialog: dupes, rules, the partners get it with the next sync)
  const manualDone = () => {
    const m = manualFor;
    setManualFor(null);
    if (!m || !doc) return focusGame();
    if (encounter(doc, m.area, me)) setQuestions((qs) => qs.filter((x) => x !== m.q));
    else if (m.made) doc.set(`area:${m.area}`, null); // (an area made for it and left empty goes again)
    focusGame();
  };
  const asked = !battle && mode === 'full' && !pendingLoad && !confirmReset && !manualFor && doc && manifest
    ? openQuestions(questions, { caughtAt: (q) => missedTr.current.caughtAt(q), stillOpen: (q) => askRef.current(q), areaOf: (q) => areaRef.current(q) })[0] || null
    : null;

  // Fast-forward sound: keep the music going at 1× (default), mute it, or play the sped-up original.
  useEffect(() => {
    if (phase !== 'running') return;
    emu()?.setTurboAudio?.(turboAudio);
    diag('music', { type: 'turboAudio', mode: turboAudio });
  }, [phase, turboAudio]);

  // "Nothing counts before your first Poké Balls": a calm note while it holds; when the rules start, said once
  const ballsNote = isRun && !!doc && !!manifest && !!me && !doc.get('run:status', null) && beforeBalls(doc, manifest, me);
  const ballsWas = useRef(ballsNote);
  useEffect(() => {
    if (ballsWas.current && !ballsNote && doc && manifest && getRules(doc, manifest).startAtBalls && doc.get(`balls:${me}`, null)) flash(t('play.ballsStart', 'Rules start now – first Poké Balls'), 3500);
    ballsWas.current = ballsNote;
  }, [ballsNote]);

  // The run just ended (a wipe here or at the partner's): stop the game, so the notice isn't missed mid-battle.
  const runStatus = isRun ? doc?.get('run:status') : null;
  useEffect(() => {
    const e = emu();
    if (!runStatus?.at || phase !== 'running' || Date.now() - runStatus.at > 120000 || !e || e.paused()) return;
    e.pause();
    setPaused(true);
  }, [runStatus?.at, phase]);

  // Settings › "Full-power turbo" (on unless switched off): fast-forward may use nearly every display frame in full
  // and DeSmuME skips drawing more frames while fast-forwarding (player.html, lib/pacer.mjs). The frame gets it with
  // its URL; a change in the settings applies right away.
  const fullTurbo = status?.config?.fullTurbo !== false;
  useEffect(() => {
    if (phase === 'running') emu()?.setFullTurbo?.(fullTurbo);
  }, [phase, fullTurbo]);
  // Settings › "Whole pixels only" (lib/pixelscale.mjs): the players scale "sharp" otherwise. With the URL, and live.
  const wholePixels = status?.config?.wholePixels === true;
  useEffect(() => {
    if (phase === 'running') emu()?.setWholePixels?.(wholePixels);
  }, [phase, wholePixels]);

  // Settings › Controls and › Controller: the frame reads them when it starts – a change while the game runs (in the
  // corner, with Settings open next to it) is handed over right away. Before, it only applied to the next game start,
  // and neither "Back to the game" nor the reset button started one (ticket #18: a re-bound DualSense didn't apply,
  // while the app's own menus already followed the new buttons).
  const controlsSig = JSON.stringify([status?.config?.controls || null, status?.config?.pads || null]);
  useEffect(() => {
    if (phase !== 'running') return;
    const [controls, pads] = JSON.parse(controlsSig);
    emu()?.setControls?.({ controls, pads });
  }, [phase, controlsSig]);

  // A slower computer: measured every 2 s at 1×. DeSmuME first skips every other frame's rendering once it can't hold
  // 55 fps for a while (the game itself keeps its speed and timing; stays on for this session). When the game still
  // runs clearly below full speed for ~10 s, the play view says so and what helps (lib/slowdown.mjs, issue #4: Platinum
  // at half speed with crackling sound on a player's PC – the core itself was too slow there, ~30 ms per frame).
  useEffect(() => {
    // (a link session's pace is the slowest partner's and stands still while one is missing – not this computer's)
    if (phase !== 'running' || target.link) return undefined;
    let last = null;
    let skipSlow = 0;
    let skipped = false;
    const watch = new SlowWatch();
    const id = setInterval(() => {
      const e = emu();
      if (!e?.ready || !e.frames || e.paused?.() || speedRef.current !== 1 || document.hidden) {
        last = null;
        watch.reset();
        return;
      }
      const now = { f: e.frames(), t: performance.now() };
      if (last && now.t > last.t) {
        const fps = (now.f - last.f) / ((now.t - last.t) / 1000);
        if (core === 'desmume' && !skipped) {
          skipSlow = fps < 55 ? skipSlow + 1 : 0;
          if (skipSlow >= 3) {
            skipped = true;
            watch.reset(); // give the frame skipping its chance first
            e.setOption?.('desmume_frameskip', '1'); // (for 1× – fast-forward has its own, see player.html applySkip)
            flash(t('play.frameskipOn', 'Smoother play: frame skipping on'));
          }
        }
        if (watch.add(fps)) {
          const reached = watch.reached();
          const tips = slowTips({ system: target.system, backends: window.sls ? gpuBackends(PLATFORM) : [], native: nativeOn, nativeOff: !nativeOn && target.system !== '3ds' && !!status?.native?.cores?.[target.system] });
          // (3DS: the renderer it runs with – 'software' when Vulkan didn't work on this graphics card: the notice says so)
          const renderer = target.system === '3ds' ? e.perf?.()?.renderer || null : null;
          setSlow({ reached, tips, renderer });
          diag('perf', { type: 'slow', reached, core: core || e.system?.() || null, tips, ...(renderer ? { renderer } : {}) });
        }
      }
      last = now;
    }, 2000);
    return () => clearInterval(id);
  }, [phase, core, nativeOn]);

  // Measure the real speed: when a scene can't keep up, the bar shows it in place of the step (the step moves to the
  // small tag above), and every window goes into the game's reach (lib/reach.mjs – which steps are offered). The chosen level is
  // never changed behind the player's back – only with Settings › "Step down when the computer can't keep up" on
  // does a level that isn't reached for ~5 s drop to the highest one that holds (going up again is the player's call).
  // "Full-power turbo" never steps down: the player asked for everything the computer can give.
  const speedGuard = status?.config?.speedGuard === true && !fullTurbo;
  useEffect(() => {
    if (phase !== 'running' || speed <= 1) {
      setRealSpeed(null);
      return undefined;
    }
    let last = null;
    const short = [];
    const id = setInterval(() => {
      const e = emu();
      if (!e?.ready || !e.frames || e.paused?.() || document.hidden) {
        last = null;
        return;
      }
      const now = { f: e.frames(), t: performance.now() };
      if (last && now.t > last.t) {
        const x = (now.f - last.f) / ((now.t - last.t) / 1000) / 60;
        const behind = x > 0 && x < speed * HELD;
        setRealSpeed(behind ? Math.round(x * 10) / 10 : null);
        setReachList((prev) => {
          const next = addSample(prev, speed, x);
          ls.set(reachKey, next);
          return next;
        });
        short.push(behind ? x : null);
        if (short.length > 4) short.shift();
        if (speedGuard && speed !== MAX && short.length === 4 && short.every((v) => v !== null)) {
          const holds = Math.max(1, Math.floor(Math.min(...short) / 0.97));
          const next = Math.min(speed - 1, holds);
          short.length = 0;
          setSpeedRef.current(next);
          flash(t('play.speedStepDown', '{set}× is too much for this computer here – steady {n}× now', { set: speed, n: next }), 4500);
        }
      }
      last = now;
    }, 1300);
    return () => clearInterval(id);
  }, [phase, speed, speedGuard]);

  // A 3DS game drawn at 2× or 3× whose fast-forward stays clearly below the speed asked for (support ticket #30: an RTX
  // 2060 reached 1.1–3.3× of 4× at 3×, an AMD PC 3.99×): the play view says once per app session that the resolution
  // holds it back and where to lower it (lib/ffhint.mjs) – the resolution itself is never changed. Measured on its own
  // every 2 s from the host's frame count and the speed the page runs at (held Tab included), not the bar's state.
  const ffHintOff = status?.config?.ctrFfHintOff === true;
  useEffect(() => {
    if (phase !== 'running' || target.system !== '3ds' || ffHintOff) return undefined;
    const watch = new FfScaleWatch();
    let last = null;
    const id = setInterval(() => {
      const e = emu();
      const want = e?.speed?.();
      if (!e?.ready || !e.frames || e.paused?.() || document.hidden || !(want > 1)) {
        last = null;
        watch.reset();
        return;
      }
      const now = { f: e.frames(), t: performance.now(), want };
      if (last && now.t > last.t && last.want === want) {
        const reached = (now.f - last.f) / ((now.t - last.t) / 1000) / 60;
        const hit = watch.add({ at: now.t, target: want, reached, scale: e.scale?.() ?? 1 });
        if (hit) {
          setFfHint(hit);
          diag('perf', { type: 'ffScale', ...hit, renderer: e.perf?.()?.renderer ?? null });
        }
      }
      last = now;
    }, 2000);
    return () => clearInterval(id);
  }, [phase, ffHintOff]);
  const ffHintNever = () => {
    setFfHint(null);
    api.post('/api/config', { ctrFfHintOff: true }).then(() => reloadStatus?.()).catch(() => {});
    focusGame();
  };

  // Diagnostics: the sound card and the pacing once, then every 10 s what the game really did (speed reached, display
  // rate, drop-outs in the sound, the longest gap between frames) – a report about crackling or slow-down then shows why.
  useEffect(() => {
    if (phase !== 'running') return undefined;
    let first = true;
    const id = setInterval(() => {
      const p = emu()?.perf?.();
      if (!p) return;
      if (first) diag('perf', { type: 'setup', ...p.sound, ...p.pacing });
      first = false;
      if (p.last) diag('perf', { type: 'window', ...p.last });
    }, 10000);
    return () => clearInterval(id);
  }, [phase]);

  // Keep the speed indicator honest if EmulatorJS switches fast-forward by itself.
  useEffect(() => {
    if (phase !== 'running') return;
    const id = setInterval(() => {
      const e = emu();
      if (!e?.ready || !e.fastForward || turboHeld.current) return;
      const ff = e.fastForward();
      if (!ff && speedRef.current > 1) setSpeedState(1);
      else if (ff && speedRef.current === 1) setSpeedState(e.ffRatio?.() || 3);
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // A recent picture of the game for the "where you left off" card (on close there is no frame left).
  useEffect(() => {
    if (phase !== 'running') return;
    const grab = () => document.visibilityState === 'visible' && Promise.resolve(emu()?.snapshot?.(SHOT)).then((b) => b && (shotRef.current = b), () => {});
    const id = setInterval(grab, 20000);
    return () => clearInterval(id);
  }, [phase]);

  // The fast player's page: the host opens the ROM itself; the battery save comes from the same place as for player.html
  // (a link session: the server started the link host already – the page attaches to it, docs/MULTIPLAYER.md)
  const [nativeSrc] = useState(() => {
    const q = new URLSearchParams({ system: target.system, rom: target.rom, key: target.soloKey || target.key, name: target.name, save: target.saveUrl });
    if (layout === 'lr') q.set('layout', 'left');
    if (wholePixels) q.set('px', 'whole');
    if (startClock) q.set('clock', String(startClock)); // (the game clock: minutes on top of the computer's time)
    // (the hard level cap: the game starts held – before its first frame, a state too – until its cap is read)
    if (target.system === 'gba' && hardRef0) q.set('hardcap', '1');
    // (a link session's page also gets the game itself: once the session is over it goes on alone from there)
    if (target.link) {
      q.set('link', '1');
      q.set('session', target.link.id);
      if (target.link.model) q.set('model', target.link.model);
      if (target.link.levelCap) q.set('linkcap', String(target.link.levelCap)); // (the hard level cap the session holds this seat at)
    }
    return `/playernative.html?${q}`;
  });
  // The frame's URL is fixed for the whole session – changing it would reboot the game.
  const [wasmSrc] = useState(() => {
    // 3DS: souldew's own player page – the game runs in the native host (server/lib/ctr.mjs), its saves live in the
    // host's folder for this game / run slot (target.key)
    if (target.system === '3ds') return `/player3ds.html?rom=${encodeURIComponent(target.rom)}&key=${encodeURIComponent(target.key)}&name=${encodeURIComponent(target.name)}&layout=${layout3ds}${smooth3ds ? '&smooth=1' : ''}${wholePixels ? '&px=whole' : ''}`;
    // EmulatorJS names the ROM (and its browser-side save) after the URL's last segment → make it unique per game.
    const romKey = `${hash(new TextEncoder().encode(target.key)).replace(/\D/g, '')}`;
    const romUrl = `/rom/g${romKey}.${target.system}?src=${encodeURIComponent(target.rom)}`;
    const lay = layout === 'lr' ? '&layout=Left%2FRight&dlayout=left%2Fright' : '';
    const wcore = isDs && /^(IPK|IPG|IRB|IRA|IRE|IRD)/.test(target.code || '') ? 'desmume' : '';
    return `/player.html?system=${target.system}${wcore ? `&core=${wcore}` : ''}${lay}${fullTurbo ? '' : '&fullturbo=0'}${wholePixels ? '&px=whole' : ''}${startClock ? `&clock=${startClock}` : ''}&rom=${encodeURIComponent(romUrl)}&name=${encodeURIComponent(target.name)}&save=${encodeURIComponent(target.saveUrl)}&tap=${encodeURIComponent(t('play.tapToStart', 'Click to start'))}`;
  });
  const src = nativeOn && target.system !== '3ds' ? nativeSrc : wasmSrc;
  const arn = target.system === '3ds' ? ctrLayoutAspect(layout3ds) : isDs ? (layout === 'lr' ? 512 / 192 : 256 / 384) : target.system === 'gba' ? 3 / 2 : 10 / 9;
  const names = isRun && doc && manifest ? getPlayers(doc, manifest) : null;
  const others = isRun && manifest ? othersOf(me, manifest) : [];
  const myLive = isRun && doc ? live(doc, me) : null;
  const myParty = mine || myLive?.party || [];
  // Sun/Moon and Ultra Sun/Ultra Moon have no badges (island trials): no "0 badges" on their states
  const badgeless = (liveRef.current?.entry?.gen ?? 0) >= 7;
  infoRef.current = () => stateInfo({ party: myParty, badges: badgeless ? undefined : myLive?.badges, core });
  // progress since the last in-game save → "not saved" warning on close / quit, age in the header
  const guard = useSaveGuard({ id: target.stateId, label: target.label, party: mine, badges: myLive?.badges, running: phase === 'running', paused });
  // "Show what I'm playing on Discord" (lib/discordactivity.mjs, Settings › Online): the game, the mode, where and how
  // far, the players online – while the game runs, timed from the moment it first ran
  const discordStart = useRef(0);
  if (phase === 'running' && !discordStart.current) discordStart.current = Date.now();
  useDiscordPlay(phase === 'running' && !ctrFail ? {
    system: target.system, game: discordGame({ target, manifest }), mode: isRun ? runMode(manifest) : 'solo', area: here?.name || null,
    badges: badgeless ? null : isRun ? myLive?.badges ?? null : liveBadges,
    online: others.filter((s) => onlineSlots?.has(s)).length, players: isRun && manifest ? slotsOf(manifest).length : 1, run: isRun ? manifest?.id : null,
    start: discordStart.current,
  } : null);
  const focusGame = () => frame.current?.contentWindow?.focus();
  // Controller navigation (lib/padnav.mjs): the game owns the controller while it fills the page and plays; pausing it
  // or opening anything over it (a menu, a panel, a prompt on the screen) hands it to the app.
  const padRef = useRef(null);
  // (also the 3DS screen-layout menu and the message that the 3DS player stopped – CtrFailed; the gift picker and the
  // watch panel of playing together)
  const [giftFor, setGiftFor] = useState(null);
  const [watchFor, setWatchFor] = useState(null);
  const partnersShownRef = useRef(false);
  padRef.current = { phase, overlay: !!(rulesOpen || statesOpen || soundOpen || cheatOpen || layoutOpen || ctrFail || confirmReset || pendingLoad || confirmCheat || asked || giftFor || watchFor) };
  useEffect(() => claimPad(() => ({
    mode: modeRef.current,
    playing: padRef.current.phase !== 'error',
    // (Shared World's A menu pauses the game but keeps the controller in the game's page)
    paused: !!emu()?.paused?.() && !frame.current?.contentWindow?.__world?.menuOpen?.(),
    overlay: padRef.current.overlay,
    focus: focusGame,
  })), []);
  useScreenShare(isRun ? link : null, emu, { system: target.system, enabled: isRun && phase === 'running' && status?.config?.shareScreen !== false });

  // Playing together (docs/MULTIPLAYER.md › 9, lib/together.mjs): my battle and place for the partners, my game's bag for
  // gifts, where I stood for "come to me" – every game of a SoulLink; and what the partners do, for the picture
  const tg = useTogether(isRun && !solo ? link : null);
  const ownGame = isRun && !solo && !!tg && !target.link;
  const tgBattle = ownGame && battle?.enemy ? battle : null;
  useEffect(() => {
    if (!tg) return undefined;
    tg.setLocal({ battle: ownGame ? tgBattle : null, here: ownGame ? here : null });
  }, [tg, ownGame, JSON.stringify([tgBattle?.kind, tgBattle?.enemy?.species, tgBattle?.enemy?.hp, tgBattle?.active, here?.id, here?.gen])]);
  const tgState = useRef(null);
  tgState.current = { live: liveState.status === 'live', inBattle: !!battle?.enemy, link: !!target.link };
  useEffect(() => {
    if (!tg || !ownGame) return undefined;
    tg.setBag(makeBag(() => {
      const e = emu();
      const { entry, state } = liveRef.current;
      const mem = e?.read ? { read: e.read, write: e.write, ...(entry?.platform === '3ds' && e.watch ? { watch: e.watch } : {}) } : null;
      const s = tgState.current;
      return { entry, state, mem, why: gameWhy({ entry, read: mem?.read, live: s.live, inBattle: s.inBattle || (!!entry && !!mem && inBattleFlag(entry, mem.read)), link: s.link }) };
    }));
    tg.setPosition(() => worldRef.current?.position?.() || null);
    return () => {
      tg.setBag(null);
      tg.setPosition(null);
      tg.setLocal({});
    };
  }, [tg, ownGame]);
  /** Watch a partner: their window over the play area (the partner screens' picture, with the battle under it), else a panel. */
  const watchPartner = (slot) => {
    if (partnersShownRef.current) pl.pop(slot);
    else setWatchFor(slot);
  };

  // Shared World (docs/MULTIPLAYER.md › 9, lib/sharedworld.mjs): the partners walk in this game when they're on the
  // same map – never in a link session, a solo run or a game without the tables (the player page checks the ROM)
  const worldOk = isRun && !solo && !target.link && WORLD_SYSTEMS.includes(target.system) && !!link && others.length > 0;
  // the switch itself is there in every run with partners: where Shared World can't work it is greyed with the reason
  // (shared/worldwhy.mjs) – another language, a hack, Gen 5, a partner offline or in another game, a trade running …
  const worldShow = isRun && !solo && !!link && others.length > 0;
  const [worldOn, setWorldOnState] = useState(() => worldEnabled(target.runId));
  const [worldNear, setWorldNear] = useState(0);
  const [worldPage, setWorldPage] = useState(null); // what the player page found: { ok (a table), why } – null: not yet
  const [worldOwnFollow, setWorldOwnFollow] = useState(true); // (HeartGold/SoulSilver walk your Pokémon themselves)
  const worldRef = useRef(null);
  const setWorldOn = (on) => {
    setWorldOnState(on);
    setWorldEnabled(target.runId, on);
    focusGame();
  };
  // the Pokémon following you: the first one of your team that can fight (live tracking), shown here when the
  // switch is on and to the partners either way (lib/sharedworld.mjs packs it into the world message)
  const [followOn, setFollowOnState] = useState(followEnabled);
  const setFollowOn = (on) => {
    setFollowOnState(on);
    setFollowEnabled(on);
    focusGame();
  };
  const worldLead = worldOk ? leadOf(myParty) : null;
  const leadKey = JSON.stringify(worldLead);
  const linkIdle = !linkPlay || linkPlay.phase === 'idle' || linkPlay.phase === 'ended';
  // (a trade or battle running: nobody is drawn – the switch says why)
  const worldLinkBusy = !!target.link || !linkIdle;
  const worldPlayers = {};
  const worldActions = {};
  if (worldOk && names) {
    const css = getComputedStyle(document.documentElement);
    for (const s of [me, ...others]) worldPlayers[s] = { name: names[s]?.name || s.toUpperCase(), color: css.getPropertyValue(`--${s}`).trim() || '#ebe6da' };
    for (const s of others) {
      const name = worldPlayers[s].name;
      // (linked with other players right now: the menu says so instead of offering a trade that would be refused)
      const away = linkedText(linkSessions, s, names);
      const noLink = linkUnavailable(manifest?.game);
      const can = !!linkSessions && !noLink && linkIdle && !away && !!onlineSlots?.has(s) && !!linkStatus?.partners?.[s]?.p2p;
      const why = noLink === 'hack' ? linkReason('linkHack') : !linkSessions || noLink ? t('linkplay.system', 'Linking isn’t available for this game yet.')
        : !linkIdle ? t('world.linkBusy', 'A link is already running.')
          : away || (!linkStatus?.partners?.[s]?.p2p ? t('linkplay.needConnection', 'No connection to {name} yet', { name }) : '');
      worldActions[s] = { trade: can && linkAllowed(doc, manifest, 'trade'), battle: can && linkAllowed(doc, manifest, 'battle'), why: why || (!linkAllowed(doc, manifest, 'trade') && !linkAllowed(doc, manifest, 'battle') ? t('world.linkOff', 'Trades and battles are off in this run’s rules.') : '') };
      // (playing together: Give item while the rule allows it – greyed with the reason; Watch while they battle)
      if (tg && giftsAllowed(doc, manifest)) {
        // (in a link with other players: the same words as Trade / Battle – their game can't take a gift there)
        const gw = away ? 'link' : tg.giftWhy(s);
        Object.assign(worldActions[s], { gift: !gw, giftWhy: away || (gw ? giftWhyText(gw, name) : '') });
      }
      if (tg?.battleOf(s)) worldActions[s].watch = true;
    }
  }
  const worldKey = JSON.stringify([worldPlayers, worldActions, worldOn, worldLinkBusy]);
  useEffect(() => {
    if (!worldOk) return undefined;
    const w = new SharedWorld({
      sync: link, me, frame: () => frame.current, onNear: setWorldNear, onSupported: (ok, o) => (setWorldPage({ ok, why: o?.why ?? null }), setWorldOwnFollow(o?.follow !== false)), rps: rpsFor(link), lead: worldLead, follow: followOn,
      onAction: async (kind, slot) => {
        if (kind === 'rps-limit') return void toast({ kind: 'soul', title: t('world.rps', 'Rock-paper-scissors'), text: t('rps.limit', 'Not so fast – try again in a few seconds.') });
        if (kind.startsWith('rps-')) return;
        if (kind === 'gift') return void setGiftFor(slot);
        if (kind === 'watch') return void watchPartnerRef.current?.(slot);
        try {
          await linkSessions?.invite(kind, [slot]);
        } catch (e) {
          toast({ kind: 'death', title: t('linkplay.title', 'Link'), text: linkReason(e.code, names?.[slot]?.name || slot) });
        }
      },
    });
    worldRef.current = w;
    window.__slWorld = w; // (tests: scripts/world-e2e.mjs)
    return () => {
      w.stop();
      if (worldRef.current === w) worldRef.current = null;
    };
  }, [worldOk, link, me]);
  useEffect(() => {
    worldRef.current?.update({ players: worldPlayers, actions: worldActions, enabled: worldOn && !worldLinkBusy, lead: worldLead, follow: followOn });
  }, [worldKey, worldOk, leadKey, followOn]);
  const watchPartnerRef = useRef(null);
  watchPartnerRef.current = watchPartner;
  // what the partners do, into the picture (lib/togetheroverlay.mjs): who battles, catches, tombstones, "come here"
  const tgWorld = tg && worldOk ? {
    battles: Object.fromEntries(others.filter((s) => tg.battleOf(s)).map((s) => [s, true])),
    pops: tg.popsNow().filter((p) => p.slot !== me).map((p) => ({ slot: p.slot, species: p.species, shiny: p.shiny, form: p.form, age: Date.now() - p.at })),
    tombs: tg.tombs(),
    ping: others.map((s) => tg.pingOf(s)).filter((p) => p && p.map !== undefined).sort((a, b) => b.at - a.at)[0] || null,
  } : null;
  const tgWorldKey = JSON.stringify(tgWorld && { ...tgWorld, pops: tgWorld.pops.map((p) => `${p.slot}${p.species}`) });
  useEffect(() => {
    if (tgWorld) worldRef.current?.setTogether(tgWorld);
  }, [tgWorldKey, worldOk]);
  const btn = (name, title, onClick, extra = {}) => html`<button class="btn icon" title=${title} aria-label=${title} onClick=${onClick} ...${extra}><${Icon} name=${name} size=${14} /></button>`;

  // Cheats (items into the bag, money – views/cheatmenu.mjs): written straight into the game's memory and read back. In
  // a run only those its rules allow (in a SoulLink the host's – shared/rules.mjs cheats, cheatSet), and every use goes
  // to the run's log, naming what was added – the partners see it as it happens.
  const runRules = isRun && doc && manifest ? getRules(doc, manifest) : null;
  const cheatIds = cheatGame ? cheatGame.split(',') : []; // this game's (cheatsFor)
  const allowedHere = (id) => !isRun || (!!runRules && cheatAllowed(runRules, id));
  // (no cheats for this game: said why – a hack, another language, a game souldew doesn't read, or not read yet)
  const cheatEntry = liveRef.current?.entry || null;
  const cheatNone = liveState.status === 'hack' || cheatEntry?.hack ? t('cheat.whyHack', 'Not available for this ROM hack.')
    : cheatEntry?.scanOnly ? t('cheat.whyLanguage', 'Not available in this language of the game yet – the English (US) version has them.')
      : liveState.status === 'searching' && !cheatEntry ? t('cheat.waiting', 'Available once live tracking has found your team.')
        : t('cheat.unsupported', 'Not available for this game.');
  const cheatWhyOf = (id) => ({
    unsupported: cheatNone,
    off: t('cheat.off', 'Cheats are off in this run’s rules.'),
    linked: t('cheat.linked', 'Not during a link session – every player’s game has to stay the same.'),
    waiting: t('cheat.waiting', 'Available once live tracking has found your team.'),
    inBattle: t('cheat.inBattle', 'Not during a battle.'),
  })[cheatBlock({ supported: cheatIds.includes(id), allowed: allowedHere(id), live: liveState.status === 'live', inBattle: !!(battle?.enemy || demo), linked: !!target.link })] || null;
  // the menu: this game's cheats that the run allows; the reason line is the same for all of them
  const cheatShown = cheatIds.filter(allowedHere);
  // groups the run allows that this game doesn't offer (yet – X/Y and Omega Ruby/Alpha Sapphire: Rare Candies and Max
  // Repels only, cheats.mjs checkedLive; Battle Points only on the 3DS), said in the menu (ticket #103)
  const cheatMissing = isRun && runRules && cheatIds.length ? cheatGroups(runRules).filter((g) => (g !== 'bp' || cheatEntry?.platform === '3ds')
    && !cheatIds.some((id) => CHEATS[id]?.group === g)) : [];
  const cheatWhy = cheatWhyOf(cheatShown[0] || cheatIds[0] || 'rareCandy');
  // "Re-sync from game": the live loop reads everything anew (resyncRef); says so, gives the game the keys back
  const resync = () => {
    if (resyncRef.current?.()) flash(t('play.resynced', 'Reading your team and PC from the game again …'), 2500);
    focusGame();
  };
  const doCheat = async () => {
    const pending = confirmCheat;
    setConfirmCheat(null);
    const id = pending?.id;
    const e = emu();
    const { entry, state } = liveRef.current;
    if (!CHEATS[id] || cheatWhyOf(id) || !e?.write || !entry) return void focusGame();
    let res;
    try {
      // (the 3DS player answers once its host has written – between two frames)
      // (a 3DS game's bag that isn't where souldew knows it is searched for nearby: the player reads more memory then)
      // (the fast player: the host confirms the write, and the read-back reads the core's memory after it – e.fresh)
      const fast = typeof e.fresh === 'function' && typeof e.writeChecked === 'function';
      res = await applyCheat(id, entry, { read: e.read, write: fast ? e.writeChecked : e.write, ...(fast ? { fresh: e.fresh } : {}),
        ...(entry.platform === '3ds' && e.watch ? { watch: e.watch } : {}) }, state, { amount: pending.amount });
    } catch {
      res = { error: 'write' };
    }
    // (a 3DS bag that wasn't found: each address tried and why it wasn't the bag, and how the search went)
    const where = [entry.id, bagLayoutKey(entry), String(pending.amount)].join(' · ');
    diag('cheat', { cheat: id, amount: pending.amount, game: entry.id, layout: bagLayoutKey(entry), ...(entry.platform === '3ds' ? { version: entry.partyAddrs?.[state?.g67]?.version || null } : {}), ...res });
    if (res.ok) {
      if (isRun) logCheat(doc, manifest, me, { added: res.added, cheat: id, gen: entry.gen, ...(CHEATS[id].money || CHEATS[id].bp ? { after: res.after } : {}) });
      flash(cheatDoneText(id, res), 2500);
    } else {
      const f = cheatFailText(id, res, { gen: entry.gen, where, moneyMax: moneyMax(entry) });
      toast({ kind: 'death', title: f.title, text: f.text });
    }
    focusGame();
  };

  const gameGen = liveGen || (GEN[target.system] ? systemGeneration(target.system, target.code) : null); // (a DS game by its code)
  const full = mode === 'full';
  const slots = isRun && manifest ? slotsOf(manifest) : [];
  // the partners' games – tiles in the dock, or windows over the play area – not with the game in the corner (it floats
  // over other pages there; the board shows the partners), and not in a solo run
  const partnersShown = !!(isRun && names && !solo && full);
  partnersShownRef.current = partnersShown;
  // (a partner in a battle: the strip under their picture – live tracking's view of it)
  const tgBelow = tg ? (slot, where) => html`<${BattleStrip} slot=${slot} variant=${where} />` : null;
  // The cards around the game (views/playzones.mjs): the arrangement's layout (shared/playlayouts.mjs) – one per screen
  // arrangement, switching by itself with the screens; sized below, once the cards are known (lib/playlayout.mjs).
  const arr = arrangementOf(target.system, layout, layout3ds);
  const layouts = usePlayLayouts();
  // "Arrange" (views/playzones.mjs): the draft layout while it is open; a card's "Open in a window" sends its area there
  const arrange = useArrange({ arr, layouts, save: savePlayLayouts, onUndockCard: undock.available ? (id) => undock.open(groupOfCard(id)) : null });
  // the level cap against your strongest Pokémon (as RunStrip shows it) – for the strip's dot and the attention card
  const capNow = (() => {
    if (!isRun || !doc || !manifest || doc.get('run:status', null) || !getRules(doc, manifest).levelCaps) return null;
    const { cap, boss } = levelCap(doc, manifest, me);
    const top = Math.max(0, ...myParty.filter((m) => m && !m.isEgg).map((m) => m.level || 0));
    return cap && top ? { cap, boss, top, state: top > cap ? 'over' : top >= cap ? 'at' : top >= cap - 2 ? 'near' : 'ok' } : null;
  })();
  const screenEl = html`<div class="session-screen" onClick=${focusGame}>
          <div class="console-screen" style=${`--arn:${arn}`}>
            <iframe ref=${frame} src=${src} title=${t('play.screenTitle', 'Game screen')} allow="autoplay; fullscreen; gamepad"
              class=${screenShown ? (overlaid.current ? 'ci-under' : 'ci-shown') : 'ci-wait'} onLoad=${focusGame}></iframe>
            ${osd && html`<div class="osd">${osd}</div>`}
            ${pendingLoad && html`<div class="screen-confirm" role="alertdialog" aria-live="assertive">
              <span class="grow">${pendingLoad.slot <= 4 ? (hotRef.current[`load${pendingLoad.slot}`]?.length
                ? t('play.loadConfirmKey', 'Load state {n}? Progress since then is lost. Press {key} again or click Load.', { n: pendingLoad.slot, key: comboLabel(hotRef.current[`load${pendingLoad.slot}`][0]) })
                : t('play.loadConfirmClick', 'Load state {n}? Progress since then is lost.', { n: pendingLoad.slot }))
                : t('states.loadConfirm', 'Load “{name}”? Progress since then is lost.', { name: slotName(pendingLoad.slot) })}</span>
              <button class="btn small primary" onClick=${() => { actions.confirmLoad(); focusGame(); }}>${t('play.loadConfirmYes', 'Load')}</button>
              <button class="btn small ghost" data-pad-back onClick=${() => { actions.cancelLoad(); focusGame(); }}>${t('common.cancel', 'Cancel')}</button>
            </div>`}
            ${asked && html`<${MissedPrompt} key=${asked.id} missed=${asked.foe} here=${asked.here} onDone=${(no) => { setQuestions((qs) => (no ? dropQuestion(qs, asked, { areaOf: (q) => areaRef.current(q) }) : qs.filter((q) => q !== asked))); focusGame(); }}
              onCaught=${() => caughtSaid(asked)} onManual=${(area, made) => setManualFor({ area, made, species: asked.foe.species, q: asked })} />`}
            ${confirmReset && html`<div class="screen-confirm" role="alertdialog" aria-live="assertive">
              <span class="grow">${t('play.resetConfirm', 'Reset the game? Unsaved progress is lost.')}</span>
              <button class="btn small primary" onClick=${() => { setConfirmReset(false); emu()?.restart(); resyncRef.current?.('reset'); revealNow(); payRef.current?.restarted(); focusGame(); }}>${t('play.resetYes', 'Reset')}</button>
              <button class="btn small ghost" data-pad-back onClick=${() => { setConfirmReset(false); focusGame(); }}>${t('common.cancel', 'Cancel')}</button>
            </div>`}
            ${confirmCheat && !confirmReset && !pendingLoad && html`<div class="screen-confirm" role="alertdialog" aria-live="assertive">
              <span class="grow">${cheatConfirmText(confirmCheat, { moneyMax: moneyMax(liveRef.current?.entry) })} ${isRun && !solo ? t('cheat.confirmRun', 'Everyone in the run sees it in the log.') : isRun ? t('cheat.confirmSolo', 'It goes into the run’s log.') : ''}</span>
              <button class="btn small primary" onClick=${doCheat}>${t('cheat.add', 'Add')}</button>
              <button class="btn small ghost" data-pad-back onClick=${() => { setConfirmCheat(null); focusGame(); }}>${t('common.cancel', 'Cancel')}</button>
            </div>`}
            ${ctrFail && html`<${CtrFailed} fail=${ctrFail} target=${target} onClose=${actions.close} />`}
          </div>
          ${launching && html`<${LaunchStage} cfg=${launchCfg} system=${target.system} dsLayout=${layout} ctrLayout=${layout3ds} frame=${frame}
            ready=${phase !== 'loading'} cover=${insertCover(library, target, manifest)} cartColor=${game?.color} title=${target.label}
            onDone=${() => { setLaunching(false); focusGame(); }} />`}
        </div>`;
  // The game clock: DS games, and Ruby/Sapphire/Emerald and Gold/Silver/Crystal (their cartridge clocks) – not in a link
  // session (its consoles share the run's clock) and not on the 3DS (its own system clock)
  const clockable = target.system !== '3ds' && !target.link && targetHasClock(target, manifest);
  const clockNow = clockable ? targetClock(target, { doc, manifest }) : 0;
  const clockEditable = canSetClock(target, manifest);
  const clockTitle = startClock || clockNow ? `${t('clock.title', 'Game clock')}: ${clockLabel(startClock)}` : t('clock.title', 'Game clock');
  const useClock = async (m) => {
    if (clockEditable && m !== clockNow) {
      try {
        await saveClock(target, { doc, manifest, me }, m);
      } catch (e) {
        toast({ kind: 'death', title: t('clock.notSaved', 'Game clock not changed'), text: e.code === 'notHost' ? t('rules.notHostHere', 'Only the computer that created this run can change its rules.') : e.message });
        return;
      }
    }
    reopenSession(); // (the new clock counts from the start – the game comes back where it is)
  };
  const barEl = html`<div class="session-bar" ref=${barRef} role="toolbar" aria-label=${t('play.controls', 'Game controls')}>
${!target.link && html`          ${btn(paused ? 'resume' : 'pause', t('keys.pause', 'Pause / resume') + hint('pause'), actions.pause, { 'data-pad-first': '' })}
          ${btn('reset', t('keys.reset', 'Reset the game (asks first)') + hint('reset'), actions.reset)}
          <span class="sep"></span>
          <button class="btn icon" title=${t('play.slower', 'Slower') + hint('slower')} aria-label=${t('play.slower', 'Slower')} onClick=${actions.slower}><span aria-hidden="true">–</span></button>
          <span class=${`speed ${realSpeed ? 'behind' : ''}`} aria-live="polite"
            title=${realSpeed ? t('play.realSpeedOf', 'Set to {set} – your computer manages about {n}× in this scene', { set: stepText(speed), n: realSpeed }) : ''}>${realSpeed ? `≈${realSpeed}×` : stepText(speed)}${realSpeed ? html`<small class="speed-real">${t('play.speedSet', 'set: {set}', { set: stepText(speed) })}</small>` : ''}</span>
          ${btn('fast', t('play.faster', 'Faster') + hint('faster'), actions.faster)}
          <span class="sep"></span>
          ${btn('save', t('states.quicksave', 'Quick save to slot {n}', { n: sel }) + hint('quicksave'), () => actions.quicksave())}
          <button class=${`btn small ghost states-btn ${statesOpen ? 'on' : ''}`} aria-expanded=${statesOpen} aria-haspopup="dialog"
            title=${t('states.openHint', 'All save states – load, overwrite, delete')} onClick=${() => setStatesOpen(!statesOpen)}>
            <${Icon} name="load" size=${14} />${t('states.title', 'Save states')}<span class="px slot-no" aria-hidden="true">${sel}</span></button>`}
          <span class="spacer"></span>
          ${target.system === '3ds' && html`<span class="layout-wrap">
            ${btn(layout3ds === 'lr' || layout3ds === 'large' ? 'layoutLr' : 'layoutTb', t('play.layout3ds', 'Screen layout'), () => setLayoutOpen(!layoutOpen), { 'aria-expanded': layoutOpen, 'aria-haspopup': 'dialog' })}
            ${layoutOpen && html`<div class="cheat-pop layout-pop" role="dialog" aria-label=${t('play.layout3ds', 'Screen layout')}>
              <b class="small">${t('play.layout3ds', 'Screen layout')}</b>
              ${CTR_LAYOUTS.map((id) => html`<button class=${`btn small ${layout3ds === id ? 'primary' : 'ghost'}`} aria-pressed=${layout3ds === id}
                onClick=${() => { actions.layout3ds(id); setLayoutOpen(false); focusGame(); }}>${ctrLayoutLabel(id)}</button>`)}
              <span class="tiny faint">${layout3ds === 'top' ? t('play.layout3dsNoTouch', 'The touch screen is hidden in this layout – switch back to tap it.') : t('play.layout3dsHint', 'Click the bottom screen to touch it, wherever it is. Switches right away, without restarting the game.')}</span>
              <label class="row nowrap small"><input type="checkbox" checked=${smooth3ds} onChange=${(e) => actions.smooth3ds(e.target.checked)} />${t('play.smooth3ds', 'Smooth picture')}</label>
              <span class="tiny faint">${t('play.ctrScaleNow', 'Resolution: {n} – Settings › Play › 3DS resolution (applies to the next start).', { n: (status?.config?.ctrScale || 1) > 1 ? `${status.config.ctrScale}×` : t('set.ctrScale1', '1× (native)') })}</span>
            </div>`}
          </span>`}
          ${isDs && btn(layout === 'lr' ? 'layoutTb' : 'layoutLr', layout === 'lr' ? t('play.layoutTb', 'Screens on top of each other') : t('play.layoutLr', 'Screens side by side'), actions.layout)}
          ${btn('camera', t('keys.screenshot', 'Screenshot') + hint('screenshot'), actions.screenshot)}
          ${clockable && html`<span class="layout-wrap">
            ${btn('clock', clockTitle, () => setClockOpen(!clockOpen), { 'aria-expanded': clockOpen, 'aria-haspopup': 'dialog', class: `btn icon ${clockNow ? 'clock-on' : ''}` })}
            ${clockOpen && html`<${ClockMenu} value=${clockNow} started=${startClock} editable=${clockEditable} hostName=${names?.[hostSlotOf(manifest)]?.name || ''}
              onUse=${useClock} onClose=${() => { setClockOpen(false); focusGame(); }} />`}
          </span>`}
          <span class="cheat-wrap">
            ${btn('candy', t('cheat.title', 'Cheats'), () => setCheatOpen(!cheatOpen), { 'aria-expanded': cheatOpen, 'aria-haspopup': 'dialog' })}
            ${cheatOpen && html`<${CheatMenu} ids=${cheatShown} why=${cheatWhy} amount=${cheatAmount} onAmount=${setCheatAmount} moneyMax=${moneyMax(liveRef.current?.entry)}
              hint=${isRun && !solo ? t('cheat.hintRun', 'Everyone in the run sees it in the log. Save in the game to keep them.')
                : isRun ? t('cheat.hintSolo', 'It goes into the run’s log. Save in the game to keep them.') : t('cheat.hintGame', 'Save in the game to keep them.')}
              ruleNote=${cheatShown.length > 0 && cheatShown.length < cheatIds.length}
              missing=${cheatMissing}
              onPick=${(c) => { setCheatOpen(false); setConfirmCheat(c); }}
              onRules=${isRun && cheatIds.length > 0 && !cheatShown.length ? () => { setCheatOpen(false); setRulesOpen(true); } : null} />`}
          </span>
          <span class="sound-wrap">
            ${btn(muted || volume === 0 ? 'mute' : 'sound', t('play.volume', 'Volume'), () => setSoundOpen(!soundOpen), { 'aria-expanded': soundOpen })}
            ${soundOpen && html`<div class="sound-pop" role="group" aria-label=${t('play.volume', 'Volume')}>
              <div class="sound-row">
              <button class="btn icon" aria-label=${t('play.quieter', 'Quieter')} title=${t('play.quieter', 'Quieter') + hint('quieter')} onClick=${actions.quieter}><span aria-hidden="true">–</span></button>
              <input type="range" min="0" max="100" step="5" value=${muted ? 0 : Math.round(volume * 100)} aria-label=${t('play.volume', 'Volume')}
                onInput=${(e) => actions.volume(Number(e.target.value) / 100)} />
              <button class="btn icon" aria-label=${t('play.louder', 'Louder')} title=${t('play.louder', 'Louder') + hint('louder')} onClick=${actions.louder}><span aria-hidden="true">+</span></button>
              <span class="mono tiny vol">${muted ? t('play.mutedShort', 'off') : `${Math.round(volume * 100)} %`}</span>
              ${btn(muted ? 'sound' : 'mute', muted ? t('play.unmute', 'Sound on') : t('play.mute', 'Mute') + hint('mute'), actions.mute)}
              </div>
              <label class="turbo-audio" title=${t('play.turboAudioHint', 'What you hear while fast-forwarding. “Music continues” keeps the music at its normal speed and pitch – sound effects stay silent. Where souldew has no music of its own yet (a song not yet heard at normal speed), you hear the sped-up original. “Sped-up original” plays the game’s own sound, faster and higher.')}>
                <span class="tiny">${t('play.turboAudio', 'Turbo audio')}</span>
                <select value=${turboAudio} onChange=${(e) => actions.turboAudio(e.target.value)}>
                  <option value="music">${t('play.turboAudioMusic', 'Music continues')}</option>
                  <option value="mute">${t('play.turboAudioMute', 'Mute')}</option>
                  <option value="original" title=${t('play.turboAudioOriginalHint', 'The game’s own sound, sped up with it – music and effects play faster and higher.')}>${t('play.turboAudioOriginal', 'Sped-up original')}</option>
                  <option value="plain" title=${t('play.turboAudioPlainHint', 'The emulator’s sound only – no recording, no mixer. Try it if the sound crackles.')}>${t('play.turboAudioPlain', 'Plain (no extra processing)')}</option>
                </select>
              </label>
              <a class="btn small ghost diag-btn" href=${`#/settings?${new URLSearchParams(settingsLink('turbo-audio'))}`} onClick=${() => setSoundOpen(false)}>${t('play.moreSound', 'More sound settings')}</a>
              <button class="btn small ghost diag-btn" title=${t('play.diagHint', 'Saves what souldew recorded about the music and live tracking this session – attach the file to a bug report. No ROM, save or invite data.')}
                onClick=${() => saveDiagnostics({ turboAudio, speed: speed === MAX ? 'max' : speed, reach, steps: steps.map((x) => (x === MAX ? 'max' : x)), volume, perf: emu()?.perf?.() ?? null, audioGraph: emu()?.audioGraph?.() ?? null, pad: emu()?.padInfo?.() ?? null })}><${Icon} name="save" size=${14} />${t('play.diag', 'Save diagnostics')}</button>
            </div>`}
          </span>
          ${btn(fs ? 'shrink' : 'full', (fs ? t('play.exitFullscreen', 'Leave fullscreen') : t('keys.fullscreen', 'Fullscreen game')) + hint('fullscreen'), actions.fullscreen)}
        </div>`;
  // ---- "something happened" (views/playdock.mjs useAttention): a card over the top of the game that leaves by itself –
  // a group died, a catch (yours, or the one that completes a group), the level cap reached, and a battle starting while
  // the dock is folded (its helper is in there). "Show" unfolds the dock at that place.
  const attnShow = attn.show;
  useEffect(() => {
    if (!doc || !manifest || !isRun || mode !== 'full') return undefined;
    const seen = new Set();
    return doc.subscribe((keys, remote, info) => {
      const age = (at) => Date.now() - at - (remote ? info?.offset || 0 : 0);
      const pn = getPlayers(doc, manifest);
      const all = slotsOf(manifest);
      const mon = (e) => (e?.nickname || speciesName(e?.species));
      for (const k of keys) {
        if (k.startsWith('pair:')) {
          const p = doc.get(k);
          const area = k.slice(5);
          const id = `${k}:${p?.diedAt}`;
          if (p?.state !== 'dead' || !p.diedAt || age(p.diedAt) > 60000 || seen.has(id)) continue;
          seen.add(id);
          const st = pairState(doc, area, all);
          attnShow({ kind: 'death', section: 'team', area, title: all.length === 1 ? t('attn.deathSolo', '{mon} died', { mon: mon(st.encs[me]) })
            : t('attn.death', '{area}: the link is broken', { area: areaName(doc, manifest, area) }),
          text: all.map((sl) => st.encs[sl]?.species && `${pn[sl]?.name || sl}: ${mon(st.encs[sl])}`).filter(Boolean).join(' · ') });
        } else if (k.startsWith('enc:')) {
          const cut = k.lastIndexOf(':');
          const area = k.slice(4, cut);
          const slot = k.slice(cut + 1);
          const e = doc.get(k);
          const id = `${k}:${e?.at}`;
          if (e?.outcome !== 'caught' || !e.at || age(e.at) > 60000 || seen.has(id)) continue;
          seen.add(id);
          const st = pairState(doc, area, all);
          const where = areaName(doc, manifest, area);
          if (all.length > 1 && st.state === 'linked') {
            attnShow({ kind: 'catch', section: 'team', area, title: t('attn.linked', '{area}: everyone caught – linked', { area: where }),
              text: all.map((sl) => `${pn[sl]?.name || sl}: ${mon(st.encs[sl])}`).join(' · ') });
          } else if (slot === me) {
            const missing = all.filter((sl) => !st.encs[sl]).map((sl) => pn[sl]?.name || sl);
            attnShow({ kind: 'catch', section: 'team', area, title: t('attn.caught', 'Caught {mon} – {area}', { mon: mon(e), area: where }),
              text: missing.length ? t('attn.waitingFor', 'Waiting for {names}', { names: missing.join(', ') }) : '' });
          }
        }
      }
    });
  }, [doc, manifest, isRun, mode, me]);
  // the level cap: once when your strongest Pokémon reaches it, once when one goes over (not for the state at the start)
  const capSeen = useRef(undefined);
  const capKey = capNow && (capNow.state === 'at' || capNow.state === 'over') ? `${capNow.cap}:${capNow.state}` : null;
  useEffect(() => {
    const first = capSeen.current === undefined;
    const prev = capSeen.current;
    capSeen.current = capKey;
    if (first || !capKey || capKey === prev || mode !== 'full') return;
    attnShow(capNow.state === 'over'
      ? { kind: 'cap', section: 'place', title: t('attn.capOver', 'Over the level cap: Lv {lv} > {cap}', { lv: capNow.top, cap: capNow.cap }), text: t('attn.capOverText', 'Box or swap before the next boss.') }
      : { kind: 'cap', section: 'place', title: t('attn.capAt', 'Level cap reached: Lv {cap}', { cap: capNow.cap }), text: capNow.boss?.name ? t('attn.capNext', 'Next: {boss}', { boss: capNow.boss.name }) : '' });
  }, [capKey]);
  // The hard level cap (shared/live/hardcap.mjs): the game holds EXP at the run's cap – the fast player's GBA games. The
  // cap follows the badges read from the game; while they aren't read for this moment of it (just started, a state
  // loaded) it holds everyone at HARDCAP_FREEZE. What it holds goes into the doc (`hardcap:<slot>`) for the team cards.
  const hardOn = isRun && !!doc && !!manifest && !isTogether(manifest) && !doc.get('run:status', null) && hardCapOn(getRules(doc, manifest));
  const hardRef = useRef(hardOn);
  hardRef.current = hardOn;
  const tightRef = useRef(false); // Tight caps (shared/modes.mjs): the game holds the cap 5 lower too
  tightRef.current = hardOn && !!getRules(doc, manifest).tightCaps;
  const hardRom = useRef(null); // (a ROM hack or a ROM souldew doesn't know: never held – shared/live/hardcap.mjs)
  hardRom.current = hardOn ? hardCapRomWhy(manifest) : null;
  useEffect(() => {
    if (phase !== 'running' || !isRun || !doc) return;
    let busy = false;
    const sync = async () => {
      const e = emu();
      if (busy || !e?.ready) return;
      const on = hardRef.current;
      const held = e.levelCap ? e.levelCap() : null;
      if (!on && (!held || held.cap === null)) return void report(null);
      // (a player page without the cap: the browser player – EmulatorJS – or the 3DS player)
      const rom = hardRom.current;
      const want = !held && on ? { cap: undefined, why: rom || (target.system === 'gba' ? 'browser' : 'system') } : hardCapWant({ on, held, read: capRead.current, rom, tight: tightRef.current });
      if (want.cap !== undefined && held && want.cap !== held.cap) {
        busy = true;
        try {
          const r = await e.setLevelCap(want.cap, held.epoch);
          if (r && !r.ok && r.why !== 'stale' && r.why !== 'stopped') diag('hardcap', { want: want.cap, why: r.why });
        } finally {
          busy = false;
        }
      }
      const now = e.levelCap ? e.levelCap() : null;
      report(on ? { cap: now?.cap ?? null, why: want.why || null } : null);
    };
    const report = (v) => {
      const k = `hardcap:${me}`;
      const old = doc.get(k, null);
      if (JSON.stringify(old) !== JSON.stringify(v) && !(v === null && old === null)) doc.set(k, v);
    };
    sync();
    const id = setInterval(sync, 400);
    return () => clearInterval(id);
  }, [phase, isRun, doc, me]);
  // a battle starts while the cards are folded, or while the battle helper is in a window of its own: one line over the
  // game says so (folded: one click away)
  const battleKey = battle?.enemy ? `${battle.kind}:${battle.enemy.species}:${battle.enemy.level}` : null;
  const battleSeen = useRef(null);
  const battleAway = undock.away('battle');
  useEffect(() => {
    const prev = battleSeen.current;
    battleSeen.current = battleKey;
    if (!battleKey || prev || !(folded || battleAway) || mode !== 'full') return;
    const f = battle.enemy;
    attnShow({ kind: 'battle', section: battleAway ? null : 'battle', title: battle.kind === 'trainer' ? t('attn.trainer', 'Trainer battle: {mon} Lv {lv}', { mon: speciesName(f.species), lv: f.level })
      : t('attn.wild', 'Wild {mon} Lv {lv}', { mon: speciesName(f.species), lv: f.level }),
    text: battleAway === 'all' ? t('attn.battleCompanion', 'The battle helper is in the companion window.') : battleAway ? t('attn.battleWindow', 'The battle helper is in its own window.')
      : t('attn.battleHelp', 'The battle helper is ready in the panel.') });
  }, [battleKey]);
  // the area windows mirror the cards (lib/overview.mjs): what they show goes there while one is open; "Back to the
  // main window" from one of them comes back as an action
  useOverviewSync(undock.any, { doc, manifest, runData, me, live: { label: target.label, isRun, here, liveOn: liveState.status === 'live', status: liveState.status,
    game: liveRef.current?.entry || null, gen: gameGen, battle: battle?.enemy ? battle : null, mine: myParty, liveGame, noMoves: features?.moves === 'no', noItems: features?.items === 'no',
    online: onlineSlots ? [...onlineSlots].sort() : [], system: target.system, partners: partnersShown } }, (a) => {
    if (a.action === 'redock') undock.close(a.group);
  });
  // Arrange: Esc cancels (the bar has the keyboard while it is open – the game keeps running)
  useEffect(() => {
    if (!arrange.editing) return undefined;
    // (first, in the capture phase – the page's own Esc handling must not take it; an open menu closes first)
    const esc = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.session .zmenu')) return;
      e.preventDefault();
      e.stopPropagation();
      arrange.cancel();
      focusGame();
    };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [arrange.editing]);

  // ---- the cards ---------------------------------------------------------------------------------------------------
  const placeEl = html`
    ${slow && html`<${SlowChip} slow=${slow} isDs=${isDs} native=${nativeOn} onClose=${() => { setSlow(null); focusGame(); }} />`}
    ${ffHint && html`<${FfScaleChip} hint=${ffHint} onClose=${() => { setFfHint(null); focusGame(); }} onNever=${ffHintNever} />`}
    <${LocationSign} here=${here} live=${liveState.status === 'live'} isRun=${isRun} game=${liveRef.current?.entry} />`;
  const capEl = isRun && names && html`<${RunStrip} mine=${myParty} onRules=${() => setRulesOpen(true)} />`;
  const battleEl = battle?.enemy && html`<${BattlePanel} battle=${battle} mine=${myParty} gen=${gameGen} game=${liveGame} isRun=${isRun}
    collapsed=${panelPrefs.collapsed} onPrefs=${setPanelPrefs} hitsOpen=${panelPrefs.hits} noMoves=${features?.moves === 'no'} />`;
  const groups = isRun && names && !solo && !isTogether(manifest);
  // why the Shared World switch is greyed (shared/worldwhy.mjs) – partners: online, and whether their game has these maps
  const worldGames = isRun && manifest && isTogether(manifest) ? togetherGames(doc, manifest, me) : null;
  const famOf = (id) => (id ? worldFamily({ id, root: gameById(id)?.variantOf || id }) : null);
  const myFam = worldGames ? worldFamily(worldGames[me]) : famOf(builtGameOf(manifest, me));
  const worldPartners = worldShow ? others.map((s) => {
    const fam = worldGames ? worldFamily(worldGames[s]) : famOf(builtGameOf(manifest, s));
    return { slot: s, online: !!onlineSlots?.has(s), same: myFam && fam ? myFam === fam : null };
  }) : [];
  const worldWhyNow = worldShow ? worldWhy({ system: target.system, gen: gameGen, page: worldOk ? worldPage : null, linkBusy: worldLinkBusy, partners: worldPartners }) : null;
  const liveEl = html`
    <${LiveStatus} status=${liveState.status} phase=${phase} names=${names} me=${me} others=${others}
      onResync=${isRun && !isTogether(manifest) && ['live', 'searching'].includes(liveState.status) ? resync : null}
      extra=${html`${worldShow && html`<${WorldToggle} on=${worldOn} onChange=${setWorldOn} live=${worldNear} why=${worldWhyNow ? worldWhyText(worldWhyNow, worldWhySlots(worldWhyNow, worldPartners).map((s) => names?.[s]?.name || s.toUpperCase())) : ''}
          note=${worldPage?.why === 'checking' ? t('world.checking', 'checking where you stand …') : ''} follow=${followOn} onFollow=${worldOwnFollow && worldPage?.ok && worldPage.why !== 'unsafe' ? setFollowOn : null} />`}
        ${ownGame && html`<${PingButton} />`}`} />
    ${liveState.status === 'unsupported' && html`<span class="small muted">${isRun
      ? t('play.liveUnsupportedRun', 'This ROM isn’t in the memory table (other language or a hack with a changed layout). The run still works – enter catches by hand.')
      : t('play.liveNoneSolo', 'Live tracking reads Pokémon games – this one plays without it.')}</span>`}
    ${liveState.status === 'romdata' && html`<span class="small muted">${t('play.liveRomData', 'souldew couldn’t finish reading this game file yet (a big ROM hack can take a few minutes on a slower PC), so your team isn’t tracked for now. It keeps trying by itself – restarting the game also starts it again.')}</span>`}
    ${liveState.status === 'hack' && html`<span class="small muted">${isRun
      ? t('play.liveHackRun', 'This ROM hack runs on an expanded engine (new Pokémon numbers and a different memory layout) that souldew can’t read reliably yet – so it shows nothing rather than wrong Pokémon. The run still works: enter catches by hand.')
      : t('play.liveHackSolo', 'This ROM hack runs on an expanded engine (new Pokémon numbers and a different memory layout) that souldew can’t read reliably yet – so it shows nothing rather than wrong Pokémon.')}</span>`}
    ${ctrUpdateNote(ctrUpdate, liveState.status === 'live') && html`<span class="small muted">${ctrUpdateNote(ctrUpdate, liveState.status === 'live')}</span>`}
    <${ConfidenceNote} conf=${conf} live=${liveState.status === 'live'} isRun=${isRun} />
    ${ballsNote && html`<p class="tiny muted balls-note" role="note">${solo ? t('play.ballsNoteSolo', 'Before your first Poké Balls nothing counts.')
      : t('play.ballsNote', 'Before your first Poké Balls nothing counts for you – only a partner’s loss still takes your linked Pokémon along.')}</p>`}`;
  const teamEl = isRun && names
    ? html`<${LinkedPairs} mine=${myParty} gen=${gameGen} compact=${!!battle?.enemy} />`
    : liveState.status !== 'unsupported' && liveState.status !== 'hack' && liveState.status !== 'romdata' && html`<${PartyGrid} party=${myParty} gen=${gameGen} compact layout="grid"
      accent="var(--p1)" label=${t('play.yourTeam', 'Your team')} noItems=${features?.items === 'no'} />`;
  // the link session (trades and battles, views/linkplay.mjs): its bar goes first where "Who is playing" is; a question
  // waits over the game while the cards are folded (or all in windows of their own)
  const linkOn = !!(linkPlay && linkSessions && linkPlay.phase !== 'idle');
  const raidShown = isRun && !solo ? raidShownNow : null;
  const linkAsks = linkOn && LINK_ASKS.includes(linkPlay.phase);
  const linkSec = linkOn && { id: 'link', label: t('linkplay.title', 'Link'), icon: 'link', node: html`<${LinkBar} inline />`, dot: linkAsks ? 'warn' : 'live' };
  // a raid (views/raid.mjs): first there too while there is one to show – the invite, the pool, the result
  const raidSec = raidShown && { id: 'raid', label: t('raid.title', 'Raid'), icon: 'bolt', node: html`<${RaidDock} species=${battle?.kind === 'trainer' ? battle.enemy?.species : null} gen=${gameGen} />`, dot: raidShown.asks ? 'warn' : 'live' };
  const groupCtx = { groups: !!groups, players: slots.length };
  const card = (id, node, extra = {}) => ({ label: cardLabel(id, groupCtx), icon: id === 'team' && !groups ? 'ball' : CARD_ICON[id], node: node || null, ...extra });
  // every card this game can have (null: not this game's – the level cap outside a run, the partners in a solo run)
  const cards = {
    place: card('place', here || liveState.status === 'live' || slow || ffHint ? placeEl : null, { dot: capNow?.state === 'over' ? 'bad' : capNow?.state === 'at' || capNow?.state === 'near' || slow || ffHint ? 'warn' : '' }),
    cap: isRun && names ? card('cap', capEl) : null,
    battle: card('battle', battleEl, { dot: 'live' }),
    live: card('live', liveEl),
    team: card('team', teamEl),
    partners: partnersShown ? card('partners', null, { render: (box) => html`<${PartnerTiles} link=${link} system=${target.system} side="right" pl=${pl} below=${tgBelow} box=${box} cropAuto />` }) : null,
  };
  // the layout now (the draft while arranging), what each zone shows, and the sizes (lib/playlayout.mjs playPlan)
  const editing = full && arrange.editing;
  const preset = editing ? arrange.draft : presetFor(layouts, arr);
  const items = zoneItems(preset, cards, undock.away, { editing });
  const zonesOn = editing ? { left: true, right: true, bottom: true } : items.has;
  const plan0 = full && area ? playPlan(area, arn, preset, zonesOn, { folded: folded && !editing, strip: editing && !items.bottom.length ? 76 : STRIP_H, stageMin: barSize?.w || 0 }) : null;
  const plan = plan0 && { ...plan0, mid: plan0.kind === 'band' && (editing || items.has.bottom) };
  const pic = plan?.pic?.w ? plan.pic : null;
  const allAway = undock.has('all');
  const pill = allAway && undock.list.find((x) => x.group === 'all');
  const extras = [raidSec, linkSec].filter(Boolean);
  // the bars over the game when nothing shows them: folded, everything in the companion window, or no zone at all
  const barsOnStage = full && !editing && (folded || plan?.kind === 'solo');
  const who = partnersShown ? others.map((s) => ({ slot: s, name: names[s]?.name || s.toUpperCase(), on: !!onlineSlots?.has(s) })) : [];
  const stripSections = [...extras, ...['place', 'cap', 'battle', 'live', 'team', 'partners']
    .filter((id) => cards[id] && (cards[id].node || cards[id].render) && !preset.hidden.includes(id) && !undock.away(id)).map((id) => ({ id, ...cards[id] }))];
  const showAttn = (item) => {
    const away = item.section ? undock.away(item.section) : null;
    if (away) return undock.open(away); // (to the front of its screen)
    setFolded(false);
    requestAnimationFrame(() => requestAnimationFrame(() => revealIn(bodyRef.current, item.section, item.area)));
  };
  const head = html`<div class="dock-title"><b class="ellipsis" title=${target.label}>${target.label}</b>
      ${phase === 'running' && html`<${SaveAge} savedAt=${guard.savedAt} hasSave=${guard.hasSave} dirty=${guard.dirty} />`}</div>
    ${isRun && html`<button class="btn small ghost" onClick=${() => navigate('soullink', { run: target.runId })}><${Icon} name="link" size=${14} />${t('play.board', 'Board')}</button>`}
    <button class="btn icon ghost" title=${t('arrange.openHint', 'Arrange the cards around the game')} aria-label=${t('arrange.title', 'Arrange')} onClick=${arrange.start}><${Icon} name="columns" size=${14} /></button>
    ${undock.available && html`<${UndockMenu} groups=${undockGroups(cards)} ctx=${groupCtx} onOpen=${(g) => { undock.open(g); focusGame(); }} onArrange=${arrange.start} />`}
    <button class="btn icon ghost" title=${t('play.close', 'Close game')} aria-label=${t('play.close', 'Close game')} onClick=${actions.close}><${Icon} name="close" size=${14} /></button>
    ${!editing && plan && !plan.strip && html`<button class="btn icon ghost dock-fold" title=${`${t('dock.fold', 'Fold the panel')} (${shortcut('Mod+I')})`} aria-label=${t('dock.fold', 'Fold the panel')} aria-expanded="true"
      onClick=${() => setFolded(true)}><${Icon} name=${plan.kind === 'band' ? 'chevDown' : 'panelRight'} size=${16} /></button>`}`;
  // the stage is as wide as the picture (or the game bar, when that is wider); the zones around it (views/playzones.mjs)
  const stageW = pic ? Math.max(pic.w, barSize?.w || 0) : 0;
  const sizes = pic ? `--pic-w:${pic.w}px;--pic-h:${pic.h}px;--stage-w:${stageW}px;--bar-h:${BAR_H}px` : '';
  return html`<div class=${`session ${mode} ${full ? `zl-${plan?.kind || 'cols'} ${folded ? 'dock-folded' : ''} ${pic ? 'sized' : ''} ${editing ? 'arranging' : ''}` : ''} ${fs && full ? 'is-fs' : ''} ${isDs ? 'ds' : ''}`}
    data-v=${docVersion} style=${sizes} role=${editing ? 'dialog' : undefined} aria-modal=${editing ? 'true' : undefined} aria-label=${editing ? t('arrange.title', 'Arrange') : undefined}>
    <div class="mini-head">
      <${Led} on=${phase === 'running' && !paused} color="green" /><span class="grow ellipsis">${target.label}</span>
      ${btn('close', t('play.close', 'Close game'), actions.close)}
    </div>
    ${full && (editing || pill || (plan?.kind === 'solo' && !folded)) && html`<div key="top" class=${`session-top ${editing ? 'arranging' : ''}`}>
      ${editing ? html`<${EditBar} edit=${arrange} layouts=${layouts} cards=${cards}
        onSaveCustom=${(name, p) => savePlayLayouts(withCustom(layouts, name, p))}
        onApplyCustom=${(id) => arrange.setDraft(presetFor(applyCustom(layouts, arr, id), arr))}
        onDeleteCustom=${(id) => savePlayLayouts(withoutCustom(layouts, id))} />`
        : html`${plan?.kind === 'solo' && !folded && html`<div class="solo-head dock-head">${head}</div>`}
          ${pill && html`<${AwayPill} display=${pill.display} displays=${pill.displays} onBack=${() => undock.close('all')} />`}`}
    </div>`}
    <div class="session-body" key="body" ref=${bodyRef} style=${full && plan ? gridStyle(plan, GAP) : ''}>
      <div class="session-stage" key="stage">
        ${screenEl}
        ${barEl}
        ${statesOpen && full && html`<${StatePanel} id=${target.stateId} core=${core} gen=${gameGen} version=${statesVer} selected=${sel}
          onClose=${closeStates} onSave=${(n) => actions.quicksave(n)} onLoad=${(n) => { setStatesOpen(false); actions.quickload(n); }} />`}
        ${barsOnStage && linkAsks && html`<${LinkBar} stage />`}
        ${barsOnStage && !linkAsks && raidShown && (raidShown.asks || raidShown.over || raidShown.phase === 'countdown') && html`<${RaidDock} stage species=${battle?.enemy?.species} gen=${gameGen} />`}
        ${full && !editing && html`<${AttentionCard} attn=${attn} onShow=${showAttn} />`}
        ${editing && html`<div class="stage-label" aria-hidden="true"><span class="sl-pill"><b>${t('arrange.game', 'Game')}</b><span>${t('arrange.gameHint', 'stays in the middle and keeps running while you arrange')}</span></span></div>`}
      </div>
      ${full && plan && html`<${Zones} key="zones" kind=${plan.kind} preset=${preset} items=${items} cards=${cards} head=${head} extras=${extras}
        onBack=${(g) => undock.close(g)} edit=${editing ? arrange : null} plan=${plan} groupCtx=${groupCtx} />`}
      ${full && plan?.strip && html`<${FoldedStrip} key="strip" side=${plan.strip} sections=${stripSections} who=${who} onUnfold=${() => setFolded(false)}
        onOpen=${(id) => showAttn({ section: id })} />`}
      ${partnersShown && !undock.away('partners') && html`<${PartnerScreens} key="pwins" link=${link} system=${target.system} pl=${pl} below=${tgBelow} />`}
      ${partnersShown && undock.away('partners') && html`<${PartnerRelay} key="relay" link=${link} slots=${others} />`}
      ${giftFor && html`<${GiftDialog} slot=${giftFor} onClose=${() => { setGiftFor(null); focusGame(); }} />`}
      ${manualFor && me && html`<${EncounterModal} area=${manualFor.area} slot=${me} species=${manualFor.species} onClose=${manualDone} />`}
      ${watchFor && html`<${WatchModal} slot=${watchFor} onClose=${() => { setWatchFor(null); focusGame(); }} />`}
    </div>
    ${inserting && html`<${CartInsert} target=${target} color=${game?.color} sound=${status?.config?.sounds !== false}
      onDone=${() => { setInserting(false); focusGame(); }} />`}
    <${RulesDrawer} open=${rulesOpen && full} onClose=${() => { setRulesOpen(false); focusGame(); }} RulesTab=${isRun && isTogether(manifest) ? ChoicesTab : RulesTab} />
    ${mode === 'mini' && html`<button class="mini-open" onClick=${(e) => { e.currentTarget.blur(); actions.expand(); }} aria-label=${t('play.backToGameNamed', 'Back to the game: {name}', { name: target.label })}>
      <span class="mini-open-label"><${Icon} name="play" size=${14} />${t('play.backToGame', 'Back to the game')}</span></button>`}
  </div>`;
}
/**
 * "Wild X not caught – mark an area as spent?" – a question over the game that never stops it. Offers the open
 * areas; in games without a curated route list also every other place of the game (an area there only exists
 * once someone caught in it) and, as a last resort, a name of your own.
 */
function MissedPrompt({ missed, here, onDone, onCaught, onManual }) {
  const { doc, manifest, me, runData } = useApp();
  const gen = genOfRun(manifest, runData);
  const areas = doc && manifest ? openAreas(doc, manifest, me).filter((a) => a.key !== 'starter') : [];
  const known = new Set(doc ? Object.keys(doc.scan('area:')) : []);
  const places = manifest ? locationChoices(manifest, gen).filter((l) => !known.has(`m${gen}-${l.id}`)) : []; // table order = roughly the order you travel
  const own = !profileOf(manifest).curated;
  // where the place sign says the player is, when that's still open – otherwise the first open area
  const hereKey = here ? areaOfHere(doc, manifest, gen, here) : null;
  const atHere = hereKey && areas.some((a) => a.key === hereKey) ? hereKey : here && places.some((l) => l.id === here.id) ? `loc:${here.id}` : null;
  const [area, setArea] = useState(atHere || areas[0]?.key || (places[0] ? `loc:${places[0].id}` : own ? 'new' : ''));
  const [name, setName] = useState('');
  const [looking, setLooking] = useState(false); // "I caught it": souldew is looking in the game
  if (!areas.length && !places.length && !own) return null;
  // the area chosen → [its key, made just now] (a place of the game and a name of your own become an area)
  const areaKey = () => {
    if (area.startsWith('loc:')) {
      const had = !!doc.get(`area:${areaForCatch(doc, manifest, gen, +area.slice(4), { create: false })}`, null);
      const key = areaForCatch(doc, manifest, gen, +area.slice(4));
      return [key, !had && !!doc.get(`area:${key}`, null)];
    }
    if (area !== 'new') return [area, false];
    const key = `custom-${Date.now().toString(36)}`;
    doc.set(`area:${key}`, { name: name.trim(), order: Date.now() });
    return [key, true];
  };
  const mark = () => {
    markMissed(doc, manifest, areaKey()[0], me, { species: missed.species, by: me, asked: true });
    onDone(false);
  };
  // "I caught it": looked for at once; still not in the game → the manual entry, with this Pokémon filled in
  const caught = async () => {
    setLooking(true);
    if (await onCaught?.()) return; // (found: the question goes)
    setLooking(false);
    onManual?.(...areaKey());
  };
  const blocked = !area || (area === 'new' && !name.trim());
  return html`<div class="screen-confirm" role="group" data-pad-layer aria-live="polite" aria-label=${t('play.missedAria', 'Missed encounter')}>
    <span>${t('play.missedAsk', 'Wild {species} not caught – mark an area as spent?', { species: speciesName(missed.species) })}</span>
    <select value=${area} aria-label=${t('play.missedArea', 'Area')} onChange=${(e) => setArea(e.target.value)}>
      ${areas.length > 0 && html`<optgroup label=${t('play.missedOpen', 'Open areas')}>${areas.map((a) => html`<option value=${a.key}>${a.name}</option>`)}</optgroup>`}
      ${places.length > 0 && html`<optgroup label=${t('play.missedPlaces', 'Other places in the game')}>${places.map((l) => html`<option value=${`loc:${l.id}`}>${l.name}</option>`)}</optgroup>`}
      ${own && html`<option value="new">${t('play.missedNew', 'Another area…')}</option>`}
    </select>
    ${area === 'new' && html`<input type="text" maxLength="40" value=${name} placeholder=${t('play.missedName', 'Name of the area')} aria-label=${t('play.missedName', 'Name of the area')}
      onInput=${(e) => setName(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && name.trim()) mark(); }} />`}
    <button class="btn small primary" disabled=${blocked || looking} onClick=${mark}>${t('play.missedMark', 'Mark as spent')}</button>
    <button class="btn small" disabled=${blocked || looking} aria-busy=${looking ? 'true' : 'false'} onClick=${caught}>${looking ? t('play.missedLooking', 'Looking in your game…') : t('play.missedCaught', 'I caught it')}</button>
    <button class="btn small ghost" data-pad-back disabled=${looking} onClick=${() => onDone(true)}>${t('play.missedNo', 'No – doesn’t count')}</button>
  </div>`;
}

/** The mGBA script: where it is, how to load it, and what the bridge sees right now (polled – SSE can be missed). */
function ScriptBridge({ fresh }) {
  const { status, toast, liveInfo } = useApp();
  const [live, setLive] = useState(status.live || null);
  useEffect(() => {
    let stop = false;
    const poll = () => api.get('/api/live').then((s) => !stop && setLive(s)).catch(() => {});
    poll();
    const id = setInterval(poll, 2000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    if (liveInfo?.status) setLive(liveInfo.status);
  }, [liveInfo?.status]);
  const { key, outdated, game } = bridgeState(live, { fresh });
  const path = live?.script || status.live?.script || '';
  const gameName = game ? [game.title, game.code && `(${game.code})`].filter(Boolean).join(' ') : '';
  const text = {
    live: () => t('ext.liveOn', 'Live data is coming in'),
    noPort: () => t('ext.liveNoPort', 'The live bridge couldn’t start: its network ports on this computer are taken. Restart souldew.'),
    unsupported: () => t('ext.liveUnsupported', 'The script is connected, but souldew has no live data for {game}.', { game: gameName || '?' }),
    connected: () => t('ext.liveConnected', 'Script connected – waiting for game data …'),
    rejected: () => t('ext.liveRejected', 'mGBA tried to connect with an outdated script or one from another souldew installation. In mGBA’s scripting window choose File › Reset, then load the file above again.'),
    waiting: () => t('ext.liveNoConnection', 'No connection yet – load the script in mGBA (see above). It connects as soon as a game runs.'),
  }[key]();
  const color = key === 'live' || key === 'connected' ? 'green' : 'amber';
  return html`<div class="stack-s">
    <p class="small muted">${t('ext.scriptSteps', 'For live data: in mGBA open Tools › Scripting…, then File › Load script… and choose this file. mGBA doesn’t load it by itself – after restarting mGBA, load it again (File › Load recent script).')}</p>
    <div class="row"><span class="code grow" title=${path}>${path}</span>
      <button class="btn small ghost" onClick=${() => { copy(path); toast({ kind: 'ok', title: t('common.copied', 'Copied'), text: t('ext.pathCopied', 'Paste the path into the file name field of mGBA’s “Load script” window.') }); }}>${t('common.copy', 'Copy')}</button>
      ${window.sls && html`<button class="btn small ghost" onClick=${() => api.post('/api/live/reveal', {}).catch((err) => toast({ kind: 'death', title: 'mGBA', text: err.message }))}>
        <${Icon} name="folder" size=${14} />${IS_MAC ? t('ext.revealMac', 'Show in Finder') : IS_WIN ? t('ext.revealPc', 'Show in Explorer') : t('ext.revealLinux', 'Show in the file manager')}</button>`}</div>
    <div class="row nowrap" role="status" aria-live="polite"><${Led} on=${key !== 'waiting'} color=${color} blink=${key === 'connected'} /><span class="small grow">${text}</span></div>
    ${outdated && key !== 'rejected' && html`<p class="tiny faint">${t('ext.liveOutdated', 'mGBA is running an older version of the script. It works, but the new one reconnects on its own and explains problems in mGBA’s scripting window: choose File › Reset there, then load the file again.')}</p>`}
  </div>`;
}

/** An external emulator that isn't installed yet (3DS: Azahar, the only way to play them). */
/**
 * Why a 3DS game plays in Azahar although nobody chose it (ticket #72): the graphics driver has no Vulkan (Windows: no
 * vulkan-1.dll – an old or generic driver, or one from Windows Update only), which souldew's own 3DS player needs.
 */
function NoVulkanNote() {
  return html`<div class="warning stack-s" role="status">
    <b>${t('ctr.noVulkanTitle', 'Your graphics driver has no Vulkan')}</b>
    <div class="small">${t('ctr.noVulkanText', 'souldew’s own 3DS player needs it. Install the latest driver for your graphics card from NVIDIA, AMD or Intel and restart the computer – then 3DS games play in souldew again. Until then, they play in Azahar.')}</div>
  </div>`;
}

function InstallEmulator({ target, emu, noVulkan = false }) {
  const { status, reloadStatus, toast } = useApp();
  const e = status.emulators[emu];
  const [busy, setBusy] = useState(false);
  const install = async () => {
    setBusy(true);
    try {
      await api.post(`/api/emulators/${emu}/install`);
      await reloadStatus();
      toast({ kind: 'ok', title: e.name, text: t('set.installed', 'Installed') });
    } catch (err) {
      toast({ kind: 'death', title: e.name, text: err.message });
    }
    setBusy(false);
  };
  return html`<div class="stack-l">
    <div class="topbar"><h1>${target.label}</h1></div>
    ${noVulkan && html`<${NoVulkanNote} />`}
    <section class="panel stack">
      <h2>${t('ext.needEmu', '{emu} is needed for this game', { emu: e.name })}</h2>
      <p class="small muted">${t('ext.needEmuText', 'Nintendo 3DS games run in {emu}, a free emulator. souldew downloads its latest release from GitHub and keeps it in its own folder.', { emu: e.name })}</p>
      <div><button class="btn primary big" disabled=${busy} onClick=${install}><${Icon} name="plus" size=${16} />${busy ? t('set.installing', 'Installing …') : t('ext.installEmu', 'Install {emu}', { emu: e.name })}</button></div>
    </section>
  </div>`;
}

/**
 * Azahar's RPC server: off by default; souldew switches it on only after saying what it means (it answers on the
 * local network too). Then: connected or not, which game runs, whether souldew reads it.
 */
function AzaharBridge({ fresh, isRun }) {
  const { toast } = useApp();
  const [st, setSt] = useState(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    let stop = false;
    const poll = () => api.get('/api/live/azahar').then((s) => !stop && setSt(s)).catch(() => {});
    poll();
    const id = setInterval(poll, 2000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  const enable = async () => {
    try {
      setSt(await api.post('/api/live/azahar/enable', { confirm: true }));
      setAsking(false);
      toast({ kind: 'ok', title: 'Azahar', text: t('ext.rpcEnabledToast', 'Switched on – restart Azahar if it is open.') });
    } catch (err) {
      toast({ kind: 'death', title: 'Azahar', text: err.message });
    }
  };
  if (!st) return null;
  const game = st.game;
  const name = game ? [game.title, game.titleId && !/^0+$/.test(game.titleId) && `(${game.titleId})`].filter(Boolean).join(' ') : '';
  const key = fresh && st.supported ? 'live' : st.connected ? (game ? (st.supported ? 'reading' : 'unsupported') : 'noGame') : st.setting?.enabled ? 'waiting' : 'off';
  const text = {
    live: () => t('ext.liveOn', 'Live data is coming in'),
    reading: () => t('ext.azaharReading', 'Connected to Azahar – looking for your team in {game} …', { game: name }),
    unsupported: () => t('ext.azaharUnsupported', 'Connected to Azahar, but souldew has no live data for {game}.', { game: name || '?' }),
    noGame: () => t('ext.azaharNoGame', 'Connected to Azahar – start a game there.'),
    waiting: () => t('ext.azaharWaiting', 'No connection yet – start Azahar (after switching it on, restart it once).'),
    off: () => t('ext.azaharOff', 'Live data is off in Azahar.'),
  }[key]();
  const color = key === 'live' || key === 'reading' || key === 'noGame' ? 'green' : 'amber';
  return html`<div class="stack-s">
    ${!st.setting?.enabled && !st.connected && html`<div class="note stack-s">
      <p class="small">${t('ext.rpcWhy', 'For live data (team, catches, deaths) Azahar has to share the running game’s memory with souldew: its “RPC server” (Settings › Debug).')}</p>
      <p class="small"><b>${t('ext.rpcWarnTitle', 'Good to know:')}</b> ${t('ext.rpcWarn', 'Azahar answers on your local network too, not only on this computer (UDP port 45987). While Azahar runs, other devices in the same network could read and change the game’s memory. Only use it on networks you trust.')}</p>
      ${asking
        ? html`<div class="row"><button class="btn small primary" onClick=${enable}>${t('ext.rpcConfirm', 'Yes, switch it on')}</button><button class="btn small ghost" onClick=${() => setAsking(false)}>${t('common.cancel', 'Cancel')}</button></div>`
        : html`<div><button class="btn small" onClick=${() => setAsking(true)}>${t('ext.rpcEnable', 'Switch on live data in Azahar')}</button></div>`}
      <p class="tiny faint">${t('ext.rpcFile', 'souldew changes this one setting in {file}.', { file: st.setting?.path || 'qt-config.ini' })}</p>
    </div>`}
    <div class="row nowrap" role="status" aria-live="polite"><${Led} on=${key !== 'off' && key !== 'waiting'} color=${color} blink=${key === 'reading'} /><span class="small grow">${text}</span></div>
    ${!isRun && key === 'live' && html`<p class="tiny faint">${t('ext.azaharSolo', 'Your team shows up in a SoulLink or Nuzlocke run with this game.')}</p>`}
  </div>`;
}

/**
 * Frames of an external emulator (the mGBA script, Azahar's RPC server) into the run they were opened for – rendered by
 * the app shell, so the team, catches and deaths keep coming in while the board or another section is open. Only the
 * run whose play view started the emulator (externalRun) gets them, never just whichever run is open. The reader state
 * lives across frames like in the built-in loop: Gen 3 tells a Bad Egg from a torn read, Gen 1/2 a finished party
 * rewrite from one in progress, Gen 6/7 a deposited Pokémon from a slot being rewritten – only by comparing reads.
 */
export function ExternalFeed() {
  const { liveInfo, applySnap, revealDeaths, manifest, externalRun } = useApp();
  const readState = useRef({});
  // (deaths shown when the game shows them, lib/reveal.mjs – the emulator's speed isn't known here: timed at 1×)
  const reveal = useRef(null);
  if (!reveal.current) reveal.current = new DeathReveal();
  const revealRef = useRef(revealDeaths);
  revealRef.current = revealDeaths;
  useEffect(() => {
    const id = setInterval(() => revealRef.current?.(reveal.current.idle({ speed: 1 })), 1000);
    return () => {
      clearInterval(id);
      reveal.current.releaseAll();
      revealRef.current?.(null);
    };
  }, []);
  useEffect(() => {
    if (!liveInfo?.regions || !manifest || externalRun?.runId !== manifest.id) return;
    (async () => {
      const { T, addresses } = await liveTables();
      const { regionReader, confirmFaints } = await import('/shared/live/parse.mjs');
      let entry = findEntry(addresses, { ...liveInfo.game, lang: gameLang(manifest.game?.id) });
      // the emulator runs another game than this run's (another generation): nothing to file
      const runGen = gameById(manifest.game?.id)?.generation;
      if (!entry || (runGen && entry.gen !== runGen)) return;
      // Game Boy: with the run's ROM at hand, the entry as its own data confirms it (romwram.mjs gbLiveEntry – another
      // language only with what its code confirms); without it the team's stats are checked against the app's base stats
      if (entry.gen <= 2 && externalRun.rom) {
        await loadRomLocations(externalRun.rom);
        entry = gbLiveEntry(entry, romOwnNow(), addresses).entry;
        if (!entry) return;
      }
      if (readState.current.game !== entry.id) readState.current = { game: entry.id };
      // GBA: the ROM's own species table – a hack's other Pokémon; an expanded engine isn't read at all (see the loop above)
      let sp = null;
      if (entry.gen === 3 && externalRun.rom) {
        await loadRomLocations(externalRun.rom);
        sp = romSpeciesNow();
        if (sp?.engine === 'expanded' || romMaps3Now()?.moved) return;
      }
      // (the ROM's types too: the Gen 3 Pokémon's abilities come with them – romtypes.mjs gbaAbilities)
      const types = entry.gen === 3 && externalRun.rom ? romOwnNow()?.types || null : null;
      const res = readLiveParty(entry, regionReader(liveInfo.regions), (sp ? T.withSpecies(sp) : T).withRom(types ? { types } : entry.gen <= 2 && externalRun.rom ? romOwnNow() : null).withShinyOdds(shinyThreshold(manifest.shiny)), readState.current);
      if (!res?.party) return;
      const party = confirmFaints(res.party, readState.current);
      const shown = reveal.current.see(party, { speed: 1, gen: entry.gen });
      applySnap({ source: 'live', party, game: entry.id, ...(res.badges !== undefined ? { badges: res.badges } : {}) }, { held: shown.held });
    })().catch((err) => console.warn('live frame', err));
  }, [liveInfo?.at]);
  return null;
}

/**
 * An emulator that can't share live data (melonDS): which save file souldew reads for the run and when it last read it
 * – the place melonDS writes to, or why it can't be read. Asked every few seconds (an in-game save changes it).
 */
function SaveWatchLine({ runId, emu }) {
  const [st, setSt] = useState(null);
  useEffect(() => {
    let stop = false;
    const get = () => api.get(`/api/runs/${runId}/watch`).then((x) => !stop && setSt(x)).catch(() => {});
    get();
    const id = setInterval(get, 3000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [runId]);
  if (!st) return null;
  if (!st.readable) return html`<p class="small muted">${t('ext.saveUnreadable', 'souldew can’t read this game’s save files – your team won’t update while you play with {emu}.', { emu })}</p>`;
  if (!st.watching) return html`<p class="tiny faint">${t('ext.saveNotYet', 'souldew starts reading the save file once you launch {emu} from here.', { emu })}</p>`;
  const file = String(st.path || '').split(/[\\/]/).pop();
  const text = st.error ? t('ext.saveError', 'Can’t read {file}: {error}', { file, error: serverErrorText({ code: st.errorCode, error: st.error }) })
    : !st.exists ? t('ext.saveWaiting', 'Waiting for {file} – save in the game once.', { file })
      : st.readAt ? t('ext.saveRead', 'Reads {file} · last read {when}', { file, when: ago(Date.parse(st.readAt)) })
        : t('ext.saveWatching', 'Reads {file}', { file });
  return html`<p class="tiny faint" title=${st.path} role="status" aria-live="polite">${text}</p>`;
}

function ExternalPlay({ target, emu, noVulkan = false }) {
  const { status, toast, liveInfo, manifest, me, route, setExternalRun } = useApp();
  const e = status.emulators[emu];
  const isRun = target.kind === 'run';
  const fresh = !!(liveInfo?.at && Date.now() - liveInfo.at < 5000);
  // Re-render once the last frame gets stale, so the "live" LED goes off when frames stop.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!fresh) return;
    const id = setTimeout(() => setTick((n) => n + 1), liveInfo.at + 5000 - Date.now() + 50);
    return () => clearTimeout(id);
  }, [liveInfo?.at, fresh]);
  const [launching, setLaunching] = useState(false); // a double click must not start the emulator twice
  const launch = async () => {
    setLaunching(true);
    try {
      // ROM hacks: the server launches the patched copy (patchId), not the vanilla base ROM
      await api.post(`/api/emulators/${emu}/launch`, isRun ? { runId: manifest.id, slot: me } : { romId: route.params.rom, patchId: route.params.patch || undefined });
      toast({ kind: 'ok', title: e.name, text: t('lib.launched', 'Starting …') });
    } catch (err) {
      toast({ kind: 'death', title: e.name, text: err.message });
    } finally {
      setLaunching(false);
    }
  };
  // Frames of this run from now on go into it – also while another section is open (ExternalFeed in the app shell)
  useEffect(() => {
    if (isRun && manifest?.id) setExternalRun({ runId: manifest.id, rom: target.rom || null });
  }, [isRun, manifest?.id]);
  if (!e) return null;
  if (!e.installed) return html`<${InstallEmulator} target=${target} emu=${emu} noVulkan=${noVulkan} />`;
  const cia = ctrInstallOnly(target.rom); // installed in Azahar, not started from the file
  return html`<div class="stack-l">
    <div class="topbar"><h1>${target.label}</h1></div>
    ${noVulkan && html`<${NoVulkanNote} />`}
    <section class="panel stack">
      <h2>${t('ext.title', 'Playing with {emu}', { emu: e.name })}</h2>
      <div><button class="btn primary big" disabled=${launching} onClick=${launch}><${Icon} name="play" size=${16} />${t('ext.launch', 'Launch {emu}', { emu: e.name })}</button></div>
      ${cia && html`<p class="small muted">${t('ext.ciaText', 'A .cia file is installed, not started: in Azahar choose File › Install CIA… and pick it, then start the game from Azahar’s list. Live data works the same.')}</p>`}
      ${e.live === 'script'
        ? html`<${ScriptBridge} fresh=${fresh} />`
        : e.live === 'rpc'
          ? html`<${AzaharBridge} fresh=${fresh} isRun=${isRun} />`
          : html`<p class="small muted">${t('ext.saveText', '{emu} can’t share live data. Save in the game regularly – souldew reads the save file next to the ROM after every in-game save.', { emu: e.name })}</p>
            ${isRun && manifest?.id && html`<${SaveWatchLine} runId=${manifest.id} emu=${e.name} />`}`}
      ${target.system !== '3ds' && html`<p class="tiny faint">${t('ext.switch', 'You can switch back to the built-in emulator in the settings.')}</p>`}
    </section>
  </div>`;
}
