// Community › Channels: the souldew Discord's core channels (general, help – a forum –, showcase, lfg), the same
// messages both ways (docs/HUB.md §5). New messages come every 5 s while the page is visible, never while it's hidden.
// Your message waiting for a moderator shows only to you ("Only you can see this for now", Edit / Delete); removed ones
// leave a tombstone; Discord people carry "via Discord". Hover or focus a message for Reply, a reaction and the menu
// (Copy text, Report, Mute, Block). The lfg channel is Find players; when the Discord link is down, it's read-only.
import { html, useState, useEffect, useRef } from '/vendor/htm-preact.mjs';
import { useApp, copy, openExternal } from '../../lib/ui.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t, ago } from '../../lib/i18n.mjs';
import { useAccount, blockUser } from '../../lib/account.mjs';
import { LINKS } from '../../lib/links.mjs';
import { settingsLink } from '../../lib/settingsindex.mjs';
import { hub, useHub, withQuery, hubErrorText, refreshHubBadge } from '../../lib/hubapi.mjs';
import { sortChannels, messageRows, clockText, authorName, writeBlock, rulesUrl } from '../../lib/hubview.mjs';
import { HubIcon, HubAvatar, ReactionBar, ReactionMark, ReportDialog, DiscordTag } from './parts.mjs';
import { HubState, Empty } from './states.mjs';

const EDIT_MS = 15 * 60000;

/** The ⋯ menu of a message. */
function MessageMenu({ msg, onClose, onAction }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
    const away = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  const name = authorName(msg);
  const canEdit = msg.mine && msg.author?.kind === 'app' && Date.now() - Date.parse(msg.at) < EDIT_MS;
  const onKey = (e) => {
    const items = [...ref.current.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); }
  };
  const item = (id, icon, label, cls = '') => html`<button type="button" role="menuitem" class=${cls} onClick=${() => { onClose(); onAction(id); }}><${HubIcon} name=${icon} size=${14} />${label}</button>`;
  return html`<div class="hb-menu" role="menu" ref=${ref} onKeyDown=${onKey} data-pad-layer>
    ${item('reply', 'reply', t('hub.msg.reply', 'Reply'))}${item('copy', 'copy', t('hub.msg.copy', 'Copy text'))}
    ${canEdit && item('edit', 'edit', t('hub.msg.edit', 'Edit'))}${msg.mine && msg.author?.kind === 'app' && item('delete', 'trash', t('common.delete', 'Delete'), 'bad')}
    ${msg.discord_url && item('discord', 'discord', t('hub.msg.onDiscord', 'Show on Discord'))}
    ${!msg.mine && html`<hr />${item('report', 'flag', t('hub.msg.report', 'Report message'), 'bad')}
      ${msg.author?.user?.id && item('mute', 'mute', t('hub.muteName', 'Mute {name}', { name }))}${msg.author?.user?.id && item('block', 'block', t('hub.blockName', 'Block {name}', { name }))}`}
  </div>`;
}

/** One message: who (via Discord?), when, the reply it answers, the text, reactions; held / removed states; actions. */
function Message({ row, onAction, editing, onEditDone }) {
  const m = row.msg;
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState(m.body);
  const moreRef = useRef(null);
  if (m.state === 'removed' || m.state === 'hidden') {
    return html`<div class="hb-msg removed"><span class="hb-msg-ghost" aria-hidden="true"><${HubIcon} name="shield" size=${14} /></span>
      <div class="hb-msg-text">${m.state === 'hidden' ? t('hub.msg.hidden', 'A message is hidden while the moderators look at it.') : t('hub.msg.removed', 'A message was removed by the moderators.')}</div></div>`;
  }
  const user = m.author?.user || (m.author?.kind === 'discord' ? { name: m.author.name } : null);
  const held = m.state === 'held';
  const sending = m.state === 'sending';
  return html`<div class=${`hb-msg ${row.cont ? 'cont' : ''} ${held ? 'held' : ''} ${m.mine ? 'me' : ''} ${sending ? 'sending' : ''} ${menu ? 'hov' : ''}`} data-id=${m.id}>
    ${row.cont ? html`<span class="hb-msg-time" aria-hidden="true">${clockText(m.at)}</span>` : html`<${HubAvatar} user=${user} size=${34} seed=${authorName(m)} />`}
    <div class="hb-msg-main">
      ${!row.cont && html`<div class="hb-msg-head"><b>${authorName(m) || t('hub.formerTrainer', 'A former trainer')}</b>${m.author?.kind === 'discord' && html`<${DiscordTag} />`}
        <time datetime=${m.at} title=${new Date(m.at).toLocaleString()}>${clockText(m.at)}</time>${m.edited_at && html`<span class="small faint">${t('hub.edited', '(edited)')}</span>`}</div>`}
      ${m.reply_to && html`<div class="hb-reply-to"><${HubIcon} name="reply" size=${12} /><b>${m.reply_to.author_name}</b><span>${m.reply_to.excerpt}</span></div>`}
      ${editing ? html`<form class="hb-compose hb-edit" onSubmit=${(e) => { e.preventDefault(); onEditDone(draft); }}>
          <input type="text" maxlength="1000" value=${draft} aria-label=${t('hub.msg.edit', 'Edit')} ref=${(el) => el && !el.dataset.f && (el.dataset.f = '1', el.focus())}
            onInput=${(e) => setDraft(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEditDone(null); } }} />
          <button type="submit" class="btn small primary">${t('common.save', 'Save')}</button><button type="button" class="btn small ghost" onClick=${() => onEditDone(null)}>${t('common.cancel', 'Cancel')}</button></form>`
        : html`<div class="hb-msg-text">${m.body}</div>`}
      ${(m.attachments || []).length > 0 && html`<div class="hb-attach small muted">${m.attachments.map((a) => html`<span><${HubIcon} name=${a.kind === 'image' ? 'camera' : 'folder'} size=${12} />${a.name}</span>`)}
        ${m.discord_url && html`<button type="button" class="hb-more" onClick=${() => openExternal(m.discord_url)}>${t('hub.msg.seeOnDiscord', 'See on Discord ›')}</button>`}</div>`}
      ${held && html`<div class="hb-held"><${HubIcon} name="hourglass" size=${12} /><span><b>${t('hub.held', 'Only you can see this for now.')}</b> ${t('hub.heldMsg', 'A moderator checks it first – usually a few minutes.')}</span>
        <span class="hb-held-act"><button type="button" class="btn ghost small" onClick=${() => onAction('edit', m)}>${t('hub.msg.edit', 'Edit')}</button><button type="button" class="btn ghost small" onClick=${() => onAction('delete', m)}>${t('common.delete', 'Delete')}</button></span></div>`}
      ${sending && html`<span class="small faint">${t('hub.msg.sending', 'Sending …')}</span>`}
      ${m.state === 'visible' && Object.values(m.reactions || {}).some((n) => n > 0) && html`<${ReactionBar} kind="message" id=${m.id} reactions=${m.reactions} mine=${m.my_reactions || []} add=${false} />`}
    </div>
    ${m.state === 'visible' && !editing && html`<div class="hb-msg-tools" role="toolbar" aria-label=${t('hub.msg.actions', 'Message actions')}>
      <button type="button" class="btn ghost small" title=${t('hub.msg.reply', 'Reply')} aria-label=${t('hub.msg.reply', 'Reply')} onClick=${() => onAction('reply', m)}><${HubIcon} name="reply" size=${14} /></button>
      <button type="button" class="btn ghost small" title=${t('hub.react.gg', 'Good game')} aria-label=${t('hub.react.gg', 'Good game')} onClick=${() => onAction('react', m)}><${ReactionMark} r="gg" /></button>
      <button type="button" class="btn ghost small" ref=${moreRef} title=${t('hub.msg.more', 'More')} aria-label=${t('hub.msg.more', 'More')} aria-haspopup="menu" aria-expanded=${menu} onClick=${() => setMenu(!menu)}><${HubIcon} name="more" size=${14} /></button>
      ${menu && html`<${MessageMenu} msg=${m} onClose=${(focusBack) => { setMenu(false); if (focusBack) moreRef.current?.focus(); }} onAction=${(id) => onAction(id, m)} />`}
    </div>`}
  </div>`;
}

/** Messages of a channel (or a forum post) with the composer. */
function Room({ channel, thread = null, threadTitle = '', bridge, posting, me, onBack }) {
  const { toast, navigate } = useApp();
  const acct = useAccount();
  const path = withQuery(`/channels/${encodeURIComponent(channel.key)}/messages`, { thread: thread || undefined });
  const res = useHub(path, { every: 5000 });
  const [older, setOlder] = useState([]);
  const [hasMore, setHasMore] = useState(null);
  const [pending, setPending] = useState([]);
  const [body, setBody] = useState('');
  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [err, setErr] = useState(null);
  const box = useRef(null);
  const field = useRef(null);
  const lastRead = useRef(null);
  const nearBottom = useRef(true);
  const latest = res.data?.messages || [];
  const all = [...older.filter((o) => !latest.some((x) => x.id === o.id)), ...latest, ...pending.filter((p) => !latest.some((x) => x.id === p.id))];
  const rows = messageRows(all);
  const block = writeBlock({ channel, bridge, posting });
  const newUntil = me?.new_account_until && Date.parse(me.new_account_until) > Date.now();

  useEffect(() => { setOlder([]); setHasMore(null); setPending([]); setReply(null); setEditing(null); lastRead.current = null; nearBottom.current = true; }, [path]);
  // keep the newest in view (unless the player scrolled up to read)
  useEffect(() => {
    const el = box.current;
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [all.length, latest[latest.length - 1]?.id]);
  // the unread marker follows what was on screen
  useEffect(() => {
    const last = latest[latest.length - 1];
    if (!last || last.id === lastRead.current || document.visibilityState === 'hidden') return;
    lastRead.current = last.id;
    hub('POST', `/channels/${encodeURIComponent(channel.key)}/read`, { last_id: last.id }).then(refreshHubBadge).catch(() => {});
  }, [latest[latest.length - 1]?.id]);

  const loadOlder = async () => {
    const first = all[0];
    if (!first) return;
    try {
      const r = await hub('GET', withQuery(`/channels/${encodeURIComponent(channel.key)}/messages`, { before: first.id, thread: thread || undefined }));
      setOlder((o) => [...(r.messages || []), ...o]);
      setHasMore(!!r.has_more);
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.msg.olderFailed', 'Older messages didn’t load'), text: hubErrorText(e) });
    }
  };
  const send = async (e) => {
    e?.preventDefault?.();
    const text = body.replace(/\n{3,}/g, '\n\n').trim();
    if (!text || block) return;
    const temp = { id: `local-${Date.now()}`, channel_key: channel.key, thread_id: thread, author: { kind: 'app', user: acct.me || null }, body: text, at: new Date().toISOString(),
      reply_to: reply ? { id: reply.id, author_name: authorName(reply), excerpt: reply.body.slice(0, 80) } : null, attachments: [], state: 'sending', mine: true, reactions: {}, my_reactions: [] };
    setPending((p) => [...p, temp]);
    setBody('');
    setReply(null);
    setErr(null);
    nearBottom.current = true;
    try {
      const r = await hub('POST', `/channels/${encodeURIComponent(channel.key)}/messages`, { body: text, ...(temp.reply_to ? { reply_to: temp.reply_to.id } : {}), ...(thread ? { thread_id: thread } : {}) });
      setPending((p) => [...p.filter((x) => x.id !== temp.id), ...(r?.message ? [r.message] : [])]);
      res.reload();
    } catch (x) {
      setPending((p) => p.filter((m) => m.id !== temp.id));
      setBody(text);
      setErr(hubErrorText(x));
    }
  };
  const act = async (id, m) => {
    const name = authorName(m);
    try {
      if (id === 'reply') { setReply(m); field.current?.focus(); }
      else if (id === 'copy') { copy(m.body); toast({ kind: 'ok', title: t('hub.msg.copied', 'Copied') }); }
      else if (id === 'edit') setEditing(m.id);
      else if (id === 'discord') openExternal(m.discord_url);
      else if (id === 'react') {
        const on = (m.my_reactions || []).includes('gg');
        await hub(on ? 'DELETE' : 'PUT', `/reactions/message/${encodeURIComponent(m.id)}/gg`);
        res.reload();
      } else if (id === 'delete') {
        await hub('DELETE', `/messages/${encodeURIComponent(m.id)}`);
        setPending((p) => p.filter((x) => x.id !== m.id));
        res.setData((d) => ({ ...d, messages: (d?.messages || []).filter((x) => x.id !== m.id) }));
        setOlder((o) => o.filter((x) => x.id !== m.id));
      } else if (id === 'report') setReporting(m);
      else if (id === 'mute') {
        await hub('PUT', `/mutes/${encodeURIComponent(m.author.user.id)}`);
        toast({ kind: 'ok', title: t('hub.muted', 'Muted {name}', { name }), text: t('hub.notTold', 'They won’t be told.') });
        res.reload();
      } else if (id === 'block') {
        await blockUser(m.author.user.id);
        toast({ kind: 'ok', title: t('hub.blocked', 'Blocked {name}', { name }), text: t('hub.notTold', 'They won’t be told.') });
        res.reload();
      }
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  const saveEdit = async (m, text) => {
    setEditing(null);
    if (text === null || text.trim() === m.body) return;
    try {
      const r = await hub('PATCH', `/messages/${encodeURIComponent(m.id)}`, { body: text.trim() });
      const swap = (list) => list.map((x) => (x.id === m.id ? r.message || x : x));
      res.setData((d) => ({ ...d, messages: swap(d?.messages || []) }));
      setPending(swap);
      setOlder(swap);
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    }
  };
  const blockLine = {
    discord: html`<span>${t('hub.chn.needDiscord', 'Posting here needs your Discord account linked – reading doesn’t.')}</span><button type="button" class="btn small" onClick=${() => navigate('settings', settingsLink('account'))}><${Icon} name="discord" size=${12} />${t('hub.chn.linkDiscord', 'Link Discord')}</button>`,
    banned: html`<span>${t('hub.chn.banned', 'Your Discord account is banned from the souldew Discord server, so you can’t post until the ban is lifted. Reading still works.')}</span>`,
    muted: html`<span>${posting?.until ? t('hub.chn.mutedUntil', 'A moderator paused your writing until {when}. Reading still works.', { when: new Date(posting.until).toLocaleString() }) : t('hub.chn.muted', 'A moderator paused your writing for a while. Reading still works.')}</span>`,
    bridge: html`<span>${t('hub.chn.bridgeRo', 'Read-only while the link to Discord is down.')}</span>`,
    setup: html`<span>${t('hub.err.setup', 'Set up the community first – it takes a few seconds.')}</span>`,
  }[block];
  return html`<section class="hb-room" aria-label=${`#${channel.name}`}>
    <div class="hb-room-head">${onBack ? html`<button type="button" class="btn ghost small" onClick=${onBack} aria-label=${t('hub.back', 'Back')}><${HubIcon} name="reply" size=${14} /></button>` : html`<span class="hb-hash px" aria-hidden="true">#</span>`}
      <div class="grow"><h2>${thread ? threadTitle || t('hub.chn.post', 'Post') : channel.name}</h2><span class="small muted">${thread ? `#${channel.name}` : channel.topic || ''}</span></div>
      <button type="button" class="btn ghost small" onClick=${() => openExternal(LINKS.discord)}><${Icon} name="external" size=${14} />${t('hub.chn.openDiscord', 'Open in Discord')}</button></div>
    <div class="hb-msgs" ref=${box} role="log" aria-live="polite" aria-relevant="additions" tabindex="0" aria-label=${t('hub.chn.messages', 'Messages')}
      onScroll=${(e) => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
      ${(hasMore ?? res.data?.has_more) && html`<button type="button" class="btn ghost small hb-older" onClick=${loadOlder}>${t('hub.chn.older', 'Older messages')}</button>`}
      ${res.loading && !res.data ? html`<${HubState} />` : res.error && !res.data ? html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`
        : !rows.length ? html`<${Empty} icon="chat" title=${t('hub.chn.quiet', 'Nothing here yet')} text=${t('hub.chn.quietText', 'Say hi – it shows up on the souldew Discord too.')} />`
          : rows.map((r) => (r.day ? html`<div class="hb-day" key=${r.key}>${r.day}</div>` : html`<${Message} key=${r.key} row=${r} onAction=${act} editing=${editing === r.msg.id} onEditDone=${(text) => saveEdit(r.msg, text)} />`))}
    </div>
    <div class="hb-composer">
      ${block ? html`<div class="hb-blocked small">${blockLine}</div>` : html`
        ${reply && html`<div class="hb-replying small"><${HubIcon} name="reply" size=${12} /><span class="grow">${t('hub.chn.replyingTo', 'Replying to {name}', { name: authorName(reply) })}</span>
          <button type="button" class="btn ghost small" aria-label=${t('hub.chn.noReply', 'Don’t reply')} onClick=${() => setReply(null)}><${Icon} name="close" size=${10} /></button></div>`}
        <form class="hb-compose" onSubmit=${send}>
          <textarea ref=${field} rows="1" maxlength="1000" value=${body} placeholder=${t('hub.chn.write', 'Message #{name}', { name: channel.name })} aria-label=${t('hub.chn.write', 'Message #{name}', { name: channel.name })}
            onInput=${(e) => { setBody(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`; }}
            onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }}></textarea>
          <button type="submit" class="btn small primary" disabled=${!body.trim()} aria-label=${t('hub.chn.send', 'Send')} title=${t('hub.chn.send', 'Send')}><${HubIcon} name="send" size=${14} /></button></form>`}
      ${err && html`<p class="warning small" role="alert">${err}</p>`}
      <div class="hb-compose-foot"><${Icon} name="discord" size=${11} /><span>${t('hub.chn.showsAs', 'Shows on the souldew Discord as {name}', { name: acct.me?.name || t('hub.chn.you', 'you') })}</span>
        ${newUntil && html`<span class="hb-dot">·</span><span>${t('hub.chn.linksUnlock', 'Links and pictures unlock after your first 7 days')}</span>`}
        <span class="spacer"></span><button type="button" class="hb-more" onClick=${() => openExternal(rulesUrl())}>${t('hub.chn.rules', 'Channel rules')}</button></div>
    </div>
    ${reporting && html`<${ReportDialog} target="message" refId=${reporting.id} userId=${reporting.author?.user?.id} context=${`#${channel.key}`}
      preview=${{ author: authorName(reporting), where: `#${channel.name} · ${clockText(reporting.at)}`, text: reporting.body }} onClose=${() => setReporting(null)} />`}
  </section>`;
}

/** A forum channel (help): its posts, newest activity first; a post opens as its own room. */
function Forum({ channel, bridge, posting, me, thread, go }) {
  const { toast } = useApp();
  const res = useHub(`/channels/${encodeURIComponent(channel.key)}/threads`, { every: 30000 });
  const [newPost, setNewPost] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const block = writeBlock({ channel, bridge, posting });
  if (thread) {
    const th = (res.data?.threads || []).find((x) => x.id === thread);
    return html`<${Room} channel=${channel} thread=${thread} threadTitle=${th?.title} bridge=${bridge} posting=${posting} me=${me} onBack=${() => go('channels', { ch: channel.key })} />`;
  }
  const create = async (e) => {
    e.preventDefault();
    if (!title.trim() || !body.trim() || busy) return;
    setBusy(true);
    try {
      const r = await hub('POST', `/channels/${encodeURIComponent(channel.key)}/messages`, { title: title.trim().slice(0, 80), body: body.trim() });
      setNewPost(false);
      setTitle('');
      setBody('');
      res.reload();
      if (r?.message?.thread_id) go('channels', { ch: channel.key, thread: r.message.thread_id });
    } catch (x) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(x) });
    } finally {
      setBusy(false);
    }
  };
  return html`<section class="hb-room hb-forum" aria-label=${`#${channel.name}`}>
    <div class="hb-room-head"><span class="hb-hash px" aria-hidden="true">#</span><div class="grow"><h2>${channel.name}</h2><span class="small muted">${channel.topic || t('hub.chn.forumTopic', 'Ask anything – each question is its own post.')}</span></div>
      ${!block && html`<button type="button" class="btn small primary" aria-expanded=${newPost} onClick=${() => setNewPost(!newPost)}><${HubIcon} name="plus" size=${12} />${t('hub.chn.newPost', 'New post')}</button>`}</div>
    <div class="hb-threads">
      ${newPost && html`<form class="panel hb-panel-tight stack hb-newpost" onSubmit=${create}>
        <label class="field"><span>${t('hub.chn.postTitle', 'Title')}</span><input type="text" maxlength="80" value=${title} data-pad-first onInput=${(e) => setTitle(e.target.value)} /></label>
        <label class="field"><span>${t('hub.chn.postBody', 'Your question')}</span><textarea rows="3" maxlength="1000" value=${body} onInput=${(e) => setBody(e.target.value)}></textarea></label>
        <div class="row"><span class="spacer"></span><button type="button" class="btn ghost" onClick=${() => setNewPost(false)}>${t('common.cancel', 'Cancel')}</button>
          <button type="submit" class="btn primary" disabled=${!title.trim() || !body.trim() || busy}>${t('hub.chn.postIt', 'Post')}</button></div></form>`}
      ${block && html`<div class="hb-blocked small">${block === 'discord' ? t('hub.chn.needDiscord', 'Posting here needs your Discord account linked – reading doesn’t.') : block === 'bridge' ? t('hub.chn.bridgeRo', 'Read-only while the link to Discord is down.') : block === 'banned' ? t('hub.chn.banned', 'Your Discord account is banned from the souldew Discord server, so you can’t post until the ban is lifted. Reading still works.') : t('hub.chn.muted', 'A moderator paused your writing for a while. Reading still works.')}</div>`}
      ${res.loading && !res.data ? html`<${HubState} />` : res.error && !res.data ? html`<${HubState} kind="error" error=${res.error} onRetry=${res.reload} />`
        : !(res.data?.threads || []).length ? html`<${Empty} icon="help" title=${t('hub.chn.noPosts', 'No posts yet')} text=${t('hub.chn.noPostsText', 'Questions asked here reach the helpers on the souldew Discord too.')} />`
          : html`<div class="hb-thread-list">${res.data.threads.map((th) => html`<button type="button" class="hb-thread" key=${th.id} onClick=${() => go('channels', { ch: channel.key, thread: th.id })}>
            <b>${th.title}</b><span class="small muted">${[th.author_name, t('hub.chn.repliesN', '{count} reply|{count} replies', { count: th.replies || 0 }), ago(Date.parse(th.last_at || th.at))].filter(Boolean).join(' · ')}</span></button>`)}</div>`}
    </div>
  </section>`;
}

export function ChannelsTab({ params = {}, me, channels, go }) {
  const list = sortChannels(channels?.data?.channels || []);
  const active = list.find((c) => c.key === params.ch) || list.find((c) => c.kind !== 'lfg') || null;
  const bridge = channels?.data?.bridge || 'up';
  const posting = channels?.data?.posting ?? me?.posting ?? null;
  if (channels?.loading && !channels.data) return html`<${HubState} />`;
  if (channels?.error && !channels.data) return html`<${HubState} kind="error" error=${channels.error} onRetry=${channels.reload} />`;
  if (!active) return html`<${Empty} icon="chat" title=${t('hub.chn.none', 'No channels right now')} text=${t('hub.chn.noneText', 'The channels come from the souldew Discord – try again in a moment.')} />`;
  return html`<div class="stack">
    ${bridge === 'down' && html`<p class="warning info small hb-bridge" role="status"><${Icon} name="discord" size=${14} />${t('hub.chn.bridgeDown', 'The link to the souldew Discord is down right now. You can read; posting is paused until it’s back.')}</p>`}
    <div class="hb-chat">
      <nav class="hb-chans" aria-label=${t('hub.tab.channels', 'Channels')}>
        <div class="hb-side-group"><h3>${t('hub.chn.discord', 'souldew Discord')}</h3>
          ${list.map((c) => html`<button type="button" key=${c.key} class=${`hb-chan ${c.key === active.key ? 'on' : ''} ${c.unread > 0 && c.kind !== 'lfg' ? 'unread' : ''}`} aria-current=${c.key === active.key ? 'page' : undefined}
            onClick=${() => go('channels', { ch: c.key })}><span class="hb-hash" aria-hidden="true">#</span><span class="grow">${c.name}</span>
            ${c.unread > 0 && c.kind !== 'lfg' && html`<span class="hb-unread" aria-label=${t('hub.ch.unreadN', '{count} new|{count} new', { count: c.unread })}>${c.unread > 99 ? '99+' : c.unread}</span>`}</button>`)}</div>
        <p class="small faint hb-chans-note">${t('hub.chn.mirrored', 'Every channel is shared with the souldew Discord – the same messages, the same mod team.')}</p>
      </nav>
      ${active.kind === 'lfg' ? html`<section class="hb-room hb-lfg"><div class="hb-room-head"><span class="hb-hash px" aria-hidden="true">#</span><div class="grow"><h2>${active.name}</h2><span class="small muted">${active.topic || ''}</span></div></div>
          <div class="hb-lfg-body"><${Empty} icon="search" title=${t('hub.chn.lfgTitle', 'Lobbies live under Find players')} text=${t('hub.chn.lfgText', 'Posts in #lfg show up there as lobbies – with seats, rules and a Join button. Lobbies opened here are posted to #lfg.')}>
            <button type="button" class="btn primary" data-pad-first onClick=${() => go('players')}>${t('hub.chn.toPlayers', 'Go to Find players')}</button><//></div></section>`
        : active.kind === 'forum' ? html`<${Forum} key=${active.key} channel=${active} thread=${params.thread || null} bridge=${bridge} posting=${posting} me=${me} go=${go} />`
          : html`<${Room} key=${active.key} channel=${active} bridge=${bridge} posting=${posting} me=${me} />`}
    </div>
  </div>`;
}
