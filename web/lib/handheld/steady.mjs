// What keeps the launch animation's frames even (views/launchstage.mjs, scene.mjs) – each one measured in the real app
// with the opt-in trace (launchtrace.mjs), M1, Emerald and a DS game in the fast player:
//
// - glassCoat: the glass's clearcoat fades as the camera pushes in. three.js builds a material's shader with clearcoat
//   only while clearcoat > 0, so the fade reaching 0 swapped the glass to a new program in the middle of the push –
//   compiled on the main thread on that frame (60–85 ms, the hitch right before the hand-over). It stops a hair above 0:
//   the same program to the end, the coat no one can see.
// - warmAudio: the first AudioContext in the app's process starts the browser's audio service and waits for it on the
//   main thread (≈ 240 ms on an M1). The game's player made that first one – while the device faded in. The stage makes
//   (and closes) one in its set-up, before anything moves; the player's own then takes ≈ 1 ms. Silent: nothing is
//   connected to it.
// - primeAudio: on a Mac with several audio devices (USB interfaces, a virtual NDI device, AirPods, a webcam's
//   microphone) that first AudioContext waited 0.7–1.6 s, not 240 ms – and warmAudio's wait froze the play view right
//   after Play (the game's own start waits with it: the player page runs on the same thread). Listing the media devices
//   starts the same audio service ASYNCHRONOUSLY (measured: never more than 27 ms on the main thread, done after
//   2–4 s; the AudioContext after it: 2–7 ms, still ≈ 10 ms five minutes later). The app does that at its start
//   (app.mjs), so by the time a game starts the warm-up costs nothing. Only the count of devices comes back –
//   no labels, no permission asked: the app denies camera and microphone (electron/main.mjs), the list is merely masked.
// - pixelRatioFor: the camera's push-in fills the canvas with the shell's physical plastic (clearcoat, sheen, the soft
//   shadows; the Clear shell's transmission on top), drawn with MSAA – at the Retina's 2× in a 1280 × 800 window that
//   is ≈ 2.1 million pixels a frame and the GPU fell behind in the last half second (33–67 ms frames, never on the main
//   thread). The launch draws at most PIXEL_BUDGET pixels (1.5× in that window: every frame in time; the device
//   moves, the eye doesn't miss the rest); never below 1×. The Clear shell, drawn twice, has a smaller one.
// - Settle: the first frames of a new WebGL scene still do first-use work on the GPU (pipelines, uploads) – one took
//   450 ms, and the device jumped from its first frame into the middle of its fade-in. The clock starts only once two
//   frames in a row came in time (the device is still invisible then), or after SETTLE_MAX ms.
// - holdSettle: a game that starts slower than the animation (a DS / 3DS game, a busy computer) makes the lit panel hold
//   at the hand-over; its first frames came in right as the push went on, and the frames after them dropped (27–53 ms,
//   one or two each launch). The panel now holds until two frames in a row came in time after the game's first one (at
//   most HOLD_SETTLE_MAX ms) – a still picture waiting a few frames longer, where no one sees it.
// - afterHandover: freeing the scene (its programs, textures and WebGL context: ≈ 50–60 ms) ran on the hand-over's frame;
//   now it runs once the game's picture is up, in a moment the page is idle.

/** the glass's clearcoat for the glass fade k (0 → 1): never 0, so its shader never changes during the launch */
export const GLASS_COAT = 0.35;
export const GLASS_COAT_MIN = 0.002;
export const glassCoat = (k) => Math.max(GLASS_COAT_MIN, GLASS_COAT * (1 - (Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0)));

/** pixels a frame the launch's canvas may draw (device pixels) */
export const PIXEL_BUDGET = 1.25e6;
/** the Clear shell draws everything behind its plastic once more (three.js's transmission pass): a smaller budget –
 * measured with a DS game, its frames came at 33–35 ms with the full one, in time with this */
export const CLEAR_BUDGET = 0.55 * PIXEL_BUDGET;
/** the launch look's budget ('theme' | 'gold' | 'clear', shared/handheld.mjs launchLook().look) */
export const budgetFor = (look) => (look === 'clear' ? CLEAR_BUDGET : PIXEL_BUDGET);
/** the canvas's pixel ratio for w × h css px on a dpr screen: ≤ 2, ≤ the budget, ≥ 1 (or the screen's own, if lower) */
export function pixelRatioFor(w, h, dpr = 1, budget = PIXEL_BUDGET) {
  const d = Math.min(2, dpr > 0 && Number.isFinite(dpr) ? dpr : 1);
  if (!(w > 0 && h > 0)) return d;
  return Math.max(Math.min(1, d), Math.min(d, Math.round(Math.sqrt(budget / (w * h)) * 100) / 100));
}

/** how long the clock waits at most for the first frames to come in time */
export const SETTLE_MAX = 600;
/**
 * Settle(start): step(now) on every frame before the clock starts – true once two frame intervals in a row were ≤ `ok`
 * ms, or SETTLE_MAX ms after start.
 */
export function settle(start, { ok = 25, max = SETTLE_MAX } = {}) {
  let last = start, calm = 0;
  return {
    step(now) {
      calm = now - last <= ok ? calm + 1 : 0;
      last = now;
      return calm >= 2 || now - start >= max;
    },
  };
}

/** how long the held panel waits at most, once the game is there, for its frames to come in time again */
export const HOLD_SETTLE_MAX = 250;
/**
 * The hand-over's hold, once the game's first frame is in (launchstage.mjs): the next frames carry the game's start – the
 * push goes on once two in a row came in time, or after HOLD_SETTLE_MAX ms.
 */
export const holdSettle = (start) => settle(start, { max: HOLD_SETTLE_MAX });

let audioWarm = false;
/**
 * Start the browser's audio service now (a closed, unconnected AudioContext), once per page. Returns true when it made
 * one. `AC` for the tests.
 */
export function warmAudio(AC = globalThis.AudioContext || globalThis.webkitAudioContext) {
  if (audioWarm || typeof AC !== 'function') return false;
  audioWarm = true;
  try {
    const c = new AC();
    Promise.resolve(c.close?.()).catch(() => {});
    return true;
  } catch {
    return false; // no audio device: the game's player copes with that on its own
  }
}
/** (tests) forget that the audio was warmed or primed */
export const resetAudioWarm = () => { audioWarm = false; primed = null; };

let primed = null;
/**
 * Start the browser's audio service in the background (navigator.mediaDevices.enumerateDevices – asynchronous, unlike
 * an AudioContext), once per page: afterwards the first AudioContext (warmAudio, the game's player, the app's sounds) is
 * made in milliseconds. → the promise (resolves true once done, false without media devices / on an error). `md` for
 * the tests.
 */
export function primeAudio(md = globalThis.navigator?.mediaDevices) {
  if (primed) return primed;
  if (typeof md?.enumerateDevices !== 'function') return (primed = Promise.resolve(false));
  try {
    primed = Promise.resolve(md.enumerateDevices()).then(() => true, () => false);
  } catch {
    primed = Promise.resolve(false);
  }
  return primed;
}

/**
 * Run fn after the hand-over: two frames on (the game's picture is on screen), then when the page is idle (at most
 * `within` ms later). `env` for the tests: { raf, idle, timeout }.
 */
export function afterHandover(fn, within = 500, env = globalThis) {
  const raf = env.requestAnimationFrame?.bind(env) || ((f) => env.setTimeout(f, 16));
  const idle = env.requestIdleCallback ? (f) => env.requestIdleCallback(f, { timeout: within }) : (f) => env.setTimeout(f, 50);
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    fn();
  };
  raf(() => raf(() => idle(run)));
  return run; // (call it to run now: the page is going away)
}
