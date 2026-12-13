// Community › Rule templates: a run's rules under a name. My templates (yours and the copies you saved – kept on this
// computer signed out, synced signed in), Saved, Popular and Friends'. Create, edit, duplicate, delete, share (private,
// friends, public – under 16 never public), keep someone's as a copy with credit ("updated by the author – update my
// copy"), and use one: the new-run wizard opens with it. What doesn't fit is said, never dropped quietly; a template
// from a newer souldew asks for the update instead of half-applying. The rules themselves: shared/ruletemplates.mjs.
import { html, useState, useMemo, useEffect } from '/vendor/htm-preact.mjs';
import { useApp, Modal } from '../../lib/ui.mjs';
import { t, ago } from '../../lib/i18n.mjs';
import { catalog } from '../../lib/data.mjs';
import { hubErrorText } from '../../lib/hubapi.mjs';
import { canShare } from '../../lib/hubview.mjs';
import { applyTemplate, newerVersion, rulesSummary, TEMPLATE_KEYS, NAME_MAX, DESCRIPTION_MAX } from '/shared/ruletemplates.mjs';
import { LIVES_MIN, LIVES_MAX } from '/shared/lives.mjs';
import { useMyTemplates, browseTemplates, saveTemplate, updateTemplate, deleteTemplate, duplicateTemplate, saveCopy, updateCopy } from '../../lib/mytemplates.mjs';
import { openWizardWithPrefill } from '../../lib/hubprefill.mjs';
import { HubIcon, Head, UserChip, ReportDialog, nameOf, gameLabel } from './parts.mjs';
import { HubState, Empty } from './states.mjs';

// ---- the rules a template can set (a short, curated editor – the wizard has every option) -------------------------

const B = [true, false];
const RULES = {
  dupes: { soullink: ['off', 'player', 'both'], nuzlocke: ['off', 'species', 'line'] },
  typeClause: { soullink: ['off', 'party', 'global'], nuzlocke: ['off', 'party'] },
  shinyClause: B,
  levelCaps: { soullink: B, nuzlocke: [false, 'warn', 'strict'] },
  hardCap: B,
  gifts: { soullink: ['area', 'free'], nuzlocke: ['area', 'free', 'banned'] },
  statics: ['area', 'free', 'banned'],
  blackout: ['party', 'box', 'off'],
  noBattleItems: B,
  setMode: B,
  nicknames: B,
  deathless: B,
  lives: 'lives',
  centerLimit: 'center',
  cheats: B,
  linkTrades: ['on', 'off'],
  linkBattles: ['on', 'off'],
};

/** A rule's name in the player's language. */
export function ruleLabel(key) {
  return ({
    dupes: t('hub.rule.dupes', 'Dupes clause'), typeClause: t('hub.rule.typeClause', 'Type rule'), shinyClause: t('hub.rule.shinyClause', 'Shiny clause'),
    levelCaps: t('hub.rule.levelCaps', 'Level caps'), hardCap: t('hub.rule.hardCap', 'Hard level cap (the game holds you at it)'), gifts: t('hub.rule.gifts', 'Gift Pokémon'),
    statics: t('hub.rule.statics', 'Static encounters'), blackout: t('hub.rule.blackout', 'A blackout'), noBattleItems: t('hub.rule.noBattleItems', 'No items in battle'),
    setMode: t('hub.rule.setMode', 'Set mode'), nicknames: t('hub.rule.nicknames', 'Nicknames'), deathless: t('hub.rule.deathless', 'Deathless'),
    lives: t('hub.rule.lives', 'Lives'), centerLimit: t('hub.rule.centerLimit', 'Pokémon Center visits per badge'), cheats: t('hub.rule.cheats', 'Cheats'),
    linkTrades: t('hub.rule.linkTrades', 'Link trades'), linkBattles: t('hub.rule.linkBattles', 'Link battles'), missedDupes: t('hub.rule.missedDupes', 'Missed encounters count for dupes'),
    failKillsPair: t('hub.rule.failKillsPair', 'A failed encounter ends the pair'), livesPool: t('hub.rule.livesPool', 'Lives pool'), cheatSet: t('hub.rule.cheatSet', 'Allowed cheats'),
    typeHelp: t('hub.rule.typeHelp', 'Type help'), autoDeath: t('hub.rule.autoDeath', 'Deaths found automatically'), startAtBalls: t('hub.rule.startAtBalls', 'Count from the first Poké Balls'),
    clock: t('hub.rule.clock', 'Run clock'), raids: t('hub.rule.raids', 'Raids'), itemGifts: t('hub.rule.itemGifts', 'Item gifts'), saveImports: t('hub.rule.saveImports', 'Save imports'),
    linkWagers: t('hub.rule.linkWagers', 'Wagers'), linkWagerCap: t('hub.rule.linkWagerCap', 'Wager cap'), linkBattleDeaths: t('hub.rule.linkBattleDeaths', 'Link battle deaths count'),
    raidDeaths: t('hub.rule.raidDeaths', 'Raid deaths count'), autoAssign: t('hub.rule.autoAssign', 'Pairs linked automatically'),
  })[key] || key;
}

/** A rule's value in words. */
export function valueLabel(v) {
  if (v === true) return t('hub.val.on', 'On');
  if (v === false) return t('hub.val.off', 'Off');
  return ({
    off: t('hub.val.off', 'Off'), on: t('hub.val.on', 'On'), player: t('hub.val.player', 'Per player'), both: t('hub.val.both', 'Across both teams'),
    species: t('hub.val.species', 'Same species'), line: t('hub.val.line', 'Same evolution line'), party: t('hub.val.party', 'In the party'), global: t('hub.val.global', 'Across all teams'),
    area: t('hub.val.area', 'Count as the area’s encounter'), free: t('hub.val.free', 'Free'), banned: t('hub.val.banned', 'Not allowed'), box: t('hub.val.box', 'Whole box dies'),
    warn: t('hub.val.warn', 'Warn'), strict: t('hub.val.strict', 'Strict'), shared: t('hub.val.shared', 'Shared'), all: t('hub.val.all', 'All'),
  })[v] ?? String(v);
}

/** The keys this editor offers for a mode. */
const editableKeys = (mode) => Object.keys(RULES).filter((k) => (TEMPLATE_KEYS[mode] || []).includes(k));
const optionsFor = (key, mode) => { const o = RULES[key]; return Array.isArray(o) ? o : typeof o === 'object' ? o[mode] || [] : o; };

/**
 * The rule editor (template editor, the lobby form's "tweak"): each rule either left to the wizard ("—") or set.
 * keys: the template's keys; onChange(nextKeys).
 */
export function RulesEditor({ mode = 'soullink', keys = {}, onChange }) {
  const m = mode === 'nuzlocke' ? 'nuzlocke' : 'soullink';
  const set = (k, v) => { const next = { ...keys }; if (v === undefined) delete next[k]; else next[k] = v; onChange?.(next); };
  return html`<div class="hb-rule-edit">${editableKeys(m).map((k) => {
    const opts = optionsFor(k, m);
    const id = `hb-rule-${k}`;
    const has = Object.prototype.hasOwnProperty.call(keys, k);
    let input;
    if (opts === 'lives' || opts === 'center') {
      const [lo, hi] = opts === 'lives' ? [0, LIVES_MAX] : [0, 9];
      input = html`<input id=${id} type="number" min=${lo} max=${hi} value=${has ? keys[k] : ''} placeholder="—"
        onInput=${(e) => { const n = parseInt(e.target.value, 10); set(k, Number.isFinite(n) ? Math.max(lo, Math.min(hi, opts === 'lives' && n > 0 ? Math.max(LIVES_MIN, n) : n)) : undefined); }} />`;
    } else {
      input = html`<select id=${id} value=${has ? JSON.stringify(keys[k]) : ''} onChange=${(e) => set(k, e.target.value === '' ? undefined : JSON.parse(e.target.value))}>
        <option value="">${t('hub.tpl.wizardDefault', '— as the wizard sets it')}</option>
        ${opts.map((o) => html`<option value=${JSON.stringify(o)}>${valueLabel(o)}</option>`)}</select>`;
    }
    return html`<label class="hb-rule-row" for=${id} key=${k}><span>${ruleLabel(k)}</span>${input}</label>`;
  })}</div>`;
}

/** Every rule a template sets, one row each ("check" when on, a value otherwise). */
export function RulesList({ keys = {}, modes = [] }) {
  const entries = Object.entries(keys || {});
  if (!entries.length && !modes?.length) return html`<p class="small muted">${t('hub.tpl.defaults', 'The wizard’s standard rules – nothing changed.')}</p>`;
  return html`<div class="hb-rules">${entries.map(([k, v]) => {
    const off = v === false || v === 'off' || v === 0;
    return html`<div class=${`hb-rule ${off ? 'off' : ''}`} key=${k}><${HubIcon} name=${off ? 'close' : 'check'} size=${12} /><span>${ruleLabel(k)}</span><small>${typeof v === 'boolean' ? '' : valueLabel(v)}</small></div>`;
  })}
  ${(modes || []).map((m) => html`<div class="hb-rule" key=${`m-${m}`}><${HubIcon} name="bolt" size=${12} /><span>${m}</span><small>${t('hub.tpl.mode', 'challenge mode')}</small></div>`)}</div>`;
}

/** The app's version (for "made with a newer souldew"). */
export const appVersionOf = (status) => status?.appVersion || status?.version || status?.app?.version || null;

/** A template from a newer souldew (or naming rules this one doesn't know)? */
export function needsUpdate(tpl, appVersion) {
  if (appVersion && newerVersion(tpl?.app_version, appVersion)) return true;
  return applyTemplate(tpl, { mode: tpl?.mode === 'nuzlocke' ? 'nuzlocke' : 'soullink', appVersion }).needsUpdate;
}

const VIS = () => ({ private: t('hub.tpl.private', 'Only me'), friends: t('hub.tpl.friends', 'Friends'), public: t('hub.tpl.public', 'Everyone') });
const SCOPES = () => [['mine', t('hub.tpl.mine', 'My templates')], ['saved', t('hub.tpl.saved', 'Saved')], ['popular', t('hub.tpl.popular', 'Popular')], ['friends', t('hub.tpl.friendsScope', 'Friends')]];

/** Create or edit a template: name, description, mode, game, who sees it, rules. */
function TemplateEditor({ template = null, ageBand, onClose, onSaved, appVersion }) {
  const { toast } = useApp();
  const copy = !!template?.saved_from;
  const [d, setD] = useState(() => ({
    name: template?.name || '', description: template?.description || '', mode: template?.mode || 'soullink', game_id: template?.game_id || '',
    visibility: template?.visibility || 'private', keys: { ...(template?.keys || {}) },
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const games = (catalog().games || []).filter((g) => !g.variantOf);
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const save = async () => {
    if (!d.name.trim() || busy) return;
    setBusy(true);
    setErr(null);
    const g = games.find((x) => x.id === d.game_id);
    const body = { name: d.name.trim().slice(0, NAME_MAX), description: d.description.trim().slice(0, DESCRIPTION_MAX), mode: d.mode, game_id: d.game_id || null, game: g ? gameLabel(g.id) : '', visibility: copy ? 'private' : d.visibility };
    try {
      const r = template?.id
        ? await updateTemplate(template.id, copy ? { name: body.name, description: body.description } : { ...body, keys: d.keys, ...(appVersion ? { app_version: appVersion } : {}) })
        : await saveTemplate({ ...body, keys: d.keys, modes: [], app_version: appVersion || '0.0.0' });
      toast({ kind: 'ok', title: template?.id ? t('hub.tpl.savedT', 'Template saved') : t('hub.tpl.created', 'Template created') });
      onSaved?.(r?.template || null);
    } catch (e) {
      setErr(hubErrorText(e));
      setBusy(false);
    }
  };
  return html`<${Modal} open wide onClose=${onClose} title=${template?.id ? t('hub.tpl.edit', 'Edit template') : t('hub.tpl.new', 'New rule template')}
    footer=${html`<button type="button" class="btn ghost" onClick=${onClose}>${t('common.cancel', 'Cancel')}</button>
      <button type="button" class="btn primary" disabled=${!d.name.trim() || busy} onClick=${save}>${busy ? t('hub.saving', 'Saving …') : t('common.save', 'Save')}</button>`}>
    <div class="stack hb-tpl-form">
      <div class="grid-2">
        <label class="field"><span>${t('hub.tpl.name', 'Name')}</span><input type="text" maxlength=${NAME_MAX} value=${d.name} data-pad-first onInput=${(e) => set({ name: e.target.value })} /></label>
        <label class="field"><span>${t('hub.tpl.game', 'Game')}</span><select value=${d.game_id} disabled=${copy} onChange=${(e) => set({ game_id: e.target.value })}>
          <option value="">${t('hub.tpl.anyGame', 'Any game')}</option>${games.map((g) => html`<option value=${g.id}>${gameLabel(g.id)}</option>`)}</select></label>
      </div>
      <label class="field"><span>${t('hub.tpl.desc', 'What makes it special (optional)')}</span><textarea rows="2" maxlength=${DESCRIPTION_MAX} value=${d.description} onInput=${(e) => set({ description: e.target.value })}></textarea></label>
      ${!copy && html`<div class="grid-2">
        <div class="field"><span id="hb-tpl-mode">${t('hub.tpl.for', 'For')}</span><div class="seg small" role="radiogroup" aria-labelledby="hb-tpl-mode">
          ${['soullink', 'nuzlocke'].map((m) => html`<button type="button" role="radio" aria-checked=${d.mode === m} class=${d.mode === m ? 'on' : ''} onClick=${() => set({ mode: m })}>${m === 'soullink' ? t('nav.soullink', 'SoulLink') : t('nav.nuzlocke', 'Nuzlocke')}</button>`)}</div></div>
        <div class="field"><span id="hb-tpl-vis">${t('hub.tpl.who', 'Who can see and use it')}</span><div class="seg small" role="radiogroup" aria-labelledby="hb-tpl-vis">
          ${Object.entries(VIS()).map(([v, label]) => html`<button type="button" role="radio" aria-checked=${d.visibility === v} class=${d.visibility === v ? 'on' : ''} disabled=${!canShare(ageBand, v)}
            title=${!canShare(ageBand, v) ? t('hub.err.ageRestricted', 'Under 16, this can only be shared with friends.') : undefined} onClick=${() => set({ visibility: v })}>${label}</button>`)}</div>
          ${d.visibility !== 'private' && html`<span class="small muted">${t('hub.tpl.modHint', 'Shared names and descriptions are checked by the mod team.')}</span>`}</div>
      </div>`}
      ${copy ? html`<p class="small muted">${t('hub.tpl.copyRules', 'A saved copy keeps its author’s rules – duplicate it to change them.')}</p>`
        : html`<section class="hb-sec"><${Head} title=${t('hub.tpl.rules', 'Rules')} /><${RulesEditor} mode=${d.mode} keys=${d.keys} onChange=${(keys) => set({ keys })} />
          <p class="small muted">${t('hub.tpl.editHint', 'Changing the rules makes a new version – runs and lobbies that used the old one keep it.')}</p></section>`}
      ${err && html`<p class="warning small" role="alert">${err}</p>`}
    </div>
  <//>`;
}

/** One template in a list: name, author and numbers, its rules in a few words, Use. */
function TemplateItem({ tpl, active, onOpen, onUse }) {
  const sum = rulesSummary(tpl.keys, tpl.modes, t);
  const by = tpl.mine && !tpl.saved_from ? t('hub.tpl.byYou', 'by you') : t('hub.tpl.by', 'by {name}', { name: nameOf(tpl.saved_from?.author || tpl.author) || t('hub.formerTrainer', 'A former trainer') });
  return html`<div class=${`hb-tpl-item ${active ? 'on' : ''}`}>
    <button type="button" class="hb-tpl-open" aria-current=${active ? 'true' : undefined} onClick=${onOpen}><b>${tpl.name}</b>
      <span class="small muted">${[by, tpl.stats?.started ? t('hub.tpl.runsN', '{count} run|{count} runs', { count: tpl.stats.started }) : '', tpl.saved_from?.updated ? t('hub.tpl.updatedShort', 'updated') : ''].filter(Boolean).join(' · ')}</span></button>
    <button type="button" class="btn small" onClick=${onUse}>${t('hub.tpl.use', 'Use')}</button>
    ${sum.length > 0 && html`<div class="hb-chips">${sum.slice(0, 4).map((s) => html`<span class="chip">${s}</span>`)}${sum.length > 4 && html`<span class="chip">+${sum.length - 4}</span>`}</div>`}
  </div>`;
}

/** A template in full: who made it, numbers, every rule, and what you can do with it. */
function TemplateDetail({ tpl, signedIn, ageBand, appVersion, onEdit, onChanged, onUse }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const old = needsUpdate(tpl, appVersion);
  const own = tpl.mine && !tpl.saved_from;
  const run = async (fn, okText) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fn();
      if (okText) toast({ kind: 'ok', title: okText });
      onChanged?.(r?.template || null);
    } catch (e) {
      toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: hubErrorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const share = (visibility) => run(() => updateTemplate(tpl.id, { visibility }), visibility === 'private' ? t('hub.tpl.nowPrivate', 'Only you see it now') : t('hub.tpl.nowShared', 'Shared – the mod team checks the text first'));
  const stats = tpl.stats || {};
  const wonPct = stats.finished ? Math.round((stats.won / stats.finished) * 100) : 0;
  return html`<div class="stack-l hb-tpl-detail">
    <div class="hb-tpl-head"><span class="hb-tagline">${[t('hub.tpl.tagline', 'Rule template'), tpl.mode === 'nuzlocke' ? t('nav.nuzlocke', 'Nuzlocke') : tpl.mode === 'soullink' ? t('nav.soullink', 'SoulLink') : '', tpl.game_id || tpl.game ? gameLabel(tpl.game_id, tpl.game) : ''].filter(Boolean).join(' · ')}</span>
      <h1 class="hb-h1">${tpl.name}</h1>
      <div class="row tight hb-tpl-by">${(tpl.saved_from?.author || tpl.author) ? html`<${UserChip} user=${tpl.saved_from?.author || tpl.author} size=${22} />` : html`<span class="small muted">${own ? t('hub.tpl.byYou', 'by you') : t('hub.formerTrainer', 'A former trainer')}</span>`}
        <span class="small muted">${[t('hub.tpl.version', 'version {n}', { n: tpl.version || 1 }), tpl.updated_at ? t('hub.tpl.updatedAgo', 'updated {when}', { when: ago(Date.parse(tpl.updated_at)) }) : ''].filter(Boolean).join(' · ')}</span>
        ${tpl.visibility && own && html`<span class="chip">${VIS()[tpl.visibility]}</span>`}${tpl.state === 'held' && html`<span class="chip hb-held-chip">${t('hub.tpl.held', 'Waiting for the mod team')}</span>`}</div>
      ${tpl.saved_from && html`<p class="small muted">${t('hub.tpl.copyOf', 'Your copy of “{name}” – the credit stays with its author.', { name: tpl.name })}</p>`}
      ${tpl.description && html`<p class="muted hb-lede">${tpl.description}</p>`}
      ${tpl.saved_from?.updated && html`<div class="warning info small row"><span class="grow">${t('hub.tpl.authorUpdated', 'Updated by {name} – your copy still has version {v}.', { name: nameOf(tpl.saved_from.author) || t('hub.formerTrainer', 'A former trainer'), v: tpl.saved_from.version })}</span>
        <button type="button" class="btn small" disabled=${busy} onClick=${() => run(() => updateCopy(tpl.id), t('hub.tpl.copyUpdated', 'Your copy has the new rules'))}>${t('hub.tpl.updateCopy', 'Update my copy')}</button></div>`}
      ${old && html`<p class="warning small" role="status">${t('hub.tpl.newer', 'This template was made with a newer souldew. Update the app to use it – nothing is applied half-way.')}</p>`}
      <div class="row hb-tpl-acts">
        <button type="button" class="btn primary" disabled=${old} data-pad-first onClick=${() => onUse(tpl)}>${t('hub.tpl.useNew', 'Use for a new run')}</button>
        ${signedIn && !tpl.mine && !tpl.saved_by_me && html`<button type="button" class="btn" disabled=${busy} onClick=${() => run(() => saveCopy(tpl), t('hub.tpl.savedCopy', 'Saved to My templates'))}>${t('hub.tpl.saveCopy', 'Save to my templates')}</button>`}
        ${tpl.saved_by_me && !tpl.mine && html`<span class="chip ok">${t('hub.tpl.inYours', 'In your templates')}</span>`}
        ${tpl.mine && html`<button type="button" class="btn ghost small" onClick=${() => onEdit(tpl)}><${HubIcon} name="edit" size=${12} />${t('hub.tpl.editShort', 'Edit')}</button>`}
        ${own && html`<button type="button" class="btn ghost small" disabled=${busy} onClick=${() => run(() => duplicateTemplate(tpl.id, t('hub.tpl.copyName', '{name} (copy)', { name: tpl.name }).slice(0, NAME_MAX)), t('hub.tpl.duplicated', 'Duplicated'))}><${HubIcon} name="copy" size=${12} />${t('hub.tpl.duplicate', 'Duplicate')}</button>`}
        <span class="spacer"></span>
        ${own && signedIn && html`<label class="hb-share"><${HubIcon} name="share" size=${12} /><span class="sr-only">${t('hub.tpl.who', 'Who can see and use it')}</span>
          <select value=${tpl.visibility || 'private'} disabled=${busy} aria-label=${t('hub.tpl.who', 'Who can see and use it')} onChange=${(e) => share(e.target.value)}>
            ${Object.entries(VIS()).map(([v, label]) => html`<option value=${v} disabled=${!canShare(ageBand, v)}>${label}</option>`)}</select></label>`}
        ${tpl.mine && html`<button type="button" class="btn ghost small" disabled=${busy} onClick=${() => run(() => deleteTemplate(tpl.id), t('hub.tpl.deleted', 'Template deleted'))}><${HubIcon} name="trash" size=${12} />${t('common.delete', 'Delete')}</button>`}
        ${!tpl.mine && signedIn && html`<button type="button" class="btn ghost small" onClick=${() => setReporting(true)}><${HubIcon} name="flag" size=${12} />${t('hub.report', 'Report')}</button>`}
      </div>
    </div>
    ${(stats.started > 0 || !own) && html`<div class="hb-numbers"><div><b>${stats.started || 0}</b><span>${t('hub.tpl.started', 'runs started')}</span></div><div><b>${stats.finished || 0}</b><span>${t('hub.tpl.finished', 'finished')}</span></div><div><b>${wonPct}%</b><span>${t('hub.tpl.won', 'won')}</span></div></div>`}
    <section class="hb-sec"><${Head} title=${t('hub.tpl.rules', 'Rules')} /><${RulesList} keys=${tpl.keys} modes=${tpl.modes} /></section>
    ${reporting && html`<${ReportDialog} target="template" refId=${tpl.id} userId=${tpl.author?.id} preview=${{ author: nameOf(tpl.author), where: t('hub.tpl.tagline', 'Rule template'), text: [tpl.name, tpl.description].filter(Boolean).join(' – ') }} onClose=${() => setReporting(false)} />`}
  </div>`;
}

export function TemplatesTab({ params = {}, me, signedIn }) {
  const { navigate, status } = useApp();
  const [scope, setScope] = useState(signedIn ? params.scope || 'mine' : 'mine');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(params.tpl || null);
  const [editing, setEditing] = useState(null);
  // a link into this tab while it is open (a feed item, a lobby's template): follow it
  useEffect(() => { if (signedIn && params.scope) setScope(params.scope); if (params.tpl) setPicked(params.tpl); }, [params.scope, params.tpl]);
  const [others, setOthers] = useState({ key: '', data: null, error: null });
  const appVersion = appVersionOf(status);
  const ageBand = me?.settings?.age_band || null;
  const own = scope === 'mine' || scope === 'saved';
  const mine = useMyTemplates({ scope: scope === 'saved' ? 'saved' : 'mine', enabled: own });
  const key = `${scope}|${q}`;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (own) return;
    setOthers({ key, data: null, error: null });
    browseTemplates({ scope, q }).then((data) => setOthers((o) => (o.key === key ? { ...o, data } : o))).catch((error) => setOthers((o) => (o.key === key ? { ...o, error } : o)));
  }, [key, own, tick]);
  const list = own ? mine.data?.templates : others.data?.templates;
  const loading = own ? mine.loading && !mine.data : others.key !== key || (!others.data && !others.error);
  const error = own ? (!mine.data && mine.error) : others.error;
  const current = useMemo(() => (list || []).find((x) => x.id === picked) || (list || [])[0] || null, [list, picked]);
  const use = (tpl) => openWizardWithPrefill({ template: tpl, mode: tpl.mode === 'nuzlocke' ? 'nuzlocke' : 'soullink' }, navigate);
  const reloadAll = (tpl) => { if (tpl?.id) setPicked(tpl.id); mine.reload(); if (!own) setTick((n) => n + 1); };
  const scopes = SCOPES().filter(([id]) => signedIn || id === 'mine');
  return html`<div class="stack-l">
    <div class="row hb-tpl-bar">
      <div class="seg small" role="radiogroup" aria-label=${t('hub.tpl.which', 'Which templates')}>${scopes.map(([id, label]) => html`<button type="button" role="radio" aria-checked=${scope === id} class=${scope === id ? 'on' : ''} onClick=${() => { setScope(id); setPicked(null); }}>${label}</button>`)}</div>
      ${!own && html`<label class="set-search hb-tpl-search" role="search"><${HubIcon} name="search" size=${14} /><input type="search" value=${q} placeholder=${t('hub.tpl.search', 'Search templates')} aria-label=${t('hub.tpl.search', 'Search templates')} onChange=${(e) => setQ(e.target.value.trim())} /></label>`}
      <span class="spacer"></span>
      <button type="button" class="btn" onClick=${() => setEditing({})}><${HubIcon} name="plus" size=${14} />${t('hub.tpl.new', 'New rule template')}</button>
    </div>
    ${!signedIn && html`<p class="small muted">${t('hub.tpl.local', 'Signed out, your templates stay on this computer. Sign in to sync and share them – they come along.')}</p>`}
    ${mine.data?.offline && own && html`<p class="warning info small">${t('hub.tpl.offline', 'Offline – these are your templates as last seen; changes wait until you’re back online.')}</p>`}
    ${loading ? html`<${HubState} />` : error ? html`<${HubState} kind="error" error=${error} onRetry=${() => reloadAll()} />`
      : !(list || []).length ? html`<${Empty} icon="scroll" title=${own ? t('hub.tpl.noneMine', 'No templates yet') : t('hub.tpl.noneHere', 'Nothing here yet')}
          text=${own ? t('hub.tpl.noneMineText', 'Save the rules of a run in the new-run wizard, or make one here. Others’ templates can be saved as a copy.') : t('hub.tpl.noneHereText', 'Shared templates show up here once people share them.')}>
          ${own && html`<button type="button" class="btn small" onClick=${() => setEditing({})}>${t('hub.tpl.new', 'New rule template')}</button>`}<//>`
        : html`<div class="hb-tpl hb-tpl-split">
          <section class="hb-sec" aria-label=${scopes.find(([id]) => id === scope)?.[1]}><div class="hb-tpl-list">${list.map((x) => html`<${TemplateItem} key=${x.id} tpl=${x} active=${current?.id === x.id} onOpen=${() => setPicked(x.id)} onUse=${() => use(x)} />`)}</div></section>
          <div>${current && html`<${TemplateDetail} key=${current.id} tpl=${current} signedIn=${signedIn} ageBand=${ageBand} appVersion=${appVersion} onEdit=${setEditing} onChanged=${reloadAll} onUse=${use} />`}</div>
        </div>`}
    ${editing && html`<${TemplateEditor} template=${editing.id ? editing : null} ageBand=${ageBand} appVersion=${appVersion} onClose=${() => setEditing(null)} onSaved=${(tpl) => { setEditing(null); reloadAll(tpl); }} />`}
  </div>`;
}
