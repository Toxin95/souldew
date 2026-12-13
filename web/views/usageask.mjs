// "Help us count souldew players?" – the one-time question for the anonymous daily usage statistics (when and the rules:
// shared/usageask.mjs). "Yes, count me in" is the highlighted button and has the focus (Enter answers yes); "No thanks"
// is the quiet one next to it – still a real, readable button. Closing it (×, Esc, backdrop) is no answer.
import { html, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { t } from '../lib/i18n.mjs';
import { Modal } from '../lib/ui.mjs';
import { Icon } from '../lib/icons.mjs';

export function UsageAsk({ open, onYes, onNo, onClose }) {
  const yes = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    // the dialog focuses its first control (the ×) – the answer most people want gets the focus instead
    const id = setTimeout(() => yes.current?.focus(), 0);
    return () => clearTimeout(id);
  }, [open]);
  if (!open) return null;
  return html`<${Modal} open=${open} onClose=${onClose} className="usage-ask" title=${t('usageAsk.title', 'Help us count souldew players?')}
    footer=${html`<button type="button" class="btn ghost usage-ask-no" onClick=${() => onNo?.()}>${t('usageAsk.no', 'No thanks')}</button>
      <button type="button" class="btn primary usage-ask-yes" ref=${yes} autofocus onClick=${() => onYes?.()}>${t('usageAsk.yes', 'Yes, count me in')}</button>`}>
    <div class="usage-ask-body">
      <span class="usage-ask-icon" aria-hidden="true"><${Icon} name="heart" size=${30} /></span>
      <div class="usage-ask-text">
        <p>${t('usageAsk.text', 'souldew is free – knowing how many people play it helps us decide what to build next.')}</p>
        <p class="usage-ask-small">${t('usageAsk.small', 'Once a day the app sends an anonymous “souldew was used today” with the version and system – no name, no games, no IP. For that, souldew keeps a list of the days it ran on this computer. You can change this any time in Settings › Online.')}</p>
      </div>
    </div>
  <//>`;
}
