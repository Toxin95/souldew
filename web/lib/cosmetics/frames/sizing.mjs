// The native pixel grid of an avatar frame for an avatar box of `css` px at device ratio `dpr` – shared by the page's
// runtime (runtime.mjs) and the offline baker (bake.mjs), which bakes a pack's code layers for every grid this returns.
//   large (box ≥ 56 css px): the art is ~40 native pixels across, overhang 15 % of the box per side, ≤ 16 css px;
//   small (20–55 css px): ~19 native pixels, overhang 2 native pixels;  below 20 css px: null (no frame).
/** the native grid for an avatar box of `css` px at device ratio dpr (null: too small for a frame) */
export function sizing(css, dpr = 1) {
  if (!(css >= 20)) return null;
  const dev = css * dpr;
  const small = css < 56;
  const k = Math.max(1, Math.round(dev / (small ? 19 : 40)));
  const N = Math.max(12, 2 * Math.round(dev / k / 2));
  const O = small ? 2 : Math.max(3, Math.min(Math.floor(N * 0.15), Math.floor((16 * dpr) / k)));
  return { k, N, O, small, dev };
}

