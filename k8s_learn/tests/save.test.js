const test = require('node:test');
const assert = require('node:assert/strict');
const { createSave, unlockedCount } = require('../src/engine/save.js');

const KEY = 'k8s-pikmin';
const fake = (init) => {
  const m = new Map(init ? [[KEY, init]] : []);
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
};
const DEF = { version: 1, stars: {}, lastLevel: null };

test('load returns default when empty', () => {
  assert.deepEqual(createSave(fake()).load(), DEF);
});

test('recordStars keeps max and persists', () => {
  const st = fake();
  const s = createSave(st);
  s.recordStars('a', 2);
  s.recordStars('a', 1);
  assert.equal(s.recordStars('b', 3).stars.a, 2);
  assert.deepEqual(JSON.parse(st.m.get(KEY)).stars, { a: 2, b: 3 });
  assert.equal(createSave(st).load().stars.b, 3);
});

test('setLastLevel persists', () => {
  const st = fake();
  assert.equal(createSave(st).setLastLevel('x').lastLevel, 'x');
  assert.equal(createSave(st).load().lastLevel, 'x');
});

test('bad JSON, wrong version, bad stars -> default', () => {
  assert.deepEqual(createSave(fake('{oops')).load(), DEF);
  assert.deepEqual(createSave(fake(JSON.stringify({ version: 2, stars: { a: 1 }, lastLevel: 'a' }))).load(), DEF);
  assert.deepEqual(createSave(fake(JSON.stringify({ version: 1, stars: 5, lastLevel: null }))).load(), DEF);
});

test('setItem throwing: no throw, memory updated', () => {
  const st = fake();
  st.setItem = () => { throw new Error('quota'); };
  const s = createSave(st);
  assert.equal(s.recordStars('a', 2).stars.a, 2);
  assert.equal(s.recordStars('b', 1).stars.a, 2);
});

test('getItem throwing -> default', () => {
  const st = fake();
  st.getItem = () => { throw new Error('denied'); };
  assert.deepEqual(createSave(st).load(), DEF);
});

test('null storage tolerated', () => {
  const s = createSave(null);
  assert.deepEqual(s.load(), DEF);
  assert.equal(s.recordStars('a', 1).stars.a, 1);
  s.reset();
});

test('reset removes key', () => {
  const st = fake();
  const s = createSave(st);
  s.recordStars('a', 1);
  let removed = null;
  const orig = st.removeItem;
  st.removeItem = (k) => { removed = k; orig(k); };
  s.reset();
  assert.equal(removed, KEY);
  assert.deepEqual(s.load(), DEF);
});

test('unlockedCount', () => {
  const L = [{ id: 'c', order: 3 }, { id: 'a', order: 1 }, { id: 'b', order: 2 }];
  assert.equal(unlockedCount(DEF, L), 1);
  assert.equal(unlockedCount({ ...DEF, stars: { a: 1 } }, L), 2);
  assert.equal(unlockedCount({ ...DEF, stars: { a: 1, c: 3 } }, L), 2);
  assert.equal(unlockedCount({ ...DEF, stars: { a: 0, b: 1 } }, L), 1);
  assert.equal(unlockedCount({ ...DEF, stars: { a: 1, b: 2, c: 1 } }, L), 3);
});

test('load keeps in-session progress when setItem fails', () => {
  const st = fake();
  st.setItem = () => { throw new Error('quota'); };
  const s = createSave(st);
  s.recordStars('a', 2);
  assert.equal(s.load().stars.a, 2);
});

test('load keeps in-session progress when getItem throws', () => {
  const st = fake();
  st.getItem = () => { throw new Error('denied'); };
  const s = createSave(st);
  s.recordStars('a', 2);
  assert.equal(s.load().stars.a, 2);
});

test('load keeps in-session progress with null storage', () => {
  const s = createSave(null);
  s.recordStars('a', 2);
  assert.equal(s.load().stars.a, 2);
});

test('recordResult：取最大星數、記 lastLevel、只呼叫一次 setItem', () => {
  const st = fake();
  let calls = 0;
  const orig = st.setItem;
  st.setItem = (k, v) => { calls++; orig(k, v); };
  const s = createSave(st);
  const out = s.recordResult('a', 2);
  assert.equal(calls, 1);
  assert.equal(out.stars.a, 2);
  assert.equal(out.lastLevel, 'a');
  s.recordResult('a', 1);
  assert.equal(calls, 2);
  assert.equal(s.load().stars.a, 2);
  assert.deepEqual(JSON.parse(st.m.get(KEY)), { version: 1, stars: { a: 2 }, lastLevel: 'a' });
});
