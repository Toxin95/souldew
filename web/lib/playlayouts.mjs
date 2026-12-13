// The play view's card layouts – the page's half (the rules are shared/playlayouts.mjs). Kept in the local config
// (`playLayouts`, saved with POST /api/config like the favourites): it stays on this computer.
import { useState, useEffect } from '/vendor/htm-preact.mjs';
import { api } from './api.mjs';
import { cleanPlayLayouts } from '/shared/playlayouts.mjs';

let layouts = cleanPlayLayouts(null);
const subs = new Set();
const notify = () => {
  for (const fn of [...subs]) fn(layouts);
};

/** At boot, from /api/status config.playLayouts. */
export function initPlayLayouts(raw) {
  layouts = cleanPlayLayouts(raw);
  notify();
}

export const playLayouts = () => layouts;

/** The setting; re-renders the component when it changes. */
export function usePlayLayouts() {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick((n) => n + 1);
    subs.add(fn);
    return () => subs.delete(fn);
  }, []);
  return layouts;
}

// one write at a time, always the latest state – quick changes never land out of order
let writing = Promise.resolve();
/** The new setting – shown at once, saved behind it. */
export function savePlayLayouts(next) {
  layouts = cleanPlayLayouts(next);
  notify();
  const body = layouts;
  writing = writing.then(() => api.post('/api/config', { playLayouts: body })).catch((e) => console.warn('play layouts not saved', e));
  return layouts;
}
