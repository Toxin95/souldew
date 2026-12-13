// The game clock in the play menu (shared/clock.mjs, web/lib/clock.mjs): the game's clock at the computer's time plus
// days and hours – for the seasons of Black/White 2, day and night, the events of certain weekdays, time-based
// evolutions. It starts with the game: "Use it" saves it and reopens the game where the player is ("where you left
// off", at the new time). In a run it is a rule – the host's in a SoulLink (everybody plays on the same clock, link
// sessions too), so the others see it here but don't change it. The host sets it in the wizard and on the board as
// well (views/nuzrules.mjs SoulLinkRules – ClockSteppers).
import { html, useState } from '/vendor/htm-preact.mjs';
import { t } from '../lib/i18n.mjs';
import { clockParts, clockFrom, clockMinutes, CLOCK_MAX_DAYS, CLOCK_MAX_HOURS } from '/shared/clock.mjs';
import { clockLabel, clockPreview } from '../lib/clocktext.mjs';

/**
 * Days and hours on top of the computer's time, and "Back to computer time" – controlled (`value`: minutes,
 * `onChange(minutes)`), no hooks of its own (the rule editors render it as a plain function too).
 */
export function ClockSteppers({ value, onChange, disabled = false }) {
  const m = clockMinutes(value);
  const { days, hours } = clockParts(m);
  const set = (d, h) => !disabled && onChange(clockFrom(Math.max(-CLOCK_MAX_DAYS, Math.min(CLOCK_MAX_DAYS, d)), Math.max(-CLOCK_MAX_HOURS, Math.min(CLOCK_MAX_HOURS, h))));
  const num = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);
  const stepper = (label, v, onSet, max) => html`<div class="clock-step">
    <span class="small">${label}</span>
    <button type="button" class="btn icon" aria-label=${`${label} −1`} disabled=${disabled || v <= -max} onClick=${() => onSet(v - 1)}><span aria-hidden="true">–</span></button>
    <input type="number" inputmode="numeric" min=${-max} max=${max} step="1" value=${v} aria-label=${label} disabled=${disabled}
      onChange=${(e) => onSet(num(e.target.value))} />
    <button type="button" class="btn icon" aria-label=${`${label} +1`} disabled=${disabled || v >= max} onClick=${() => onSet(v + 1)}><span aria-hidden="true">+</span></button>
  </div>`;
  return html`<div class="clock-steps">
    ${stepper(t('clock.daysLabel', 'Days'), days, (d) => set(d, hours), CLOCK_MAX_DAYS)}
    ${stepper(t('clock.hoursLabel', 'Hours'), hours, (h) => set(days, h), CLOCK_MAX_HOURS)}
    ${m !== 0 && html`<button type="button" class="btn small ghost" disabled=${disabled} onClick=${() => !disabled && onChange(0)}>${t('clock.reset', 'Back to computer time')}</button>`}
  </div>`;
}

/** The game clock as a run rule (wizard, board): the steppers with what they mean. `value`: the rules. */
export function ClockRule({ value: r, onChange, disabled = false, heading = false }) {
  const m = clockMinutes(r?.clock);
  return html`<div class="stack-s clock-rule">
    ${heading ? html`<h3>${t('clock.title', 'Game clock')}</h3>` : html`<b class="small">${t('clock.title', 'Game clock')}</b>`}
    <span class="small">${clockLabel(m)}</span>
    <${ClockSteppers} value=${m} onChange=${(v) => onChange({ clock: v })} disabled=${disabled} />
    <span class="tiny faint">${t('clock.ruleHint', 'For everyone’s DS games, Ruby/Sapphire/Emerald and Gold/Silver/Crystal – seasons, day and night, events on certain days. Also in the play menu (clock button).')}</span>
  </div>`;
}

/**
 * `value`: the setting now (run rule / this computer's), `started`: what the running game started with, `editable`:
 * this computer may change it (else read-only, `hostName` set it), `onUse(minutes)`: save it and reopen the game
 * (`minutes` unchanged: just reopen – the host changed it meanwhile).
 */
export function ClockMenu({ value, started, editable, hostName = '', onUse, onClose }) {
  const [draft, setDraft] = useState(() => clockMinutes(value));
  const shown = editable ? draft : clockMinutes(value);
  const changed = shown !== clockMinutes(started);
  return html`<div class="cheat-pop clock-pop" role="dialog" aria-label=${t('clock.title', 'Game clock')}>
    <b class="small">${t('clock.title', 'Game clock')}</b>
    <div class="clock-now">
      <span class="clock-time">${clockPreview(shown)}</span>
      <span class="tiny faint">${clockLabel(shown)}</span>
    </div>
    ${editable && html`<${ClockSteppers} value=${draft} onChange=${setDraft} />`}
    <span class="tiny faint">${editable
      ? t('clock.hint', 'Moves the game’s clock forward or back – for seasons, day and night, and events on certain days. It keeps running from there.')
      : hostName ? t('clock.hostSets', '{name} sets the game clock for everyone in this run.', { name: hostName })
        : t('clock.hostSetsAnon', 'The host sets the game clock for everyone in this run.')}</span>
    ${changed && html`<button class="btn small primary" onClick=${() => { onUse(shown); onClose?.(); }}>${editable
      ? t('clock.use', 'Use it – reopens the game where you are')
      : t('clock.reopen', 'Reopen the game with this clock')}</button>`}
  </div>`;
}
