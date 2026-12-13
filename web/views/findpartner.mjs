// "No partner yet? Find one in the Community" – a small secondary action where a player is about to start a SoulLink
// without a partner (the new-run wizard's "Who plays", the Friends page with no friends yet). It opens Community › Find
// players with "Open a lobby" already filled in from where it was opened – game, seats, mode, rules (web/lib/lfg.mjs
// lobbyPrefill). The lobby form shows it all before anything is posted; a lobby of a player with a linked Discord account
// is mirrored to the souldew Discord's partner channel by the bot (souldew-accounts docs/HUB.md §6). Signed out it offers
// the sign-in instead.
import { html } from '/vendor/htm-preact.mjs';
import { t, currentLang } from '../lib/i18n.mjs';
import { Icon } from '../lib/icons.mjs';
import { useApp } from '../lib/ui.mjs';
import { useAccount } from '../lib/account.mjs';
import { settingsLink } from '../lib/settingsindex.mjs';
import { lobbyPrefill } from '../lib/lfg.mjs';

/**
 * The small secondary action: "No partner yet? Find one in the Community" (signed in) or "… Sign in to find one"
 * (signed out). Props are the lobby form's prefill: game (its name), gameId, partners (how many wanted), mode, rules
 * (a line of text).
 */
export function FindPartnerLink({ game, gameId, partners, mode, rules, class: cls = '' }) {
  const { navigate } = useApp();
  const acct = useAccount();
  // (until the saved sign-in is read, "signed out" isn't final – no "Sign in to find one" for a moment at start)
  if (!acct.known) return null;
  const on = !!acct.session?.signedIn;
  const open = (e) => {
    e.preventDefault();
    navigate('community', { tab: 'players', open: true, prefill: lobbyPrefill({ game, gameId, partners, mode, rules, lang: currentLang() }) });
  };
  return html`<p class=${`small muted lfg-link ${cls}`}>
    <${Icon} name="friends" size=${13} />
    <span>${t('lfg.noPartner', 'No partner yet?')}</span>
    ${on ? html`<a href="#" onClick=${open}>${t('hub.fp.findOne', 'Find one in the Community')}</a>`
      : html`<a href="#" onClick=${(e) => { e.preventDefault(); navigate('settings', settingsLink('account')); }}>${t('hub.fp.signIn', 'Sign in to find one in the Community')}</a>`}
  </p>`;
}
