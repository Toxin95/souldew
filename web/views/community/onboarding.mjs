// Community – setting up once (docs/HUB.md §0/§1): how old you are (13–15, 16 or older; under 13 the community isn't
// for you yet – said kindly, nothing stored at the service; this computer only remembers the time of that answer for
// 24 hours, so the question doesn't simply come back with another answer – lib/hubview.mjs under13Until), the community
// rules (accepted with a tick, the full page one click away; a newer version of the terms asks again – DSA Art. 14(2)),
// and – for writing in the channels – linking Discord. Reading never needs Discord.
import { html, useState } from '/vendor/htm-preact.mjs';
import { useApp, openExternal } from '../../lib/ui.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t, currentLang } from '../../lib/i18n.mjs';
import { settingsLink } from '../../lib/settingsindex.mjs';
import { hub, hubCode, hubErrorText } from '../../lib/hubapi.mjs';
import { setupStep, rulesUrl, termsUrl, under13Until, lockUnder13 } from '../../lib/hubview.mjs';
import { HubIcon } from './parts.mjs';

/** "tomorrow, 14:05" – when the age question comes back after "Under 13". */
function untilText(ms) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString(currentLang(), { hour: '2-digit', minute: '2-digit' });
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return d.toDateString() === tomorrow.toDateString() ? t('hub.ob.tomorrowAt', 'tomorrow, {time}', { time }) : time;
}

function Steps({ at }) {
  const steps = [['age', t('hub.ob.stepAge', 'Your age')], ['rules', t('hub.ob.stepRules', 'Community rules')], ['discord', t('hub.ob.stepDiscord', 'Discord')]];
  const i = steps.findIndex(([id]) => id === at);
  return html`<ol class="hb-steps" aria-label=${t('hub.ob.steps', 'Setting up')}>${steps.map(([id, label], n) => html`<li class=${n < i ? 'done' : n === i ? 'on' : ''} aria-current=${n === i ? 'step' : undefined}>
    <span class="hb-step-dot">${n < i ? html`<${Icon} name="check" size=${10} />` : n + 1}</span>${label}</li>`)}</ol>`;
}

export function Onboarding({ me, onDone }) {
  const { navigate } = useApp();
  const [step, setStep] = useState(() => setupStep(me?.settings) || 'discord');
  // "Under 13" picked on this computer within the last 24 hours: the friendly page, not the question (S13)
  const [refused, setRefused] = useState(() => (setupStep(me?.settings) === 'age' ? under13Until() : null) != null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [state, setState] = useState(me);

  const put = async (body) => {
    setBusy(true);
    setErr(null);
    try {
      const next = await hub('PUT', '/me', body);
      setState(next);
      return next;
    } catch (e) {
      if (hubCode(e) === 'age_refused') { lockUnder13(); setRefused(true); return null; }
      // the terms changed between showing and accepting them: fetch the new version, say so, keep the tick off
      if (hubCode(e) === 'terms_outdated') {
        setAgree(false);
        hub('GET', '/me').then((fresh) => { if (fresh) setState(fresh); }).catch(() => {});
      }
      setErr(hubErrorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const age = async (band) => {
    if (band === 'under_13') {
      // nothing is stored (the service answers age_refused); the page says it kindly either way
      await put({ age_band: 'under_13' }).catch(() => {});
      lockUnder13();
      setRefused(true);
      return;
    }
    const next = await put({ age_band: band });
    if (next) setStep(next.settings?.rules_accepted ? (next.discord_linked ? null : 'discord') : 'rules');
  };
  const accept = async () => {
    // the terms version the service named (GET /v1/hub/me) – stored with the acceptance (Z3)
    const next = await put({ accept_rules: true, terms_version: state?.terms?.version });
    if (!next) return;
    if (next.discord_linked) onDone?.(next);
    else setStep('discord');
  };

  if (refused) {
    const until = under13Until();
    return html`<div class="panel hb-onboard hb-refused" role="status">
      <div class="hb-ob-art" aria-hidden="true"><${HubIcon} name="heart" size=${40} /></div>
      <div class="stack"><h2>${t('hub.ob.youngTitle', 'The community is for trainers 13 and up')}</h2>
        <p class="muted hb-lede">${t('hub.ob.youngText', 'Chats and lobbies with strangers aren’t for under-13s yet. Everything else in souldew is yours – your runs, SoulLinks with friends you know, your library and your trophies.')}</p>
        ${until && html`<p class="small muted">${t('hub.ob.youngLock', 'Picked this by mistake? The age question is back on this computer from {time}.', { time: untilText(until) })}</p>`}
        <div class="row"><button type="button" class="btn primary" data-pad-first onClick=${() => navigate('library')}>${t('hub.ob.toLibrary', 'Back to my library')}</button></div></div>
    </div>`;
  }

  return html`<div class="panel hb-onboard">
    <${Steps} at=${step || 'discord'} />
    ${step === 'age' && html`<div class="stack-l">
      <div class="stack-s"><h2>${t('hub.ob.ageTitle', 'Welcome to the community')}</h2>
        <p class="muted hb-lede">${t('hub.ob.ageText', 'First, how old are you? It decides what you can share publicly – nothing else. We don’t ask for a birthday.')}</p></div>
      <div class="hb-age" role="group" aria-label=${t('hub.ob.ageLabel', 'Your age')}>
        <button type="button" class="hb-age-btn" disabled=${busy} data-pad-first onClick=${() => age('13_15')}><b>${t('hub.ob.age1315', '13 – 15')}</b><span class="small muted">${t('hub.ob.age1315Hint', 'Comments, pinboard, lobbies and channels; nothing public, and no run chronicle, feed or live watching – under 16 those would need your parents’ OK')}</span></button>
        <button type="button" class="hb-age-btn" disabled=${busy} onClick=${() => age('16_plus')}><b>${t('hub.ob.age16', '16 or older')}</b><span class="small muted">${t('hub.ob.age16Hint', 'You choose what’s public')}</span></button>
        <button type="button" class="hb-age-btn quiet" disabled=${busy} onClick=${() => age('under_13')}><b>${t('hub.ob.ageUnder', 'Under 13')}</b></button>
      </div></div>`}
    ${step === 'rules' && html`<div class="stack-l">
      ${state?.terms?.update && html`<p class="notice small" role="status">${t('hub.ob.termsChanged', 'The terms of use or the rules have changed. Please read them and accept the new version to keep posting.')}</p>`}
      <div class="stack-s"><h2>${t('hub.ob.rulesTitle', 'A few rules, so it stays fun')}</h2>
        <p class="muted hb-lede">${t('hub.ob.rulesText', 'The channels are shared with the souldew Discord and the same mod team looks after both.')}</p></div>
      <ul class="hb-rules-short">
        <li><${HubIcon} name="heart" size=${14} />${t('hub.ob.r1', 'Be kind. No bullying, slurs or hate – also not “as a joke”.')}</li>
        <li><${HubIcon} name="lock" size=${14} />${t('hub.ob.r2', 'Keep personal info private – yours and everybody else’s.')}</li>
        <li><${HubIcon} name="shield" size=${14} />${t('hub.ob.r3', 'No ROM links, no piracy, no sexual or violent content.')}</li>
        <li><${HubIcon} name="hourglass" size=${14} />${t('hub.ob.r4', 'New here? Links and pictures unlock after your first 7 days.')}</li>
        <li><${HubIcon} name="flag" size=${14} />${t('hub.ob.r5', 'See something wrong? Report it – the person never learns who did.')}</li>
      </ul>
      <div class="row wrap"><button type="button" class="btn ghost small hb-rules-link" onClick=${() => openExternal(rulesUrl())}><${Icon} name="external" size=${12} />${t('hub.ob.readAll', 'Read the full community rules')}</button>
        <button type="button" class="btn ghost small hb-rules-link" onClick=${() => openExternal(termsUrl())}><${Icon} name="external" size=${12} />${t('hub.ob.readTerms', 'Read the terms of use')}</button></div>
      <label class="hb-agree"><input type="checkbox" checked=${agree} data-pad-first onChange=${(e) => setAgree(e.target.checked)} />
        <span>${t('hub.ob.agreeTerms', 'I’ve read the terms of use and the community rules and accept them.')}</span></label>
      <div class="row"><button type="button" class="btn primary" disabled=${!agree || busy} onClick=${accept}>${t('hub.ob.join', 'Join the community')}</button></div>
    </div>`}
    ${(step === 'discord' || !step) && html`<div class="stack-l">
      <div class="stack-s"><h2>${t('hub.ob.discordTitle', 'One more thing for the channels')}</h2>
        <p class="muted hb-lede">${t('hub.ob.discordText2', 'Messages you write show up on the souldew Discord under your souldew name and picture, so posting needs your Discord account linked. Reading, lobbies and everything else work without it.')}</p></div>
      <div class="row"><button type="button" class="btn primary" data-pad-first onClick=${() => navigate('settings', settingsLink('account'))}><${Icon} name="discord" size=${14} />${t('hub.ob.linkDiscord', 'Link Discord under Settings › Account')}</button>
        <button type="button" class="btn ghost" onClick=${() => onDone?.(state)}>${t('hub.ob.later', 'Later – take me in')}</button></div>
    </div>`}
    ${err && html`<p class="warning small" role="alert">${err}</p>`}
  </div>`;
}
