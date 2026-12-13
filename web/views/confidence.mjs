// How sure souldew is of what it reads, said calmly: "checked" (seen reading this very game – shared/data/verified.json)
// or "recognised, not checked yet" (shared/live/features.mjs featureConfidence), and in the play view "not sure – please
// enter it by hand" when the session's self-check failed (shared/live/selfcheck.mjs). No badge per feature: the library
// lists the features in two short lines, the play view says one line about the team.
import { html } from '/vendor/htm-preact.mjs';
import { t } from '../lib/i18n.mjs';
import { FEATURES, shownAs } from '/shared/live/features.mjs';

/** A feature's name in the "souldew reads" lines. */
export const featureLabel = (k) => ({
  party: t('reads.party', 'team'), items: t('reads.items', 'held items'), moves: t('reads.moves', 'moves'), location: t('reads.location', 'place'),
  battle: t('reads.battle', 'battles'), catch: t('reads.catch', 'catches'), types: t('reads.types', 'types and matchups'), caps: t('reads.caps', 'level caps'),
}[k] || k);

/**
 * The features of a confidence (featureConfidence / sessionConfidence) in the groups the UI shows: { checked,
 * recognised, unsure, off } – lists of feature keys in FEATURES order. `partialTypes`: types read without their matchups
 * (romFeatures 'partial') – named so in the lists.
 */
export function confidenceGroups(conf) {
  const out = { checked: [], recognised: [], unsure: [], off: [] };
  for (const k of FEATURES) {
    const g = shownAs(conf?.[k]?.level || 'off');
    (out[g] || out.off).push(k);
  }
  return out;
}

/**
 * The play view's line about the team (web/views/play.mjs, under the live status): "Checked in this game", "Recognised –
 * not checked in this game yet", or – the self-check failed – "Not sure: please enter catches by hand" with why. Nothing
 * while live tracking hasn't found the team.
 */
export function ConfidenceNote({ conf, live = false, isRun = false }) {
  const party = conf?.party?.level;
  if (party === 'unsure') {
    return html`<p class="small conf-note unsure" role="status">
      <b>${t('conf.unsure', 'Not sure – please enter it by hand.')}</b>
      ${' '}${isRun ? t('conf.unsureRun', 'souldew’s checks of what it reads from your team don’t add up in this game, so it counts nothing rather than something wrong. Enter catches and losses by hand until it is sure again.')
        : t('conf.unsureSolo', 'souldew’s checks of what it reads from your team don’t add up in this game, so it shows nothing rather than something wrong.')}</p>`;
  }
  if (!live || !party || party === 'off') return null;
  return html`<p class="tiny faint conf-note" title=${party === 'verified' ? t('conf.checkedHint', 'souldew was seen reading this game correctly – team, place, battles as the game showed them.')
    : t('conf.recognisedHint', 'souldew knows this game and checks every reading as it comes, but hasn’t been seen playing this very version yet.')}>
    ${party === 'verified' ? t('conf.checked', 'Checked in this game') : t('conf.recognised', 'Recognised – not checked in this game yet')}</p>`;
}
