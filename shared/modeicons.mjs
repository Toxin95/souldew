// The challenge modes' pixel icons (shared/modes.mjs): drawn on the app's own 16×16 grid (web/lib/icons.mjs) and
// rendered the same way – one crisp SVG path per colour. '#' = the icon's colour (currentColor), '*' = its accent
// (var(--mi-accent, var(--warn))). Each icon has 1–5 frames and a sequence the animator steps through every
// ICON_TICK ms while the icon is "live" (its mode on, hovered or focused) – a tiny sprite loop, no tweening; with
// reduced motion every icon stays on its resting frame. Pure, no DOM: the app (web/views/modes.mjs ModeIcon), the
// stream overlays (web/overlay.html) and the tests use it.

/** How often a live icon steps to its next frame (ms). */
export const ICON_TICK = 150;

const B = (rows) => rows.map((r) => r.padEnd(16, '.'));
const blank = () => Array.from({ length: 16 }, () => '.'.repeat(16).split(''));
const put = (g, x, y, c = '#') => { if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = c; };
const out = (g) => g.map((r) => r.join(''));

// ---- Lives: the app's heart, centred, beating
const heartBig = B([
  '................', '................', '................',
  '...###....###...', '..#####..#####..', '..############..', '..############..', '..############..',
  '...##########...', '....########....', '.....######.....', '......####......', '.......##.......',
  '................', '................', '................',
]);
const heartSmall = B([
  '................', '................', '................', '................',
  '....##....##....', '...####..####...', '...##########...', '...##########...',
  '....########....', '.....######.....', '......####......', '.......##.......',
  '................', '................', '................', '................',
]);

// ---- Hardcore Roulette: a wheel of alternating slices under a fixed accent pointer – two positions, so it turns
const RIM = { 3: '.....######.....', 4: '...##......##...', 13: '...##......##...', 14: '.....######.....' };
const INNER = {
  a: ['..#.##....##.#..', '..#.###..###.#..', '.#...#....#...#.', '.#.....##.....#.', '.#.....##.....#.', '.#...#....#...#.', '..#.###..###.#..', '..#.##....##.#..'],
  b: ['..#...####...#..', '..#....##....#..', '.#.#........#.#.', '.#.##..##..##.#.', '.#.##..##..##.#.', '.#.#........#.#.', '..#....##....#..', '..#...####...#..'],
};
function wheel(pos) {
  const rows = Array.from({ length: 16 }, (_, y) => RIM[y] || (y >= 5 && y <= 12 ? INNER[pos][y - 5] : '................'));
  rows[1] = '......****......'; rows[2] = '.......**.......';
  return rows;
}

// ---- Type lottery: a slot window, the type glyph inside rolls (fire, water, electric, grass)
const GLYPHS = {
  fire: ['...##...', '...##...', '..####..', '..####..', '.######.', '.##..##.', '.##..##.', '..####..'],
  water: ['...##...', '...##...', '..####..', '..####..', '.######.', '.###.##.', '.####.#.', '..####..'],
  bolt: ['....###.', '...###..', '..###...', '.######.', '...###..', '..###...', '.##.....', '#.......'],
  leaf: ['....####', '..######', '.####.##', '.###.###', '.##.####', '.#.####.', '#.####..', '#.......'],
};
function slot(glyph) {
  const g = blank();
  for (let x = 2; x <= 13; x++) { put(g, x, 2); put(g, x, 13); }
  for (let y = 3; y <= 12; y++) { put(g, 1, y); put(g, 14, y); }
  GLYPHS[glyph].forEach((row, y) => row.split('').forEach((c, x) => c === '#' && put(g, 4 + x, 4 + y, '*')));
  return out(g);
}

// ---- Boss sudden death: the app's crown – then it cracks
const crown = B([
  '................', '................', '................',
  '.#.....##.....#.', '.##...####...##.', '.#.#.#....#.#.#.', '.#..#......#..#.', '.#............#.', '.#............#.',
  '.#..##.##.##..#.', '.#............#.', '.##############.', '................', '.##############.',
  '................', '................',
]);
function cracked() {
  const g = crown.map((r) => r.split(''));
  [[8, 4], [7, 11], [8, 13]].forEach(([x, y]) => (g[y][x] = '.'));
  [[8, 6], [7, 7], [8, 8], [7, 9], [8, 10]].forEach(([x, y]) => put(g, x, y, '*'));
  g[9][7] = '.'; g[9][8] = '.';
  return out(g);
}

// ---- Tight caps: three levels under a ceiling that comes down
function caps(lowered) {
  const g = blank();
  const top = lowered ? 4 : 2;
  for (let x = 1; x <= 14; x++) put(g, x, top, '*');
  const bars = [[2, 4, 9], [6, 9, 7], [11, 13, lowered ? 6 : 5]];
  for (const [a, b, from] of bars) for (let x = a; x <= b; x++) for (let y = from; y <= 13; y++) put(g, x, y);
  return out(g);
}

// ---- Bomb: fuse spark flickers
function bomb(spark) {
  const g = B([
    '................', '................', '................', '...........#....', '..........#.....',
    '........##......', '....#####.......', '...#######......', '..#########.....', '..##.######.....', '..#.#######.....',
    '..#########.....', '..#########.....', '...#######......', '....#####.......', '................',
  ]).map((r) => r.split(''));
  if (spark === 1) { put(g, 12, 2, '*'); put(g, 13, 1, '*'); put(g, 11, 1, '*'); put(g, 13, 3, '*'); }
  if (spark === 2) { put(g, 12, 2, '*'); put(g, 12, 1, '*'); put(g, 13, 2, '*'); put(g, 12, 0, '*'); put(g, 14, 2, '*'); put(g, 11, 2, '*'); }
  if (spark === 0) put(g, 12, 2, '*');
  return out(g);
}

// ---- Random link: the link jumps to another partner
function rlink(to) {
  const g = blank();
  const ring = (x0, y0) => ['.##.', '#..#', '#..#', '.##.'].forEach((r, y) => r.split('').forEach((c, x) => c === '#' && put(g, x0 + x, y0 + y)));
  ring(0, 6); ring(12, 1); ring(12, 6); ring(12, 11);
  if (to === 1) for (let x = 4; x <= 11; x++) { put(g, x, 7, '*'); put(g, x, 8, '*'); }
  else {
    const pts = to === 0 ? [[4, 6], [5, 6], [6, 5], [7, 5], [8, 4], [9, 4], [10, 3], [11, 3]] : [[4, 9], [5, 9], [6, 10], [7, 10], [8, 11], [9, 11], [10, 12], [11, 12]];
    for (const [x, y] of pts) { put(g, x, y, '*'); put(g, x, y + (to === 0 ? 1 : -1), '*'); }
  }
  return out(g);
}

// ---- Blame account: a tally sheet that keeps counting
function tally(n) {
  const g = blank();
  for (let x = 6; x <= 9; x++) put(g, x, 0);
  for (let x = 2; x <= 13; x++) { put(g, x, 1); put(g, x, 14); }
  for (let y = 2; y <= 13; y++) { put(g, 2, y); put(g, 13, y); }
  const cols = [4, 6, 8, 10];
  for (let i = 0; i < Math.min(n, 4); i++) for (let y = 5; y <= 11; y++) put(g, cols[i], y, '*');
  if (n >= 5) [[3, 11], [4, 10], [5, 10], [6, 9], [7, 8], [8, 7], [9, 7], [10, 6], [11, 5]].forEach(([x, y]) => put(g, x, y));
  return out(g);
}

export const ICONS = {
  lives: { frames: [heartBig, heartSmall], seq: [0, 0, 1, 0, 1, 0, 0, 0, 0, 0] },
  roulette: { frames: [wheel('a'), wheel('b')], seq: [0, 1] },
  lottery: { frames: [slot('fire'), slot('water'), slot('bolt'), slot('leaf')], seq: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3] },
  boss: { frames: [crown, cracked()], seq: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1] },
  caps: { frames: [caps(false), caps(true)], seq: [0, 0, 0, 0, 1, 1, 1, 1, 1, 1] },
  bomb: { frames: [bomb(0), bomb(1), bomb(2)], seq: [0, 1, 2, 1, 0, 2] },
  rlink: { frames: [rlink(1), rlink(0), rlink(2)], seq: [0, 0, 0, 1, 1, 1, 0, 0, 0, 2, 2, 2] },
  blame: { rest: 4, frames: [tally(1), tally(2), tally(3), tally(4), tally(5)], seq: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4] },
};

/** The icon of each mode (shared/modes.mjs MODE_IDS, and the always-on blame account). */
export const MODE_ICON = { lives: 'lives', roulette: 'roulette', typeLottery: 'lottery', bossDeath: 'boss', tightCaps: 'caps', bomb: 'bomb', randomLink: 'rlink', blame: 'blame' };

/** The resting frame of an icon (the one shown when it isn't live). */
export const restFrame = (name) => ICONS[name]?.rest || 0;

/** The frame of icon `name` at animation step `tick` while it is live. */
export function frameAt(name, tick) {
  const ic = ICONS[name];
  if (!ic) return 0;
  return ic.seq[((tick % ic.seq.length) + ic.seq.length) % ic.seq.length];
}

/** One frame of an icon as SVG path data: { a: the '#' pixels, b: the '*' (accent) pixels }. */
export function iconPaths(name, frame = null) {
  const ic = ICONS[name];
  if (!ic) return { a: '', b: '' };
  const rows = ic.frames[frame ?? restFrame(name)] || ic.frames[0];
  const d = { '#': '', '*': '' };
  rows.forEach((row, y) => {
    let x = 0;
    while (x < 16) {
      const c = row[x];
      if (c === '#' || c === '*') {
        let w = 1;
        while (row[x + w] === c) w++;
        d[c] += `M${x} ${y}h${w}v1h-${w}z`;
        x += w;
      } else x++;
    }
  });
  return { a: d['#'], b: d['*'] };
}

/** An icon as SVG markup (the overlays): `name` from MODE_ICON's values, `size` in px, `frame` (resting by default). */
export function iconSvg(name, size = 16, frame = null) {
  const d = iconPaths(name, frame);
  return `<svg class="mi" data-mi="${name}" viewBox="0 0 16 16" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">`
    + `<path class="mi-a" d="${d.a}" fill="currentColor"/><path class="mi-b" d="${d.b}" fill="var(--mi-accent, var(--warn))"/></svg>`;
}
