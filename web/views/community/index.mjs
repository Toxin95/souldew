// Community (sidebar entry under Friends, hub-v2 as approved): the title with the Find-players search, the tabs
// Home · Find players · Channels · Rule templates · Archive, and the screens they open (a channel, a lobby, a template,
// a friend's live run, notices). The feed has no tab of its own any more – Home's ticker ("All moments") and its Live
// tile open it, and the bar lights Home while it is open. Signed out it says what the community is and where to
// sign in – rule templates still work, kept on this computer. Before anything else a signed-in player sets the hub up
// once (age band, community rules). Route: #/community?tab=<tab>&… (lib/hubview.mjs TABS).
import { html, useState, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { useApp, Modal, openExternal } from '../../lib/ui.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t, ago } from '../../lib/i18n.mjs';
import { useAccount } from '../../lib/account.mjs';
import { settingsLink } from '../../lib/settingsindex.mjs';
import { hub, useHub, hubTrouble, hubErrorText, refreshHubBadge } from '../../lib/hubapi.mjs';
import { SHOWN_TABS, tabOf, shownTab, setupStep, unreadChannels, jsonParam, legalLinks } from '../../lib/hubview.mjs';
import { HubIcon, HubAvatar, nameOf } from './parts.mjs';
import { HubState, Empty } from './states.mjs';
import { Onboarding } from './onboarding.mjs';
import { HomeTab } from './home.mjs';
import { FeedTab, WatchView } from './feed.mjs';
import { ChannelsTab } from './channels.mjs';
import { PlayersTab } from './players.mjs';
import { TemplatesTab } from './templates.mjs';
import { HofTab } from './hof.mjs';

const TAB_LABEL = () => ({
  home: t('hub.tab.home', 'Home'), feed: t('hub.tab.feed', 'Feed'), channels: t('hub.tab.channels', 'Channels'),
  players: t('hub.tab.players', 'Find players'), templates: t('hub.tab.templates', 'Rule templates'), hof: t('hub.arc.title', 'Archive'),
});

/** Signed out: what the community is and where to sign in. */
function SignedOut() {
  const { navigate } = useApp();
  return html`<div class="panel hb-signedout">
    <div class="hb-signedout-art" aria-hidden="true"><${HubIcon} name="chat" size=${44} /></div>
    <div class="stack">
      <h2>${t('hub.out.title', 'Meet other trainers')}</h2>
      <p class="muted hb-lede">${t('hub.out.text', 'Find partners for a SoulLink, chat with the souldew Discord, see who just made it into the Hall of Fame and pay respects in the Graveyard. All you need is a free souldew account.')}</p>
      <ul class="hb-out-list small">
        <li><${HubIcon} name="search" size=${14} />${t('hub.out.find', 'Find players for tonight – by game, language and playstyle')}</li>
        <li><${HubIcon} name="trophy" size=${14} />${t('hub.out.challenge', 'Take on the weekly challenge')}</li>
        <li><${HubIcon} name="scroll" size=${14} />${t('hub.out.templates', 'Share rule sets – yours work signed out too, under Rule templates')}</li>
      </ul>
      <div class="row"><button type="button" class="btn primary" data-pad-first onClick=${() => navigate('settings', settingsLink('account'))}>${t('hub.out.signIn', 'Sign in under Settings › Account')}</button>
        <button type="button" class="btn ghost" onClick=${() => navigate('community', { tab: 'templates' })}>${t('hub.out.toTemplates', 'Open rule templates')}</button></div>
    </div>
  </div>`;
}

/** What the moderators did with something of mine – the statement of reasons, with the way to appeal. */
const ACTION_LABEL = () => ({
  held: t('hub.nt.held', 'Held for a check'), removed: t('hub.nt.removed', 'Removed'), restored: t('hub.nt.restored', 'Restored'),
  hidden: t('hub.nt.hidden', 'Hidden after reports'), timeout: t('hub.nt.timeout', 'Writing paused'), expired: t('hub.nt.expired', 'Removed – not checked in time'),
  upheld: t('hub.nt.upheld', 'Your report: removed'), rejected: t('hub.nt.rejected', 'Your report: no action'),
});
const KIND_LABEL = () => ({ message: t('hub.nt.kMessage', 'Your message'), comment: t('hub.nt.kComment', 'Your comment'), lobby: t('hub.nt.kLobby', 'Your lobby'), template: t('hub.nt.kTemplate', 'Your rule template'), run: t('hub.nt.kRun', 'Your run'), pin: t('hub.nt.kPin', 'Your pinboard block'), account: t('hub.nt.kAccount', 'Your account'), report: t('hub.nt.kReport', 'Your report') });

export function NoticesDialog({ onClose }) {
  const { toast } = useApp();
  const notices = useHub('/notices');
  const mutes = useHub('/mutes');
  useEffect(() => {
    hub('POST', '/notices/seen').then(refreshHubBadge).catch(() => {});
  }, []);
  const unmute = async (u) => {
    try {
      await hub('DELETE', `/mutes/${encodeURIComponent(u.id)}`);
      mutes.setData((d) => ({ ...d, users: (d?.users || []).filter((x) => x.id !== u.id) }));
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  const labels = ACTION_LABEL();
  const kinds = KIND_LABEL();
  return html`<${Modal} open wide onClose=${onClose} title=${t('hub.nt.title', 'Notices from the mod team')}
    footer=${html`<span class="small muted grow">${t('hub.nt.foot', 'Every decision comes with its reason. Think one was wrong? Appeal it – a different moderator looks again.')}</span>
      <button type="button" class="btn" onClick=${onClose}>${t('common.close', 'Close')}</button>`}>
    <div class="stack-l hb-notices">
      ${notices.loading ? html`<${HubState} />` : notices.error ? html`<${HubState} kind="error" error=${notices.error} onRetry=${notices.reload} />`
        : !(notices.data?.notices || []).length ? html`<${Empty} icon="shield" title=${t('hub.nt.none', 'Nothing here')} text=${t('hub.nt.noneText', 'When a moderator holds, removes or restores something of yours, you see it here with the reason.')} />`
          : html`<ol class="hb-nt-list">${notices.data.notices.map((n) => html`<li class=${`hb-nt ${n.seen ? '' : 'new'}`} key=${n.id}>
            <div class="hb-nt-head"><span class=${`chip hb-nt-act ${n.action}`}>${labels[n.action] || n.action}</span><span class="small muted">${kinds[n.target?.kind] || ''}</span>${n.by && html`<span class="small faint">· ${n.by === 'automatic' ? t('hub.nt.byAuto', 'by the automatic filter') : t('hub.nt.byMod', 'by a moderator')}</span>`}<span class="spacer"></span><time class="small faint" datetime=${n.at}>${ago(Date.parse(n.at))}</time></div>
            ${n.target?.excerpt && html`<p class="hb-nt-excerpt">“${n.target.excerpt}”</p>`}
            <p class="small"><b>${t('hub.nt.reason', 'Reason:')}</b> ${n.reason || n.reason_code || '–'}</p>
            ${n.appeal_url && ['removed', 'hidden', 'timeout', 'expired', 'held', 'rejected'].includes(n.action) && html`<button type="button" class="btn ghost small" onClick=${() => openExternal(n.appeal_url)}><${Icon} name="external" size=${12} />${t('hub.nt.appeal', 'Appeal this decision')}</button>`}
          </li>`)}</ol>`}
      <section class="hb-sec"><div class="pf-head"><h2>${t('hub.nt.muted', 'Muted players')}</h2><span class="pf-rule"></span></div>
        ${(mutes.data?.users || []).length ? html`<div class="hb-mutes">${mutes.data.users.map((u) => html`<div class="hb-mute-row" key=${u.id}><${HubAvatar} user=${u} size=${24} /><span class="grow">${nameOf(u)}</span>
            <button type="button" class="btn ghost small" onClick=${() => unmute(u)}>${t('hub.unmute', 'Unmute')}</button></div>`)}</div>`
          : html`<p class="small muted">${t('hub.nt.noMutes', 'You haven’t muted anybody. Muting hides someone’s messages for you only – they aren’t told.')}</p>`}
      </section>
    </div>
  <//>`;
}

/** The Find-players search in the title row (the Find players tab has its own, big one). "/" focuses it. */
function TitleSearch() {
  const { navigate } = useApp();
  const ref = useRef(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      ref.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return html`<form class="hb-qs" role="search" onSubmit=${(e) => { e.preventDefault(); navigate('community', { tab: 'players', q: q.trim() || undefined }); }}>
    <${HubIcon} name="search" size=${14} />
    <input ref=${ref} type="search" value=${q} onInput=${(e) => setQ(e.target.value)} placeholder=${t('hub.qs.placeholder', 'Find players – “Emerald SoulLink, German, tonight”')} aria-label=${t('hub.qs.label', 'Find players')} />
    <span class="kbd" aria-hidden="true">/</span></form>`;
}

/** Imprint, privacy, terms, rules and the notice form – reachable from every Community page (§ 5 DDG, DSA Art. 11, 12, 16). */
export function LegalLinks() {
  const L = legalLinks();
  const items = [['imprint', t('hub.legal.imprint', 'Imprint')], ['privacy', t('hub.legal.privacy', 'Privacy')], ['terms', t('hub.legal.terms', 'Terms of use')],
    ['rules', t('hub.legal.rules', 'Hub rules')], ['notice', t('hub.legal.notice', 'Report illegal content')]];
  return html`<nav class="hb-legal small faint" aria-label=${t('hub.legal.label', 'Legal')}>
    ${items.map(([k, label], i) => html`${i ? html`<span aria-hidden="true">·</span>` : ''}<button type="button" class="hb-more" onClick=${() => openExternal(L[k])}>${label}</button>`)}
    <span aria-hidden="true">·</span><span>${t('hub.legal.contact', 'Contact: {mail}', { mail: 'support@souldew.app' })}</span></nav>`;
}

export function CommunityView() {
  const { route, navigate } = useApp();
  const acct = useAccount();
  const p = route.params || {};
  const tab = tabOf(p.tab);
  const signedIn = !!acct.session?.signedIn;
  const me = useHub('/me', { enabled: signedIn });
  const ready = signedIn && me.data && !setupStep(me.data.settings);
  const channels = useHub('/channels', { enabled: !!ready, every: 30000 });
  const [notices, setNotices] = useState(false);
  const go = (next, extra = {}) => navigate('community', { tab: next, ...extra });
  const labels = TAB_LABEL();
  const unread = unreadChannels(channels.data?.channels);
  // Discord chat channels only while the server lists any (the bridge can be switched off server-side: then only lfg)
  const hasChat = (channels.data?.channels || []).some((c) => c.kind !== 'lfg');
  const shownTabs = SHOWN_TABS.filter((id) => id !== 'channels' || hasChat);
  const lit = tab === 'channels' && channels.data && !hasChat ? 'home' : shownTab(tab);
  const unseen = Math.max(0, Number(me.data?.notices_unseen) || 0);

  const head = html`<div class="hb-top">
    <h1>${t('nav.community', 'Community')}</h1>
    ${ready && html`<button type="button" class=${`btn ghost small hb-notices-btn ${unseen ? 'has' : ''}`} onClick=${() => setNotices(true)}
      aria-label=${unseen ? t('hub.nt.openN', 'Notices from the mod team – {n} new', { n: unseen }) : t('hub.nt.open', 'Notices from the mod team')}
      title=${t('hub.nt.open', 'Notices from the mod team')}><${HubIcon} name="shield" size=${14} />${unseen > 0 && html`<span class="hb-unread">${unseen}</span>`}</button>`}
    ${tab !== 'players' && (ready || !signedIn) && html`<${TitleSearch} />`}
  </div>`;
  const tabs = html`<div class="tabs hb-tabs" role="tablist" aria-label=${t('nav.community', 'Community')} data-pad-tabs>
    ${shownTabs.map((id) => html`<button type="button" role="tab" key=${id} class=${id === lit ? 'on' : ''} aria-selected=${id === lit} tabindex=${id === lit ? 0 : -1}
      onClick=${() => go(id)}>${labels[id]}${id === 'channels' && unread > 0 && html`<span class="count">${unread}</span>`}</button>`)}
  </div>`;

  let body;
  if (!acct.known) body = html`<${HubState} />`;
  else if (!signedIn) body = tab === 'templates' ? html`<${TemplatesTab} params=${p} signedIn=${false} me=${null} />` : html`<${SignedOut} />`;
  else if (me.error && !me.data) body = html`<${HubState} kind=${hubTrouble(me.error) === 'offline' ? 'offline' : 'error'} error=${me.error} onRetry=${me.reload} />`;
  else if (!me.data) body = html`<${HubState} />`; // loading – also the moment right after signing in, before the first answer
  else if (setupStep(me.data.settings) || p.setup === '1') {
    return html`<div class="community hb-page">${head}<${Onboarding} me=${me.data} onDone=${(next) => { me.setData(next); if (p.setup) navigate('community', { tab }); }} /><${LegalLinks} /></div>`;
  } else {
    const hubMe = me.data;
    const props = { params: p, me: hubMe, signedIn, channels, go };
    if (p.watch) body = html`<${WatchView} userId=${p.watch} onBack=${() => go(tab)} />`;
    else if (tab === 'feed') body = html`<nav class="pf-crumbs small hb-crumbs"><button type="button" class="hb-more" onClick=${() => go('home')}>${labels.home}</button><span aria-hidden="true">›</span><span>${t('hub.tk.allMoments', 'All moments')}</span></nav><${FeedTab} ...${props} />`;
    else if (tab === 'channels' && (hasChat || !channels.data)) body = html`<${ChannelsTab} ...${props} />`;
    else if (tab === 'players') body = html`<${PlayersTab} ...${props} prefill=${jsonParam(p.prefill)} />`;
    else if (tab === 'templates') body = html`<${TemplatesTab} ...${props} />`;
    else if (tab === 'hof') body = html`<${HofTab} ...${props} />`;
    else body = html`<${HomeTab} ...${props} />`;
  }
  return html`<div class=${`community hb-page hb-tab-${tab}`}>
    ${head}${tabs}
    <div class="hb-body" role="tabpanel" aria-label=${labels[tab]}>${body}</div>
    <${LegalLinks} />
    ${notices && html`<${NoticesDialog} onClose=${() => { setNotices(false); me.reload(); }} />`}
  </div>`;
}
