// Community – the quiet states every hub screen shares: loading, offline, a problem (with Try again), an empty list.
import { html } from '/vendor/htm-preact.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t } from '../../lib/i18n.mjs';
import { hubTrouble, hubErrorText } from '../../lib/hubapi.mjs';
import { HubIcon } from './parts.mjs';

/** Loading, offline, a problem: one quiet panel with a way on. */
export function HubState({ kind = 'loading', error = null, onRetry, children }) {
  if (kind === 'loading') return html`<div class="hb-state" role="status" aria-live="polite"><span class="hb-spin" aria-hidden="true"></span><span class="muted">${t('common.loading', 'Loading …')}</span></div>`;
  const offline = kind === 'offline' || hubTrouble(error) === 'offline';
  return html`<div class=${`panel empty-state hb-state-box ${offline ? 'offline' : ''}`} role=${offline ? 'status' : 'alert'}>
    <${Icon} name=${offline ? 'signal' : 'help'} size=${40} />
    <h2>${offline ? t('hub.offlineTitle', 'You’re offline') : kind === 'empty' ? children : t('hub.errorTitle', 'This didn’t load')}</h2>
    ${kind !== 'empty' && html`<p class="muted">${offline ? t('hub.offlineText', 'The community needs the internet. Your runs and games work as always.') : hubErrorText(error)}</p>`}
    ${onRetry && html`<button type="button" class="btn" onClick=${onRetry}>${t('hub.retry', 'Try again')}</button>`}
  </div>`;
}

/** An empty list – said kindly, with what would fill it. */
export const Empty = ({ icon = 'tiles', title, text, children }) => html`<div class="hb-empty">
  <${HubIcon} name=${icon} size=${28} /><b>${title}</b>${text && html`<p class="small muted">${text}</p>`}${children}</div>`;

