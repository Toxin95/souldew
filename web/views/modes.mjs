// The challenge modes (shared/modes.mjs) on screen: the "Challenge modes" step of the new-run wizard and the board's
// rules (ChallengeModes – the host's switches, read-only for everybody else), and the pieces a running run shows –
// the chips under the board's head, the roulette and bomb markers, the shared spin, the type wheel and the blame
// verdict at the end.
//
// The step is a list: per mode a row with its pixel icon, name, one line of what it does, "How it works" and its
// switch. A row that is on (or opened) shows a drawer with its settings, the rules in a few lines and the big icon on
// the handheld's screen. Up/down move between the rows, Space switches, Enter opens the drawer – a controller moves
// through the same controls (lib/padnav.mjs).
import { html, useState, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { t } from '../lib/i18n.mjs';
import { useApp, Modal } from '../lib/ui.mjs';
import { typeLabel, speciesName, spriteUrl } from '../lib/data.mjs';
import { modeStateOf, slotsOf, runMode, isTogether, encounter, players, areaName, hostSlotOf } from '../lib/run.mjs';
import { drawsHere, spinRoulette, spinTypes } from '../lib/modes.mjs';
import { LIVES_DEFAULT, LIVES_MIN, LIVES_MAX, clampLives } from '/shared/lives.mjs';
import {
  MODE_IDS, NEW_MODES, SOULLINK_ONLY, BOMB_LIVES_MIN, BOMB_LIVES_MAX, TIGHT_CAPS, clampBombLives, modeOn, activeModes, withModeRules, bossModeAvailable,
  roulettePick, bombCarrier, linkedTeam, relinkPending, blameOf, seedHash,
} from '/shared/modes.mjs';
import { MODE_ICON, iconPaths } from '/shared/modeicons.mjs';
import { Choice } from './nuzrules.mjs';

/** A mode's name – the same words as the log's (lib/run.mjs modeLabels). */
export function modeName(id) {
  return {
    lives: t('lives.title', 'Lives'),
    roulette: t('modes.roulette', 'Hardcore Roulette'),
    typeLottery: t('modes.typeLottery', 'Type lottery'),
    bossDeath: t('modes.bossDeath', 'Boss sudden death'),
    tightCaps: t('modes.tightCaps', 'Tight caps'),
    bomb: t('modes.bomb', 'Bomb'),
    randomLink: t('modes.randomLink', 'Random link'),
    blame: t('modes.blame', 'Blame account'),
  }[id] || id;
}

/** The names of the modes a run's rules switch on (the join page's summary) – Lives has its own line there. */
export function modeNames(rules, mode = 'soullink') {
  return activeModes(rules, mode).filter((id) => id !== 'lives').map(modeName);
}

/** Each mode's colour on screen (its icon when on, its chip). */
export const MODE_COLOR = {
  lives: 'var(--cir)', roulette: 'var(--warn)', typeLottery: 'var(--crs)', bossDeath: 'var(--sqr)', tightCaps: 'var(--tri)', bomb: 'var(--cir)', randomLink: 'var(--p3)', blame: 'var(--ink-2)',
};

/**
 * A mode's pixel icon (shared/modeicons.mjs) – `id` a mode (MODE_ICON's keys), `size` in px. It moves while it is live
 * (lib/modeicons.mjs); `frame` draws a fixed frame.
 */
export function ModeIcon({ id, size = 16, frame = null }) {
  const name = MODE_ICON[id] || id;
  const d = iconPaths(name, frame);
  return html`<svg class="mi" data-mi=${name} viewBox="0 0 16 16" width=${size} height=${size} shape-rendering="crispEdges" aria-hidden="true">
    <path class="mi-a" d=${d.a} fill="currentColor" /><path class="mi-b" d=${d.b} fill="var(--mi-accent, var(--warn))" /></svg>`;
}

// ---- the texts -----------------------------------------------------------------------------------------------------

/** What a mode does, in one line. n: players (1 = solo); partner: the other player's name (a pair). */
function pitchOf(id, n, partner) {
  const solo = n < 2;
  switch (id) {
    case 'lives': return t('modes.livesPitch', 'A set number of lives for the run – every death costs one.');
    case 'roulette': return solo ? t('modes.roulettePitchSolo', 'Once your team is full, the wheel picks one Pokémon. If it dies, the run is over.')
      : n > 2 ? t('modes.roulettePitchGroup', 'Once every team is full, the wheel picks one group. If it dies, the run is over.')
        : t('modes.roulettePitch', 'Once both teams are full, the wheel picks one pair. If it dies, the run is over.');
    case 'typeLottery': return t('modes.typeLotteryPitch', 'The wheel draws a type. Only Pokémon of that type may join the team.');
    case 'bossDeath': return t('modes.bossDeathPitch', 'One faint against a gym leader, the Elite Four or the champion ends the run.');
    case 'tightCaps': return t('modes.tightCapsPitch', 'Every level cap is {n} levels lower.', { n: TIGHT_CAPS });
    case 'bomb': return t('modes.bombPitch', 'A bomb sits on one team member and jumps after every battle. If its carrier faints, it goes off.');
    case 'randomLink': return n > 2 ? t('modes.randomLinkPitchGroup', 'When your Pokémon dies, a random one of each other player dies – not its partners.')
      : partner ? t('modes.randomLinkPitch', 'When your Pokémon dies, a random one of {name}’s dies – not its partner.', { name: partner })
        : t('modes.randomLinkPitchAnon', 'When your Pokémon dies, a random one of your partner’s dies – not its partner.');
    default: return '';
  }
}

/** How a mode works, in a few lines. */
function howOf(id, n, { partner = '', bossOk = true } = {}) {
  const solo = n < 2;
  const group = n > 2;
  switch (id) {
    case 'lives': return solo
      ? [t('modes.livesHowSolo1', 'Every Pokémon that dies costs one life – one you mark by hand and a bonus Pokémon too.'), t('modes.livesHow3', 'No lives left: the run is over. Undoing a death gives its life back.')]
      : [group ? t('modes.livesHowGroup1', 'Every Pokémon that dies costs one life. The ones of its group that go with it cost nothing extra.') : t('modes.livesHow1', 'Every Pokémon that dies costs one life. Its partner goes with it but costs nothing extra.'),
        group ? t('modes.livesHowGroup2', 'Shared: one pool for all of you. Per player: the life comes off whoever’s Pokémon fell.') : t('modes.livesHow2', 'Shared: one pool for both of you. Per player: the life comes off whoever’s Pokémon fell.'),
        t('modes.livesHow3', 'No lives left: the run is over. Undoing a death gives its life back.')];
    case 'roulette': return solo
      ? [t('modes.rouletteHowSolo1', 'Spins once your team has six Pokémon – you can spin earlier with “Spin now” on the board.'),
        t('modes.rouletteHowSolo2', 'The chosen Pokémon is marked on the board and in the play view. If it dies, the run is over – lives don’t help.'),
        t('modes.rouletteHow3', 'Putting the chosen one in the box counts as its death once the next battle starts.')]
      : [group ? t('modes.rouletteHowGroup1', 'Spins once each of you has six linked Pokémon in the team – everyone sees the same spin at the same moment, on stream too. The host can spin earlier.')
        : t('modes.rouletteHow1', 'Spins once each of you has six linked Pokémon in the team – you both see the same spin at the same moment, on stream too. The host can spin earlier.'),
      group ? t('modes.rouletteHowGroup2', 'The chosen group is marked on the board and in the play view. If any of them dies, the run is over – lives don’t help.')
        : t('modes.rouletteHow2', 'The chosen pair is marked on the board and in the play view. If either of the two dies, the run is over – lives don’t help.'),
      t('modes.rouletteHow3', 'Putting the chosen one in the box counts as its death once the next battle starts.')];
    case 'typeLottery': return [
      t('modes.typeLotteryHow1', 'Draws once at the start, from the types you can catch early in your game. If souldew can’t tell which come early, every type in the game’s wild encounters is in the draw.'),
      t('modes.typeLotteryHow2', 'A Pokémon of another type still uses up its area when you catch it – it just may not be in the team. souldew warns you and notes it in the log.'),
      t('modes.typeLotteryHow3', 'The other rules stay as they are – the type rule too.')];
    case 'bossDeath': return [
      t('modes.bossDeathHow1', 'Only gym leaders, the Elite Four and the champion – wild Pokémon and other trainers follow the normal rules.'),
      solo ? t('modes.bossDeathHowSolo2', 'A Pokémon that faints in such a battle ends the run – lives don’t help.') : t('modes.bossDeathHow2', 'Any Pokémon of any of you that faints in such a battle ends the run for everyone – lives don’t help.'),
      bossOk ? t('modes.bossDeathHow3', 'Offered where souldew reliably tells a boss battle: Red, Blue, Crystal, FireRed, LeafGreen and Emerald (English versions, randomized too – no ROM hacks).')
        : t('modes.bossDeathNo', 'Not available for this game: souldew can only reliably tell a boss battle in Red, Blue, Crystal, FireRed, LeafGreen and Emerald (English versions, no ROM hacks).')];
    case 'tightCaps': return [
      t('modes.tightCapsHow1', 'A cap of 20 becomes {cap} – everywhere souldew shows one. Switching this on switches level caps on.', { cap: 20 - TIGHT_CAPS }),
      t('modes.tightCapsHow2', 'With the hard cap on, the game itself holds your Pokémon at the lower cap (Ruby, Sapphire and Emerald in the fast player).')];
    case 'bomb': return [
      t('modes.bombHow1', 'After every battle it jumps to a random other Pokémon in the team – the board and the play view show who carries it.'),
      solo ? t('modes.bombHowSolo2', 'If the carrier faints, the bomb goes off: the run is over – or, with Lives on, it costs the lives you set.')
        : group ? t('modes.bombHowGroup2', 'There is one bomb, on a linked group: if any of them faints, it goes off – the run is over, or with Lives on it costs the lives you set.')
          : t('modes.bombHow2', 'There is one bomb, on a linked pair: if either of them faints, it goes off – the run is over, or with Lives on it costs the lives you set.'),
      t('modes.bombHow3', 'The roulette’s pick carrying the bomb faints: the run is over.')];
    case 'randomLink': return [
      group ? t('modes.randomLinkHowGroup1', 'When your Pokémon dies, one random Pokémon from each other player’s team dies instead of its partners.')
        : t('modes.randomLinkHow1', 'When your Pokémon dies, a random Pokémon from {name}’s team dies instead of its partner.', { name: partner || t('modes.yourPartner', 'your partner') }),
      group ? t('modes.randomLinkHowGroup2', 'The survivors form new groups – every link stays complete.') : t('modes.randomLinkHow2', 'The partner left behind and the one that lost its partner become a new pair – every link stays complete.'),
      t('modes.randomLinkHow3', 'It costs one life, like any death. If the random victim is the roulette’s pick, the run is over.')];
    default: return [];
  }
}

// ---- the editor ----------------------------------------------------------------------------------------------------

function ModeCheck({ checked, onChange, label, disabled }) {
  return html`<label class=${`check small ${disabled ? 'locked' : ''}`}><input type="checkbox" checked=${!!checked} disabled=${disabled} onChange=${(e) => !disabled && onChange(e.target.checked)} />
    <span>${label}</span></label>`;
}

/** A mode's settings in its drawer (only while it is on). */
function settingsOf(id, r, { n, send, disabled }) {
  const solo = n < 2;
  switch (id) {
    case 'lives': {
      const v = r.lives > 0 ? r.lives : LIVES_DEFAULT;
      return html`<div class="row mm-set-row">
        <span class="small muted">${t('lives.count', 'Number of lives')}</span>
        <input type="number" class="num-in" min=${LIVES_MIN} max=${LIVES_MAX} value=${v} aria-label=${t('lives.count', 'Number of lives')} disabled=${disabled}
          onChange=${(e) => send({ lives: clampLives(e.target.value) })} />
        ${n > 1 && html`<${Choice} label=${t('lives.pool', 'Whose lives')} value=${r.livesPool === 'player' ? 'player' : 'shared'} onChange=${(p) => send({ livesPool: p })} disabled=${disabled}
          options=${[['shared', t('lives.shared', 'Shared')], ['player', t('rules.perPlayer', 'Per player')]]} />`}
      </div>`;
    }
    case 'roulette':
      return html`<${ModeCheck} checked=${r.rouletteRespin !== false} onChange=${(v) => send({ rouletteRespin: v })} disabled=${disabled}
        label=${solo ? t('modes.respinSolo', 'Spin again after every badge') : t('modes.respin', 'Spin again after every badge (once the last of you has it)')} />`;
    case 'typeLottery':
      return solo ? null : html`<${Choice} label=${t('modes.typeLottery', 'Type lottery')} value=${r.typeLotteryEach ? 'each' : 'all'} onChange=${(v) => send({ typeLotteryEach: v === 'each' })} disabled=${disabled}
        options=${[['all', n > 2 ? t('modes.typesAll', 'One type for all') : t('modes.typesBoth', 'One type for both')], ['each', t('modes.typesEach', 'Each their own')]]} />`;
    case 'bomb': {
      const livesOn = Number(r.lives) >= 1;
      const blast = r.bombBlast === 'lives' && livesOn ? 'lives' : 'run';
      return html`<div class="stack-s">
        <div class="row mm-set-row"><span class="small muted">${t('modes.bombWhen', 'When it goes off')}</span>
          <${Choice} label=${t('modes.bombWhen', 'When it goes off')} value=${blast} onChange=${(v) => send({ bombBlast: v })} disabled=${disabled || !livesOn}
            options=${[['run', t('modes.bombRun', 'Run over')], ['lives', t('modes.bombLives', 'Costs lives')]]} />
          ${blast === 'lives' && html`<input type="number" class="num-in" min=${BOMB_LIVES_MIN} max=${BOMB_LIVES_MAX} value=${clampBombLives(r.bombLives)} disabled=${disabled}
            aria-label=${t('modes.bombLivesN', 'Lives the explosion costs')} onChange=${(e) => send({ bombLives: clampBombLives(e.target.value) })} />`}</div>
        ${!livesOn && html`<span class="tiny faint">${t('modes.bombNeedsLives', '“Costs lives” needs Lives on.')}</span>`}
      </div>`;
    }
    default: return null;
  }
}

const chev = (open) => html`<svg class=${`mm-chev ${open ? 'open' : ''}`} viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" aria-hidden="true">
  <path d="M3 5h2v1h-2zM4 6h3v1h-3zM6 7h1v1h-1zM7 8h2v1h-2zM9 7h1v1h-1zM9 6h3v1h-3zM11 5h2v1h-2z" fill="currentColor" /></svg>`;

/**
 * The modes as rows – no hooks (the tests call it like the other rule editors). value: the rules; onChange(patch);
 * mode: the run's mode ('nuzlocke' | 'soullink'); players: how many play; disabled: read-only (not the host);
 * open: the ids whose drawer is open by hand, onOpen(id) toggles one; gameId / hack: the game (Boss sudden death is
 * only offered where souldew tells its boss battles); partner: the other player's name (a pair); unknown: names of
 * players whose app doesn't know the modes yet (the board – no new mode switches on until they update); extras: per
 * mode, what the board shows in the drawer (lives left, the roulette's pick, …).
 */
export function ModeRows({ value: r, onChange, mode = 'soullink', players: n = 2, disabled = false, open = [], onOpen = () => {}, gameId = null, hack = false,
  partner = '', unknown = [], extras = {}, idPrefix = 'mm' }) {
  const solo = mode === 'nuzlocke';
  const bossOk = bossModeAvailable(gameId, { hack });
  const ids = MODE_IDS.filter((id) => !(solo && SOULLINK_ONLY.includes(id)));
  // a change goes through withModeRules: Tight caps switches level caps on, the bomb's "costs lives" needs Lives
  const send = (patch) => {
    if (disabled) return;
    const next = withModeRules(r, patch, mode);
    const out = { ...patch };
    for (const k of Object.keys(next)) if (next[k] !== r[k]) out[k] = next[k];
    onChange(out);
  };
  const row = (id) => {
    const on = modeOn(r, id, mode);
    const isNew = NEW_MODES.includes(id);
    // what keeps the switch from turning on (it can always be turned off)
    const blocked = !on && ((id === 'bossDeath' && !bossOk) || (isNew && unknown.length > 0));
    // (`open` holds the rows opened – or, for one that is on, closed – by hand; switching clears it)
    const opened = on ? !open.includes(id) : open.includes(id);
    const set = on ? settingsOf(id, r, { n, send, disabled }) : null;
    const drawerId = `${idPrefix}-${id}`;
    const toggle = (v) => {
      send(id === 'lives' ? { lives: v ? (r.lives > 0 ? r.lives : LIVES_DEFAULT) : 0 } : { [id]: v });
      if (open.includes(id)) onOpen(id);
    };
    return html`<div class=${`ml-item ${on ? 'is-on' : ''} ${blocked ? 'blocked' : ''}`} style=${`--mi-on:${MODE_COLOR[id]}`} key=${id} data-mode=${id}>
      <div class="ml-row">
        <span class="mm-ico"><${ModeIcon} id=${id} size=${24} /></span>
        <span class="ml-text"><b>${modeName(id)}</b><span class="small muted">${pitchOf(id, n, partner)}</span>
          ${id === 'bossDeath' && !bossOk && html`<span class="tiny faint mm-na">${t('modes.notForGame', 'Not available for this game')}</span>`}</span>
        <button type="button" class="btn ghost small ml-more" aria-expanded=${opened} aria-controls=${drawerId} onClick=${() => onOpen(id)}>${t('modes.how', 'How it works')} ${chev(opened)}</button>
        <label class=${`world-toggle ml-switch ${disabled || blocked ? 'locked' : ''}`} title=${modeName(id)}>
          <input type="checkbox" role="switch" checked=${on} disabled=${disabled || blocked} aria-label=${modeName(id)} aria-describedby=${opened ? drawerId : undefined}
            onChange=${(e) => !disabled && !blocked && toggle(e.target.checked)}
            onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); onOpen(id); } }} /><span class="world-switch"></span></label>
      </div>
      ${opened && html`<div class=${`ml-drawer ${set ? 'has-set' : ''}`} id=${drawerId}>
        <div class="ms-screen" data-play aria-hidden="true"><${ModeIcon} id=${id} size=${64} /></div>
        ${set && html`<div class="ml-set">${set}</div>`}
        <div class="ml-how">
          <ul class="mm-how small muted">${howOf(id, n, { partner, bossOk }).map((h) => html`<li>${h}</li>`)}</ul>
          ${extras[id] || null}
        </div>
      </div>`}
    </div>`;
  };
  return html`<div class="ml" role="group" aria-label=${t('modes.title', 'Challenge modes')}>${ids.map(row)}</div>
    ${unknown.length > 0 && !disabled && html`<p class="warning info mm-old" role="note">${t('modes.updateFirst', '{names} still play an older souldew. New challenge modes switch on once everyone has souldew 3.1 or newer – ask them to update.', { names: unknown.join(', ') })}</p>`}`;
}

/** Up/down between the rows' switches (the radio groups and number fields keep their own arrows). */
function rowArrows(e) {
  if (!['ArrowDown', 'ArrowUp'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  const el = e.target;
  if (el.closest?.('[role=radiogroup]') || el.type === 'number') return;
  const item = el.closest?.('.ml-item');
  const list = item?.parentElement;
  if (!item || !list) return;
  const items = [...list.querySelectorAll(':scope > .ml-item')];
  const next = items[items.indexOf(item) + (e.key === 'ArrowDown' ? 1 : -1)];
  const target = next?.querySelector('.ml-switch input:not([disabled])') || next?.querySelector('.ml-more:not([disabled])') || next?.querySelector('.ml-switch input');
  if (!target) return;
  e.preventDefault();
  target.focus();
}

/**
 * The "Challenge modes" section: its title with how many are on, a line of what they are, the rows and – a SoulLink –
 * the blame account, always on. `title`: the heading (the wizard's numbered step, the board's panel); `intro`: the line
 * under it. The rest as ModeRows.
 */
export function ChallengeModes({ title, intro, ...props }) {
  const [open, setOpen] = useState([]);
  const mode = props.mode || 'soullink';
  const solo = mode === 'nuzlocke';
  const bossOk = bossModeAvailable(props.gameId, { hack: props.hack });
  const count = activeModes(props.value, mode).filter((id) => id !== 'bossDeath' || bossOk).length;
  return html`<div class="stack mm-section">
    <div class="row mm-head">${title}<span class=${`chip mm-count ${count ? 'ok' : ''}`}>${t('modes.countOn', '{n} on', { n: count })}</span></div>
    ${intro && html`<p class="small muted mm-intro">${intro}</p>`}
    <div onKeyDown=${rowArrows}>
      <${ModeRows} ...${props} open=${open} onOpen=${(id) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))} />
    </div>
    ${!solo && html`<div class="mm-blame">
      <span class="mm-ico is-on" style=${`--mi-on:${MODE_COLOR.blame}`}><${ModeIcon} id="blame" size=${24} /></span>
      <p class="small"><b>${modeName('blame')}</b> <span class="muted">${t('modes.blameNote', 'Always on in a SoulLink: souldew counts whose Pokémon took the others down – the verdict comes at the end of the run.')}</span></p>
    </div>`}
  </div>`;
}

// ---- in a running run ------------------------------------------------------------------------------------------------

/** A marker's words (its title and the panel's label). */
export function modeMarkLabel(kind) {
  return kind === 'roulette' ? t('modes.markRoulette', 'Chosen by the roulette – if it dies, the run is over')
    : kind === 'bomb' ? t('modes.markBomb', 'Carries the bomb – if it faints, it goes off')
      : kind === 'offType' ? t('modes.markOffType', 'Not the drawn type – it may not be in the team') : '';
}

/** The roulette's and the bomb's markers on a team member (`kinds`: ['roulette', 'bomb']). */
export function ModeMarks({ kinds = [], size = 14 }) {
  const shown = kinds.filter((k) => k === 'roulette' || k === 'bomb');
  if (!shown.length) return null;
  return html`${shown.map((k) => html`<span class=${`mm-mark ${k}`} key=${k} title=${modeMarkLabel(k)} role="img" aria-label=${modeMarkLabel(k)}><${ModeIcon} id=${k} size=${size} /></span>`)}`;
}

/**
 * Where the roulette's pick and the bomb are now: (area) → the markers of that area's Pokémon (['roulette', 'bomb']).
 * `st`: the modes' state (lib/run.mjs modeStateOf).
 */
export function marksOfState(st) {
  const pick = roulettePick(st);
  const bomb = bombCarrier(st);
  return (area) => {
    if (!area) return [];
    const out = [];
    if (pick?.area === area) out.push('roulette');
    if (bomb?.area === area) out.push('bomb');
    return out;
  };
}

/** A group's Pokémon by name for a line ("Swifty & Pelli"): every player's catch on `area`, nickname first. */
export function groupLabel(doc, manifest, area) {
  const names = slotsOf(manifest).map((s) => encounter(doc, area, s)).filter((e) => e?.species).map((e) => e.nickname || speciesName(e.species));
  return names.length ? names.join(' & ') : areaName(doc, manifest, area);
}

/** The types the lottery drew, for a line: "Fire", or per player "Sam: Fire · Tim: Water". */
function typesText(doc, manifest, draw) {
  const ty = draw?.types;
  if (!ty) return '';
  if (ty.all) return typeLabel(ty.all);
  const names = players(doc, manifest);
  return slotsOf(manifest).filter((s) => ty[s]).map((s) => `${names[s]?.name || s.toUpperCase()}: ${typeLabel(ty[s])}`).join(' · ');
}

/**
 * The modes of a running run as chips under the board's head – the roulette's pick, the bomb's carrier, the drawn
 * types, boss sudden death, the tight caps. `onOpen`: to the rules (a click on a chip).
 */
export function RunModes({ onOpen }) {
  const { doc, manifest } = useApp();
  if (!doc || !manifest || isTogether(manifest)) return null;
  const st = modeStateOf(doc, manifest);
  const mode = runMode(manifest);
  const on = activeModes(st.rules, mode).filter((id) => id !== 'lives');
  if (!on.length) return null;
  const pick = roulettePick(st);
  const bomb = bombCarrier(st);
  const sub = (id) => {
    if (id === 'roulette') return pick ? groupLabel(doc, manifest, pick.area) : t('modes.chipWaiting', 'not spun yet');
    if (id === 'bomb') return bomb ? groupLabel(doc, manifest, bomb.area) : '';
    if (id === 'typeLottery') return st.draws.types?.types ? typesText(doc, manifest, st.draws.types) : t('modes.chipNotDrawn', 'not drawn yet');
    if (id === 'tightCaps') return t('modes.chipTight', '−{n}', { n: TIGHT_CAPS });
    return '';
  };
  return html`<div class="row mm-run-modes" role="group" aria-label=${t('modes.inRun', 'Challenge modes in this run')}>
    <span class="small faint">${t('modes.title', 'Challenge modes')}</span>
    ${on.map((id) => {
    const s = sub(id);
    return html`<button type="button" class="chip mm-run-chip" key=${id} style=${`--mi-on:${MODE_COLOR[id]}`} onClick=${onOpen}
      title=${t('modes.chipHint', '{mode} – the rules tab says how it works', { mode: modeName(id) })}><${ModeIcon} id=${id} size=${12} /><span>${modeName(id)}</span>${s && html`<span class="faint">${s}</span>`}</button>`;
  })}
  </div>`;
}

/**
 * What a mode is doing right now, in its drawer on the board's rules: the roulette's pick (or what it waits for, with
 * the host's "Spin now"), the drawn types (likewise), the bomb's carrier, Random link draws still to come.
 */
export function ModeStatus({ id }) {
  const { doc, manifest, toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!doc || !manifest) return null;
  const st = modeStateOf(doc, manifest);
  const mode = runMode(manifest);
  if (!modeOn(st.rules, id, mode)) return null;
  const here = drawsHere(doc, manifest);
  const names = players(doc, manifest);
  const host = names[hostSlotOf(manifest)]?.name || t('rules.theHost', 'the host');
  const solo = mode === 'nuzlocke';
  const over = !!st.status;
  const spin = async (fn) => {
    setBusy(true);
    const out = await fn(doc, manifest).catch(() => null);
    setBusy(false);
    if (!out) toast?.({ kind: 'warn', title: t('modes.spinFailed', 'No spin'), text: t('modes.spinFailedText', 'Nothing to draw from yet – or this computer couldn’t sign the draw. Try again in a moment.') });
  };
  const elsewhere = !here && html`<p class="tiny faint">${t('modes.drawsAtHost', 'The draws happen on {name}’s computer – they show up here once it is online.', { name: host })}</p>`;
  if (id === 'roulette') {
    const pick = roulettePick(st);
    const cands = linkedTeam(st).length;
    return html`<div class="mm-status">
      ${pick ? html`<p class="small"><b class="mm-tag-pick">${groupLabel(doc, manifest, pick.area)}</b> <span class="muted">(${areaName(doc, manifest, pick.area)})</span>
          ${st.rules.rouletteRespin !== false && html`<span class="muted"> · ${t('modes.nextSpin', 'spins again at badge {n}', { n: (Number(pick.badges) || 0) + 1 })}</span>`}</p>`
        : html`<p class="small muted">${solo ? t('modes.waitTeamSolo', 'Spins once your team has six Pokémon – {n} of 6 now.', { n: Math.min(cands, 6) })
          : t('modes.waitTeams', 'Spins once every team has six linked Pokémon – {n} of 6 now.', { n: Math.min(cands, 6) })}</p>`}
      ${!pick && !over && here && html`<div class="row"><button type="button" class="btn small" disabled=${busy || !cands} onClick=${() => spin(spinRoulette)}>
        <${ModeIcon} id="roulette" size=${14} />${t('modes.spinNow', 'Spin now')}</button>
        <span class="tiny faint">${cands ? t('modes.spinNowHint', 'Picks from the {n} linked now.', { n: cands }) : t('modes.spinNowNone', 'Nobody linked in the team yet.')}</span></div>`}
      ${!pick && elsewhere}
    </div>`;
  }
  if (id === 'typeLottery') {
    const d = st.draws.types;
    if (d?.types) {
      return html`<div class="mm-status"><p class="small"><b>${typesText(doc, manifest, d)}</b></p>
        ${d.fallback && html`<p class="tiny faint">${t('modes.typesFallback', 'Drawn from every type in the wild encounters – which ones come early couldn’t be told for this game.')}</p>`}</div>`;
    }
    const missing = slotsOf(manifest).filter((s) => !(Array.isArray(st.wild[s]?.types) && st.wild[s].types.length));
    return html`<div class="mm-status">
      <p class="small muted">${missing.length && !solo ? t('modes.typesWait', 'Draws once every player’s game has been read – waiting for {names}.', { names: missing.map((s) => names[s]?.name || s.toUpperCase()).join(', ') })
        : t('modes.typesSoon', 'Draws as soon as your game has been read.')}</p>
      ${!over && here && html`<div class="row"><button type="button" class="btn small" disabled=${busy} onClick=${() => spin(spinTypes)}><${ModeIcon} id="typeLottery" size=${14} />${t('modes.spinNow', 'Spin now')}</button>
        ${missing.length > 0 && html`<span class="tiny faint">${t('modes.typesNowHint', 'Draws from what is known now – every type for a game not read yet.')}</span>`}</div>`}
      ${elsewhere}
    </div>`;
  }
  if (id === 'bomb') {
    const b = bombCarrier(st);
    return html`<div class="mm-status"><p class="small">${b
      ? html`${t('modes.bombOn', 'On')} <b>${groupLabel(doc, manifest, b.area)}</b> <span class="muted">(${areaName(doc, manifest, b.area)})</span>`
      : html`<span class="muted">${t('modes.bombWait', 'Placed as soon as a team has a Pokémon.')}</span>`}</p>${!b && elsewhere}</div>`;
  }
  if (id === 'randomLink') {
    const pending = Object.keys(st.pairs).filter((a) => relinkPending(st, a));
    if (!pending.length) return null;
    return html`<div class="mm-status"><p class="small warning info">${t('modes.linkPending', 'Waiting for the draw: who dies instead for {areas}.', { areas: pending.map((a) => areaName(doc, manifest, a)).join(', ') })}</p>${elsewhere}</div>`;
  }
  return null;
}

// ---- the shared spin ---------------------------------------------------------------------------------------------

const SPIN_MS = 4600;
const SEEN_KEY = 'souldew.modes.seen';

function seenOf(runId) {
  try { return JSON.parse(localStorage.getItem(`${SEEN_KEY}.${runId}`) || '{}') || {}; } catch { return {}; }
}
function markSeen(runId, kind, id) {
  try { localStorage.setItem(`${SEEN_KEY}.${runId}`, JSON.stringify({ ...seenOf(runId), [kind]: id })); } catch { /* only this computer's reminder */ }
}
const stillMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A draw's identity: the roulette's spin number, the type lottery's time. */
const drawId = (kind, v) => (kind === 'roulette' ? `r${Number(v?.seq) || 0}` : `t${Number(v?.at) || 0}`);

/**
 * The wheel: `segs` [{ key, sprites: [species], type }], `win` the index it lands on, `seed` where in that segment
 * (every computer lands on the same spot), `spinning` turns it now, `done` lights the winner. Pixel sprites, no tween
 * of its own but the one CSS turn.
 */
function Wheel({ segs, win, seed, spinning, done, gen = 4 }) {
  const ref = useRef(null);
  const R = 170;
  const n = Math.max(1, segs.length);
  const seg = 360 / n;
  const off = ((seedHash(String(seed)) % 1000) / 1000 - 0.5) * seg * 0.6; // (a real wheel never stops dead centre)
  const final = 360 * 5 - win * seg + off;
  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    if (!spinning) {
      g.style.transition = 'none';
      g.style.transform = `rotate(${done ? final : 0}deg)`;
      return;
    }
    g.style.transition = 'none';
    g.style.transform = 'rotate(0deg)';
    const id = requestAnimationFrame(() => requestAnimationFrame(() => {
      g.style.transition = `transform ${SPIN_MS}ms cubic-bezier(.15,.55,.1,1)`;
      g.style.transform = `rotate(${final}deg)`;
    }));
    return () => cancelAnimationFrame(id);
  }, [spinning, done, final]);
  const pt = (a, r) => [R + r * Math.sin((a * Math.PI) / 180), R - r * Math.cos((a * Math.PI) / 180)];
  const parts = segs.map((s, i) => {
    const a0 = i * seg - seg / 2;
    const [x0, y0] = pt(a0, R - 8);
    const [x1, y1] = pt(a0 + seg, R - 8);
    const d = n === 1 ? `M${R} ${R - (R - 8)} A${R - 8} ${R - 8} 0 1 1 ${R - 0.01} ${R - (R - 8)} Z` : `M${R} ${R} L${x0} ${y0} A${R - 8} ${R - 8} 0 ${seg > 180 ? 1 : 0} 1 ${x1} ${y1} Z`;
    const [sx, sy] = pt(i * seg, n > 8 ? 120 : 104);
    const sz = s.sprites?.length > 2 ? 30 : 40;
    const sprites = (s.sprites || []).filter(Boolean);
    return html`<g key=${s.key}>
      <path class=${`wseg ${s.type ? `ty t-${s.type}` : i % 2 ? 'b' : 'a'} ${done && i === win ? 'win' : ''}`} d=${d} />
      <g transform=${`translate(${sx} ${sy}) rotate(${i * seg})`}>
        ${s.type ? html`<text class="wtype" x="0" y="0">${typeLabel(s.type)}</text>`
          : sprites.map((sp, j) => html`<image href=${spriteUrl(sp, { gen })} x=${(j - sprites.length / 2) * sz} y=${-sz / 2 - 6} width=${sz} height=${sz} />`)}
      </g></g>`;
  });
  const seps = n > 1 ? segs.map((s, i) => {
    const [x, y] = pt(i * seg - seg / 2, R - 8);
    return html`<line class="wsep" key=${`l${s.key}`} x1=${R} y1=${R} x2=${x} y2=${y} />`;
  }) : null;
  return html`<div class="mm-wheel-wrap" aria-hidden="true">
    <div class="mm-pointer"><svg viewBox="0 0 16 16" width="28" height="28" shape-rendering="crispEdges"><path d="M2 2h12v2h-12zM4 4h8v2h-8zM6 6h4v2h-4zM7 8h2v2h-2z" fill="var(--warn)" /></svg></div>
    <svg class="wheel" viewBox=${`0 0 ${R * 2} ${R * 2}`} width=${R * 2} height=${R * 2}>
      <circle class="wrim" cx=${R} cy=${R} r=${R - 3} />
      <g class="wspin" ref=${ref} style=${`transform-origin:${R}px ${R}px`}>${parts}${seps}</g>
      <circle class="whub" cx=${R} cy=${R} r="26" />
    </svg>
  </div>`;
}

/**
 * The roulette's spin and the type lottery's draw as a moment everybody sees: when the host's draw arrives, every
 * player's app shows the same wheel turning to the same spot (a partner who wasn't there sees where it landed the next
 * time they open the run). Rendered once at the app's root.
 */
export function ModeMoments() {
  const { doc, manifest, docVersion, me } = useApp();
  const [shown, setShown] = useState(null); // { kind, value, live }
  const runId = manifest?.id;
  const ok = !!doc && !!manifest && doc.runId === manifest.id && !isTogether(manifest);
  // a draw that arrives while the run is open: it spins now; one found when the run opens: where it landed
  useEffect(() => {
    if (!ok) return undefined;
    const check = (live) => {
      const st = modeStateOf(doc, manifest);
      if (st.status) return;
      const seen = seenOf(runId);
      for (const kind of ['roulette', 'types']) {
        const v = kind === 'roulette' ? roulettePick(st) : modeOn(st.rules, 'typeLottery', runMode(manifest)) && st.draws.types?.types ? st.draws.types : null;
        if (!v) continue;
        const id = drawId(kind, v);
        if (seen[kind] === id) continue;
        markSeen(runId, kind, id);
        setShown((cur) => (cur && cur.id === id ? cur : { kind, value: v, id, live: live && !stillMotion() }));
        return;
      }
    };
    check(false);
    return doc.subscribe((keys) => {
      if (keys.some((k) => k === 'draw:roulette' || k === 'draw:types')) check(true);
    });
  }, [ok, runId]);
  if (!ok || !shown) return null;
  return html`<${SpinModal} key=${shown.id} shown=${shown} me=${me} v=${docVersion} onClose=${() => setShown(null)} />`;
}

function SpinModal({ shown, me, onClose }) {
  const { doc, manifest, runData } = useApp();
  const [done, setDone] = useState(!shown.live);
  useEffect(() => {
    if (!shown.live) return undefined;
    const id = setTimeout(() => setDone(true), SPIN_MS + 150);
    return () => clearTimeout(id);
  }, []);
  const slots = slotsOf(manifest);
  const names = players(doc, manifest);
  const others = slots.filter((s) => s !== me).map((s) => names[s]?.name).filter(Boolean);
  const solo = runMode(manifest) === 'nuzlocke';
  const v = shown.value;
  let segs;
  let win;
  let title;
  let sub;
  let result;
  let after;
  if (shown.kind === 'roulette') {
    const cands = Array.isArray(v.cands) && v.cands.length ? v.cands : [v.area];
    segs = cands.map((a) => ({ key: a, sprites: slots.map((s) => encounter(doc, a, s)?.species || null) }));
    win = Math.max(0, cands.indexOf(v.area));
    title = modeName('roulette');
    sub = v.reason === 'badge' ? t('modes.spinBadge', 'A new badge – the wheel spins again.')
      : v.reason === 'gone' ? t('modes.spinGone', 'The last pick is gone – the wheel picks a new one.')
        : v.reason === 'manual' ? t('modes.spinManual', 'The host spun the wheel.')
          : solo ? t('modes.spinFullSolo', 'Your team is full – the wheel picks the Pokémon you can’t lose.')
            : t('modes.spinFull', 'Every team is full – the wheel picks the group you can’t lose.');
    result = groupLabel(doc, manifest, v.area);
    after = [areaName(doc, manifest, v.area), solo ? t('modes.spinResultSolo', 'If it dies, the run is over – lives don’t help.') : t('modes.spinResult', 'If one of them dies, the run is over – lives don’t help.'),
      doc.get('rules')?.rouletteRespin !== false ? t('modes.spinAgainAt', 'Next spin at badge {n}.', { n: (Number(v.badges) || 0) + 1 }) : ''].filter(Boolean).join(' · ');
  } else {
    const each = Object.keys(v.types).filter((k) => k !== 'all');
    const key = each.includes(me) ? me : each[0] || 'all';
    const pool = (v.pools?.[key] || [v.types[key]]).filter(Boolean);
    segs = pool.map((ty) => ({ key: ty, type: ty }));
    win = Math.max(0, pool.indexOf(v.types[key]));
    title = modeName('typeLottery');
    sub = v.fallback ? t('modes.typesFrom', 'From every type in the wild encounters.') : t('modes.typesFromEarly', 'From the types you can catch early.');
    result = each.length ? typesText(doc, manifest, v) : typeLabel(v.types.all);
    after = t('modes.typesAfter', 'Only Pokémon of this type may be in the team – others still use up their area.');
  }
  return html`<${Modal} open=${true} onClose=${() => done && onClose()} title=${title}
    footer=${html`<button type="button" class=${`btn ${done ? 'primary' : ''}`} disabled=${!done} onClick=${onClose}>${t('modes.gotIt', 'Got it')}</button>`}>
    <div class=${`stack mm-spin ${done ? 'done' : ''}`} aria-live="polite">
      <div class="row" style="gap:10px">
        <p class="small muted mm-spin-sub grow">${shown.live ? sub : t('modes.spunAway', 'Drawn while you were away.')}</p>
        ${others.length > 0 && shown.live && html`<span class="chip mm-live"><span class="mm-dot"></span>${others.length === 1 ? t('modes.seesToo', '{name} sees this too', { name: others[0] }) : t('modes.seeToo', 'Everyone sees this too')}</span>`}
      </div>
      <${Wheel} segs=${segs} win=${win} seed=${v.seed || v.at || 0} spinning=${shown.live} done=${done || !shown.live} gen=${runData?.gen || 4} />
      <div class="mm-result">
        <p class="px mm-result-name">${done ? result : '…'}</p>
        <p class="small muted">${done ? after : ''}</p>
      </div>
    </div>
  <//>`;
}

// ---- the blame account at the end ---------------------------------------------------------------------------------

/**
 * "Who messed up" (SoulLink): whose Pokémon caused how many deaths, the most, and whose death ended the run – in the
 * run-over notice and, while the run stays ended, in the board's banner (`compact`) – for whoever opens the run again
 * later (shared/modes.mjs blameOf; the bonus Pokémon count too).
 */
export function BlameCard({ compact = false } = {}) {
  const { doc, manifest } = useApp();
  if (!doc || !manifest || runMode(manifest) !== 'soullink') return null;
  const slots = slotsOf(manifest);
  if (slots.length < 2) return null;
  const st = modeStateOf(doc, manifest);
  const b = blameOf(st, doc.scan('extra:'));
  const names = players(doc, manifest);
  const nameOf = (s) => names[s]?.name || s.toUpperCase();
  const total = slots.reduce((n, s) => n + b.players[s].deaths, 0);
  const line = !total ? t('modes.blameNone', 'Nobody lost a Pokémon – nobody to blame.')
    : b.ender ? t('modes.blameEnder', '{name}’s Pokémon took the run down.', { name: nameOf(b.ender) })
      : b.top.length === 1 ? t('modes.blameTop', '{name} caused the most deaths.', { name: nameOf(b.top[0]) })
        : t('modes.blameTie', 'All square – everyone lost the same number.');
  const tally = (n) => html`<span class="mm-tally" aria-hidden="true">${Array.from({ length: Math.min(n, 20) }, (_, i) => html`<i class=${(i + 1) % 5 === 0 ? 'x' : ''}></i>`)}</span>`;
  return html`<section class=${`mm-blame-card${compact ? ' compact' : ''}`} aria-label=${t('modes.blameTitle', 'Who messed up')}>
    <div class="row mm-head"><span class="mm-ico is-on" style=${`--mi-on:${MODE_COLOR.blame}`}><${ModeIcon} id="blame" size=${20} /></span><h3>${t('modes.blameTitle', 'Who messed up')}</h3></div>
    <div class="mm-verdict">${slots.map((s) => html`<div class=${`mm-who ${b.top.includes(s) || b.ender === s ? 'most' : ''}`} key=${s} style=${`--acc:var(--${s})`}>
      <b class=${`px who-${s}`}>${nameOf(s)}</b><span class="mm-big num px">${b.players[s].deaths}</span>
      <span class="small muted">${t('modes.blameDeaths', 'death caused|deaths caused', { count: b.players[s].deaths })}</span>${tally(b.players[s].deaths)}
      ${b.ender === s && html`<span class="chip mm-most">${t('modes.blameTookDown', 'took the run down')}</span>`}</div>`)}</div>
    <p class="mm-line">${line}</p>
  </section>`;
}

/**
 * The play view's run strip: the modes as small chips – the roulette's pick, the bomb's carrier, the type this player
 * must catch, boss sudden death (lit while a boss battle is on), tight caps. [] while none is on.
 */
export function runStripModes(doc, manifest, me) {
  if (!doc || !manifest || isTogether(manifest)) return [];
  const st = modeStateOf(doc, manifest);
  const mode = runMode(manifest);
  const out = [];
  const chip = (id, text, cls = '', title = '') => out.push(html`<span class=${`rs-chip mm-rs ${cls}`} key=${id} style=${`--mi-on:${MODE_COLOR[id]}`} title=${title || modeName(id)}>
    <${ModeIcon} id=${id} size=${10} />${text}</span>`);
  if (modeOn(st.rules, 'roulette', mode)) {
    const pick = roulettePick(st);
    chip('roulette', pick ? t('modes.stripPick', 'Roulette: {name}', { name: groupLabel(doc, manifest, pick.area) }) : t('modes.stripPickWait', 'Roulette: not spun yet'), '', modeMarkLabel('roulette'));
  }
  if (modeOn(st.rules, 'bomb', mode)) {
    const b = bombCarrier(st);
    if (b) chip('bomb', t('modes.stripBomb', 'Bomb: {name}', { name: groupLabel(doc, manifest, b.area) }), '', modeMarkLabel('bomb'));
  }
  if (modeOn(st.rules, 'typeLottery', mode)) {
    const ty = st.draws.types?.types;
    const mine = ty ? ty[me] || ty.all : null;
    chip('typeLottery', mine ? t('modes.stripType', 'Only {type}', { type: typeLabel(mine) }) : t('modes.stripTypeWait', 'Type lottery: not drawn yet'));
  }
  if (modeOn(st.rules, 'bossDeath', mode)) {
    const now = doc.get(`where:${me}`, null)?.fight?.boss === true;
    chip('bossDeath', now ? t('modes.stripBossNow', 'Boss battle – one faint ends the run') : modeName('bossDeath'), now ? 'mm-boss-now' : '');
  }
  if (modeOn(st.rules, 'tightCaps', mode)) chip('tightCaps', t('modes.stripTight', 'Caps −{n}', { n: TIGHT_CAPS }));
  return out;
}
