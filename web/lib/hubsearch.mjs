// "Find players" quick search (Community › Find players): what someone types – "Emerald SoulLink, German, tonight",
// "Smaragd nuzlocke deutsch heute abend chill" – becomes filters (game, mode, language, when, playstyle) the lobby list
// asks for; what isn't understood stays as free text. Pure: the game names come from the app's catalog (passed in),
// so test/hubsearch.test.mjs checks it with shared/data/catalog.json.

/** lowercase, no accents, punctuation as spaces ("Pokémon Weiß-2," → "pokemon weiss 2"). */
export function normalize(s) {
  return String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

// the games' names in the app's other languages (by the base game's catalog id) – English comes from the catalog
const ALIASES = {
  'pokemon-red': ['rot', 'rouge', 'rossa', 'roja'], 'pokemon-blue': ['blau', 'bleue', 'blu', 'azul'], 'pokemon-yellow': ['gelb', 'jaune', 'gialla', 'amarilla'],
  'pokemon-gold': ['oro'], 'pokemon-silver': ['silber', 'argent', 'argento', 'plata'], 'pokemon-crystal': ['kristall', 'cristal', 'cristallo'],
  'pokemon-ruby': ['rubin', 'rubis', 'rubino', 'rubi'], 'pokemon-sapphire': ['saphir', 'zaffiro', 'zafiro'], 'pokemon-emerald': ['smaragd', 'emeraude', 'smeraldo', 'esmeralda'],
  'pokemon-firered': ['feuerrot', 'rouge feu', 'rosso fuoco', 'rojo fuego', 'fr'], 'pokemon-leafgreen': ['blattgrun', 'vert feuille', 'verde foglia', 'verde hoja', 'lg'],
  'pokemon-diamond': ['diamant', 'diamante'], 'pokemon-pearl': ['perl', 'perle', 'perla'], 'pokemon-platinum': ['platin', 'platine', 'platino', 'plat'],
  'pokemon-heartgold': ['hg', 'or heartgold', 'oro heartgold'], 'pokemon-soulsilver': ['ss', 'argent soulsilver', 'plata soulsilver', 'argento soulsilver'],
  'pokemon-black': ['schwarz', 'noire', 'nera', 'negra'], 'pokemon-white': ['weiss', 'blanche', 'bianca', 'blanca'],
  'pokemon-black-2': ['schwarz 2', 'noire 2', 'nera 2', 'negra 2', 'b2'], 'pokemon-white-2': ['weiss 2', 'blanche 2', 'bianca 2', 'blanca 2', 'w2'],
  'pokemon-omega-ruby': ['omega rubin', 'rubis omega', 'rubino omega', 'rubi omega', 'or'], 'pokemon-alpha-sapphire': ['alpha saphir', 'saphir alpha', 'zaffiro alpha', 'zafiro alfa', 'as'],
  'pokemon-sun': ['sonne', 'soleil', 'sole', 'sol'], 'pokemon-moon': ['mond', 'lune', 'luna'],
  'pokemon-ultra-sun': ['ultrasonne', 'ultra soleil', 'ultrasole', 'ultrasol'], 'pokemon-ultra-moon': ['ultramond', 'ultra lune', 'ultraluna'],
};
// names too short or too common to mean a game unless written in capitals (X, Y, HG, SS, OR, AS …)
const CAPS_ONLY = new Set(['x', 'y', 'hg', 'ss', 'or', 'as', 'fr', 'lg', 'b2', 'w2', 'sol', 'sole', 'oro', 'plat']);

const MODES = {
  soullink: ['soullink', 'soul link', 'soullinks', 'sl'],
  nuzlocke: ['nuzlocke', 'nuz', 'solo nuzlocke', 'solo'],
  together: ['together', 'play together', 'coop', 'co op', 'koop', 'zusammen', 'ensemble', 'insieme', 'juntos'],
};
const LANGS = {
  en: ['english', 'englisch', 'anglais', 'ingles', 'inglese', 'eng'],
  de: ['german', 'deutsch', 'allemand', 'aleman', 'tedesco', 'ger', 'deutsche', 'germany', 'deutschland'],
  fr: ['french', 'francais', 'franzosisch', 'frances', 'francese'],
  es: ['spanish', 'spanisch', 'espanol', 'espagnol', 'spagnolo'],
  it: ['italian', 'italienisch', 'italien', 'italiano'],
  pt: ['portuguese', 'portugues', 'portugiesisch', 'portoghese'],
  nl: ['dutch', 'nederlands', 'niederlandisch', 'neerlandais'],
  pl: ['polish', 'polski', 'polnisch', 'polonais'],
};
// two-letter codes only count in capitals ("DE"), so "it" in a sentence stays a word
const LANG_CODES = new Set(Object.keys(LANGS));
const WHEN = {
  tonight: ['tonight', 'today', 'heute', 'heute abend', 'abends', 'heut', 'ce soir', 'aujourd hui', 'esta noche', 'hoy', 'stasera', 'oggi', 'now', 'jetzt'],
  week: ['this week', 'week', 'woche', 'diese woche', 'cette semaine', 'semaine', 'esta semana', 'semana', 'questa settimana', 'settimana', 'weekend', 'wochenende', 'week end'],
  any: ['anytime', 'any time', 'whenever', 'egal', 'irgendwann'],
};
const STYLES = {
  chill: ['chill', 'chilled', 'casual', 'relaxed', 'entspannt', 'gemutlich', 'locker', 'detente', 'tranquilo', 'rilassato', 'cozy', 'cosy'],
  hardcore: ['hardcore', 'hard', 'sweaty', 'tryhard', 'competitive', 'serious', 'schwer', 'ernst', 'difficile', 'dificil'],
};
// words that only glue a search together
const FILLER = new Set(['a', 'an', 'the', 'for', 'in', 'on', 'at', 'with', 'and', 'or', 'run', 'runs', 'lf', 'lfg', 'looking', 'partner', 'partners', 'player', 'players',
  'und', 'mit', 'fur', 'ein', 'eine', 'einen', 'im', 'am', 'spieler', 'mitspieler', 'suche', 'pokemon', 'game', 'version', 'edition', 'please', 'pls', 'bitte']);

/** A base game's English short name from its catalog title ("Pokémon Black Version 2" → "black 2"). */
const shortOf = (title) => normalize(String(title || '').replace(/^pok[eé]mon\s+/i, '').replace(/:.*$/s, '').replace(/\s+version\b/gi, ''));

/** The phrase table: normalized phrase → { kind, value }. games: the catalog's games. */
export function phraseTable(games = []) {
  const table = new Map();
  const put = (phrase, kind, value) => { const p = normalize(phrase); if (p && !table.has(p)) table.set(p, { kind, value }); };
  for (const g of games) {
    if (!g?.id || g.variantOf) continue;
    put(shortOf(g.title), 'game', g.id);
    for (const a of ALIASES[g.id] || []) put(a, 'game', g.id);
  }
  for (const [v, ps] of Object.entries(MODES)) for (const p of ps) put(p, 'mode', v);
  for (const [v, ps] of Object.entries(LANGS)) for (const p of ps) put(p, 'lang', v);
  for (const [v, ps] of Object.entries(WHEN)) for (const p of ps) put(p, 'when', v);
  for (const [v, ps] of Object.entries(STYLES)) for (const p of ps) put(p, 'style', v);
  return table;
}

const tableCache = new WeakMap();

/**
 * Text → { game_id, mode, lang, when, style, rest } (null for what wasn't said; rest: the words left over). The first
 * game/mode/… named wins; a later one of the same kind stays in `rest`.
 */
export function parseFindQuery(text, { games = [] } = {}) {
  let table = tableCache.get(games);
  if (!table) { table = phraseTable(games); tableCache.set(games, table); }
  const out = { game_id: null, mode: null, lang: null, when: null, style: null, rest: '' };
  // the raw words (for capitals) next to the normalized ones
  const raw = String(text || '').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
  const words = raw.map((w) => w.toLowerCase());
  const rest = [];
  const field = { game: 'game_id', mode: 'mode', lang: 'lang', when: 'when', style: 'style' };
  for (let i = 0; i < words.length;) {
    let hit = null;
    let len = 0;
    for (let n = Math.min(3, words.length - i); n >= 1 && !hit; n--) {
      const phrase = words.slice(i, i + n).join(' ');
      const m = table.get(phrase);
      if (!m) continue;
      const caps = raw.slice(i, i + n).join(' ');
      if (n === 1 && m.kind === 'game' && CAPS_ONLY.has(phrase) && caps !== caps.toUpperCase()) continue;
      if (!out[field[m.kind]]) { hit = m; len = n; }
    }
    if (!hit && words[i].length === 2 && LANG_CODES.has(words[i]) && raw[i] === raw[i].toUpperCase() && !out.lang) { hit = { kind: 'lang', value: words[i] }; len = 1; }
    if (hit) {
      out[field[hit.kind]] = hit.value;
      i += len;
    } else {
      if (!FILLER.has(words[i])) rest.push(raw[i]);
      i += 1;
    }
  }
  out.rest = rest.join(' ');
  return out;
}

/** The parsed search → the lobby list's query (GET /lobbies). */
export function lobbyQuery(p, style = null) {
  return {
    game_id: p?.game_id || '', mode: p?.mode || '', lang: p?.lang || '', when: p?.when || '',
    style: style && style !== 'any' ? style : (p?.style || ''),
  };
}

/** What's left of a search after one filter chip is removed (its words dropped, the rest kept). */
export function withoutFilter(p, key) {
  return { ...p, [key]: null };
}

/** Whether a search says anything at all. */
export const isEmptyQuery = (p) => !p || (!p.game_id && !p.mode && !p.lang && !p.when && !p.style && !p.rest);
