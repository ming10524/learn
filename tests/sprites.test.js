const test = require('node:test');
const assert = require('node:assert/strict');
const { frameAt, spriteStyle, mountSprite, SHEET_DEFAULT } = require('../src/engine/sprites.js');

const M = { hero: { w: 24, h: 24, fps: 6, states: { idle: { x: 0, y: 0, frames: 2 }, walk: { x: 48, y: 24, frames: 3 } } } };

test('frameAt: t=0 is frame 0', () => {
  assert.deepEqual(frameAt(M, 'hero', 'walk', 0), { x: 48, y: 24, w: 24, h: 24 });
});
test('frameAt: t=1000/fps is frame 1', () => {
  assert.deepEqual(frameAt(M, 'hero', 'walk', 1000 / 6 + 1), { x: 72, y: 24, w: 24, h: 24 });
});
test('frameAt: loops back to 0', () => {
  assert.equal(frameAt(M, 'hero', 'walk', (1000 / 6) * 3 + 1).x, 48);
});
test('frameAt: unknown state falls back to idle', () => {
  assert.deepEqual(frameAt(M, 'hero', 'nope', 0), { x: 0, y: 0, w: 24, h: 24 });
});
test('frameAt: unknown name throws', () => {
  assert.throws(() => frameAt(M, 'ghost', 'idle', 0), /ghost/);
});
test('spriteStyle contains position, size, background-size', () => {
  const s = spriteStyle({ x: 48, y: 24, w: 24, h: 24 }, 2, { w: 512, h: 136 });
  assert.match(s, /background-position:-96px -48px/);
  assert.match(s, /width:48px;height:48px/);
  assert.match(s, /background-size:1024px 272px/);
  assert.match(s, /var\(--sprite-sheet\)/);
});
test('SHEET_DEFAULT', () => assert.deepEqual(SHEET_DEFAULT, { w: 512, h: 136 }));
test('mountSprite without rAF renders once', () => {
  const el = { style: {} };
  const h = mountSprite(el, M, 'hero', 'idle', 1);
  assert.match(el.style.cssText, /background-position:-0px -0px/);
  h.setState('walk');
  assert.match(el.style.cssText, /background-position:-48px -24px/);
  h.stop();
});
