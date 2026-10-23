const test = require('node:test');
const assert = require('node:assert/strict');
const { applyChip, checkFill, checkOrder, checkDiagnose, checkConnect, checkMatch, checkSlider, starsFor } = require('../src/engine/interactions.js');

test('applyChip 覆寫已填格且不改原陣列', () => {
  const orig = ['a', 'b', null];
  const out = applyChip(orig, 1, 'x');
  assert.deepEqual(out, ['a', 'x', null]);
  assert.deepEqual(orig, ['a', 'b', null]);
  assert.notEqual(out, orig);
});

test('checkFill 全對 / 第 2 格錯', () => {
  const task = { answer: ['v1', 'Pod'] };
  assert.deepEqual(checkFill(task, ['v1', 'Pod']), { ok: true, wrong: [] });
  assert.deepEqual(checkFill(task, ['v1', 'Deployment']), { ok: false, wrong: [1] });
  assert.deepEqual(checkFill(task, ['v1', null]), { ok: false, wrong: [1] });
});

test('checkOrder', () => {
  const task = { answer: [0, 1, 2] };
  assert.deepEqual(checkOrder(task, [0, 1, 2]), { ok: true, wrong: [] });
  assert.deepEqual(checkOrder(task, [0, 2, 1]), { ok: false, wrong: [1, 2] });
});

test('checkDiagnose 回傳 explain', () => {
  const task = { answer: 1, explain: '因為 image 不存在' };
  assert.deepEqual(checkDiagnose(task, 1), { ok: true, explain: '因為 image 不存在' });
  assert.deepEqual(checkDiagnose(task, 0), { ok: false, explain: '因為 image 不存在' });
});

test('checkConnect', () => {
  const task = {
    edges: [{ from: 'a', to: 'b', kind: 'own' }, { from: 'b', to: 'c', kind: 'ref' }],
    rules: [{ kind: 'equal', a: 'svc.selector.app', b: 'pod.labels.app', message: 'selector 不符' }],
  };
  const ctx = { 'svc.selector.app': 'web', 'pod.labels.app': 'web' };
  assert.deepEqual(checkConnect(task, [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }], ctx),
    { ok: true, missing: [], extra: [], ruleErrors: [] });
  const miss = checkConnect(task, [{ from: 'a', to: 'b' }], ctx);
  assert.equal(miss.ok, false);
  assert.deepEqual(miss.missing, [{ from: 'b', to: 'c', kind: 'ref' }]);
  const extra = checkConnect(task, [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }], ctx);
  assert.deepEqual(extra.extra, [{ from: 'c', to: 'a' }]);
  assert.equal(extra.ok, false);
  const self = checkConnect(task, [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'a', to: 'a' }], ctx);
  assert.deepEqual(self.extra, [{ from: 'a', to: 'a' }]);
  assert.equal(self.ok, false);
  const bad = checkConnect(task, [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }],
    { 'svc.selector.app': 'web', 'pod.labels.app': 'api' });
  assert.deepEqual(bad.ruleErrors, ['selector 不符']);
  assert.equal(bad.ok, false);
  assert.deepEqual(checkConnect(task, [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }]).ruleErrors, ['selector 不符']);
});

test('starsFor', () => {
  assert.equal(starsFor(0), 3);
  assert.equal(starsFor(1), 2);
  assert.equal(starsFor(2), 2);
  assert.equal(starsFor(3), 1);
  assert.equal(starsFor(9), 1);
});

test('checkMatch 全對 / 第 2 項錯', () => {
  const task = { items: ['a', 'b', 'c'], buckets: ['X', 'Y'], answer: [0, 1, 1] };
  assert.deepEqual(checkMatch(task, [0, 1, 1]), { ok: true, wrong: [] });
  assert.deepEqual(checkMatch(task, [0, 0, 1]), { ok: false, wrong: [1] });
  assert.deepEqual(checkMatch(task, [0, null, 1]), { ok: false, wrong: [1] });
});

test('checkSlider 等值、區間內、區間外', () => {
  assert.deepEqual(checkSlider({ answer: 3 }, 3), { ok: true });
  assert.deepEqual(checkSlider({ answer: 3 }, 4), { ok: false });
  const range = { answer: { min: 20, max: 30 } };
  assert.deepEqual(checkSlider(range, 20), { ok: true });
  assert.deepEqual(checkSlider(range, 25), { ok: true });
  assert.deepEqual(checkSlider(range, 30), { ok: true });
  assert.deepEqual(checkSlider(range, 35), { ok: false });
  assert.deepEqual(checkSlider(range, 10), { ok: false });
  // 浮點步進誤差（0.1 * 3）仍算相等
  assert.deepEqual(checkSlider({ answer: 0.3 }, 0.1 * 3), { ok: true });
});
