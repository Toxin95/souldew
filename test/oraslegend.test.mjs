// #89: randomizing the Cave of Origin's legendary in Omega Ruby / Alpha Sapphire (Groudon / Kyogre) gives a black
// screen – UPR only fixes Rayquaza's scene. The bridge keeps that one static as it is (SoulLinkBridge.keepCaveOfOrigin,
// through FollowGen6, which Gen 6 now always loads with); every other static is randomized as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const bridge = join(root, 'tools', 'upr-bridge');
const jar = join(root, 'tools', 'upr', 'PokeRandoZX.jar');
const javac = spawnSync('javac', ['-version'], { encoding: 'utf8' });
const skip = (javac.status !== 0 || !existsSync(jar)) && 'no JDK / UPR jar here';

test('the bridge: Gen 6 always loads through FollowGen6, whose setStaticPokemon keeps the Cave of Origin legendary – compiled in', () => {
  const java = readFileSync(join(bridge, 'SoulLinkBridge.java'), 'utf8');
  // (Gen 7 too since #104 / GH #119 – test/randoformes.test.mjs)
  assert.match(java, /if \(f\.isLoadable\(path\)\) \{\n(?:\s*\/\/.*\n)*\s*handler = followHandler\(f, random\);/);
  assert.match(java, /static class FollowGen6 [^]*?public boolean setStaticPokemon\(List<StaticEncounter> statics\) \{ return super\.setStaticPokemon\(keepCaveOfOrigin\(this, statics\)\); \}/);
  assert.match(java, /if \(n == 382 \|\| n == 383\) cave\.add\(n\);/);
  // the compiled bridge is the one in the repository (javac --release 8, docs/DEVELOPMENT.md)
  assert.ok(readFileSync(join(bridge, 'SoulLinkBridge$FollowGen6.class')).includes(Buffer.from('keepCaveOfOrigin')));
  assert.ok(readFileSync(join(bridge, 'SoulLinkBridge.class')).includes(Buffer.from('keepCaveOfOrigin')));
});

test('keepCaveOfOrigin: Kyogre in Alpha Sapphire / Groudon in Omega Ruby come back (with linked encounters), the rest as randomized, X/Y untouched', { skip }, () => {
  const out = mkdtempSync(join(tmpdir(), 'sls-oraslegend-'));
  try {
    const cp = [out, bridge, jar].join(delimiter);
    const c = spawnSync('javac', ['--release', '8', '-Xlint:-options', '-cp', cp, '-d', out, join(root, 'test', 'fixtures', 'CaveCheck.java')], { encoding: 'utf8' });
    assert.equal(c.status, 0, c.stderr);
    const r = spawnSync('java', ['-cp', cp, 'CaveCheck'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /all passed/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
