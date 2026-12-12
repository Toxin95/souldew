// 3DS games with a Pokémon in a form UPR ZX doesn't know (#104: Omega Ruby on Windows, "enc.pokemon is null" in
// computeDexNavCrashThreshold; GH #119: the Ultra Moon hack Prismatic Moon, "pk is null" / "ally.pkmn is null" in the
// totem randomization): UPR's readers gave those entries no Pokémon, and the randomizer stopped on them. The bridge
// reads such a form as its species, the form number kept (SoulLinkBridge.withBaseFormeFallback) – nothing dropped, so
// UPR writes every list back by position, and an entry left alone comes back byte for byte.
// The bridge case needs the bundled Java runtime (npm run jre) and skips without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DATA = mkdtempSync(join(tmpdir(), 'sls-randoformes-'));
process.env.SLS_DATA_DIR = DATA;
test.after(() => rmSync(DATA, { recursive: true, force: true }));

const { detectJava, UPR_JAR, runBridge } = await import('../server/lib/toolchain.mjs');
const skip = !(detectJava().ok && existsSync(UPR_JAR)) && 'no Java / UPR here';
const bridgeDir = new URL('../tools/upr-bridge/', import.meta.url);

test('UPR\'s own Gen 6/7 readers on a form they don\'t know: no Pokémon before, the species now – and written back as it was', { skip }, async () => {
  const { json: r } = await runBridge(['formes'], { timeoutMs: 60000 });
  // Gen 6 (#104): wild slots species 1, species 3 in the unknown form 5, species 3 in its known form 1 (entry 4)
  assert.deepEqual(r.gen6.plain, [[1, 0], null, [4, 1]], 'UPR alone: the slot has no Pokémon');
  assert.match(r.gen6.plainDexNav, /^NullPointerException: .*"enc\.pokemon" is null/, 'the crash of #104');
  assert.deepEqual(r.gen6.lenient, [[1, 0], [3, 5], [4, 1]], 'the species, its form number kept – the known form as before, no slot dropped');
  assert.equal(r.gen6.dexNav, null, 'ORAS\'s DexNav check goes through');
  assert.equal(r.gen6.written, true, 'UPR writes the slots back byte for byte');
  assert.deepEqual(r.gen6.after, r.gen6.plain, 'only for the read: UPR\'s table is its own again afterwards');
  // Gen 7 (GH #119): a wild slot, a totem's ally (read like a static), the old totem's form as the totem randomizer asks
  assert.deepEqual(r.gen7.plain, { wild: null, ally: null });
  assert.deepEqual(r.gen7.lenient, { wild: 3, ally: [3, 5] });
  assert.equal(r.gen7.altForme, 3, 'getAltFormeOfPokemon: the species itself');
  assert.deepEqual(r.gen7.after, r.gen7.plain);
});

test('the bridge: every 3DS game loads through FollowGen6/FollowGen7, whose reads use the fallback – compiled in', () => {
  const java = readFileSync(new URL('SoulLinkBridge.java', bridgeDir), 'utf8');
  assert.match(java, /for \(RomHandler\.Factory f : ctr\) \{\n\s+if \(f\.isLoadable\(path\)\) \{\n(?:\s*\/\/.*\n)*\s*handler = followHandler\(f, random\);/);
  for (const [cls, gen, reads] of [['FollowGen6', 'Gen6RomHandler', ['getEncounters', 'getStaticPokemon']], ['FollowGen7', 'Gen7RomHandler', ['getEncounters', 'getStaticPokemon', 'getTotemPokemon']]]) {
    const body = java.slice(java.indexOf(`static class ${cls} `), java.indexOf('\n    }\n', java.indexOf(`static class ${cls} `)));
    for (const read of reads) assert.match(body, new RegExp(`public List<\\w+> ${read}\\([^)]*\\) \\{\\s*return withBaseFormeFallback\\(this, ${gen}\\.class, \\(\\) -> super\\.${read}\\(`), `${cls}.${read}`);
  }
  // only a miss changes: a known form – and the Mega Evolutions' lookups outside these reads – stay as UPR has them
  assert.match(java, /if \(n != null && n != 0\) return n;/);
  assert.match(java, /f\.set\(h, table\);/);
  // the compiled bridge is the one in the repository (javac --release 8, docs/DEVELOPMENT.md)
  for (const cls of ['SoulLinkBridge$FollowGen6.class', 'SoulLinkBridge$FollowGen7.class', 'SoulLinkBridge.class']) {
    assert.ok(readFileSync(new URL(cls, bridgeDir)).includes(Buffer.from('withBaseFormeFallback')), cls);
  }
  assert.ok(existsSync(new URL('SoulLinkBridge$BaseFormeFallback.class', bridgeDir)));
});
