// "Show what I'm playing on Discord" (Settings › Online › Discord): what the page tells the local server for the
// player's Discord status – the server hands it to the Discord app on this computer (server/lib/discordactivity.mjs,
// server/lib/discordipc.mjs). Discord shows exactly these texts, so they are written here, in the app language:
//
//   in the menus           "In the menus"
//   a game                 "Pokémon Emerald"                 · "Route 104 · 3 badges"
//   a Nuzlocke             "Pokémon Emerald"                 · "Nuzlocke · Route 104 · 3 badges"
//   a SoulLink             "SoulLink · Pokémon Emerald"      · "Route 104 · 3 badges"   (2 of 3 – the players online)
//   Play together          "Play together · Pokémon Emerald" · …
//
// with the time the game started and the console as the small picture. Never a run's name (it can be a file name),
// an invite code, a partner's name or a file path. "Show the area" off: no area. Streamer mode (lib/streamer.mjs)
// on top: a game souldew doesn't know by name is called by its console only (its title could be a file name).
// 3.1's challenge modes: `challenges` (short labels, e.g. "Hardcore") go into the state after the mode, and
// `small` / `smallText` may name the mode's own small picture (server/lib/discordactivity.mjs SMALL_ART).
import { useEffect } from '/vendor/htm-preact.mjs';
import { t } from './i18n.mjs';
import { api } from './api.mjs';
import { gameById, hackById, gameTitle } from './data.mjs';
import { stripFileNames } from '/shared/liveruns.mjs';
import { shortGameName } from '/shared/social.mjs';

export const EVERY_MS = 60_000; // the report again – the server clears the activity after 3 minutes without one
export const CONSOLES = { gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', nds: 'Nintendo DS', '3ds': 'Nintendo 3DS' };
const SEP = ' · ';

/** "Pokémon Emerald Version" → "Pokémon Emerald", "Pokémon Black Version 2" → "Pokémon Black 2"; other titles as they are. */
export function discordTitle(title) {
  const s = String(title || '').trim();
  return /\bVersion\b/.test(s) && /^Pok[eé]mon\s/i.test(s) ? `Pokémon ${shortGameName(s)}` : s;
}

/**
 * The game's name for Discord → { title, known }: a ROM hack by its hack's name, a game by its catalog title (in the
 * app language), else the ROM's own title / the label without file endings (`known: false` – it may be a file name).
 */
export function discordGame({ target, manifest } = {}, lookup = { gameById, hackById, gameTitle }) {
  const run = target?.kind === 'run';
  const hack = run && manifest?.game?.hackId ? lookup.hackById(manifest.game.hackId) : null;
  if (hack?.name) return { title: hack.name, known: true };
  if (run && typeof manifest?.game?.hackName === 'string' && manifest.game.hackName.trim()) return { title: stripFileNames(manifest.game.hackName).trim(), known: true };
  // a library game with a patch: the patch's name (a patch of no known hack is named after its file – `known: false`)
  if (!run && target?.params?.patch) return { title: stripFileNames(target.label || '').trim(), known: false };
  const g = lookup.gameById(target?.gameId || (run ? manifest?.game?.id : null));
  // a library game: its label is the hack's name, a hack typed in, or the catalog title (views/play.mjs useTarget)
  if (!run && g && target?.label) return { title: discordTitle(stripFileNames(target.label).trim()), known: true };
  if (g) return { title: discordTitle(lookup.gameTitle(g)), known: true };
  const raw = stripFileNames(run ? target?.title || '' : target?.label || target?.title || '').trim();
  return { title: raw, known: false };
}

const badgesText = (n) => (n === 1 ? t('dpr.badge', '1 badge') : t('dpr.badges', '{n} badges', { n }));

/**
 * What goes to /api/discord/activity. `play`: null (no game – the menus) or
 * { system, game: { title, known }, mode: 'solo'|'nuzlocke'|'soullink'|'together', area, badges, online, players, run,
 *   start, challenges?, small?, smallText? }. `prefs`: { area } ("Show the area"), `streamer`: streamer mode.
 */
export function discordReport(play, { area: showArea = true, streamer = false } = {}) {
  const button = t('dpr.get', 'Get souldew');
  if (!play) return { details: t('dpr.menus', 'In the menus'), button };
  const consoleName = CONSOLES[play.system] || '';
  let title = String(play.game?.title || '').trim();
  if (!title || (streamer && !play.game?.known)) title = consoleName ? t('dpr.consoleGame', 'A {console} game', { console: consoleName }) : t('dpr.aGame', 'A game');
  const group = play.mode === 'soullink' || play.mode === 'together';
  const modeName = play.mode === 'soullink' ? 'SoulLink' : play.mode === 'together' ? t('pt.title', 'Play together') : play.mode === 'nuzlocke' ? 'Nuzlocke' : '';
  const details = group ? `${modeName}${SEP}${title}` : title;
  const parts = [];
  if (play.mode === 'nuzlocke') parts.push(modeName);
  for (const c of Array.isArray(play.challenges) ? play.challenges : []) if (typeof c === 'string' && c.trim()) parts.push(c.trim());
  if (showArea && typeof play.area === 'string' && play.area.trim()) parts.push(play.area.trim());
  if (Number.isInteger(play.badges) && play.badges > 0) parts.push(badgesText(play.badges));
  const out = { details, button, system: play.system };
  if (parts.length) out.state = parts.join(SEP);
  if (consoleName) out.smallText = consoleName;
  if (typeof play.small === 'string') {
    out.small = play.small;
    if (typeof play.smallText === 'string') out.smallText = play.smallText;
  }
  if (Number.isFinite(play.start)) out.start = play.start;
  const max = Number(play.players);
  if (group && play.run && Number.isInteger(max) && max >= 2) {
    out.run = String(play.run);
    out.party = { size: Math.min(max, Math.max(1, 1 + (Number(play.online) || 0))), max };
  }
  return out;
}

/**
 * The page's reporter: `send(report)` on every change and every minute while the setting is on; `send({ off: true })`
 * once when it goes off. setPlay(play | null) from the play view, setPrefs({ on, area, streamer }) from the app.
 */
export function discordReporter({ send, every = EVERY_MS, timers = globalThis }) {
  let play = null;
  let prefs = null; // null until the app said (the setting isn't known yet: nothing is sent)
  let last = '';
  let timer = null;
  const current = () => discordReport(play, prefs);
  const tick = () => {
    if (prefs?.on) send(current());
  };
  const update = () => {
    if (!prefs) return;
    if (!prefs.on) {
      if (timer) timers.clearInterval(timer);
      timer = null;
      if (last !== 'off') send({ off: true });
      last = 'off';
      return;
    }
    const r = current();
    const key = JSON.stringify(r);
    if (key === last) return;
    last = key;
    send(r);
    if (!timer) timer = timers.setInterval(tick, every);
  };
  return {
    setPlay(next) {
      play = next || null;
      update();
    },
    setPrefs(next) {
      prefs = { on: next?.on !== false, area: next?.area !== false, streamer: !!next?.streamer };
      update();
    },
    get report() { return prefs?.on ? current() : null; },
  };
}

// ---- the app's side: one reporter for the page ------------------------------------------------------------------
let shared = null;
const reporter = () => {
  if (!shared) shared = discordReporter({ send: (r) => api.post('/api/discord/activity', r).catch(() => {}) });
  return shared;
};

/** app.mjs: the setting, "Show the area" and streamer mode – nothing is sent before the config is known. */
export function useDiscordPrefs(cfg, streamer) {
  const known = !!cfg;
  const on = cfg?.discordActivity !== false;
  const area = cfg?.discordArea !== false;
  useEffect(() => {
    if (known) reporter().setPrefs({ on, area, streamer });
  }, [known, on, area, streamer]);
}

/** views/play.mjs: the running game (null while it loads or stopped) – back to "In the menus" when the view goes. */
export function useDiscordPlay(play) {
  const key = play ? JSON.stringify(play) : '';
  useEffect(() => { reporter().setPlay(play); }, [key]);
  useEffect(() => () => reporter().setPlay(null), []);
}
