// The play view's battle helper: where the player puts it (left or right of the game, folded in – #10) and which
// generation it judges by (the running game's, from its memory table entry: a DS game is Gen 4 or 5, a 3DS game 6 or
// 7 – the system alone made every 3DS battle a Gen 4 one: no Fairy attacks, Steel resisting Ghost, Tackle at 35).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moveInfo, effectiveness } from '../shared/typechart.mjs';

const src = (f) => readFileSync(new URL(`../web/views/${f}`, import.meta.url), 'utf8');
const MOVES = JSON.parse(readFileSync(new URL('../shared/data/moves.json', import.meta.url), 'utf8'));

test('battle helper folded in or not, remembered per profile (#10) – in the play view\'s dock', () => {
  const panel = src('session-info.mjs');
  // remembered in this profile, unfolded by default, anything else read as the default
  assert.match(panel, /const PANEL_KEY = 'sl-battle-panel';/);
  assert.match(panel, /const PANEL_DEFAULT = \{ collapsed: false, hits: false \};/);
  assert.match(panel, /return \{ collapsed: v\?\.collapsed === true, hits: v\?\.hits === true \};/);
  assert.match(panel, /localStorage\.setItem\(PANEL_KEY, JSON\.stringify\(next\)\)/);
  // one button on the panel: fold it in / out (the dock is its one place – no left / right any more)
  assert.match(panel, /aria-expanded=\$\{!collapsed\} onClick=\$\{\(\) => onPrefs\(\{ collapsed: !collapsed \}\)\}/);
  assert.doesNotMatch(panel, /onPrefs\(\{ side/);
  // the play view hands the choice over and puts the panel in its card (views/playzones.mjs)
  const play = src('play.mjs');
  assert.match(play, /const \[panelPrefs, setPanelPrefs\] = useBattlePanelPrefs\(\);/);
  assert.match(play, /collapsed=\$\{panelPrefs\.collapsed\} onPrefs=\$\{setPanelPrefs\}/);
  assert.match(play, /battle: card\('battle', battleEl, \{ dot: 'live' \}\)/);
});

test('the battle helper, team and savestates judge by the running game\'s generation, not the system\'s', () => {
  const play = src('play.mjs');
  assert.match(play, /if \(Number\.isInteger\(entry\.gen\)\) setLiveGen\(/);
  // (a DS game by its game code: Black/White, Black 2/White 2 are Gen 5 – #87)
  assert.match(play, /const gameGen = liveGen \|\| \(GEN\[target\.system\] \? systemGeneration\(target\.system, target\.code\) : null\);/);
  assert.equal(play.split('gen=${GEN[target.system]}').length - 1, 0, 'no component gets the system\'s generation');
  for (const c of ['BattlePanel', 'StatePanel', 'LinkedPairs', 'PartyGrid']) assert.match(play, new RegExp(`<\\$\\{${c}\\}[^>]*gen=\\$\\{gameGen\\}`), c);
  // what it changes: a Gen 7 battle (Sun's Rowlet against a Fairy or Steel type) …
  assert.equal(moveInfo(MOVES, 33, 7).power, 40); // Tackle
  assert.equal(moveInfo(MOVES, 33, 4).power, 35);
  assert.equal(effectiveness('ghost', ['steel'], 7), 1);
  assert.equal(effectiveness('ghost', ['steel'], 4), 0.5);
  // … and Black/White's moves by Gen 5 (Tackle 50), not Gen 4
  assert.equal(moveInfo(MOVES, 33, 5).power, 50);
});

test('"What hits …" (the opponent\'s moves) folds in – folded by default, remembered with the panel, a real button', () => {
  const panel = src('session-info.mjs');
  // folded unless the player opened it (anything else stored reads as folded)
  assert.match(panel, /collapsed: v\?\.collapsed === true, hits: v\?\.hits === true/);
  assert.match(panel, /export function BattlePanel\(\{[^}]*hitsOpen = false[^}]*\}\)/);
  assert.match(panel, /hits=\$\{onPrefs \? \{ open: hitsOpen, toggle: \(\) => onPrefs\(\{ hits: !hitsOpen \}\) \} : null\}/);
  // a button in the head line: keyboard and screen readers know it opens / closes the list it controls
  assert.match(panel, /<button type="button" class="bt-fold" aria-expanded=\$\{open\} aria-controls=\$\{listId\} onClick=\$\{hits\.toggle\}>/);
  assert.match(panel, /name=\$\{open \? 'chevUp' : 'chevDown'\}/);
  // folded: no move in the page at all, only the head line
  assert.match(panel, /<ul class="bt-moves" id=\$\{listId\} hidden=\$\{!open\}>\n\s+\$\{open && incoming\.map/);
  // the play view hands the choice over
  assert.match(src('play.mjs'), /collapsed=\$\{panelPrefs\.collapsed\} onPrefs=\$\{setPanelPrefs\} hitsOpen=\$\{panelPrefs\.hits\}/);
  const css = readFileSync(new URL('../web/session-info.css', import.meta.url), 'utf8');
  assert.match(css, /\.bt-fold:hover, \.bt-fold:focus-visible \{ color: var\(--ink\); \}/);
  // folded, the team check's "takes" tip doesn't name the foe's move either – only how hard it hits
  assert.match(panel, /hideFoeMoves=\$\{!!onPrefs && !hitsOpen\}/);
  assert.match(panel, /hideFoeMoves && typeof mu\.takesBy === 'number' \? t\('battle\.takesTipHidden'/);
});

test('who is out, when the reader only guesses (#90): a tap in "Your team against …" marks it – until the guess moves or the battle ends', () => {
  const panel = src('session-info.mjs');
  // only while the reader says it guesses (shared/live/gen67.mjs active.guess) – a battle that says who is out stays as it was
  assert.match(panel, /const unsure = !battle\.actives\?\.length && !!battle\.active\?\.guess;/);
  // the mark holds while the reader's guess is the one it was made against, never on a Pokémon that is down
  assert.match(panel, /mark\.at === battle\.active\.index \? team\.find\(\(m\) => markKey\(m\) === mark\.key && !fainted\(m\)\) : null/);
  assert.match(panel, /const outs = marked \? \[marked\] : outIdx\.length/);
  // the state lives in the panel, which goes when the battle does (play.mjs renders it only with an opponent)
  assert.match(panel, /const \[mark, setMark\] = useState\(null\);\n\s+const foe = battle\?\.enemy;\n\s+if \(!foe\) return null;/);
  assert.match(src('play.mjs'), /const battleEl = battle\?\.enemy && html`<\$\{BattlePanel\}/);
  // a real button with its state for screen readers, and one quiet line saying why
  assert.match(panel, /<button type="button" class="bt-team-mon bt-mark" aria-pressed=\$\{isOut\} title=\$\{t\('battle\.markOut'/);
  assert.match(panel, /onMark && html`<p class="tiny faint bt-mark-hint">\$\{t\('battle\.markHint'/);
  const en = JSON.parse(readFileSync(new URL('../web/i18n/en.json', import.meta.url), 'utf8'));
  for (const lang of ['de', 'fr', 'es', 'it']) {
    const d = JSON.parse(readFileSync(new URL(`../web/i18n/${lang}.json`, import.meta.url), 'utf8'));
    for (const k of ['battle.markHint', 'battle.markOut']) assert.ok(d[k] && en[k], `${lang} ${k}`);
  }
});
