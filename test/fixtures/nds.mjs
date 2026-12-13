// Synthetic DS ROMs for tests: a header, a file system (name and allocation tables) with the files a test gives,
// NARC archives and Gen 5 text files – the formats shared/nds.mjs and shared/live/romloc.mjs read. No game data:
// every name and number in them comes from the test.

const put16 = (b, o, v) => {
  b[o] = v & 0xff;
  b[o + 1] = (v >> 8) & 0xff;
};
const put32 = (b, o, v) => {
  for (let i = 0; i < 4; i++) b[o + i] = (v >>> (i * 8)) & 0xff;
};
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));

/** A NARC holding `members` (Uint8Arrays) in this order. */
export function narc(members) {
  const fatb = 12 + members.length * 8;
  const data = [];
  const offs = [];
  let at = 0;
  for (const m of members) {
    offs.push([at, at + m.length]);
    data.push(m);
    at += m.length;
    while (at % 4) {
      data.push(new Uint8Array(1));
      at++;
    }
  }
  const fntb = 16;
  const gmif = 8 + at;
  const out = new Uint8Array(16 + fatb + fntb + gmif);
  out.set(ascii('NARC'), 0);
  put16(out, 4, 0xfffe);
  put16(out, 6, 0x0100);
  put32(out, 8, out.length);
  put16(out, 0x0c, 16);
  put16(out, 0x0e, 3);
  let p = 16;
  out.set(ascii('BTAF'), p);
  put32(out, p + 4, fatb);
  put32(out, p + 8, members.length);
  offs.forEach(([s, e], i) => {
    put32(out, p + 12 + i * 8, s);
    put32(out, p + 16 + i * 8, e);
  });
  p += fatb;
  out.set(ascii('BTNF'), p);
  put32(out, p + 4, fntb);
  put32(out, p + 8, 4);
  put16(out, p + 14, 1);
  p += fntb;
  out.set(ascii('GMIF'), p);
  put32(out, p + 4, gmif);
  let q = p + 8;
  for (const d of data) {
    out.set(d, q);
    q += d.length;
  }
  return out;
}

/**
 * A Gen 5 text file (one section) with these strings, encrypted the games' way: each string's characters XOR a key
 * that turns three bits to the right per character from the end, the 0xFFFF terminator last (romloc.mjs gen5Messages
 * reads it back). ♀ and ♂ are written as the games write them (U+246E, U+246D).
 */
export function gen5Text(strings) {
  const enc = strings.map((s, n) => {
    const cs = [...String(s).replace(/♀/g, '⑮').replace(/♂/g, '⑭')].map((c) => c.charCodeAt(0));
    cs.push(0xffff);
    const words = new Array(cs.length);
    let key = (0x2983 + n * 0x111) & 0xffff;
    for (let j = cs.length - 1; j >= 0; j--) {
      words[j] = cs[j] ^ key;
      key = ((key >> 3) | (key << 13)) & 0xffff;
    }
    return words;
  });
  const sec = 16;
  const table = 4 + strings.length * 8;
  const body = enc.reduce((a, w) => a + w.length * 2, 0);
  const out = new Uint8Array(sec + table + body);
  put16(out, 0, 1);
  put16(out, 2, strings.length);
  put32(out, 4, table + body);
  put32(out, 12, sec);
  put32(out, sec, table + body);
  let at = table;
  enc.forEach((w, i) => {
    put32(out, sec + 4 + i * 8, at);
    put16(out, sec + 8 + i * 8, w.length);
    w.forEach((v, j) => put16(out, sec + at + j * 2, v));
    at += w.length * 2;
  });
  return out;
}

/**
 * A DS ROM: header (title, game code, the logo checksum identifyRom knows it by), a small ARM9 and the files in
 * `files` ({ 'a/0/0/2': bytes, … }) behind a name and an allocation table.
 */
export function ndsRom({ title = 'POKEMON B2', code = 'IREO', files = {} } = {}) {
  // directories: '' is the root; each gets an id 0xF000 + index in the order first seen
  const dirs = [''];
  const paths = Object.keys(files).sort();
  for (const p of paths) {
    const parts = p.split('/');
    for (let i = 1; i < parts.length; i++) {
      const d = parts.slice(0, i).join('/');
      if (!dirs.includes(d)) dirs.push(d);
    }
  }
  const parent = (d) => (d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '');
  const name = (p) => p.slice(p.lastIndexOf('/') + 1);
  // files numbered directory by directory (a directory's files have consecutive ids)
  const order = [];
  const first = {};
  for (const d of dirs) {
    first[d] = order.length;
    for (const p of paths) if (parent(p) === d) order.push(p);
  }
  const subs = dirs.map((d) => {
    const bytes = [];
    for (const p of paths.filter((x) => parent(x) === d)) bytes.push(name(p).length, ...ascii(name(p)));
    for (const c of dirs.filter((x) => x && parent(x) === d)) {
      bytes.push(0x80 | name(c).length, ...ascii(name(c)));
      const id = 0xf000 + dirs.indexOf(c);
      bytes.push(id & 0xff, id >> 8);
    }
    bytes.push(0);
    return bytes;
  });
  const fntSize = dirs.length * 8 + subs.reduce((a, s) => a + s.length, 0);
  const fnt = new Uint8Array(fntSize);
  let at = dirs.length * 8;
  dirs.forEach((d, i) => {
    put32(fnt, i * 8, at);
    put16(fnt, i * 8 + 4, first[d]);
    put16(fnt, i * 8 + 6, i === 0 ? dirs.length : 0xf000 + dirs.indexOf(parent(d)));
    fnt.set(subs[i], at);
    at += subs[i].length;
  });
  const ARM9 = 0x4000;
  const arm9 = new Uint8Array(0x400);
  const fntAt = ARM9 + arm9.length;
  const fatAt = (fntAt + fnt.length + 3) & ~3;
  let dataAt = (fatAt + order.length * 8 + 0x1ff) & ~0x1ff;
  const fat = [];
  for (const p of order) {
    fat.push([dataAt, dataAt + files[p].length]);
    dataAt = (dataAt + files[p].length + 3) & ~3;
  }
  const rom = new Uint8Array(dataAt + 4);
  rom.set(ascii(title.slice(0, 12)), 0);
  rom.set(ascii(code), 0x0c);
  put32(rom, 0x20, ARM9);
  put32(rom, 0x28, 0x02004000);
  put32(rom, 0x2c, arm9.length);
  put32(rom, 0x40, fntAt);
  put32(rom, 0x44, fnt.length);
  put32(rom, 0x48, fatAt);
  put32(rom, 0x4c, order.length * 8);
  rom[0x15c] = 0x56;
  rom[0x15d] = 0xcf;
  rom.set(arm9, ARM9);
  rom.set(fnt, fntAt);
  fat.forEach(([s, e], i) => {
    put32(rom, fatAt + i * 8, s);
    put32(rom, fatAt + i * 8 + 4, e);
    rom.set(files[order[i]], s);
  });
  return rom;
}
