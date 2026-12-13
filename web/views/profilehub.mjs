// The Community Hub's parts of a souldew profile (views/profile.mjs; souldew-accounts docs/HUB.md §2, §3, §9): the run
// chronicle (All / SoulLink / Nuzlocke) with the player's records, the comment wall, "Live · Watch" while a friend's run
// is open, Share (your public souldew.app page) and the ⋯ menu – Report, Mute, Block – on someone else's profile. The
// run cards, comments and the report dialog are the Community's own (views/community/parts.mjs). Every part says why
// it is empty – the chronicle is off, private, or the Community isn't set up yet – and where to change that.
import { html, useState, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { useApp, copy, Led } from '../lib/ui.mjs';
import { Icon } from '../lib/icons.mjs';
import { t } from '../lib/i18n.mjs';
import { settingsLink } from '../lib/settingsindex.mjs';
import { blockUser } from '../lib/account.mjs';
import { useHub, hub, withQuery, hubErrorText, hubTrouble, hubCode } from '../lib/hubapi.mjs';
import { durationText } from '../lib/hubview.mjs';
import { RunCard, CommentThread, ReportDialog, HubIcon, nameOf } from './community/parts.mjs';

const MODES = () => [['all', t('pf.all', 'All')], ['soullink', t('nav.soullink', 'SoulLink')], ['nuzlocke', t('nav.nuzlocke', 'Nuzlocke')]];

/**
 * A player's records in rows ({ label, value }) – only the ones there are: a record without a run behind it (no win
 * yet: no fewest deaths) is left out rather than shown as 0.
 */
export function recordRows(r) {
  if (!r || !r.runs) return [];
  return [
    { id: 'runs', label: t('hub.pf.recRuns', 'Runs finished'), value: String(r.runs) },
    { id: 'wins', label: t('hub.pf.recWins', 'Won'), value: `${r.wins} · ${Math.round((r.wins / r.runs) * 100)} %` },
    r.longest_min != null && { id: 'longest', label: t('hub.pf.recLongest', 'Longest run'), value: durationText(r.longest_min) },
    r.fewest_deaths_win != null && { id: 'fewest', label: t('hub.pf.recFewest', 'Fewest deaths in a win'), value: String(r.fewest_deaths_win) },
    r.most_badges != null && { id: 'badges', label: t('hub.pf.recBadges', 'Most badges'), value: String(r.most_badges) },
  ].filter(Boolean);
}

/** Why a chronicle can't be shown – null when it can. own: your own profile. */
export function chronicleBlock(error, { own = false, chronicle = null } = {}) {
  const code = hubCode(error);
  if (code === 'hub_setup_required') return 'setup';
  if (code === 'chronicle_hidden') return 'hidden';
  if (error) return hubTrouble(error) === 'offline' ? 'offline' : 'error';
  if (own && chronicle === 'off') return 'off';
  return null;
}

function Section({ title, tools = null, children }) {
  return html`<section class="pf-section"><div class="pf-head"><h2>${title}</h2><span class="pf-rule"></span>${tools}</div>${children}</section>`;
}

function SetUpNote({ text }) {
  const { navigate } = useApp();
  return html`<div class="pf-private small muted"><${Icon} name="friends" size=${12} /><span>${text}</span>
    <a href="#" onClick=${(e) => { e.preventDefault(); navigate('community'); }}>${t('hub.set.setUp', 'Set up the Community')}</a></div>`;
}

function SettingsNote({ text }) {
  const { navigate } = useApp();
  return html`<div class="pf-private small muted"><${Icon} name="lock" size=${12} /><span>${text}</span>
    <a href="#" onClick=${(e) => { e.preventDefault(); navigate('settings', settingsLink('account-hub')); }}>${t('hub.pf.settings', 'Community settings')}</a></div>`;
}

/** The run chronicle: a filter, the records, the runs (newest first, "Show more" pages on). */
export function Chronicle({ userId, own, name, hubMe }) {
  const [mode, setMode] = useState('all');
  const [more, setMore] = useState({ runs: [], cursor: null, busy: false });
  const settings = hubMe?.settings;
  const ready = !own || (settings?.age_band && settings.rules_accepted && settings.chronicle !== 'off');
  const list = useHub(withQuery(`/users/${encodeURIComponent(userId)}/runs`, { mode }), { enabled: !!userId && !!ready });
  useEffect(() => setMore({ runs: [], cursor: null, busy: false }), [mode, userId]);
  const block = own && settings && (!settings.age_band || !settings.rules_accepted) ? 'setup' : chronicleBlock(list.error, { own, chronicle: settings?.chronicle });
  const tools = html`<div class="seg small" role="group" aria-label=${t('hub.pf.chronicle', 'Run chronicle')}>${MODES().map(([id, label]) => html`<button class=${mode === id ? 'on' : ''}
    aria-pressed=${mode === id} disabled=${!!block} onClick=${() => setMode(id)}>${label}</button>`)}</div>`;
  const title = own ? t('hub.pf.chronicle', 'Run chronicle') : t('hub.pf.theirChronicle', '{name}’s run chronicle', { name });
  if (block === 'setup') return html`<${Section} title=${title}><${SetUpNote} text=${own ? t('hub.pf.setUpOwn', 'Set up the Community to keep a chronicle of your finished runs.') : t('hub.pf.setUpOther', 'Set up the Community to see {name}’s runs and comments.', { name })} /><//>`;
  if (block === 'off') return html`<${Section} title=${title}><${SettingsNote} text=${t('hub.pf.chronicleOff', 'Your run chronicle is off – finished runs stay on this computer. Switch it on to keep them here and to show friends.')} /><//>`;
  if (block === 'hidden') return html`<${Section} title=${title}><div class="pf-private small muted"><${Icon} name="lock" size=${12} /><span>${t('hub.pf.hidden', '{name} keeps their run chronicle private.', { name })}</span></div><//>`;
  if (block) return html`<${Section} title=${title} tools=${tools}><p class="small muted" role="status">${hubErrorText(list.error)}</p><//>`;
  const data = list.data;
  const runs = [...(data?.runs || []), ...more.runs];
  const cursor = more.cursor ?? data?.next_cursor ?? null;
  const loadMore = async () => {
    setMore((m) => ({ ...m, busy: true }));
    try {
      const r = await hub('GET', withQuery(`/users/${encodeURIComponent(userId)}/runs`, { mode, cursor }));
      setMore((m) => ({ runs: [...m.runs, ...(r.runs || [])], cursor: r.next_cursor || false, busy: false }));
    } catch {
      setMore((m) => ({ ...m, busy: false }));
    }
  };
  const rows = recordRows(data?.records);
  return html`<${Section} title=${title} tools=${tools}>
    ${!data ? html`<p class="small muted">${t('common.loading', 'Loading …')}</p>` : html`<div class="stack">
      ${rows.length > 0 && html`<div class="panel hb-records" aria-label=${t('hub.pf.records', 'Records')}>${rows.map((r) => html`<div class="hb-record" key=${r.id}><span>${r.label}</span><b>${r.value}</b></div>`)}</div>`}
      ${runs.length ? runs.map((r) => html`<${RunCard} key=${r.id} run=${r} onChange=${(next) => list.setData((d) => ({ ...d, runs: d.runs.map((x) => (x.id === next.id ? next : x)) }))} />`)
        : html`<p class="small muted">${own ? t('hub.pf.noRunsOwn', 'Your finished runs show up here by themselves.') : t('hub.pf.noRuns', 'No finished runs here yet.')}</p>`}
      ${cursor && html`<div><button class="btn small ghost" disabled=${more.busy} onClick=${loadMore}>${t('hub.pf.more', 'Show more')}</button></div>`}
    </div>`}
  <//>`;
}

/** The comment wall: friends (or everyone, if the owner allows) write; the owner deletes any comment on it. */
export function Wall({ userId, own, name, me, hubMe }) {
  const { toast } = useApp();
  const settings = hubMe?.settings;
  const ready = !own || (settings?.age_band && settings.rules_accepted);
  const wall = useHub(`/users/${encodeURIComponent(userId)}/wall`, { enabled: !!userId && !!ready });
  const [reporting, setReporting] = useState(null);
  const title = t('hub.pf.wall', 'Comments');
  if (!ready) return null; // (your own: the chronicle above already says "Set up the Community")
  const code = hubCode(wall.error);
  if (code === 'wall_off') return own ? html`<${Section} title=${title}><${SettingsNote} text=${t('hub.pf.wallOffOwn', 'Comments on your profile are off.')} /><//>` : null;
  if (code === 'hub_setup_required' || code === 'chronicle_hidden') return null;
  if (wall.error) return html`<${Section} title=${title}><p class="small muted" role="status">${hubErrorText(wall.error)}</p><//>`;
  const d = wall.data;
  if (!d) return html`<${Section} title=${title}><p class="small muted">${t('common.loading', 'Loading …')}</p><//>`;
  const post = async (body) => {
    const r = await hub('POST', `/users/${encodeURIComponent(userId)}/wall`, { body });
    wall.setData((x) => ({ ...x, comments: [r.comment, ...(x.comments || [])].filter(Boolean) }));
  };
  const remove = async (c) => {
    try {
      await hub('DELETE', `/comments/${encodeURIComponent(c.id)}`);
      wall.setData((x) => ({ ...x, comments: x.comments.filter((y) => y.id !== c.id) }));
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  const who = d.wall === 'public' ? t('hub.pf.wallPublic', 'Everyone signed in can read these, friends can write.') : t('hub.pf.wallFriends', 'Only friends can read and write these.');
  return html`<${Section} title=${title} tools=${html`<span class="pf-tag">${d.wall === 'public' ? t('hub.set.everyone', 'Everyone') : t('hub.set.friends', 'My friends')}</span>`}>
    <div class="stack">
      <${CommentThread} comments=${d.comments || []} canPost=${d.can_post} me=${me} onPost=${post} onDelete=${remove}
        placeholder=${own ? t('hub.pf.wallOwnPh', 'Write on your own wall') : t('hub.pf.wallPh', 'Write something to {name}', { name })}
        onReport=${(c) => setReporting({ target: 'comment', refId: c.id, userId: c.author?.id, preview: { author: nameOf(c.author), where: name, text: c.body } })} />
      <p class="tiny faint">${who}${own ? ` ${t('hub.pf.wallOwnHint', 'You can delete any comment here.')}` : ''}</p>
    </div>
    ${reporting && html`<${ReportDialog} ...${reporting} onClose=${() => setReporting(null)} />`}
  <//>`;
}

/** "● Live · Watch" on a friend's profile while they share their open run (§9) – nothing otherwise. */
export function LiveWatch({ userId }) {
  const { navigate } = useApp();
  const live = useHub(`/live/${encodeURIComponent(userId)}`, { every: 60000, enabled: !!userId });
  const d = live.data?.live;
  if (!d) return null;
  return html`<button class="btn go" title=${[d.game, d.location].filter(Boolean).join(' · ')} onClick=${() => navigate('community', { watch: userId })}>
    <${Led} on />${t('hub.pf.watch', 'Live · Watch')}</button>`;
}

/** Share: copies your public souldew.app page – shown only when it exists (16+, "Public profile page" on). */
export function ShareProfile({ url }) {
  const { toast } = useApp();
  if (!url) return null;
  return html`<button class="btn ghost" onClick=${async () => {
    try {
      await copy(url);
      toast({ kind: 'ok', title: t('hub.pf.linkCopied', 'Link to your profile copied'), text: url });
    } catch {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: url });
    }
  }}><${HubIcon} name="share" size=${14} />${t('hub.pf.share', 'Share')}</button>`;
}

/** The ⋯ menu on someone else's profile: Report, Mute (the Community), Block (the account). */
export function ProfileMore({ user }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    ref.current?.querySelector('[role="menuitem"]')?.focus();
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const name = user.name || user.handle;
  const act = async (how) => {
    setOpen(false);
    try {
      if (how === 'mute') await hub('PUT', `/mutes/${encodeURIComponent(user.id)}`);
      else await blockUser(user.id);
      toast({ kind: 'ok', title: how === 'mute' ? t('hub.muted', 'Muted {name}', { name }) : t('hub.blocked', 'Blocked {name}', { name }), text: t('hub.notTold', 'They won’t be told.') });
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  const onKey = (e) => {
    const items = [...ref.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); }
  };
  return html`<div class="pf-more" ref=${ref} onKeyDown=${onKey}>
    <button class="btn icon ghost" aria-haspopup="menu" aria-expanded=${open} aria-label=${t('fr.more', 'More')} title=${t('fr.more', 'More')} onClick=${() => setOpen(!open)}><${HubIcon} name="more" size=${16} /></button>
    ${open && html`<div class="run-menu" role="menu" data-pad-layer>
      <button role="menuitem" class="danger" onClick=${() => { setOpen(false); setReporting(true); }}><${HubIcon} name="flag" size=${14} />${t('hub.report', 'Report')}</button>
      <button role="menuitem" onClick=${() => act('mute')}><${HubIcon} name="mute" size=${14} />${t('hub.muteName', 'Mute {name}', { name })}</button>
      <button role="menuitem" onClick=${() => act('block')}><${HubIcon} name="block" size=${14} />${t('hub.blockName', 'Block {name}', { name })}</button>
    </div>`}
    ${reporting && html`<${ReportDialog} target="profile" refId=${user.id} userId=${user.id} preview=${{ author: name, where: `@${user.handle}`, text: user.status || '' }} onClose=${() => setReporting(false)} />`}
  </div>`;
}
