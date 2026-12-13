// Is Azahar's built-in key blob in a 3DS core? Azahar 2126.2 compiles an obfuscated blob of Nintendo's AES keys into
// its core unless it is configured with -DENABLE_BUILTIN_KEYBLOB=OFF (src/core/hw/default_keys.h). souldew's core is
// built without it (native/azahar-patch/souldew-without-keys.patch turns it off and stops the core reading a key file,
// scripts/build-ctr.mjs passes the options as well) – souldew plays decrypted copies of the player's own games and
// decrypts nothing. `build-ctr.mjs --check` (npm run dist, CI) fails when a core still holds the blob.
//
// The blob is recognised by its first 64 bytes – stored here only as a rolling hash and a SHA-256 of them, not the
// bytes themselves: the window is found with the rolling hash in one pass over the file, the SHA-256 confirms it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = 0x01000193; // (FNV's prime: an odd multiplier mixes every byte into all 32 bits)

/** Azahar 2126.2's default_keys_enc[0..63]: { len, roll (the rolling hash), sha256 }. */
export const KEY_BLOB = {
  len: 64,
  roll: 1451657690,
  sha256: '9c610ac3f17c0eaba6140f301172dc80f49e7032c44f2d96448cd67c851a15c8',
};

/** The rolling hash of `buf[from..from+len)` (polynomial, mod 2^32). */
export function rollOf(buf, from = 0, len = buf.length - from) {
  let h = 0;
  for (let i = from; i < from + len; i++) h = (Math.imul(h, BASE) + buf[i]) >>> 0;
  return h;
}

/** The fingerprint of a window: { len, roll, sha256 } – what KEY_BLOB holds for the blob's start. */
export function fingerprintOf(bytes) {
  return { len: bytes.length, roll: rollOf(bytes), sha256: createHash('sha256').update(bytes).digest('hex') };
}

/** The offset of the window with fingerprint `fp` in `buf`, or -1. */
export function findWindow(buf, fp) {
  const { len, roll, sha256 } = fp;
  if (!len || buf.length < len) return -1;
  let top = 1; // BASE^(len-1) mod 2^32: the weight of the byte that leaves the window
  for (let i = 1; i < len; i++) top = Math.imul(top, BASE) >>> 0;
  let h = rollOf(buf, 0, len);
  for (let i = 0; ; i++) {
    if (h === roll && createHash('sha256').update(buf.subarray(i, i + len)).digest('hex') === sha256) return i;
    if (i + len >= buf.length) return -1;
    h = (Math.imul((h - Math.imul(buf[i], top)) >>> 0, BASE) + buf[i + len]) >>> 0;
  }
}

/** Does the file at `path` (or the buffer) hold Azahar's built-in key blob? */
export function hasKeyBlob(pathOrBuf) {
  const buf = typeof pathOrBuf === 'string' ? readFileSync(pathOrBuf) : pathOrBuf;
  return findWindow(buf, KEY_BLOB) >= 0;
}
