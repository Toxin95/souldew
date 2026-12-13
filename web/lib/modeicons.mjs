// The challenge modes' icons in the app (shared/modeicons.mjs draws them): one animator for the whole page. An icon is
// live while its mode is on (`.is-on` around it), it is hovered or focused, or something marks it to play
// (`[data-play]`, the modes step's screen): then it steps through its frames every ICON_TICK ms. Everything else rests
// on its first frame – and every icon does with reduced motion. The animator writes the frames straight into the SVG
// (a Preact render keeps them: it only patches what its own render changed).
import { ICONS, ICON_TICK, frameAt, restFrame, iconPaths } from '/shared/modeicons.mjs';

let timer = null;
let tick = 0;

const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function draw(svg, name, f) {
  if (svg.dataset.f === String(f)) return;
  const d = iconPaths(name, f);
  svg.querySelector('.mi-a')?.setAttribute('d', d.a);
  svg.querySelector('.mi-b')?.setAttribute('d', d.b);
  svg.dataset.f = String(f);
}

function step() {
  if (document.hidden) return;
  tick++;
  const calm = still();
  for (const svg of document.querySelectorAll('svg.mi[data-mi]')) {
    const name = svg.dataset.mi;
    if (!ICONS[name]) continue;
    const live = !calm && !svg.closest('[data-still]') && svg.closest('[data-play], .is-on, :hover, :focus-within');
    draw(svg, name, live ? frameAt(name, tick) : restFrame(name));
  }
}

/** Starts the page's icon animator (once – app.mjs at boot). */
export function startModeIcons() {
  if (timer || typeof document === 'undefined') return;
  timer = setInterval(step, ICON_TICK);
}
