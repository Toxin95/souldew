// A Gen 3 character table ({ "A0": "0", … } – shared/data/charset_gen3.json) as an array by byte value, made once per
// table: the ROM scans decode millions of bytes, and building a hex key for each one took seconds of a 32 MB hack's
// scan on a slow PC (ticket #52).

const cache = new WeakMap();

/** `table` (hex key → character) → an array of 256 (the character, or undefined for a byte that isn't one). */
export function byteTable(table) {
  if (!table || typeof table !== 'object') return new Array(256);
  let a = cache.get(table);
  if (!a) {
    a = new Array(256);
    for (let c = 0; c < 256; c++) a[c] = table[c.toString(16).toUpperCase().padStart(2, '0')];
    cache.set(table, a);
  }
  return a;
}
