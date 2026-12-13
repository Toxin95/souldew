// Settings › Online: sharing your screen with the other players, Discord live runs, "Show what I'm playing on Discord"
// (lib/discordactivity.mjs), the anonymous "playing now" count and the daily usage statistics (an opt-in, off by
// default – server/lib/usage.mjs), the stream overlays' coffee hint.
import { html } from '/vendor/htm-preact.mjs';
import { t, currentLang } from '../../lib/i18n.mjs';
import { api } from '../../lib/api.mjs';
import { openExternal } from '../../lib/ui.mjs';
import { LINKS } from '../../lib/links.mjs';
import { LiveRunsSettings } from '../liveshare.mjs';
import { Item, Group, Check, Elsewhere } from './parts.mjs';

export function OnlineSection({ cfg, save, toast, reloadStatus }) {
  const more = html`<a href=${LINKS.privacy} onClick=${(e) => { e.preventDefault(); e.stopPropagation(); openExternal(currentLang() === 'de' ? LINKS.privacy : LINKS.privacyDocs); }}>${t('set.presenceMore', 'What exactly is sent')}</a>`;
  const coffee = async (on) => {
    try {
      await api.post('/api/stream', { coffee: on });
      reloadStatus?.();
    } catch {
      toast({ kind: 'warn', title: t('set.saveFailed', 'Couldn’t save the setting') });
    }
  };
  return html`
    <${Group} title=${t('set.withPlayers', 'With the other players')}>
      <${Item} id="share-screen"><${Check} checked=${cfg.shareScreen !== false} onChange=${(v) => save({ shareScreen: v })}
        label=${t('set.shareScreenAll', 'Share my screen with the other players')}
        hint=${t('set.shareScreenHint', 'While you play, the others see your game small in a corner. It is only sent while someone is watching.')} /><//>
      <${Elsewhere} icon="signal">${t('set.connElsewhere', 'Invite codes, relays and who is online:')} <a href="#/link">${t('nav.link', 'Connection')}</a><//>
    <//>
    <${Group} title="Discord"><${Item} id="discord"><${LiveRunsSettings} /><//>
      <${Item} id="discord-activity"><${Check} checked=${cfg.discordActivity !== false} onChange=${(v) => save({ discordActivity: v })}
        label=${t('set.discordActivity', 'Show what I’m playing on Discord')}
        hint=${t('set.discordActivityHint', 'Your Discord status says “Playing souldew” with the game, the mode, your badges and how long you’ve been playing – through the Discord app on this computer. Never invite codes, file paths or the other players’ names.')} />
        <${Check} checked=${cfg.discordArea !== false} disabled=${cfg.discordActivity === false} onChange=${(v) => save({ discordArea: v })}
          label=${t('set.discordArea', 'Show the area')} hint=${t('set.discordAreaHint', 'Where you are in the game, like “Route 104”.')} /><//>
      <${Item} id="presence"><label class="check"><input type="checkbox" checked=${cfg.presence !== false} onChange=${(e) => save({ presence: e.target.checked })} /><span>${t('set.presence', 'Count me in “playing now” (anonymous)')}
        <span class="hint">${t('set.presenceHint3', 'Only while a game runs: system, mode (solo, Nuzlocke, SoulLink or Play together) and app version with a random id, for the player count on the souldew Discord – no name, no game, no IP stored, no id that stays.')}
          ${' '}${more}</span></span></label><//>
      <${Item} id="usage-count"><label class="check"><input type="checkbox" checked=${cfg.usageCount !== false} onChange=${(e) => save({ usageCount: e.target.checked })} /><span>${t('set.usageCount', 'Help with anonymous daily usage statistics')}
        <span class="hint">${t('set.usageCountHint', 'On unless you switch it off. Once a day: “souldew was used today” with the version, the system, the week of first use and on how many recent days it ran – for the team’s statistics. To count those days, souldew keeps a small list of dates on this computer; switching off deletes it. No name, no game, no IP stored, no id that stays.')}
          ${' '}${more}</span></span></label><//>
    <//>
    <${Group} title=${t('nav.stream', 'Stream')}>
      <${Item} id="coffee-pop"><${Check} checked=${cfg.stream?.coffee !== false} onChange=${coffee}
        label=${t('set.coffeePop', 'Coffee hint on legendary encounters in stream overlays')}
        hint=${t('set.coffeePopHint', 'Now and then a cheeky toast about the legendary pops up in your Alerts overlay, with the coffee link.')} /><//>
      <${Elsewhere} icon="stream">${t('set.streamElsewhere', 'Streamer mode, OBS overlays and their links:')} <a href="#/stream">${t('nav.stream', 'Stream')}</a><//>
    <//>`;
}
