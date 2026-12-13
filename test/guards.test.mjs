// Electron shell guards: navigation origin checks, external links, permissions, IPC senders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameOrigin, safeExternalUrl, subframeNavigationAllowed, permissionAllowed, isTrustedIpcSender, APP_PERMISSIONS, overviewNavigationAllowed, overviewPlacement, OVERVIEW_SIZE } from '../electron/guards.mjs';

const APP = 'http://localhost:47390';

test('sameOrigin compares origins, not prefixes', () => {
  assert.ok(sameOrigin('http://localhost:47390/', APP));
  assert.ok(sameOrigin('http://localhost:47390/player.html?x=1#y', APP));
  for (const bad of [
    'http://localhost:47390@evil.com/', 'http://localhost:473901/', 'http://localhost:47390.evil.com/',
    'https://localhost:47390/', 'http://127.0.0.1:47390/', 'http://localhost:47391/', 'file:///etc/passwd',
    'javascript:alert(1)', 'data:text/html,hi', 'about:blank', '', 'not a url', null, undefined,
  ]) assert.equal(sameOrigin(bad, APP), false, String(bad));
  assert.equal(sameOrigin(APP, null), false);
});

test('safeExternalUrl only passes https without credentials', () => {
  assert.equal(safeExternalUrl('https://github.com/x/y'), 'https://github.com/x/y');
  for (const bad of [
    'http://example.com/', 'file:///Applications/Calculator.app', 'smb://evil/share', 'javascript:alert(1)',
    'https://user:pw@example.com/', 'https://user@example.com/', 'ftp://x/', 'x-apple.systempreferences:', 'https://', 42, null,
    `https://example.com/${'a'.repeat(5000)}`,
  ]) assert.equal(safeExternalUrl(bad), null, String(bad).slice(0, 60));
});

test('subframes stay on the app origin', () => {
  assert.ok(subframeNavigationAllowed(`${APP}/player.html?rom=x`, APP));
  assert.ok(subframeNavigationAllowed('about:blank', APP));
  assert.ok(!subframeNavigationAllowed('https://evil.example/', APP));
  assert.ok(!subframeNavigationAllowed('http://localhost:47390@evil.com/', APP));
});

test('permissions: only the app’s own, only for the app origin', () => {
  assert.deepEqual([...APP_PERMISSIONS].sort(), ['clipboard-sanitized-write', 'fullscreen']);
  assert.ok(permissionAllowed('fullscreen', `${APP}/player.html`, APP));
  assert.ok(permissionAllowed('clipboard-sanitized-write', APP, APP)); // check handler passes an origin
  for (const p of ['media', 'geolocation', 'notifications', 'clipboard-read', 'pointerLock', 'openExternal', 'midiSysex', 'display-capture', 'hid', 'usb', 'serial', 'unknown']) {
    assert.equal(permissionAllowed(p, APP, APP), false, p);
  }
  assert.equal(permissionAllowed('fullscreen', 'https://evil.example/', APP), false);
  assert.equal(permissionAllowed('fullscreen', '', APP), false);
  assert.equal(permissionAllowed('fullscreen', APP, null), false);
});

test('IPC is trusted only from the app window’s main frame on the app origin', () => {
  const mainFrame = { url: `${APP}/#/play`, parent: null, processId: 1, routingId: 1 };
  const wc = { mainFrame };
  assert.ok(isTrustedIpcSender({ sender: wc, senderFrame: mainFrame }, wc, APP));
  // same frame, different wrapper object
  assert.ok(isTrustedIpcSender({ sender: wc, senderFrame: { ...mainFrame } }, wc, APP));
  const iframe = { url: `${APP}/player.html`, parent: mainFrame, processId: 1, routingId: 2 };
  assert.ok(!isTrustedIpcSender({ sender: wc, senderFrame: iframe }, wc, APP));
  assert.ok(!isTrustedIpcSender({ sender: wc, senderFrame: { ...mainFrame, url: 'https://evil.example/' } }, wc, APP));
  assert.ok(!isTrustedIpcSender({ sender: wc, senderFrame: { ...mainFrame, url: 'http://localhost:47390@evil.com/' } }, wc, APP));
  assert.ok(!isTrustedIpcSender({ sender: { mainFrame }, senderFrame: mainFrame }, wc, APP)); // other webContents
  assert.ok(!isTrustedIpcSender({ sender: wc, senderFrame: null }, wc, APP));
  assert.ok(!isTrustedIpcSender({ sender: wc, senderFrame: mainFrame }, wc, null)); // before the server is up
  assert.ok(!isTrustedIpcSender({ sender: wc, senderFrame: mainFrame }, undefined, APP)); // no window
});

test('the overview window stays on its one page of the app', () => {
  assert.ok(overviewNavigationAllowed(`${APP}/overview.html`, APP));
  assert.ok(overviewNavigationAllowed(`${APP}/overview.html?x=1#y`, APP));
  for (const bad of [
    `${APP}/`, `${APP}/index.html`, `${APP}/player.html`, `${APP}/overview.html/x`, `${APP}/overview.htm`, `${APP}/api/status`,
    'http://localhost:47390@evil.com/overview.html', 'http://localhost:47391/overview.html', 'https://localhost:47390/overview.html',
    'file:///overview.html', 'about:blank', 'javascript:alert(1)', '', null, undefined,
  ]) assert.equal(overviewNavigationAllowed(bad, APP), false, String(bad));
  assert.equal(overviewNavigationAllowed(`${APP}/overview.html`, null), false);
});

test('the overview window opens where it was – while that is still on a screen', () => {
  const left = { x: 0, y: 25, width: 1512, height: 920 };
  const right = { x: 1512, y: 0, width: 1920, height: 1080 };
  const main = { x: 100, y: 60, width: 1360, height: 880 };
  // on the second screen, as saved
  assert.deepEqual(overviewPlacement({ x: 1600, y: 40, width: 420, height: 900 }, [left, right], main), { x: 1600, y: 40, width: 420, height: 900 });
  // that screen unplugged: back to the default next to the app window
  const d = overviewPlacement({ x: 1600, y: 40, width: 420, height: 900 }, [left], main);
  assert.ok(d.x >= left.x && d.x + d.width <= left.x + left.width && d.y >= left.y && d.y + d.height <= left.y + left.height, JSON.stringify(d));
  // only a sliver left on a screen (its title strip can't be grabbed): default
  assert.notDeepEqual(overviewPlacement({ x: 1480, y: 40, width: 420, height: 900 }, [left], main), { x: 1480, y: 40, width: 420, height: 900 });
  assert.notDeepEqual(overviewPlacement({ x: 200, y: 930, width: 420, height: 600 }, [left], main), { x: 200, y: 930, width: 420, height: 600 });
  // a screen smaller now: the saved place, no bigger than the screen
  assert.deepEqual(overviewPlacement({ x: 10, y: 30, width: 900, height: 2000 }, [left], main), { x: 10, y: 30, width: 900, height: 920 });
  // nonsense in the config: default
  for (const bad of [null, 'x', { x: 'a', y: 0, width: 400, height: 700 }, { x: 0, y: 0, width: 10, height: 10 }, { x: NaN, y: 0, width: 400, height: 700 },
    { x: 0, y: 0, width: 1e9, height: 700 }]) {
    const p = overviewPlacement(bad, [right], { x: 1600, y: 100, width: 1000, height: 800 });
    assert.ok(p.x >= right.x && p.x + p.width <= right.x + right.width, JSON.stringify(p));
  }
});

test('the overview window\'s default place: beside the app window, else at its screen\'s right edge', () => {
  const screen = { x: 0, y: 0, width: 2560, height: 1440 };
  const beside = overviewPlacement(null, [screen], { x: 100, y: 80, width: 1360, height: 880 });
  assert.deepEqual(beside, { x: 1468, y: 80, width: OVERVIEW_SIZE.width, height: OVERVIEW_SIZE.height });
  // no room beside it: over the app window, at the right edge
  const small = { x: 0, y: 25, width: 1440, height: 875 };
  const over = overviewPlacement(null, [small], { x: 40, y: 25, width: 1360, height: 850 });
  assert.equal(over.x + over.width, small.x + small.width);
  assert.ok(over.y >= small.y && over.y + over.height <= small.y + small.height);
  // the screen the app window is on (a second one to the left, negative coordinates)
  const other = { x: -1920, y: 0, width: 1920, height: 1080 };
  const p = overviewPlacement(null, [screen, other], { x: -1800, y: 100, width: 1000, height: 700 });
  assert.ok(p.x >= other.x && p.x + p.width <= other.x + other.width, JSON.stringify(p));
  // a tiny screen (Steam Deck): never larger than it
  const deck = overviewPlacement(null, [{ x: 0, y: 0, width: 1280, height: 800 }], { x: 0, y: 0, width: 1280, height: 800 });
  assert.ok(deck.height <= 800 && deck.x + deck.width <= 1280);
  // no display information: only the size
  assert.deepEqual(overviewPlacement(null, [], null), { width: OVERVIEW_SIZE.width, height: OVERVIEW_SIZE.height });
});
