// "Which player are you?" – asked once when the open run doesn't know which of its players plays on this computer
// (ticket #58: a run folder copied to a new computer; souldew guessed the first player and showed another player's
// save). The player another computer played the run as is offered first. The choice is kept with the run (web/app.mjs
// setMe → the page's storage and the run folder) and can be changed later under Connection › "Who are you".
import { html } from '/vendor/htm-preact.mjs';
import { Modal } from '../lib/ui.mjs';
import { t } from '../lib/i18n.mjs';
import { slotsOf } from '/shared/slots.mjs';
import { likelySlotIn } from '../lib/restart.mjs';

/** manifest: the run to ask for (null: closed); doc: its live document, if open (the names the players gave themselves). */
export function WhoAmI({ manifest, doc, onPick, onClose }) {
  const slots = manifest ? slotsOf(manifest) : [];
  const name = (s) => doc?.get?.(`player:${s}`)?.name || manifest?.players?.[s]?.name || s.toUpperCase();
  const likely = manifest ? likelySlotIn(manifest) : null;
  const before = manifest?.me?.others?.[0]?.slot || null;
  return html`<${Modal} open=${!!manifest && slots.length > 1} onClose=${onClose} title=${t('who.title', 'Which player are you?')}>
    <p class="muted">${t('who.text', 'souldew doesn’t know yet which player of “{run}” plays on this computer – for example because the run was copied here from another computer. Pick yours: souldew then shows your game and records catches and deaths for you.', { run: manifest?.name || '' })}</p>
    ${before && html`<p class="small muted">${t('who.before', 'On the other computer this run was played as {name}.', { name: name(before) })}</p>`}
    <div class="row who-pick">
      ${slots.map((s) => html`<button type="button" class=${`btn ${s === likely ? 'primary' : ''}`} onClick=${() => onPick(s)}>${name(s)}</button>`)}
    </div>
    <p class="small faint">${t('who.later', 'You can change it later under Connection › “Who are you on this computer?”.')}</p>
  <//>`;
}
