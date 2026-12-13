// The play view's areas in windows of their own (web/overview.html – electron/main.mjs openUndock): `?group=all` is
// the companion window, a dashboard of everything but the game – laid out for the window it is in (a landscape screen:
// the cards to read while playing on the left, the partners' games big, the groups, graveyard and run under them; a
// portrait one: the same in rows) – and `?group=place|battle|team|partners` is one area on its own, as big as the
// window allows.
//
// It mirrors the app window (web/lib/overview.mjs): everything comes over the BroadcastChannel from the play view, the
// same components draw it (views/session-info.mjs, views/location.mjs, views/board.mjs, views/partnerscreen.mjs), with
// a read-only doc; the partners' pictures come as frames (views/partnerrelay.mjs). Nothing here writes, saves or syncs –
// the app window is the one that plays; "Back to the main window" asks it to take the area back. The window closes
// with the game (the main process).
import { html, render, useState, useEffect, useRef, useMemo } from '/vendor/htm-preact.mjs';
import { Ctx, Led, useApp } from './lib/ui.mjs';
import { t, setLang, guessLang, currentLang } from './lib/i18n.mjs';
import { THEME_IDS } from './lib/theme.mjs';
import { loadData, RunData, setRomTypes } from './lib/data.mjs';
import { loadLocationTables, rules as getRules, slotsOf, isNuzlocke, isTogether, players as getPlayers, othersOf, genOfRun, live as liveOf } from './lib/run.mjs';
import { OVERVIEW_CHANNEL, MirrorDoc, askAppWindow } from './lib/overview.mjs';
import { RunStrip, LinkedPairs, GroupTrack, BattlePanel, useBattlePanelPrefs } from './views/session-info.mjs';
import { LocationSign, areaOfHere } from './views/location.mjs';
import { LiveStatus, useSize } from './views/playdock.mjs';
import { PartnerTiles } from './views/partnerscreen.mjs';
import { relayLink } from './views/partnerrelay.mjs';
import { groupLabel, cardLabel } from './views/playzones.mjs';
import { UNDOCK_GROUPS } from '/shared/playlayouts.mjs';
import { companionShape } from './lib/playlayout.mjs';
import { PartyGrid } from './views/party.mjs';
import { GravesTab } from './views/board.mjs';
import { RulesSummary } from './views/nuzrules.mjs';
import { Icon } from './lib/icons.mjs';

/** html[data-theme] as lib/theme.mjs sets it – without saving anything (this window only mirrors the app window). */
function setTheme(id) {
  if (THEME_IDS.includes(id) && id !== 'classic') document.documentElement.dataset.theme = id;
  else delete document.documentElement.dataset.theme;
}
try {
  setTheme(localStorage.getItem('sl-theme')); // before the first picture: the colours this computer used last
} catch {
  // storage blocked – the app window's look comes with its first message
}

/** The app window's run data as a RunData again (the channel's copy has its fields, not its methods). */
function runDataOf(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rd = Object.assign(Object.create(RunData.prototype), raw);
  // (a ROM's own type names and Pokémon: module state of lib/data.mjs, set here as the app window has it)
  rd._applyRom(rd.romTypes || rd.romSpecies ? { types: rd.romTypes, species: rd.romSpecies, vanilla: rd.romVanilla } : null);
  return rd;
}

/** The app window's look: colour scheme, souldew+ skin (its stylesheet comes along), streamer mode. */
function applyLook(look) {
  if (!look) return;
  setTheme(look.theme);
  const root = document.documentElement;
  root.classList.toggle('streamer', !!look.streamer);
  for (const el of document.querySelectorAll('style[data-cos-skin]')) if (el.dataset.cosSkin !== look.skin) el.remove();
  if (look.skin && look.skinCss) {
    if (!document.querySelector(`style[data-cos-skin="${CSS.escape(look.skin)}"]`)) {
      const el = document.createElement('style');
      el.dataset.cosSkin = look.skin;
      el.textContent = look.skinCss;
      document.head.appendChild(el);
    }
    root.dataset.skin = look.skin;
  } else delete root.dataset.skin;
}

const noop = () => {};

function Overview() {
  const [ready, setReady] = useState(false); // dictionaries and Pokémon data loaded
  const [run, setRun] = useState(null); // { doc, manifest, runData, me } – null outside a run (free play)
  const [live, setLive] = useState(null);
  const [ended, setEnded] = useState(false);
  const [docVersion, setDocVersion] = useState(0);
  const [panelPrefs, setPanelPrefs] = useBattlePanelPrefs();
  const docRef = useRef(null);
  useEffect(() => {
    let alive = true;
    let booted = null;
    const boot = (lang) => {
      booted ||= (async () => {
        await setLang(lang || guessLang());
        await Promise.all([loadData(), loadLocationTables()]);
        if (alive) setReady(true);
      })();
      return booted;
    };
    const ch = new BroadcastChannel(OVERVIEW_CHANNEL);
    ch.onmessage = async (e) => {
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === 'snap') {
        await boot(m.lang);
        if (m.lang && m.lang !== currentLang()) await setLang(m.lang);
        if (!alive) return;
        applyLook(m.look);
        setRomTypes(m.romTypes || null);
        setEnded(false);
        setLive(m.live || null);
        if (m.runId && m.manifest && m.entries) {
          const doc = docRef.current?.runId === m.runId ? docRef.current : new MirrorDoc(m.runId);
          doc.mirror(m.entries, { replace: true });
          docRef.current = doc;
          setRun({ doc, manifest: m.manifest, runData: runDataOf(m.runData), me: m.me });
        } else {
          docRef.current = null;
          setRun(null);
        }
        setDocVersion((v) => v + 1);
      } else if (m.type === 'doc') {
        const doc = docRef.current;
        if (!doc || doc.runId !== m.runId) return;
        doc.mirror(m.entries);
        setDocVersion((v) => v + 1);
      } else if (m.type === 'live') {
        if (m.romTypes !== undefined) setRomTypes(m.romTypes || null);
        setLive(m.live || null);
      } else if (m.type === 'look') {
        applyLook(m.look);
      } else if (m.type === 'bye') {
        setEnded(true);
      }
    };
    ch.postMessage({ type: 'hello' }); // the app window answers with the whole picture
    return () => {
      alive = false;
      ch.close();
    };
  }, []);

  const label = live?.label || '';
  const { doc = null, manifest = null, runData = null, me = null } = run || {};
  const isRun = !!(live?.isRun && doc && manifest);
  const names = isRun ? getPlayers(doc, manifest) : null;
  const together = isRun && isTogether(manifest);
  const groups = isRun && !isNuzlocke(manifest) && !together && slotsOf(manifest).length > 1;
  const groupCtx = { groups, players: isRun ? slotsOf(manifest).length : 1 };
  const title = GROUP === 'all' ? t('undock.companion', 'Companion window') : groupLabel(GROUP, groupCtx);
  useEffect(() => {
    document.title = label ? `${label} – ${title}` : 'souldew';
  }, [label, title, ready]);

  if (!ready || !live || ended) {
    return html`<div class="ov-wait"><p class="small muted">${ended ? t('overview.ended', 'The game was closed.') : t('overview.waiting', 'Waiting for the game …')}</p></div>`;
  }
  const online = new Set(Array.isArray(live.online) ? live.online : []);
  const ctx = { doc, manifest, runData, me, docVersion, readOnly: true, toast: noop, navigate: noop, onlineSlots: online, status: null, link: null };
  const others = isRun && me ? othersOf(me, manifest) : [];
  const back = () => askAppWindow({ action: 'redock', group: GROUP });
  return html`<${Ctx.Provider} value=${ctx}>
    <main class=${`ov cw g-${GROUP}`} data-v=${docVersion}>
      <header class="cw-head">
        <div class="cw-title"><b class="ellipsis" title=${label}>${label}</b>
          <span class="tiny faint ellipsis">${GROUP === 'all' && isRun && others.length && names
            ? t('undock.companionWith', 'Companion window · with {names}', { names: others.map((s) => names[s]?.name || s.toUpperCase()).join(', ') }) : title}</span></div>
        ${isRun && names && slotsOf(manifest).length > 1 && html`<div class="cw-who">${slotsOf(manifest).map((s) => html`<span class="live-who" key=${s}>
          <${Led} on=${s === me ? !!live.liveOn : online.has(s)} color="green" /><b class=${`px who-${s}`}>${names[s]?.name || s.toUpperCase()}</b></span>`)}</div>`}
        <span class="spacer"></span>
        <button class="btn small" onClick=${back}><${Icon} name="panelLeft" size=${14} />${GROUP === 'all' ? t('undock.backMain', 'Back to the main window') : t('ps.dock', 'Back to the panel')}</button>
      </header>
      <${Body} live=${live} isRun=${isRun} names=${names} groups=${groups} groupCtx=${groupCtx} together=${together} others=${others}
        panelPrefs=${panelPrefs} setPanelPrefs=${setPanelPrefs} />
    </main>
  <//>`;
}

/** The window's area from its address (?group=…; the 3.2 overview window had none: everything). */
const GROUP = (() => {
  const g = new URLSearchParams(location.search).get('group');
  return UNDOCK_GROUPS.includes(g) ? g : 'all';
})();

/** The partners' games from the app window's frames – one relay for the whole window. */
function useRelay() {
  const r = useMemo(() => relayLink(), []);
  useEffect(() => () => r.close(), [r]);
  return r;
}

function Card({ icon, label, children, cls = '', style = '' }) {
  return html`<section class=${`cw-card ${cls}`} style=${style} aria-label=${label}>
    <h3 class="sec-label"><${Icon} name=${icon} size=${12} />${label}</h3>
    ${children}
  </section>`;
}

function Body({ live, isRun, names, groups, groupCtx, together, others, panelPrefs, setPanelPrefs }) {
  const { doc, manifest, runData, me } = useApp();
  const ref = useRef(null);
  const size = useSize(ref);
  const relay = useRelay();
  const [tileAr, setTileAr] = useState(0); // the partners' pictures' aspect (PartnerTiles reports it)
  const shape = companionShape(size?.w || innerWidth, size?.h || innerHeight);
  const mine = live.mine || [];
  const battle = live.battle?.enemy ? live.battle : null;
  const shownStatus = !['unsupported', 'hack', 'romdata'].includes(live.status);
  const here = isRun && live.here ? areaOfHere(doc, manifest, genOfRun(manifest, runData), live.here) : null;
  const partners = !!(live.partners && isRun && others.length);
  const pl = { others, nameOf: (s) => names?.[s]?.name || s.toUpperCase(), popped: () => false, stored: () => null, pop: noop, dock: noop, store: noop };
  const place = live.here || live.liveOn ? html`<${LocationSign} here=${live.here} live=${live.liveOn} isRun=${isRun} game=${live.game} />`
    : html`<p class="small muted cw-quiet">${t('loc.unknown', 'Location appears once you’re in the game')}</p>`;
  const cap = isRun && names && html`<${RunStrip} mine=${mine} />`;
  const battleEl = battle ? html`<${BattlePanel} battle=${battle} mine=${mine} gen=${live.gen} game=${live.liveGame} isRun=${isRun}
      collapsed=${panelPrefs.collapsed} onPrefs=${setPanelPrefs} hitsOpen=${panelPrefs.hits} noMoves=${!!live.noMoves} />`
    : html`<p class="small muted cw-quiet">${t('undock.noBattle', 'The battle helper shows up as soon as a battle starts.')}</p>`;
  const status = html`<${LiveStatus} status=${live.status} phase="running" names=${names} me=${me} others=${others} />`;
  const team = (wide) => (isRun && names
    ? groups && wide ? html`<${GroupTrack} mine=${mine} gen=${live.gen} here=${here} />` : html`<${LinkedPairs} mine=${mine} gen=${live.gen} compact=${false} />`
    : shownStatus && html`<${PartyGrid} party=${mine} gen=${live.gen} compact accent="var(--p1)" label=${t('play.yourTeam', 'Your team')} noItems=${!!live.noItems} />`);
  // the partners' tiles as wide as their card and as tall as that needs – up to what the window leaves the rest
  // (landscape: the groups' row keeps 300 px; portrait: about half the window; two columns: a bit less)
  const winH = size?.h || innerHeight;
  const nTiles = partners ? others.length : 0;
  const tilesMax = Math.max(220, shape === 'wide' ? winH - 18 - 300 - 18 - 64 : shape === 'tall' ? Math.round(winH * (nTiles === 1 ? 0.62 : 0.5)) : Math.round(winH * 0.45));
  const tiles = (box) => partners && html`<${PartnerTiles} link=${relay} system=${live.system} side="right" pl=${pl} box=${box} noPop onAr=${setTileAr} />`;
  // landscape with one or two tall pictures (DS / 3DS screens on top of each other): over the whole width they would stay
  // narrow – they get the column's full height instead, the groups, graveyard and run go beside them
  const besideW = shape === 'wide' && nTiles > 0 && nTiles <= 2 && tileAr > 0 && tileAr < 1
    ? Math.round(nTiles * (14 + Math.max(0, winH - 18 - 58 - 36) * tileAr) + (nTiles - 1) * 8 + 28) : 0;
  const graves = isRun && !together && html`<${GravesTab} readOnly />`;
  const badges = isRun && names ? slotsOf(manifest).map((s) => ({ s, n: liveOf(doc, s)?.badges })).filter((x) => Number.isInteger(x.n)) : [];
  const runCard = isRun && (badges.length > 0 || groups) && html`<${Card} icon="heart" label=${t('undock.run', 'Run')} cls="run">
    ${badges.length > 0 && html`<p class="small muted">${t('undock.badges', 'Badges: {list}', { list: badges.map((b) => `${names[b.s]?.name || b.s.toUpperCase()} ${b.n}`).join(' · ') })}</p>`}
    ${groups && html`<details class="ov-rules"><summary>${t('undock.allRules', 'All rules')}</summary>
      <${RulesSummary} rules=${getRules(doc, manifest)} players=${slotsOf(manifest).length} /></details>`}
  <//>`;
  const screen = (wide) => html`<div class="screen dock-screen cw-screen">${status}${team(wide)}</div>`;
  let body;
  if (GROUP === 'place') body = html`<div class="cw-single narrow">${place}${cap}</div>`;
  else if (GROUP === 'battle') body = html`<div class="cw-single narrow">${battleEl}</div>`;
  else if (GROUP === 'team') body = html`<div class="cw-single">${screen(shape === 'wide' || shape === 'two')}</div>`;
  else if (GROUP === 'partners') body = html`<div class="cw-single fill"><${Fill} render=${tiles} /></div>`;
  else if (shape === 'wide' && besideW) {
    body = html`<div class="cw-grid wide">
      <div class="cw-col left">
        <${Card} icon="map" label=${t('undock.placeRules', 'Place and rules')}>${place}${cap}<//>
        <${Card} icon="bolt" label=${cardLabel('battle')} cls=${battle ? 'grow' : ''}>${battleEl}<//>
      </div>
      <div class="cw-beside" style=${`grid-template-columns:minmax(0, ${besideW}px) minmax(320px, 1fr)`}>
        <${Card} icon="eye" label=${cardLabel('partners')} cls="partners tall"><${Fill} render=${tiles} /><//>
        <div class="cw-col side">
          <${Card} icon="link" label=${cardLabel('team', groupCtx)}>${screen(false)}<//>
          ${graves && html`<${Card} icon="grave" label=${t('board.graves', 'Graveyard')}>${graves}<//>`}${runCard}
        </div>
      </div>
    </div>`;
  } else if (shape === 'wide') {
    // C2: left the column to read while playing; right the partners big (the one loud thing), the groups, graveyard and
    // run under them
    body = html`<div class="cw-grid wide">
      <div class="cw-col left">
        <${Card} icon="map" label=${t('undock.placeRules', 'Place and rules')}>${place}${cap}<//>
        <${Card} icon="bolt" label=${cardLabel('battle')} cls=${battle ? 'grow' : ''}>${battleEl}<//>
      </div>
      <div class="cw-col right">
        ${partners && html`<${Card} icon="eye" label=${cardLabel('partners')} cls="partners"><${WidthFill} render=${tiles} maxH=${tilesMax} /><//>`}
        <div class="cw-row">
          <${Card} icon="link" label=${cardLabel('team', groupCtx)} cls="grow">${screen(true)}<//>
          ${(graves || runCard) && html`<div class="cw-col side">${graves && html`<${Card} icon="grave" label=${t('board.graves', 'Graveyard')}>${graves}<//>`}${runCard}</div>`}
        </div>
      </div>
    </div>`;
  } else if (shape === 'tall') {
    // C3: place | cap on top, the partners over the whole width, battle | groups + graveyard under them
    body = html`<div class="cw-grid tall">
      <div class="cw-row top"><${Card} icon="map" label=${cardLabel('place')}>${place}<//>${cap && html`<${Card} icon="badge" label=${cardLabel('cap')}>${cap}<//>`}</div>
      ${partners && html`<${Card} icon="eye" label=${cardLabel('partners')} cls="partners"><${WidthFill} render=${tiles} maxH=${tilesMax} /><//>`}
      <div class="cw-row bottom">
        <${Card} icon="bolt" label=${cardLabel('battle')} cls="grow">${battleEl}<//>
        <div class="cw-col side">
          <${Card} icon="link" label=${cardLabel('team', groupCtx)}>${screen(false)}<//>
          ${graves && html`<${Card} icon="grave" label=${t('board.graves', 'Graveyard')}>${graves}<//>`}${runCard}
        </div>
      </div>
    </div>`;
  } else {
    body = html`<div class=${`cw-grid ${shape}`}>
      <div class="cw-col">
        <${Card} icon="map" label=${t('undock.placeRules', 'Place and rules')}>${place}${cap}<//>
        <${Card} icon="bolt" label=${cardLabel('battle')}>${battleEl}<//>
      </div>
      <div class="cw-col">
        ${partners && html`<${Card} icon="eye" label=${cardLabel('partners')} cls="partners small"><${WidthFill} render=${tiles} maxH=${tilesMax} /><//>`}
        <${Card} icon="link" label=${cardLabel('team', groupCtx)}>${screen(false)}<//>
        ${graves && html`<${Card} icon="grave" label=${t('board.graves', 'Graveyard')}>${graves}<//>`}${runCard}
      </div>
    </div>`;
  }
  return html`<div class="cw-body" ref=${ref}>${body}</div>`;
}

/** Measures its own width and draws render({ w, h: maxH }) – the tiles take the width, their height follows. */
function WidthFill({ render: draw, maxH }) {
  const ref = useRef(null);
  const box = useSize(ref);
  return html`<div class="cw-wfill" ref=${ref}>${box && box.w > 0 && draw({ w: box.w, h: maxH })}</div>`;
}

/** Measures its own box and draws render({ w, h }) in it (the partners' tiles as big as the room allows). */
function Fill({ render: draw }) {
  const ref = useRef(null);
  const box = useSize(ref);
  return html`<div class="zfill cw-fill" ref=${ref}>${box && box.w > 0 && draw(box)}</div>`;
}

render(html`<${Overview} />`, document.getElementById('app'));
