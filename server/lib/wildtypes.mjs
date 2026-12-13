// The wild encounters of a player's game for the Type lottery challenge mode (shared/modes.mjs earlyTypes, web/lib/modes.mjs
// announceWild): read from the game file this computer built for the slot – the randomizer's own data covers a randomized
// game already (pX.data.json), this is for one without: an unmodified game or a ROM hack. The UPR bridge's `wild` reads
// the encounter tables as they are in the file (tools/upr-bridge/SoulLinkBridge.java), nothing written. Cached in the run
// folder (pX.wild.json) – a built game doesn't change.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runDir } from './build.mjs';
import { runBridge } from './toolchain.mjs';
import { writeFileAtomic } from './fsutil.mjs';

const pending = new Map(); // `${id}:${slot}` → Promise (two requests at once read the game once)

/**
 * { encounters: [{ area, slots: [[species, min, max]] }], types: { species: [TYPE, …] } } of `slot`'s game in run
 * `manifest`, or null (not built on this computer, a 3DS game, the bridge couldn't read it). `run`: runBridge (tests).
 */
export async function wildOf(manifest, slot, { run = runBridge } = {}) {
  const dir = runDir(manifest.id);
  const cache = join(dir, `${slot}.wild.json`);
  if (existsSync(cache)) {
    try {
      return JSON.parse(readFileSync(cache, 'utf8'));
    } catch {
      // a damaged cache: read again
    }
  }
  const rom = manifest.outputs?.[slot]?.rom;
  if (!rom || !existsSync(join(dir, rom)) || /\.(3ds|cia|cxi|app)$/i.test(rom)) return null;
  const key = `${manifest.id}:${slot}`;
  if (pending.has(key)) return pending.get(key);
  const p = (async () => {
    try {
      const out = await run(['wild', join(dir, rom)], { timeoutMs: 120000 });
      const j = out?.json;
      if (!j || !Array.isArray(j.encounters)) return null;
      const clean = {
        encounters: j.encounters.slice(0, 2000).map((e) => ({ area: String(e.area || '').slice(0, 80), slots: (Array.isArray(e.slots) ? e.slots : []).slice(0, 64).filter((x) => Array.isArray(x) && x.every(Number.isFinite)).map((x) => x.slice(0, 3)) })),
        types: j.types && typeof j.types === 'object' ? j.types : {},
      };
      writeFileAtomic(cache, JSON.stringify(clean));
      return clean;
    } catch {
      return null;
    } finally {
      pending.delete(key);
    }
  })();
  pending.set(key, p);
  return p;
}
