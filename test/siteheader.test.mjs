// The website's shared header (scripts/site-header.mjs): every page in site/ carries the same block for its language,
// its links land on pages and sections that exist, and it brings no new outside hosts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE, check, headerHtml, headerLinks, pages } from '../scripts/site-header.mjs';

test('site header: one generated block on every page, identical per language (node scripts/site-header.mjs)', () => {
  assert.ok(pages().length >= 18, 'all pages found');
  assert.deepEqual(check(), []);
});

test('site header: every link inside it goes to a page and a section that exist', () => {
  for (const [path, hash] of headerLinks()) {
    const file = join(SITE, path.replace(/^\//, '').replace(/(^|\/)$/, '$1index.html'));
    assert.ok(existsSync(file), `${path}: no page`);
    if (hash) assert.ok(readFileSync(file, 'utf8').includes(`id="${hash}"`), `${path}#${hash}: no such section`);
  }
  for (const img of ['pair', 'world', 'board', 'ds']) assert.ok(existsSync(join(SITE, `assets/img/nav/${img}.webp`)), img);
});

test('site header: only the outside hosts the site already links (no trackers, no new requests)', () => {
  const hosts = new Set();
  for (const lang of ['en', 'de']) for (const [, h] of headerHtml(lang, '/').matchAll(/(?:href|src)="https?:\/\/([^/"]+)/g)) hosts.add(h);
  assert.deepEqual([...hosts].sort(), ['buymeacoffee.com', 'discord.gg', 'github.com', 'www.instagram.com']);
  assert.doesNotMatch(headerHtml('en', '/') + headerHtml('de', '/de/'), /src="https?:/, 'everything it loads comes from souldew.app');
});
