// The challenge modes' stream widgets (web/overlay.html, ?w=modes|roulette|bomb|lottery|boss|blame) and their alerts.
// They read the snapshot's `modes` (shared/overlay.mjs runModes – no seeds, no spoilers) and draw with the overlay's
// own look: its themes (glass, solid, minimal), its palette and the modes' pixel icons (shared/modeicons.mjs). The
// spins are live: a draw that is seconds old spins in step with the app (it lands where the app's wheel lands, on the
// same segment); one drawn earlier shows where it landed. Reduced motion or ?anim=0: no spin, no animation.
import { iconSvg, iconPaths, frameAt, restFrame, ICONS, ICON_TICK, MODE_ICON } from '/shared/modeicons.mjs';
import { seedHash } from '/shared/modes.mjs';
import { membersAt } from '/shared/overlay.mjs';

const MSTR = {
  en: {
    lives: 'Lives', roulette: 'Hardcore Roulette', typeLottery: 'Type lottery', bossDeath: 'Boss sudden death', tightCaps: 'Tight caps', bomb: 'Bomb', randomLink: 'Random link', blame: 'Blame account',
    capsV: '−{n} levels', livesV: '{n} left', off: 'off', rouletteWait: 'Spins once every team is full', roulettePick: 'If this falls, the run is over', rouletteNext: 'Spins again after badge {n}',
    bombWait: 'Waiting for a team', bombOn: 'Bomb on', bombJumps: 'Jumps after every battle', bombRun: 'Goes off: run over', bombLives: 'Goes off: −{n} lives', boom: 'BOOM!',
    lotteryWait: 'Not drawn yet', lotteryOnly: 'Only {type} in the team', lotteryEach: 'Every player keeps to their own type', bossLine: 'Boss battle', bossSub: 'One faint ends the run', bossIdle: 'Shows during a boss battle',
    deaths: 'deaths', blameMost: '{name} lost the most', blameEnder: '{name}’s death ended the run', blameEven: 'All even so far', linkWait: 'Waiting for the host’s draw',
    rouletteT: '{a} is the pick', respin: 'New spin', bombT: 'The bomb went off on {a}', bombSub: '−{n} lives', linkT: '{victim} died instead', linkSub: '{partner} is linked with {with} now',
    overRoulette: 'The roulette’s pick fell', overBoss: 'A boss battle was lost', overBomb: 'The bomb went off',
  },
  de: {
    lives: 'Leben', roulette: 'Hardcore-Roulette', typeLottery: 'Typ-Lotterie', bossDeath: 'Boss-Sudden-Death', tightCaps: 'Enge Caps', bomb: 'Bombe', randomLink: 'Zufalls-Link', blame: 'Schuldkonto',
    capsV: '−{n} Level', livesV: 'noch {n}', off: 'aus', rouletteWait: 'Dreht sich, sobald jedes Team voll ist', roulettePick: 'Fällt es, ist der Run vorbei', rouletteNext: 'Dreht sich nach Orden {n} neu',
    bombWait: 'Wartet auf ein Team', bombOn: 'Bombe auf', bombJumps: 'Springt nach jedem Kampf', bombRun: 'Geht hoch: Run vorbei', bombLives: 'Geht hoch: −{n} Leben', boom: 'BUMM!',
    lotteryWait: 'Noch nicht gezogen', lotteryOnly: 'Nur {type} im Team', lotteryEach: 'Alle bleiben bei ihrem eigenen Typ', bossLine: 'Bosskampf', bossSub: 'Ein K.O. beendet den Run', bossIdle: 'Erscheint im Bosskampf',
    deaths: 'Tode', blameMost: '{name} hat am meisten verloren', blameEnder: '{name}s Tod hat den Run beendet', blameEven: 'Bisher ausgeglichen', linkWait: 'Wartet auf die Ziehung des Hosts',
    rouletteT: '{a} ist gezogen', respin: 'Neu gedreht', bombT: 'Die Bombe ist auf {a} hochgegangen', bombSub: '−{n} Leben', linkT: '{victim} ist stattdessen gestorben', linkSub: '{partner} ist jetzt mit {with} verbunden',
    overRoulette: 'Das Roulette-Pokémon ist gefallen', overBoss: 'Ein Bosskampf ging verloren', overBomb: 'Die Bombe ist hochgegangen',
  },
  fr: {
    lives: 'Vies', roulette: 'Roulette hardcore', typeLottery: 'Loterie des types', bossDeath: 'Mort subite des boss', tightCaps: 'Caps serrés', bomb: 'Bombe', randomLink: 'Lien aléatoire', blame: 'Compte des fautes',
    capsV: '−{n} niveaux', livesV: 'encore {n}', off: 'off', rouletteWait: 'Tourne dès que chaque équipe est complète', roulettePick: 'S’il tombe, la partie est finie', rouletteNext: 'Retourne après le badge {n}',
    bombWait: 'En attente d’une équipe', bombOn: 'Bombe sur', bombJumps: 'Saute après chaque combat', bombRun: 'Explose : partie finie', bombLives: 'Explose : −{n} vies', boom: 'BOUM !',
    lotteryWait: 'Pas encore tiré', lotteryOnly: 'Que du {type} dans l’équipe', lotteryEach: 'Chaque joueur garde son propre type', bossLine: 'Combat de boss', bossSub: 'Un K.O. met fin à la partie', bossIdle: 'S’affiche pendant un combat de boss',
    deaths: 'morts', blameMost: '{name} a le plus perdu', blameEnder: 'La mort de {name} a mis fin à la partie', blameEven: 'Égalité pour l’instant', linkWait: 'En attente du tirage de l’hôte',
    rouletteT: '{a} est tiré', respin: 'Nouveau tirage', bombT: 'La bombe a explosé sur {a}', bombSub: '−{n} vies', linkT: '{victim} est mort à sa place', linkSub: '{partner} est désormais lié à {with}',
    overRoulette: 'Le Pokémon de la roulette est tombé', overBoss: 'Un combat de boss a été perdu', overBomb: 'La bombe a explosé',
  },
  es: {
    lives: 'Vidas', roulette: 'Ruleta hardcore', typeLottery: 'Lotería de tipos', bossDeath: 'Muerte súbita de jefes', tightCaps: 'Topes ajustados', bomb: 'Bomba', randomLink: 'Vínculo aleatorio', blame: 'Cuenta de culpas',
    capsV: '−{n} niveles', livesV: 'quedan {n}', off: 'off', rouletteWait: 'Gira cuando todos los equipos estén completos', roulettePick: 'Si cae, la partida termina', rouletteNext: 'Vuelve a girar tras la medalla {n}',
    bombWait: 'Esperando un equipo', bombOn: 'Bomba en', bombJumps: 'Salta tras cada combate', bombRun: 'Explota: fin de la partida', bombLives: 'Explota: −{n} vidas', boom: '¡BUM!',
    lotteryWait: 'Aún sin sortear', lotteryOnly: 'Solo tipo {type} en el equipo', lotteryEach: 'Cada jugador se ciñe a su propio tipo', bossLine: 'Combate de jefe', bossSub: 'Un debilitado acaba la partida', bossIdle: 'Aparece durante un combate de jefe',
    deaths: 'muertes', blameMost: '{name} ha perdido más', blameEnder: 'La muerte de {name} acabó la partida', blameEven: 'Empate por ahora', linkWait: 'Esperando el sorteo del anfitrión',
    rouletteT: '{a} es el elegido', respin: 'Nuevo giro', bombT: 'La bomba explotó en {a}', bombSub: '−{n} vidas', linkT: '{victim} murió en su lugar', linkSub: '{partner} ahora está vinculado con {with}',
    overRoulette: 'Cayó el elegido de la ruleta', overBoss: 'Se perdió un combate de jefe', overBomb: 'La bomba explotó',
  },
  it: {
    lives: 'Vite', roulette: 'Roulette hardcore', typeLottery: 'Lotteria dei tipi', bossDeath: 'Morte improvvisa dei boss', tightCaps: 'Cap ridotti', bomb: 'Bomba', randomLink: 'Legame casuale', blame: 'Conto delle colpe',
    capsV: '−{n} livelli', livesV: 'ne restano {n}', off: 'off', rouletteWait: 'Gira quando ogni squadra è completa', roulettePick: 'Se cade, la partita è finita', rouletteNext: 'Gira di nuovo dopo la medaglia {n}',
    bombWait: 'In attesa di una squadra', bombOn: 'Bomba su', bombJumps: 'Salta dopo ogni lotta', bombRun: 'Esplode: partita finita', bombLives: 'Esplode: −{n} vite', boom: 'BUM!',
    lotteryWait: 'Non ancora estratto', lotteryOnly: 'Solo tipo {type} in squadra', lotteryEach: 'Ogni giocatore resta sul proprio tipo', bossLine: 'Lotta col boss', bossSub: 'Un KO chiude la partita', bossIdle: 'Appare durante una lotta col boss',
    deaths: 'morti', blameMost: '{name} ha perso di più', blameEnder: 'La morte di {name} ha chiuso la partita', blameEven: 'Finora in parità', linkWait: 'In attesa dell’estrazione dell’host',
    rouletteT: '{a} è stato estratto', respin: 'Nuovo giro', bombT: 'La bomba è esplosa su {a}', bombSub: '−{n} vite', linkT: '{victim} è morto al suo posto', linkSub: '{partner} ora è legato a {with}',
    overRoulette: 'Il Pokémon della roulette è caduto', overBoss: 'Una lotta col boss è stata persa', overBomb: 'La bomba è esplosa',
  },
};

/** The app's type colours (web/styles.css .t-*). */
const TYPE_COLOR = {
  normal: '#a8a68e', fighting: '#b56a63', flying: '#a59bd0', poison: '#a07aa8', ground: '#c2ae7a', rock: '#ac9f6a', bug: '#a2ad62', ghost: '#877ca2', steel: '#adadba',
  fire: '#d39469', water: '#869ed0', grass: '#8fb67a', electric: '#d6c06b', psychic: '#cf849b', ice: '#9cc2c2', dragon: '#8a77c8', dark: '#877b72', fairy: '#d3a3ae',
};
const SPIN_MS = 4600; // the app's wheel (web/views/modes.mjs)
const FRESH_SPIN = SPIN_MS + 1500; // a draw younger than this spins when it arrives
const ORDER = ['lives', 'roulette', 'typeLottery', 'bossDeath', 'tightCaps', 'bomb', 'randomLink'];

export const MODE_CSS = `
  .mi { display: block; flex: none; image-rendering: pixelated; }
  .mm-k { display: flex; align-items: center; gap: 8px; font: 700 13px/1 var(--body); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-2); }
  .mm-k .mi { color: var(--ink); }
  .mm-wait { color: var(--ink-3); font-size: 14px; }
  .tpill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 8px; border-radius: 8px; font: 700 15px/1 'Pixelify Sans', var(--body);
    color: #15141a; background: var(--tc); box-shadow: inset 0 -2px 0 #0003, 0 2px 0 #0006; text-shadow: none; }
  .tpill.xl { font-size: 26px; padding: 8px 16px 8px 12px; border-radius: 10px; }
  .mons { display: flex; align-items: flex-end; gap: 2px; }
  .mons img { width: 48px; height: 48px; image-rendering: pixelated; filter: drop-shadow(0 2px 0 #0007); }

  /* ---- the modes strip ---- */
  .mstrip { display: flex; align-items: center; gap: 8px; padding: 10px 12px; }
  .mstrip.v { flex-direction: column; align-items: stretch; }
  .mchip { flex: none; align-self: stretch; display: grid; grid-template-columns: auto auto; grid-template-rows: auto auto; column-gap: 9px; row-gap: 1px; align-items: center;
    padding: 6px 14px 6px 9px; border-radius: 10px; background: #ffffff0a; box-shadow: inset 0 0 0 1px #ffffff12; white-space: nowrap; min-width: 0; }
  .t-minimal .mchip { background: none; box-shadow: none; }
  .mchip .mi { grid-row: 1 / span 2; color: var(--ink-2); }
  .mchip.is-on .mi { color: var(--ink); }
  .mchip b { font: 700 11px/1.25 var(--body); letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); }
  .mchip.solo b { grid-row: 1 / span 2; font: 600 14px/1.2 var(--body); letter-spacing: 0; text-transform: none; color: var(--ink); }
  .mchip .val { font-size: 14px; line-height: 20px; color: var(--ink); display: flex; align-items: center; gap: 5px; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .mchip .val .lbl { overflow: hidden; text-overflow: ellipsis; }
  .mchip .val img { width: 28px; height: 28px; image-rendering: pixelated; margin: -5px -2px; flex: none; }
  .mchip .num { font-size: 18px; }
  .mchip .of { color: var(--ink-3); font-size: 12px; }
  .mchip .tpill { font-size: 11px; padding: 2px 6px; border-radius: 6px; margin-top: 3px; box-shadow: inset 0 -1px 0 #0003; }
  .mchip.hot { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cir) 70%, transparent); background: color-mix(in srgb, var(--cir) 16%, transparent); }
  .mchip.hot .mi { color: var(--cir); }
  .mchip.low .num { color: var(--cir); }
  .mstrip.v .mchip { grid-template-columns: auto auto minmax(0, 1fr); grid-template-rows: auto; padding: 9px 14px 9px 10px; }
  .mstrip.v .mchip .mi { grid-row: auto; }
  .mstrip.v .mchip b, .mstrip.v .mchip.solo b { grid-row: auto; font: 600 14px/1.2 var(--body); letter-spacing: 0; text-transform: none; color: var(--ink); }
  .mstrip.v .mchip .val { justify-content: flex-end; font-size: 13px; color: var(--ink-2); }

  /* ---- the wheels (roulette, type lottery) ---- */
  .wbox { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 14px 16px 16px; }
  .wbox .mm-k { align-self: stretch; }
  .wwrap { position: relative; width: 360px; height: 360px; flex: none; }
  .wwrap svg.wh { width: 100%; height: 100%; display: block; overflow: visible; }
  .wh .rim { fill: #0b0a0e; stroke: #ffffff2e; stroke-width: 3; }
  .wh .seg { stroke: #0b0a0e; stroke-width: 2; }
  .wh .seg.a { fill: #2a2830; } .wh .seg.b { fill: #35323c; }
  .wh .seg.ty { fill: color-mix(in srgb, var(--tc) 55%, #1d1c22); }
  .wh .seg.win { fill: color-mix(in srgb, var(--warn) 45%, #2a2830); }
  .wh .seg.ty.win { fill: var(--tc); }
  .wh .hub { fill: #16151b; stroke: #ffffff2e; stroke-width: 3; }
  .wh .tx { font: 700 15px 'Pixelify Sans', var(--body); fill: var(--ink); text-anchor: middle; dominant-baseline: middle; paint-order: stroke; stroke: #0b0a0e; stroke-width: 3px; }
  .wh .tx.sm { font-size: 12px; }
  .wh image { image-rendering: pixelated; }
  .wh .spin { transform-origin: 180px 180px; transform-box: view-box; }
  .wh .spin.go { transition: transform var(--dur, 4600ms) cubic-bezier(.12, .62, .08, 1); }
  .wptr { position: absolute; left: 50%; top: -6px; transform: translateX(-50%); z-index: 2; filter: drop-shadow(0 3px 0 #0009); }
  .wres { min-height: 74px; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; opacity: 0; transform: translateY(6px); transition: opacity .35s, transform .35s; }
  .wbox.done .wres, .wbox.idle .wres { opacity: 1; transform: none; }
  .wres .big { font: 700 22px/1.15 'Pixelify Sans', var(--body); color: var(--warn); max-width: 400px; }
  .wres .small { font-size: 13px; color: var(--ink-2); }
  .wbox.idle .wwrap { opacity: .55; }
  .reels { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 14px; align-self: stretch; padding: 4px 6px; }
  .reel { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 12px; background: #ffffff0a; box-shadow: inset 3px 0 0 var(--acc); }
  .reel b { font: 600 18px/1.2 var(--body); color: var(--acc); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .reel .win { height: 50px; overflow: hidden; padding: 0 4px; border-radius: 10px; background: #0b0a0e; box-shadow: inset 0 2px 6px #000c; display: flex; align-items: flex-start; }
  .reel .strip { display: flex; flex-direction: column; align-items: center; gap: 10px; padding-top: 5px; }
  .reel .strip.go { transition: transform var(--dur, 4600ms) cubic-bezier(.12, .62, .08, 1); }
  .reel .strip .tpill { height: 40px; min-width: 120px; justify-content: center; }
  .reels-note { font-size: 13px; color: var(--ink-2); text-align: center; }

  /* ---- the bomb ---- */
  .bombw { display: flex; align-items: center; gap: 18px; padding: 14px 18px; position: relative; overflow: hidden; }
  .bombw.v { flex-direction: column; align-items: stretch; text-align: center; gap: 12px; }
  .bscreen { position: relative; width: 104px; height: 104px; flex: none; border-radius: 14px; display: grid; place-items: center; background: #18211a; color: #dbe6c2; --mi-accent: #e1b05a;
    box-shadow: inset 0 2px 8px #000a, 0 2px 0 #0008; }
  .bombw.v .bscreen { align-self: center; }
  .bscreen::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: repeating-linear-gradient(0deg, #0003 0 1px, transparent 1px 3px); pointer-events: none; }
  .binfo { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1; }
  .bombw.v .binfo { align-items: center; }
  .bcar { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .bcar .lbl { font: 700 20px/1.1 'Pixelify Sans', var(--body); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .brule { font-size: 13px; color: var(--ink-2); }
  .brule.hot { color: var(--warn); }
  .bombw.hop .bscreen .mi { animation: bhop .6s cubic-bezier(.3, 1.6, .5, 1); }
  .bombw.hop .bcar { animation: bslide .5s ease-out; }
  @keyframes bhop { 0% { transform: translate(-40px, 10px) scale(.7); } 50% { transform: translate(-10px, -26px) scale(1.05); } 100% { transform: none; } }
  @keyframes bslide { from { transform: translateX(18px); opacity: 0; } to { transform: none; opacity: 1; } }
  .boom { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; z-index: 3; }
  .boom svg { width: 220px; height: 220px; animation: bburst 1.6s steps(8, end) forwards; }
  .boom span { position: absolute; font: 700 44px/1 'Pixelify Sans', var(--body); color: #fff3d6; text-shadow: 0 3px 0 #a3361f, 0 0 18px #e1b05a; animation: bword 2.4s ease-out forwards; }
  @keyframes bburst { 0% { transform: scale(.2); opacity: 1; } 60% { transform: scale(1.25); opacity: 1; } 100% { transform: scale(1.5); opacity: 0; } }
  @keyframes bword { 0% { transform: scale(.4); opacity: 0; } 15% { transform: scale(1.15); opacity: 1; } 75% { opacity: 1; } 100% { transform: scale(1); opacity: 0; } }
  .bombw.shake { animation: bshake .45s steps(6) 2; }
  @keyframes bshake { 25% { transform: translate(-4px, 2px); } 50% { transform: translate(3px, -3px); } 75% { transform: translate(-2px, -1px); } }

  /* ---- boss on the line ---- */
  .bossw { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 10px; }
  .bossw.v { grid-template-columns: none; grid-template-rows: repeat(var(--n), 1fr); }
  .bplate { display: flex; align-items: center; gap: 14px; min-width: 0; --mi-accent: var(--gold); border-color: color-mix(in srgb, var(--cir) 65%, transparent); }
  .bplate::before { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 2px var(--cir); animation: bpulse 1.4s ease-in-out infinite; pointer-events: none; }
  @keyframes bpulse { 50% { opacity: .25; } }
  .bplate.idle { visibility: hidden; }
  .bplate.hint { visibility: visible; opacity: .5; border-style: dashed; }
  .bplate.hint::before { display: none; }
  .bplate .mi { color: var(--cir); }
  .bplate .tx { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
  .bplate .tx .k { font: 700 12px/1 var(--body); letter-spacing: .08em; text-transform: uppercase; color: var(--acc); }
  .bplate .tx .big { font: 700 22px/1.05 'Pixelify Sans', var(--body); color: #ffd6cf; }
  .bplate .tx .small { font-size: 13px; color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bplate img { width: 64px; height: 64px; image-rendering: pixelated; flex: none; }

  /* ---- the blame account ---- */
  .blamew { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; }
  .bcols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 10px; flex: 1; }
  .blamew.v .bcols { grid-template-columns: none; }
  .bwho { display: grid; align-content: start; gap: 2px; padding: 10px 12px; border-radius: 10px; background: #ffffff0a; box-shadow: inset 3px 0 0 var(--acc); min-width: 0; }
  .blamew.v .bwho { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .bwho b { font-weight: 600; color: var(--acc); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bwho .n { font: 400 40px/1 var(--pixel); }
  .blamew.v .bwho .n { grid-row: 1 / span 2; grid-column: 2; font-size: 34px; }
  .bwho .l { font-size: 12px; color: var(--ink-3); }
  .bwho.most { box-shadow: inset 3px 0 0 var(--acc), inset 0 0 0 1px color-mix(in srgb, var(--warn) 55%, transparent); }
  .bwho.bump .n { animation: bump .5s ease-out; }
  .tally { display: flex; gap: 3px; height: 16px; margin-top: 4px; flex-wrap: wrap; overflow: hidden; }
  .tally i { width: 3px; height: 16px; background: var(--ink-2); border-radius: 1px; }
  .tally i.x { width: 9px; background: none; border-bottom: 2px solid var(--ink-2); transform: skewY(-35deg); height: 11px; }
  .verdict { font: 700 17px/1.2 'Pixelify Sans', var(--body); color: var(--warn); text-align: center; min-height: 21px; }
  .verdict.quiet { color: var(--ink-3); font: 500 13px/1.6 var(--body); }

  /* ---- alerts ---- */
  .alert.roulette, .alert.bomb { --c: var(--warn); }
  .alert.link { --c: var(--p2); }
  .alert .ics .mi { width: 48px; height: 48px; }
`;

/**
 * The widgets, bound to the overlay page's helpers: `ctx` = { lang, esc, fill, spriteSrc, species, nameOf, acc, opt,
 * shell, patch, root, CROSS }. → { render(w, wrap, S, slots), alertHtml(a, S), runText(reason), tickIcons() }.
 */
export function modeWidgets(ctx) {
  const { esc, fill, spriteSrc, species, nameOf, acc, opt, shell } = ctx;
  const M = MSTR[ctx.lang] || MSTR.en;
  const calm = () => document.body.classList.contains('no-anim') || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const icon = (id, size) => iconSvg(MODE_ICON[id] || id, size);
  const monName = (m) => m.nick || species(m.species);
  const typeName = (S, k) => S?.typeNames?.[k] || k;
  const tpill = (S, k, big = false) => (k ? `<span class="tpill${big ? ' xl' : ''}" style="--tc:${TYPE_COLOR[k] || '#888'}">${esc(typeName(S, k))}</span>` : '');
  const sprites = (list, max = 4) => `<span class="mons">${list.slice(0, max).map((m) => `<img src="${spriteSrc(m.species, m.shiny)}" alt="" />`).join('')}</span>`;
  const groupText = (S, area) => {
    const ms = membersAt(S, area);
    const names = ms.map((m) => esc(monName(m)));
    return names.length ? (names.length > 1 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)}` : names[0]) : esc(S.areas?.[area] || area || '');
  };
  const ago = (at) => (Number.isFinite(at) ? Math.max(0, Date.now() - at) : Infinity);

  // ---- the modes strip ----
  function renderStrip(wrap, S, slots) {
    const m = S.modes;
    const chips = ORDER.filter((id) => m?.on?.includes(id)).map((id) => {
      let val = '';
      let cls = '';
      // (an icon moves while its mode has something going on: a pick, a carrier, a boss battle, few lives left)
      if (id === 'lives' && m.lives) {
        const pools = Object.entries(m.lives.pools);
        val = pools.length === 1 ? `<span class="num">${pools[0][1].left}</span><span class="of">/ ${m.lives.total}</span>`
          : pools.filter(([s]) => slots.includes(s)).map(([s, p]) => `<span style="color:${acc(s)}">${esc(nameOf(s))}</span> <span class="num">${p.left}</span>`).join(' · ');
        if (pools.some(([, p]) => p.left <= 3)) cls = ' low is-on';
      } else if (id === 'roulette') {
        if (m.roulette?.area) cls = ' is-on';
        val = m.roulette?.area ? `${membersAt(S, m.roulette.area).slice(0, 2).map((x) => `<img src="${spriteSrc(x.species)}" alt="" />`).join('')}<span class="lbl">${esc(S.areas?.[m.roulette.area] || '')}</span>` : '—';
      } else if (id === 'typeLottery') {
        const t = m.types?.types;
        val = !t ? '—' : t.all ? tpill(S, t.all) : slots.map((s) => tpill(S, t[s])).join('');
      } else if (id === 'bossDeath') {
        if (Object.values(m.boss?.onTheLine || {}).some(Boolean)) {
          cls = ' hot is-on';
          val = esc(M.bossLine);
        }
      } else if (id === 'tightCaps') val = esc(fill(M.capsV, { n: m.tightCaps }));
      else if (id === 'bomb') {
        if (m.bomb?.area) cls = ' is-on';
        val = m.bomb?.area ? `${membersAt(S, m.bomb.area).slice(0, 2).map((x) => `<img src="${spriteSrc(x.species)}" alt="" />`).join('')}<span class="lbl">${esc(S.areas?.[m.bomb.area] || '')}</span>` : '—';
      } else if (id === 'randomLink' && m.pending?.length) val = esc(M.linkWait);
      return `<span class="mchip${cls}${val ? '' : ' solo'}">${icon(id, 24)}<b>${esc(M[id])}</b>${val ? `<span class="val">${val}</span>` : ''}</span>`;
    });
    wrap.innerHTML = shell(`mstrip ${opt.layout}`, chips.join('') || `<span class="mm-wait">${esc(M.lotteryWait)}</span>`);
  }

  // ---- the wheels ----
  const R = 180;
  const pt = (a, r) => [R + r * Math.sin((a * Math.PI) / 180), R - r * Math.cos((a * Math.PI) / 180)];
  const POINTER = '<svg class="wptr" width="34" height="30" viewBox="0 0 17 15" shape-rendering="crispEdges" aria-hidden="true"><path fill="#0b0a0e" d="M0 0h17v3h-1v2h-1v2h-1v2h-1v2h-1v2h-1v2H6v-2H5v-2H4V9H3V7H2V5H1V3H0z"/><path fill="#e1b05a" d="M2 2h13v2h-1v2h-1v2h-1v2h-1v2h-1v1H7v-1H6v-2H5V8H4V6H3V4H2z"/><path fill="#fff3d6" d="M4 3h3v1H4z"/></svg>';
  /**
   * A wheel of `segs` [{ key, type?, mons? }]. `win`: the index it lands on (null: idle) – the labels and sprites of
   * the segments that end up in the lower half are turned over, so the landed wheel reads upright everywhere.
   */
  function wheelSvg(S, segs, win) {
    const n = Math.max(1, segs.length);
    const seg = 360 / n;
    const flip = (i) => {
      const a = ((((i - (win ?? 0)) * seg) % 360) + 360) % 360;
      return a > 90 && a < 270;
    };
    const parts = segs.map((s, i) => {
      const a0 = i * seg - seg / 2;
      const [x0, y0] = pt(a0, R - 10);
      const [x1, y1] = pt(a0 + seg, R - 10);
      const d = n === 1 ? `M${R} 10 A${R - 10} ${R - 10} 0 1 1 ${R - 0.01} 10 Z` : `M${R} ${R} L${x0.toFixed(2)} ${y0.toFixed(2)} A${R - 10} ${R - 10} 0 ${seg > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
      const cls = `seg ${s.type ? 'ty' : i % 2 ? 'b' : 'a'}`; // (the landed one lights up once it stops: showWheel)
      const style = s.type ? ` style="--tc:${TYPE_COLOR[s.type] || '#888'}"` : '';
      const [cx, cy] = pt(i * seg, n > 8 ? 128 : 112);
      let inner = '';
      if (s.type) inner = `<text class="tx${n > 10 ? ' sm' : ''}" x="0" y="0" transform="rotate(${n > 6 ? (flip(i) ? 90 : -90) : flip(i) ? 180 : 0})">${esc(typeName(S, s.type))}</text>`;
      else {
        const mons = (s.mons || []).slice(0, 3);
        const sz = mons.length > 2 ? 40 : 52;
        inner = `<g transform="rotate(${flip(i) ? 180 : 0})">${mons.map((m, j) => `<image href="${spriteSrc(m.species)}" x="${((j - mons.length / 2) * sz).toFixed(1)}" y="${-sz / 2}" width="${sz}" height="${sz}" />`).join('')}</g>`;
      }
      return `<path class="${cls}"${style} d="${d}" /><g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${(i * seg).toFixed(2)})">${inner}</g>`;
    }).join('');
    return `<svg class="wh" viewBox="0 0 ${R * 2} ${R * 2}" aria-hidden="true"><circle class="rim" cx="${R}" cy="${R}" r="${R - 3}" /><g class="spin">${parts}</g><circle class="hub" cx="${R}" cy="${R}" r="26" /></svg>`;
  }
  /** Where a wheel of `n` segments stops for segment `i`: five turns, then the segment under the pointer (a little off-centre, the same for every overlay of the draw). */
  const landing = (n, i, salt) => {
    const seg = 360 / Math.max(1, n);
    const jitter = ((seedHash(String(salt)) % 1000) / 1000 - 0.5) * seg * 0.6;
    return 360 * 5 - i * seg + jitter;
  };
  const spun = new Map(); // widget → the draw it shows ('area|at')
  /** Puts a wheel into `box` for draw `id` (null: idle) – spinning when the draw is fresh. */
  function showWheel(box, S, segs, win, id, at, result) {
    const wkey = `${id}|${segs.map((s) => `${s.key}:${(s.mons || []).map((m) => m.species).join('.')}`).join(',')}`;
    if (box.dataset.wkey === wkey) return; // the same draw: the wheel keeps turning (or stays where it landed)
    box.dataset.wkey = wkey;
    const wrap = box.querySelector('.wwrap');
    const res = box.querySelector('.wres');
    wrap.innerHTML = POINTER + wheelSvg(S, segs, win);
    res.innerHTML = result;
    box.classList.remove('done', 'idle');
    if (win === null) {
      box.classList.add('idle');
      return;
    }
    const g = wrap.querySelector('.spin');
    const rot = landing(segs.length, win, id);
    const land = () => {
      wrap.querySelectorAll('.seg')[win]?.classList.add('win');
      box.classList.add('done');
    };
    const left = SPIN_MS - ago(at);
    if (calm() || ago(at) > FRESH_SPIN || left < 400 || spun.get(box) === id) {
      g.style.transform = `rotate(${rot}deg)`;
      land();
    } else {
      // (a draw that arrived late spins for the time the app's wheel still turns)
      const dur = Math.max(1600, left);
      g.style.setProperty('--dur', `${dur}ms`);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        g.classList.add('go');
        g.style.transform = `rotate(${rot}deg)`;
      }));
      setTimeout(land, dur);
    }
    spun.set(box, id);
  }
  const wheelBox = (wrap, kind, title) => {
    let box = wrap.querySelector('.wbox');
    if (!box) {
      wrap.innerHTML = shell(`wbox ${kind}`, `<span class="mm-k">${icon(kind === 'lottery' ? 'typeLottery' : 'roulette', 22)}${esc(title)}</span><div class="wwrap"></div><div class="wres"></div><div class="reels" hidden></div>`);
      box = wrap.querySelector('.wbox');
    }
    return box;
  };

  function renderRoulette(wrap, S, slots) {
    const r = S.modes?.roulette;
    const box = wheelBox(wrap, 'roulette', M.roulette);
    box.classList.toggle('is-on', !!r);
    if (r?.area && r.cands?.length) {
      const segs = r.cands.map((a) => ({ key: a, mons: membersAt(S, a).filter((m) => slots.includes(m.slot)) }));
      const win = Math.max(0, r.cands.indexOf(r.area));
      const next = r.nextBadge ? `<span class="small">${esc(fill(M.rouletteNext, { n: r.nextBadge }))}</span>` : '';
      showWheel(box, S, segs, win, `${r.area}|${r.at}`, r.at, `<span class="big">${groupText(S, r.area)}</span><span class="small">${esc(M.roulettePick)}</span>${next}`);
    } else {
      // no pick yet: the team as it stands, resting
      const areas = [...new Set(slots.flatMap((s) => (S.doc[`party:${s}`] || [])))].filter((a) => S.doc[`pair:${a}`]?.state !== 'dead').slice(0, 6);
      const segs = areas.length ? areas.map((a) => ({ key: a, mons: membersAt(S, a).filter((m) => slots.includes(m.slot)) })) : [{ key: '-' }, { key: '--' }, { key: '---' }, { key: '----' }, { key: '-----' }, { key: '------' }];
      showWheel(box, S, segs, null, 'idle', null, `<span class="small">${esc(M.rouletteWait)}</span>`);
    }
  }

  function renderLottery(wrap, S, slots) {
    const t = S.modes?.types;
    const box = wheelBox(wrap, 'lottery', M.typeLottery);
    box.classList.toggle('is-on', !!t);
    const drawn = t?.types;
    const reels = box.querySelector('.reels');
    const single = drawn && (drawn.all ? 'all' : slots.length === 1 ? slots[0] : null);
    if (drawn && !single) {
      // each player their own type: one reel per player, all landing together
      box.querySelector('.wwrap').hidden = true;
      box.querySelector('.wres').hidden = true;
      reels.hidden = false;
      const key = `${t.at}|${slots.join(',')}`;
      if (reels.dataset.key === key) return;
      reels.dataset.key = key;
      const left = SPIN_MS - ago(t.at);
      const still = calm() || ago(t.at) > FRESH_SPIN || left < 400;
      reels.innerHTML = slots.filter((s) => drawn[s]).map((s) => {
        const pool = (t.pools?.[s] || [drawn[s]]).filter((k) => k !== drawn[s]);
        const strip = still ? [drawn[s]] : [...Array.from({ length: 14 }, (_, i) => pool[(i + seedHash(s)) % Math.max(1, pool.length)] || drawn[s]), drawn[s]];
        return `<div class="reel" style="--acc:${acc(s)}"><b>${esc(nameOf(s))}</b><span class="win"><span class="strip" data-n="${strip.length}">${strip.map((k) => tpill(S, k, true)).join('')}</span></span></div>`;
      }).join('') + `<p class="reels-note">${esc(M.lotteryEach)}</p>`;
      if (!still) {
        const dur = Math.max(1600, left);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          for (const st of reels.querySelectorAll('.strip')) {
            st.style.setProperty('--dur', `${dur}ms`);
            st.classList.add('go');
            st.style.transform = `translateY(-${(Number(st.dataset.n) - 1) * 50}px)`;
          }
        }));
      }
      return;
    }
    box.querySelector('.wwrap').hidden = false;
    box.querySelector('.wres').hidden = false;
    reels.hidden = true;
    if (drawn) {
      const type = drawn[single];
      const pool = (t.pools?.[single] || []).length ? t.pools[single] : [type];
      const segs = pool.map((k) => ({ key: k, type: k }));
      const win = Math.max(0, pool.indexOf(type));
      const who = single !== 'all' && S.slots.length > 1 ? `<span class="small">${esc(nameOf(single))}</span>` : '';
      showWheel(box, S, segs, win, `${type}|${t.at}`, t.at, `${who}${tpill(S, type, true)}<span class="small">${esc(fill(M.lotteryOnly, { type: typeName(S, type) }))}</span>`);
    } else {
      const segs = ['fire', 'water', 'grass', 'electric', 'psychic', 'rock', 'ice', 'dark'].map((k) => ({ key: k, type: k }));
      showWheel(box, S, segs, null, 'idle', null, `<span class="small">${esc(M.lotteryWait)}</span>`);
    }
  }

  // ---- the bomb ----
  const BURST = '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true"><path fill="#e1b05a" d="M14 0h4v6h-4zM14 26h4v6h-4zM0 14h6v4H0zM26 14h6v4h-6zM4 4h4v4H4zM24 4h4v4h-4zM4 24h4v4H4zM24 24h4v4h-4z"/><path fill="#dc7268" d="M10 8h12v2h2v12h-2v2H10v-2H8V10h2z"/><path fill="#fff3d6" d="M13 12h6v2h1v4h-1v2h-6v-2h-1v-4h1z"/></svg>';
  let bombSeen = { seq: null, blast: null };
  function renderBomb(wrap, S) {
    const b = S.modes?.bomb;
    let box = wrap.querySelector('.bombw');
    if (!box) {
      wrap.innerHTML = shell(`bombw ${opt.layout}`, `<span class="bscreen">${icon('bomb', 72)}</span><span class="binfo"></span>`);
      box = wrap.querySelector('.bombw');
    }
    box.classList.toggle('is-on', !!b?.area);
    const ms = b?.area ? membersAt(S, b.area) : [];
    const rule = b ? (b.blast === 'lives' ? fill(M.bombLives, { n: b.lives }) : M.bombRun) : '';
    box.querySelector('.binfo').innerHTML = `<span class="mm-k">${esc(M.bomb)}</span>
      ${b?.area ? `<span class="bcar">${sprites(ms)}<span class="lbl">${groupText(S, b.area)}</span></span>` : `<span class="mm-wait">${esc(M.bombWait)}</span>`}
      <span class="brule">${esc(M.bombJumps)}</span><span class="brule hot">${esc(rule)}</span>`;
    // a jump: the bomb hops over (not on the first look, not for a fresh placement)
    if (b?.seq && bombSeen.seq !== null && b.seq > bombSeen.seq && b.kind === 'jump' && !calm()) {
      box.classList.remove('hop');
      void box.offsetWidth;
      box.classList.add('hop');
    }
    bombSeen.seq = b?.seq ?? 0;
    // the explosion: a blast logged since the last look, or the run ended by it
    const blastKey = Object.keys(S.doc).filter((k) => k.startsWith('feed:bomb-blast-')).sort().at(-1)
      || (S.doc['run:status']?.reason === 'bomb' ? `run:${S.doc['run:status'].at}` : null);
    if (bombSeen.blast === null) bombSeen.blast = blastKey || '';
    else if (blastKey && blastKey !== bombSeen.blast) {
      bombSeen.blast = blastKey;
      if (!calm()) {
        const el = document.createElement('span');
        el.className = 'boom';
        el.innerHTML = `${BURST}<span>${esc(M.boom)}</span>`;
        box.append(el);
        box.classList.add('shake');
        setTimeout(() => { el.remove(); box.classList.remove('shake'); }, 2600);
      }
    }
  }

  // ---- a boss battle on the line ----
  function renderBoss(wrap, S, slots) {
    let box = wrap.querySelector('.bossw');
    if (!box) {
      wrap.innerHTML = '<div class="bossw"></div>';
      box = wrap.querySelector('.bossw');
    }
    box.className = `bossw ${opt.layout}`;
    box.style.setProperty('--n', String(slots.length));
    const line = S.modes?.boss?.onTheLine || {};
    box.innerHTML = slots.map((s) => {
      const on = !!line[s];
      const f = S.doc[`where:${s}`]?.fight;
      const hint = !on && opt.preview && s === slots[0];
      return `<div class="box bplate${on ? ' is-on' : hint ? ' hint' : ' idle'}" style="--acc:${acc(s)}">${icon('bossDeath', 44)}
        <span class="tx"><span class="k">${esc(nameOf(s))}</span><span class="big">${esc(on || !hint ? M.bossLine : M.bossDeath)}</span><span class="small">${esc(hint ? M.bossIdle : M.bossSub)}</span></span>
        ${on && f?.species ? `<img src="${spriteSrc(f.species)}" alt="" />` : ''}</div>`;
    }).join('');
  }

  // ---- the blame account ----
  const lastBlame = {};
  const tally = (n) => Array.from({ length: Math.min(25, n) }, (_, i) => `<i${i % 5 === 4 ? ' class="x"' : ''}></i>`).join('');
  function renderBlame(wrap, S, slots) {
    const bl = S.modes?.blame;
    const players = bl?.players || {};
    const top = bl?.top || [];
    const st = S.doc['run:status'];
    const verdict = st?.state && bl?.ender ? fill(M.blameEnder, { name: esc(nameOf(bl.ender)) })
      : top.length === 1 ? fill(M.blameMost, { name: esc(nameOf(top[0])) }) : '';
    wrap.innerHTML = shell(`blamew ${opt.layout} is-on`, `<span class="mm-k">${icon('blame', 22)}${esc(M.blame)}</span>
      <div class="bcols" style="--n:${slots.length}">${slots.map((s) => {
        const n = players[s] || 0;
        const bump = lastBlame[s] !== undefined && n > lastBlame[s];
        lastBlame[s] = n;
        return `<div class="bwho${top.includes(s) ? ' most' : ''}${bump ? ' bump' : ''}" style="--acc:${acc(s)}"><b>${esc(nameOf(s))}</b><span class="n">${n}</span><span class="l">${esc(M.deaths)}</span><span class="tally">${tally(n)}</span></div>`;
      }).join('')}</div>
      <div class="verdict${verdict ? '' : ' quiet'}">${verdict || esc(M.blameEven)}</div>`);
  }

  // ---- alerts ----
  function alertHtml(a, S) {
    const img = (id) => (id ? `<img src="${spriteSrc(id)}" alt="" />` : '');
    const names = (list) => {
      const ns = list.map((m) => esc(monName(m)));
      return ns.length > 1 ? `${ns.slice(0, -1).join(', ')} & ${ns.at(-1)}` : ns[0] || esc(a.label);
    };
    if (a.type === 'roulette') {
      return ['roulette', `<span class="ics">${a.members.length ? a.members.map((m) => img(m.species)).join('') : icon('roulette', 48)}</span><span class="tx"><span class="kick">${esc(M.roulette)}${a.respin ? ` · ${esc(M.respin)}` : ''}</span>
        <span class="big">${fill(esc(M.rouletteT), { a: names(a.members) })}</span><span class="small">${[esc(a.label), esc(M.roulettePick)].filter(Boolean).join(' · ')}</span></span>`];
    }
    if (a.type === 'bomb') {
      return ['bomb', `<span class="ics">${icon('bomb', 48)}${a.members.map((m) => img(m.species)).join('')}</span><span class="tx"><span class="kick">${esc(M.bomb)}</span>
        <span class="big">${fill(esc(M.bombT), { a: names(a.members) })}</span><span class="small">${[esc(a.label), a.n ? esc(fill(M.bombSub, { n: a.n })) : ''].filter(Boolean).join(' · ')}</span></span>`];
    }
    if (a.type === 'link') {
      const v = a.victims[0];
      const more = a.victims.slice(1).map((x) => esc(monName(x.victim))).join(', ');
      return ['link', `<span class="ics">${a.victims.map((x) => img(x.victim.species)).join('')}</span><span class="tx"><span class="kick">${esc(M.randomLink)} · ${esc(nameOf(v.slot))}</span>
        <span class="big">${fill(esc(M.linkT), { victim: esc(monName(v.victim)) + (more ? `, ${more}` : '') })}</span>
        <span class="small">${v.partner ? fill(esc(M.linkSub), { partner: esc(monName(v.partner)), with: v.with.length ? v.with.map((m) => esc(monName(m))).join(' & ') : esc(v.label) }) : esc(v.label)}</span></span>`];
    }
    return null;
  }
  /** What ended a run that a mode ended ('' for other reasons). */
  const runText = (reason) => ({ roulette: M.overRoulette, boss: M.overBoss, bomb: M.overBomb })[reason] || '';

  // ---- the icons' animation: live icons (inside .is-on) step through their frames ----
  let tick = 0;
  function tickIcons() {
    tick++;
    const still = calm();
    for (const svg of document.querySelectorAll('svg.mi[data-mi]')) {
      const name = svg.dataset.mi;
      if (!ICONS[name]) continue;
      const f = !still && svg.closest('.is-on') ? frameAt(name, tick) : restFrame(name);
      if (svg.dataset.f === String(f)) continue;
      const d = iconPaths(name, f);
      svg.querySelector('.mi-a')?.setAttribute('d', d.a);
      svg.querySelector('.mi-b')?.setAttribute('d', d.b);
      svg.dataset.f = String(f);
    }
  }
  setInterval(() => { if (!document.hidden) tickIcons(); }, ICON_TICK);

  function render(w, wrap, S, slots) {
    if (w === 'modes') renderStrip(wrap, S, slots);
    else if (w === 'roulette') renderRoulette(wrap, S, slots);
    else if (w === 'lottery') renderLottery(wrap, S, slots);
    else if (w === 'bomb') renderBomb(wrap, S, slots);
    else if (w === 'boss') renderBoss(wrap, S, slots);
    else if (w === 'blame') renderBlame(wrap, S, slots);
  }
  /** A new run took over: forget what the widgets showed. */
  function reset() {
    spun.clear();
    bombSeen = { seq: null, blast: null };
    for (const k of Object.keys(lastBlame)) delete lastBlame[k];
  }
  return { render, alertHtml, runText, reset };
}
