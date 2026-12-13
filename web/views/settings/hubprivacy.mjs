// Settings › Account › Community: what the Community Hub shows of you (souldew-accounts docs/HUB.md §1) – the run
// chronicle, the friends' feed, watching your live run, the profile wall and pinboard, the public profile page – and the age band
// you gave when you set the community up. Everything is off or friends-only until you change it. Under 16 nothing can
// be public: those choices stay visible, switched off, with the reason next to them – never just missing.
import { html, useState } from '/vendor/htm-preact.mjs';
import { t } from '../../lib/i18n.mjs';
import { Icon } from '../../lib/icons.mjs';
import { useApp, copy } from '../../lib/ui.mjs';
import { useHub, hub, hubErrorText, hubTrouble } from '../../lib/hubapi.mjs';
import { HubIcon } from '../community/parts.mjs';
import { Check } from './parts.mjs';

/** The age band in words. */
export const ageBandText = (band) => (band === '13_15' ? t('hub.set.age1315', '13–15') : band === '16_plus' ? t('hub.set.age16', '16 or older') : '');

/** The change to send for one setting – null for what the age band doesn't allow (the service would refuse it too). */
export function hubPatch(settings, key, value) {
  if (settings?.age_band === '13_15' && ((key === 'chronicle' || key === 'wall' || key === 'live_watch' || key === 'pinboard') && value === 'public' || key === 'public_profile' && value === true)) return null;
  // Art. 8 GDPR: under 16 the consent-based features stay off (the service refuses them with age_consent)
  if (settings?.age_band === '13_15' && ((key === 'chronicle' || key === 'live_watch') && value !== 'off' || key === 'feed' && value === true)) return null;
  return { [key]: value };
}

export function HubPrivacy() {
  const { toast, navigate } = useApp();
  const me = useHub('/me');
  const [busy, setBusy] = useState(false);
  const s = me.data?.settings;
  const young = s?.age_band === '13_15';
  const set = async (key, value) => {
    const body = hubPatch(s, key, value);
    if (!body) return;
    setBusy(true);
    // shown at once, put back if the service says no
    const before = me.data;
    me.setData((d) => ({ ...d, settings: { ...d.settings, ...body } }));
    try {
      me.setData(await hub('PUT', '/me', body));
    } catch (e) {
      me.setData(before);
      toast({ kind: 'death', title: t('set.saveFailed', 'Couldn’t save the setting'), text: hubErrorText(e) });
    }
    setBusy(false);
  };
  if (me.loading && !me.data) return html`<p class="muted small">${t('common.loading', 'Loading …')}</p>`;
  const trouble = me.error ? hubTrouble(me.error) : null;
  if (trouble) return html`<p class="small muted" role="status">${hubErrorText(me.error)}</p>`;
  if (!s) return null;
  if (!s.age_band || !s.rules_accepted) {
    return html`<div class="stack">
      <p class="small muted">${t('hub.set.notSetUp', 'You haven’t set up the Community yet. Until you do, nothing about you or your runs is shown there.')}</p>
      <div><button class="btn small" onClick=${() => navigate('community')}><${Icon} name="friends" size=${14} />${t('hub.set.setUp', 'Set up the Community')}</button></div>
    </div>`;
  }
  const from16 = t('hub.set.from16', 'From 16 – under 16 this stays with friends.');
  const vis = (key, options) => html`<select value=${s[key]} disabled=${busy} onChange=${(e) => set(key, e.target.value)}>
    ${options.map(([v, label, locked]) => html`<option value=${v} disabled=${locked}>${label}${locked ? ` (${t('hub.set.from16Short', 'from 16')})` : ''}</option>`)}</select>`;
  const url = me.data.profile_url;
  return html`<div class="stack">
    <p class="small muted">${t('hub.set.intro', 'What the Community shows of you. Everything is off or friends-only until you change it here.')}</p>
    <div class="grid-2">
      <label class="field"><span>${t('hub.set.chronicle', 'My run chronicle')}</span>
        ${vis('chronicle', [['off', t('hub.set.off', 'Off')], ['friends', t('hub.set.friends', 'My friends')], ['public', t('hub.set.everyone', 'Everyone')]].map((o) => [...o, young && o[0] !== 'off']))}
        <span class="hint">${s.chronicle === 'off' ? t('hub.set.chronicleOffHint', 'Your runs stay on this computer. Switch it on to keep a chronicle of finished runs – game, result, badges, deaths, play time and your team. Never saves, ROMs or file names.')
          : s.chronicle === 'public' ? t('hub.set.chroniclePublicHint', 'Everyone sees your finished runs – and moments of open runs in the community’s Right now: a new badge, a Pokémon of level 20 or more that died. Never saves, ROMs or file names.')
          : t('hub.set.chronicleHint', 'A finished run is added by itself – game, result, badges, deaths, play time and your team. Never saves, ROMs or file names.')}</span></label>
      <label class="field"><span>${t('hub.set.wall', 'Comments on my profile')}</span>
        ${vis('wall', [['off', t('hub.set.wallOff', 'Nobody')], ['friends', t('hub.set.friends', 'My friends')], ['public', t('hub.set.everyone', 'Everyone')]].map((o) => [...o, young && o[0] === 'public']))}
        <span class="hint">${t('hub.set.wallHint', 'You can delete any comment on your profile, and report or block who wrote it.')}</span></label>
      <label class="field"><span>${t('hub.set.pinboard', 'My pinboard')}</span>
        ${vis('pinboard', [['off', t('hub.set.onlyMe', 'Only me')], ['friends', t('hub.set.friends', 'My friends')], ['public', t('hub.set.everyone', 'Everyone')]].map((o) => [...o, young && o[0] === 'public']))}
        <span class="hint">${t('hub.set.pinboardHint', 'Text, ASCII art, pictures and GIFs you pin to your profile. “Everyone” needs your profile to be visible to everyone.')}</span></label>
    </div>
    <${Check} checked=${s.feed} disabled=${busy || young || s.chronicle === 'off'} onChange=${(v) => set('feed', v)}
      label=${t('hub.set.feed', 'Show my runs and badges in my friends’ feed')}
      hint=${s.chronicle === 'off' ? t('hub.set.needsChronicle', 'Needs the run chronicle.') : t('hub.set.feedHint', 'A new badge, a won or lost run. Friends can react and comment.')} />
    <label class="field"><span>${t('hub.set.liveWho', 'Who may watch my run live')}</span>
      ${vis('live_watch', [['off', t('hub.set.wallOff', 'Nobody')], ['friends', t('hub.set.friends', 'My friends')], ['public', t('hub.set.everyone', 'Everyone')]].map((o) => [...o, young && o[0] !== 'off']))}
      <span class="hint">${t('hub.set.liveHint', 'While a run is open: its team, badges, deaths and the area you’re in, every few seconds – no picture, no sound. Gone as soon as you close the run.')}
        ${s.live_watch === 'public' ? ` ${t('hub.set.livePublicHint', 'Everyone: listed under Live now in the Community, with how many are watching (a number, never who).')}` : ''}</span></label>
    <${Check} checked=${s.public_profile} disabled=${busy || young} onChange=${(v) => set('public_profile', v)}
      label=${t('hub.set.publicProfile', 'Public profile page on souldew.app')}
      hint=${young ? from16 : t('hub.set.publicProfileHint', 'Your name, picture, showcase and – if they’re public – your chronicle and wall, for anyone with the link.')} />
    ${url && html`<div class="row"><code class="small grow">${url}</code>
      <button class="btn small" onClick=${() => { copy(url); toast({ kind: 'ok', title: t('common.copied', 'Copied'), text: url }); }}><${HubIcon} name="copy" size=${14} />${t('hub.set.copyLink', 'Copy link')}</button></div>`}
    <p class="small muted">${t('hub.set.ageBand', 'Age you gave: {band}', { band: ageBandText(s.age_band) })}${young ? ` · ${t('hub.set.youngNote2', 'Under 16 nothing about you is public, and the run chronicle, the feed and live watching aren’t offered – they would need your parents’ consent.')}` : ''}</p>
  </div>`;
}
