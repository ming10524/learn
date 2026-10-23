const test = require('node:test');
const assert = require('node:assert/strict');
const { LEVELS } = require('../src/data/levels.js');
const { validateLevel } = require('../src/engine/validate.js');

test('every level valid', () => {
  for (const l of LEVELS) assert.deepEqual(validateLevel(l), [], l.id);
});

test('ids unique and orders unique positive integers', () => {
  // M0 只實作部分關卡（例如 5、6、9），order 依 spec 編號，不要求從 1 連續。
  const ids = LEVELS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  const orders = LEVELS.map((l) => l.order);
  assert.equal(new Set(orders).size, orders.length);
  orders.forEach((o) => assert.ok(Number.isInteger(o) && o >= 1, String(o)));
});

test('validateLevel catches fill answer not in chips', () => {
  const bad = structuredClone(LEVELS[0]);
  const fill = bad.tasks.find((t) => t.type === 'fill');
  assert.ok(fill, 'sample needs a fill task');
  fill.answer[0] = 'zzz-not-a-chip';
  assert.ok(validateLevel(bad).some((m) => m.includes('answer not in chips')));
});

test('teach text <= 80 chars', () => {
  for (const l of LEVELS) for (const c of l.teach) assert.ok([...c.text].length <= 80, l.id);
  const bad = structuredClone(LEVELS[0]);
  bad.teach[0].text = 'x'.repeat(81);
  assert.ok(validateLevel(bad).some((m) => m.includes('80')));
});

test('yaml <= 15 lines', () => {
  const bad = structuredClone(LEVELS[0]);
  bad.teach[0].yaml = Array(16).fill('a: 1').join('\n');
  assert.ok(validateLevel(bad).some((m) => m.includes('15')));
});

test('tasks 1..3', () => {
  const none = structuredClone(LEVELS[0]);
  none.tasks = [];
  assert.ok(validateLevel(none).some((m) => m.includes('tasks')));
  const four = structuredClone(LEVELS[0]);
  four.tasks = [0, 1, 2, 3].map(() => structuredClone(LEVELS[0].tasks[0]));
  assert.ok(validateLevel(four).some((m) => m.includes('tasks')));
});

test('other task types are checked', () => {
  const mk = (task) => ({ ...structuredClone(LEVELS[0]), tasks: [task] });
  assert.ok(validateLevel(mk({ type: 'order', prompt: 'p', items: ['a', 'b'], answer: [0, 0] })).length);
  assert.ok(validateLevel(mk({ type: 'diagnose', prompt: 'p', output: 'o', options: ['a'], answer: 3, explain: 'e' })).length);
  assert.ok(validateLevel(mk({ type: 'connect', prompt: 'p', nodes: ['a'], edges: [{ from: 'a', to: 'z', kind: 'own' }] })).length);
  assert.ok(validateLevel(mk({ type: 'fill', prompt: 'p', yaml: 'a: ___1___\nb: ___2___', chips: ['x'], answer: ['x'] })).length);
});
