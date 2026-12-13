// "Enjoying souldew?" – the one-time, polite ask for a GitHub star (when: shared/starask.mjs). Two answers of equal
// weight in tone: "Star on GitHub" opens the repository in the browser, "Maybe later" just closes. Either way – and with
// ×, Esc or a click on the backdrop – it is never shown again by itself. Help keeps a quiet button to the repository.
// Nothing about the answer is sent or counted.
import { html } from '/vendor/htm-preact.mjs';
import { t } from '../lib/i18n.mjs';
import { Modal, openExternal } from '../lib/ui.mjs';
import { Icon } from '../lib/icons.mjs';
import { LINKS } from '../lib/links.mjs';

/** The repository – the only address this dialog opens. */
export const STAR_URL = LINKS.github;

/** Opens the repository (the desktop shell's safe external-link path, a new tab in the browser). */
export const openStarPage = () => openExternal(STAR_URL);

export function StarAsk({ open, onClose }) {
  if (!open) return null;
  const star = () => {
    openStarPage();
    onClose?.();
  };
  return html`<${Modal} open=${open} onClose=${onClose} className="star-ask" title=${t('star.title', 'Enjoying souldew?')}
    footer=${html`<button type="button" class="btn ghost" onClick=${() => onClose?.()}>${t('star.later', 'Maybe later')}</button>
      <button type="button" class="btn primary" onClick=${star}><span class="star-ask-btnicon"><${Icon} name="star" size=${14} /></span>${t('star.go', 'Star on GitHub')}</button>`}>
    <div class="star-ask-body">
      <span class="star-ask-icon" aria-hidden="true"><${Icon} name="star" size=${32} /></span>
      <p>${t('star.text', 'souldew is free and open source. A star on GitHub helps other players find it – it takes one click.')}</p>
    </div>
  <//>`;
}
