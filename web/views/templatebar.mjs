// Rule templates in the new-run wizard's Rules step (and on a run's Rules tab): "Load template" (My templates – own
// ones and saved copies – and, signed in, the popular ones), "Save as template", and what came of a loaded one: its name,
// "changed from template" once a rule was changed, the rules this game or run can't have (never skipped silently), a
// template that needs a newer souldew, and the honour rules of the weekly challenge. Pure rules: shared/ruletemplates.mjs;
// storage and sync: web/lib/mytemplates.mjs.
import { html, useState, useEffect } from '/vendor/htm-preact.mjs';
import { Modal, useApp } from '../lib/ui.mjs';
import { Icon } from '../lib/icons.mjs';
import { t } from '../lib/i18n.mjs';
import { useAccount } from '../lib/account.mjs';
import { useMyTemplates, browseTemplates, saveTemplate, saveCopy } from '../lib/mytemplates.mjs';
import { rulesSummary, skippedText, templateFromRules, differsFrom, NAME_MAX, DESCRIPTION_MAX } from '/shared/ruletemplates.mjs';

/** A rule's name for the notices (the same words as the rule editors). */
export function ruleLabel(id) {
  return {
    hardCap: t('rules.hardCap', 'Hard cap: no EXP at the cap'), levelCaps: t('nzr.caps', 'Level caps'), dupes: t('rules.dupes', 'Dupes clause'),
    typeClause: t('rules.type', 'Type rule'), gifts: t('nzr.gifts', 'Gifts & eggs'), linkTrades: t('tpl.ruleTrades', 'Trades between us'),
    linkBattles: t('tpl.ruleBattles', 'Battles between us'), linkBattleDeaths: t('tpl.ruleBattleDeaths', 'Link battle deaths count'), linkWagers: t('tpl.ruleWagers', 'Wagers'),
    linkWagerCap: t('tpl.ruleWagerCap', 'Wager limit'), raids: t('tpl.ruleRaids', 'Raids'), raidDeaths: t('tpl.ruleRaidDeaths', 'Raid deaths count'),
    clock: t('tpl.ruleClock', 'Game clock'), failKillsPair: t('tpl.ruleFailKills', 'Missed encounter costs the pair'), deathless: t('nzr.deathless', 'Deathless'),
    blackout: t('nzr.blackout', 'Blackout'), statics: t('nzr.statics', 'Static encounters'), nicknames: t('nzr.nicknames', 'Nickname every catch'),
    noBattleItems: t('nzr.noItems', 'No items in battle'), setMode: t('nzr.setMode', '“Set” battle style'), centerLimit: t('nz.centers', 'Pokémon Center limit'),
    cheats: t('nzr.cheatsAll', 'Allow cheats'), cheatSet: t('rules.cheatSet', 'Allowed cheats'), lives: t('lives.title', 'Lives'), livesPool: t('lives.title', 'Lives'),
    shinyClause: t('nzr.shiny', 'Shiny clause'), missedDupes: t('rules.missedDupes', 'Fled or knocked-out encounters count as dupes'),
    autoAssign: t('tpl.ruleAutoAssign', 'Catches filed automatically'), autoDeath: t('nzr.autoDeath', 'Fainted means dead'), typeHelp: t('rules.sumTypeHelp', 'Type matchup help'),
    startAtBalls: t('rules.sumBalls', 'Nothing counts before the first Poké Balls'), saveImports: t('rules.sumSaveImports', 'Importing a save file'),
    itemGifts: t('rules.itemGifts', 'Gifts between us'),
  }[id] || id;
}

const fits = (tpl, mode) => tpl.mode === 'any' || tpl.mode === mode;

/**
 * One template in a list – the look of the wizard's saved randomizer presets: the whole card picks it, the copy button
 * (popular ones) beside it.
 */
function TemplateRow({ tpl, mode, onUse, busy, extra = null }) {
  const sum = rulesSummary(tpl.keys, tpl.modes, t);
  const by = tpl.saved_from ? tpl.saved_from.author?.name || t('hub.formerTrainer', 'A former trainer') : !tpl.mine && tpl.author ? tpl.author.name : null;
  const other = !fits(tpl, mode);
  const tags = [
    tpl.mode !== 'any' && (tpl.mode === 'nuzlocke' ? t('runs.modeSolo', 'Solo Nuzlocke') : t('tpl.modeSoulLink', 'SoulLink')),
    tpl.local && t('tpl.onThisComputer', 'On this computer'),
    by && t('tpl.byName', 'by {name}', { name: by }),
    tpl.stats?.started > 0 && t('tpl.started', 'started {n}×', { n: tpl.stats.started }),
  ].filter(Boolean);
  return html`<div class="row nowrap" style="align-items:stretch" key=${tpl.id}>
    <button class=${`preset grow ${other ? 'faint' : ''}`} disabled=${busy} onClick=${() => onUse(tpl)}
      title=${other ? t('tpl.otherModeHint', 'Made for the other kind of run – only the rules that fit are used.') : undefined}>
      <span class="radio"></span><span><b>${tpl.name}</b>${tags.length ? html` <span class="faint small">${tags.join(' · ')}</span>` : ''}
        ${tpl.saved_from?.updated && html` <span class="chip ok">${t('tpl.authorUpdated', 'Updated by its author')}</span>`}</span>
      <span class="desc">${tpl.description ? html`${tpl.description}<br />` : ''}${sum.length ? sum.join(' · ') : t('tpl.defaults', 'The standard rules')}</span></button>
    ${extra && html`<div class="stack" style="gap:4px; justify-content:center">${extra}</div>`}
  </div>`;
}

/** "Load template": My templates (own + saved copies) and, signed in, the popular ones. */
export function LoadTemplateModal({ mode, gameId, onPick, onClose }) {
  const acct = useAccount();
  const signed = !!acct.session?.signedIn;
  const [tab, setTab] = useState('mine');
  const mine = useMyTemplates({ enabled: tab === 'mine' });
  const [pop, setPop] = useState({ data: null, error: null });
  const [busy, setBusy] = useState(false);
  const { toast } = useApp();
  useEffect(() => {
    if (tab !== 'popular' || !signed) return undefined;
    let off = false;
    setPop({ data: null, error: null });
    browseTemplates({ scope: 'popular', mode, gameId: gameId || '' }).then((data) => !off && setPop({ data, error: null })).catch((error) => !off && setPop({ data: null, error }));
    return () => { off = true; };
  }, [tab, signed]);
  const list = tab === 'mine' ? mine.data?.templates : pop.data?.templates;
  const error = tab === 'mine' ? mine.error : pop.error;
  const sorted = (list || []).slice().sort((a, b) => Number(fits(b, mode)) - Number(fits(a, mode)));
  const pick = (tpl) => {
    onPick(tpl, tab === 'mine' ? mine.data?.app_version : pop.data?.app_version);
    onClose();
  };
  const keep = async (tpl) => {
    setBusy(true);
    try {
      await saveCopy(tpl);
      toast({ kind: 'ok', title: t('tpl.copySaved', 'Saved to My templates'), text: tpl.name });
    } catch (e) {
      toast({ kind: 'death', title: t('tpl.copyFailed', 'Couldn’t save the template'), text: e.message });
    }
    setBusy(false);
  };
  return html`<${Modal} open=${true} onClose=${onClose} title=${t('tpl.loadTitle', 'Load rules from a template')} wide=${true}>
    <div class="stack">
      <div class="seg" role="tablist" aria-label=${t('tpl.loadTitle', 'Load rules from a template')}>
        <button role="tab" aria-selected=${tab === 'mine'} class=${tab === 'mine' ? 'on' : ''} onClick=${() => setTab('mine')}>${t('tpl.mine', 'My templates')}</button>
        <button role="tab" aria-selected=${tab === 'popular'} class=${tab === 'popular' ? 'on' : ''} onClick=${() => setTab('popular')}>${t('tpl.popular', 'Popular')}</button>
      </div>
      ${tab === 'popular' && !signed ? html`<p class="small muted">${t('tpl.popularSignIn', 'Sign in with your souldew account (Settings › Account) to see the templates other players share.')}</p>`
        : error ? html`<p class="warning" role="alert">${error.message}</p>`
          : !list ? html`<p class="small muted">${t('common.loading', 'Loading …')}</p>`
            : !list.length ? html`<p class="small muted">${tab === 'mine' ? t('tpl.noneMine', 'No templates yet. Set up the rules you like and save them with “Save as template”.') : t('tpl.nonePopular', 'Nobody shared a template for this yet.')}</p>`
              : html`<div class="stack" style="gap:8px">${sorted.map((tpl) => html`<${TemplateRow} tpl=${tpl} mode=${mode} onUse=${pick} busy=${busy}
                  extra=${tab === 'popular' && !tpl.saved_by_me && html`<button class="btn small ghost" disabled=${busy} onClick=${() => keep(tpl)}>${t('tpl.saveCopy', 'Save a copy')}</button>`} />`)}</div>`}
      ${tab === 'mine' && mine.data?.offline && html`<p class="small faint">${t('tpl.offlineCopy', 'Offline – these are your templates as last seen.')}</p>`}
    </div>
  <//>`;
}

/**
 * "Save as template": name, a few words, who may see it (signed in – private unless chosen; signed out the template is
 * kept on this computer and goes to the account at the next sign-in). rules: the run's rules; mode: its mode.
 */
export function SaveTemplateModal({ rules, mode, game, gameId, onClose, onSaved }) {
  const acct = useAccount();
  const signed = !!acct.session?.signedIn;
  const { toast } = useApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const draft = templateFromRules(rules, [], { name, description, mode, game, gameId });
      const { app_version: _ignored, ...body } = draft; // eslint-disable-line no-unused-vars
      const r = await saveTemplate({ ...body, visibility: signed ? visibility : 'private' });
      toast({ kind: 'ok', title: t('tpl.saved', 'Template saved'), text: r.template?.name || name });
      onSaved?.(r.template);
      onClose();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };
  const vis = [['private', t('tpl.visPrivate', 'Only me')], ['friends', t('tpl.visFriends', 'Friends')], ['public', t('tpl.visPublic', 'Everyone')]];
  return html`<${Modal} open=${true} onClose=${onClose} title=${t('tpl.saveTitle', 'Save these rules as a template')}
    footer=${html`<button class="btn ghost" onClick=${onClose}>${t('common.cancel', 'Cancel')}</button>
      <button class="btn primary" disabled=${busy || !name.trim()} onClick=${save}><${Icon} name="save" size=${15} />${t('common.save', 'Save')}</button>`}>
    <div class="stack">
      <label class="field"><span>${t('tpl.name', 'Name')}</span>
        <input type="text" maxLength=${NAME_MAX} value=${name} placeholder=${t('tpl.namePh', 'e.g. Hardcore duo')} onInput=${(e) => setName(e.target.value)}
          ref=${(el) => el && !el.dataset.focused && (el.dataset.focused = '1', el.focus())} /></label>
      <label class="field"><span>${t('tpl.description', 'A few words (optional)')}</span>
        <textarea rows="3" maxLength=${DESCRIPTION_MAX} value=${description} onInput=${(e) => setDescription(e.target.value)}></textarea></label>
      ${signed ? html`<div class="field"><span>${t('tpl.visibility', 'Who can see it')}</span>
          <div class="seg" role="radiogroup" aria-label=${t('tpl.visibility', 'Who can see it')}>${vis.map(([v, l]) => html`<button type="button" role="radio" aria-checked=${visibility === v}
            class=${visibility === v ? 'on' : ''} onClick=${() => setVisibility(v)}>${l}</button>`)}</div>
          <span class="hint">${visibility === 'private' ? t('tpl.visPrivateHint', 'Only in your templates – nobody else sees it.')
            : t('tpl.visSharedHint', 'Shared templates are checked like everything people write in the community. Under 16, templates can only be shared with friends.')}</span></div>`
        : html`<p class="small muted">${t('tpl.localHint', 'Kept on this computer. Sign in with your souldew account to have it everywhere and to share it.')}</p>`}
      ${error && html`<p class="warning" role="alert">${error}</p>`}
    </div>
  <//>`;
}

/**
 * The Rules step's template bar. applied: { source, template, base: { keys, modes }, skipped, needsUpdate, honour, host,
 * week } or null; current: the rules as they stand now; onLoad(template, appVersion): the player picked one.
 */
export function TemplateBar({ mode, applied, current, game, gameId, onLoad, onClear }) {
  const [dialog, setDialog] = useState(null);
  const keys = templateFromRules(current, [], { mode }).keys;
  const changed = !!applied?.base && !applied.needsUpdate && differsFrom(applied.base.keys, applied.base.modes, keys, []);
  const what = applied?.source === 'lobby' ? (applied.host ? t('tpl.fromLobbyOf', 'Rules from {name}’s lobby', { name: applied.host }) : t('tpl.fromLobby', 'Rules from the lobby'))
    : applied?.source === 'challenge' ? t('tpl.fromChallenge', 'Weekly challenge {week}', { week: applied.week || '' })
      : applied?.template ? t('tpl.fromTemplate', 'Rules from “{name}”', { name: applied.template.name }) : null;
  return html`<div class="tpl-bar stack-s">
    <div class="row">
      <button class="btn small" onClick=${() => setDialog('load')}><${Icon} name="load" size=${14} />${t('tpl.load', 'Load template')}</button>
      <button class="btn small ghost" onClick=${() => setDialog('save')}><${Icon} name="save" size=${14} />${t('tpl.saveAs', 'Save as template')}</button>
    </div>
    ${applied && applied.needsUpdate && html`<p class="warning" role="status">${t('tpl.needsUpdate', 'This template was made with a newer souldew and uses rules this version doesn’t know. Update souldew to use it – nothing was changed.')}
      ${onClear && html` <button class="btn small ghost" onClick=${onClear}>${t('common.close', 'Close')}</button>`}</p>`}
    ${applied && !applied.needsUpdate && what && html`<div class="tpl-applied warning info" role="status">
      <div class="row nowrap"><span class="grow"><b>${what}</b>${applied.source === 'lobby' && !changed ? html` · <span class="small">${t('tpl.exactly', 'exactly as the host set them')}</span>` : ''}</span>
        ${changed && html`<span class="chip">${t('tpl.changed', 'Changed from template')}</span>`}</div>
      ${applied.skipped?.length > 0 && html`<div class="small"><span>${t('tpl.skippedHead', 'Not used here:')}</span>
        <ul class="tpl-skipped">${applied.skipped.map((s) => html`<li key=${s.id}>${skippedText(s, t, ruleLabel)}</li>`)}</ul></div>`}
      ${applied.honour?.length > 0 && html`<div class="small"><span>${t('tpl.honourHead', 'Play these by honour – souldew can’t check them:')}</span>
        <ul class="tpl-skipped">${applied.honour.map((h, i) => html`<li key=${i}>${h.text || h.name}</li>`)}</ul></div>`}
    </div>`}
    ${dialog === 'load' && html`<${LoadTemplateModal} mode=${mode} gameId=${gameId} onPick=${onLoad} onClose=${() => setDialog(null)} />`}
    ${dialog === 'save' && html`<${SaveTemplateModal} rules=${current} mode=${mode} game=${game} gameId=${gameId} onClose=${() => setDialog(null)} />`}
  </div>`;
}
