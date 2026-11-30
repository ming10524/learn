const test = require('node:test');
const assert = require('node:assert/strict');
const { LEVELS } = require('../src/data/levels.js');
const { validateLevel } = require('../src/engine/validate.js');
// 測試用樣本：固定用含 fill 題的 pod-basics（LEVELS[0] 會隨內容增加而改變）。
const SAMPLE = LEVELS.find((l) => l.id === 'pod-basics');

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
  const bad = structuredClone(SAMPLE);
  const fill = bad.tasks.find((t) => t.type === 'fill');
  assert.ok(fill, 'sample needs a fill task');
  fill.answer[0] = 'zzz-not-a-chip';
  assert.ok(validateLevel(bad).some((m) => m.includes('answer not in chips')));
});

test('teach text <= 80 chars', () => {
  for (const l of LEVELS) for (const c of l.teach) assert.ok([...c.text].length <= 80, l.id);
  const bad = structuredClone(SAMPLE);
  bad.teach[0].text = 'x'.repeat(81);
  assert.ok(validateLevel(bad).some((m) => m.includes('80')));
});

test('yaml <= 15 lines', () => {
  const bad = structuredClone(SAMPLE);
  bad.teach[0].yaml = Array(16).fill('a: 1').join('\n');
  assert.ok(validateLevel(bad).some((m) => m.includes('15')));
});

test('tasks 1..3', () => {
  const none = structuredClone(SAMPLE);
  none.tasks = [];
  assert.ok(validateLevel(none).some((m) => m.includes('tasks')));
  const four = structuredClone(SAMPLE);
  four.tasks = [0, 1, 2, 3].map(() => structuredClone(SAMPLE.tasks[0]));
  assert.ok(validateLevel(four).some((m) => m.includes('tasks')));
});

test('every task needs explain (<= 120); hint optional (<= 80)', () => {
  const noExplain = structuredClone(SAMPLE);
  delete noExplain.tasks[0].explain;
  assert.ok(validateLevel(noExplain).some((m) => m.includes('explain missing')));
  const longExplain = structuredClone(SAMPLE);
  longExplain.tasks[0].explain = 'x'.repeat(121);
  assert.ok(validateLevel(longExplain).some((m) => m.includes('explain exceeds 120')));
  const longHint = structuredClone(SAMPLE);
  longHint.tasks[0].hint = 'x'.repeat(81);
  assert.ok(validateLevel(longHint).some((m) => m.includes('hint exceeds 80')));
  const noHint = structuredClone(SAMPLE);
  delete noHint.tasks[0].hint;
  assert.deepEqual(validateLevel(noHint), []);
});

test('other task types are checked', () => {
  const mk = (task) => ({ ...structuredClone(SAMPLE), tasks: [task] });
  assert.ok(validateLevel(mk({ type: 'order', prompt: 'p', items: ['a', 'b'], answer: [0, 0] })).length);
  assert.ok(validateLevel(mk({ type: 'diagnose', prompt: 'p', output: 'o', options: ['a'], answer: 3, explain: 'e' })).length);
  assert.ok(validateLevel(mk({ type: 'connect', prompt: 'p', nodes: ['a'], edges: [{ from: 'a', to: 'z', kind: 'own' }] })).length);
  assert.ok(validateLevel(mk({ type: 'fill', prompt: 'p', yaml: 'a: ___1___\nb: ___2___', chips: ['x'], answer: ['x'] })).length);
});

// ---------- M1～M5：新題型、總關、跨檔一致性 ----------
const { BLUEPRINT } = require('../src/data/blueprint.js');
const { COMPONENTS } = require('../src/data/components.js');

// 計畫的關卡 id 表（docs/superpowers/plans/2026-10-24-m1-m5-full-game.md），index + 1 = order
const PLAN_IDS = ['what-is-k8s', 'components', 'kubectl-basics', 'local-cluster', 'pod-basics', 'pod-lifecycle',
  'probes', 'deployment', 'service', 'gateway', 'namespace', 'sidecar', 'strategies', 'rolling-update', 'blue-green',
  'canary', 'volumes', 'configmap', 'secret', 'storage', 'statefulset', 'resources', 'limitrange', 'metrics', 'hpa',
  'vpa', 'rbac', 'pod-security', 'helm', 'final-deploy'];

const base = () => structuredClone(SAMPLE);
const withTasks = (tasks, extra) => ({ ...base(), ...(extra || {}), tasks });
const DIAG = { type: 'diagnose', prompt: 'p', output: 'o', options: ['a', 'b'], answer: 0, explain: 'e' };

test('final 關卡可到 15 題；非 final 4 題失敗；final 16 題失敗', () => {
  const many = (n) => Array.from({ length: n }, () => structuredClone(DIAG));
  assert.deepEqual(validateLevel(withTasks(many(15), { final: true })), []);
  assert.ok(validateLevel(withTasks(many(4))).some((m) => m.includes('tasks')));
  assert.ok(validateLevel(withTasks(many(16), { final: true })).some((m) => m.includes('tasks')));
  assert.ok(validateLevel(withTasks(many(1), { final: 'yes' })).some((m) => m.includes('final')));
});

test('yamlSnippet ≤ 15 行', () => {
  const ok = { ...DIAG, yamlSnippet: 'kind: Pod\nmetadata:\n  name: web' };
  assert.deepEqual(validateLevel(withTasks([ok])), []);
  const long = { ...DIAG, yamlSnippet: Array(16).fill('a: 1').join('\n') };
  assert.ok(validateLevel(withTasks([long])).some((m) => m.includes('yamlSnippet exceeds 15')));
  assert.ok(validateLevel(withTasks([{ ...DIAG, yamlSnippet: 5 }])).some((m) => m.includes('yamlSnippet')));
});

test('diagnose 的 output 選填（純小測驗）；給了就要是非空字串', () => {
  const quiz = { ...DIAG };
  delete quiz.output;
  assert.deepEqual(validateLevel(withTasks([quiz])), []);
  assert.ok(validateLevel(withTasks([{ ...DIAG, output: '' }])).some((m) => m.includes('output')));
});

test('match 題型驗證', () => {
  const m = { type: 'match', prompt: 'p', items: ['a', 'b', 'c'], buckets: ['X', 'Y'], answer: [0, 1, 1], explain: 'e' };
  assert.deepEqual(validateLevel(withTasks([m])), []);
  assert.ok(validateLevel(withTasks([{ ...m, answer: [0, 1] }])).length, 'answer 長度');
  assert.ok(validateLevel(withTasks([{ ...m, answer: [0, 1, 2] }])).length, '桶索引超出');
  assert.ok(validateLevel(withTasks([{ ...m, buckets: ['X'], answer: [0, 0, 0] }])).length, '至少 2 桶');
  assert.ok(validateLevel(withTasks([{ ...m, items: [] , answer: [] }])).length, '至少 1 項');
});

test('slider 題型驗證', () => {
  const s = { type: 'slider', prompt: 'p', label: 'replicas', min: 0, max: 10, step: 1, answer: 3, scene: 'onion', explain: 'e' };
  assert.deepEqual(validateLevel(withTasks([s])), []);
  assert.deepEqual(validateLevel(withTasks([{ ...s, answer: { min: 2, max: 4 }, unit: '%', scene: 'bar' }])), []);
  assert.ok(validateLevel(withTasks([{ ...s, answer: 11 }])).length, 'answer 超出範圍');
  assert.ok(validateLevel(withTasks([{ ...s, answer: 2.5 }])).length, 'answer 不在步進上');
  assert.ok(validateLevel(withTasks([{ ...s, answer: { min: 5, max: 4 } }])).length, '區間顛倒');
  assert.ok(validateLevel(withTasks([{ ...s, min: 10, max: 0 }])).length, 'min >= max');
  assert.ok(validateLevel(withTasks([{ ...s, step: 0 }])).length, 'step <= 0');
  assert.ok(validateLevel(withTasks([{ ...s, scene: 'tree' }])).length, 'scene');
  assert.ok(validateLevel(withTasks([{ ...s, label: '' }])).length, 'label');
  assert.ok(validateLevel(withTasks([{ ...s, answer: 0 }])).length, 'answer == min');
  assert.ok(validateLevel(withTasks([{ ...s, answer: { min: 0, max: 3 } }])).length, 'answer.min == min');
});

test('cross-ref：order 在 1..30 且與計畫表一致、blueprintFocus 與 connect nodes 存在、unlockLevel 都是計畫 id', () => {
  const nodeIds = new Set(BLUEPRINT.nodes.map((n) => n.id));
  const focusIds = new Set(BLUEPRINT.nodes.concat(COMPONENTS.nodes).map((n) => n.id));
  assert.equal(PLAN_IDS.length, 30);
  assert.equal(new Set(PLAN_IDS).size, 30);
  assert.deepEqual(LEVELS.map((l) => l.id).sort(), PLAN_IDS.slice().sort());
  for (const l of LEVELS) {
    assert.ok(Number.isInteger(l.order) && l.order >= 1 && l.order <= 30, l.id + ' order');
    assert.equal(PLAN_IDS.indexOf(l.id) + 1, l.order, l.id + ' 的 order 要與計畫表一致');
    l.blueprintFocus.forEach((id) => assert.ok(focusIds.has(id), l.id + ' blueprintFocus ' + id));
    l.tasks.filter((t) => t.type === 'connect').forEach((t) =>
      t.nodes.forEach((id) => assert.ok(nodeIds.has(id), l.id + ' connect node ' + id)));
  }
  for (const n of BLUEPRINT.nodes.concat(COMPONENTS.nodes)) assert.ok(PLAN_IDS.includes(n.unlockLevel), n.id + ' unlockLevel ' + n.unlockLevel);
});

test('第 1～4 關的藍圖焦點標叢集元件', () => {
  const focus = (id) => LEVELS.find((l) => l.id === id).blueprintFocus;
  assert.deepEqual(focus('what-is-k8s'), ['c-pod', 'apiserver']);
  assert.deepEqual(focus('components'), ['apiserver', 'scheduler', 'ctrl-mgr', 'etcd', 'kubelet']);
  assert.deepEqual(focus('kubectl-basics'), ['user', 'apiserver']);
  assert.deepEqual(focus('local-cluster'), ['apiserver', 'kubelet', 'runtime']);
});
