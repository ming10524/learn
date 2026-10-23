const test = require('node:test');
const assert = require('node:assert/strict');
const check = require('../src/engine/interactions.js');
const { initialState, reduce } = require('../src/engine/flow.js');

const L = {
  id: 'L',
  story: ['s1', 's2'],
  teach: [{ text: 't1' }],
  tasks: [
    { type: 'fill', prompt: '', yaml: '', chips: ['a', 'b'], answer: ['a', 'b'] },
    { type: 'order', prompt: '', items: ['x', 'y'], answer: [0, 1] },
    { type: 'diagnose', prompt: '', output: '', options: ['p', 'q'], answer: 1, explain: 'e' },
    { type: 'connect', prompt: '', nodes: ['A', 'B'], edges: [{ from: 'A', to: 'B', kind: 'own' }] },
  ],
};
const ctx = { levels: [L], check };
const run = (s, ...as) => as.reduce((st, a) => reduce(st, a, ctx), s);
const toTasks = () => run(initialState([L], {}), { type: 'START_LEVEL', levelId: 'L' }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' });

test('initialState', () => {
  assert.deepEqual(initialState([L], {}), { screen: 'home', levelId: null, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null });
});

test('卡片推進 story -> teach -> task', () => {
  let s = run(initialState([L], {}), { type: 'START_LEVEL', levelId: 'L' });
  assert.equal(s.screen, 'level');
  assert.equal(s.phase, 'story');
  s = run(s, { type: 'NEXT_CARD' });
  assert.equal(s.cardIndex, 1);
  s = run(s, { type: 'NEXT_CARD' });
  assert.equal(s.phase, 'teach');
  assert.equal(s.cardIndex, 0);
  s = run(s, { type: 'NEXT_CARD' });
  assert.equal(s.phase, 'task');
  assert.equal(s.taskIndex, 0);
  assert.deepEqual(s.taskState, { filled: [null, null], selectedSlot: 0, feedback: null });
});

test('fill 全對推進；錯一次 wrong=1 且停留並保留輸入', () => {
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' }, { type: 'CHIP', slot: 1, chip: 'x' });
  const before = s;
  s = run(s, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  assert.equal(s.taskIndex, 0);
  assert.deepEqual(s.taskState.filled, ['a', 'x']);
  assert.equal(s.taskState.feedback.ok, false);
  assert.deepEqual(s.taskState.feedback.wrong, [1]);
  assert.equal(before.wrong, 0);
  s = run(s, { type: 'CHIP', slot: 1, chip: 'b' });
  assert.equal(s.taskState.feedback, null);
  s = run(s, { type: 'SUBMIT' });
  assert.equal(s.taskIndex, 1);
  assert.deepEqual(s.taskState, { sequence: [], feedback: null });
});

test('order：toggle 與不完整序列算錯', () => {
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' }, { type: 'CHIP', slot: 1, chip: 'b' }, { type: 'SUBMIT' });
  s = run(s, { type: 'PICK_ORDER', index: 1 }, { type: 'PICK_ORDER', index: 0 }, { type: 'PICK_ORDER', index: 1 });
  assert.deepEqual(s.taskState.sequence, [0]);
  s = run(s, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  s = run(s, { type: 'PICK_ORDER', index: 1 }, { type: 'SUBMIT' });
  assert.equal(s.taskIndex, 2);
});

test('diagnose：未選算錯；選對推進；最後 connect 對 -> result', () => {
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' }, { type: 'CHIP', slot: 1, chip: 'b' }, { type: 'SUBMIT' },
    { type: 'PICK_ORDER', index: 0 }, { type: 'PICK_ORDER', index: 1 }, { type: 'SUBMIT' });
  assert.equal(s.taskIndex, 2);
  s = run(s, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  s = run(s, { type: 'PICK_OPTION', index: 1 }, { type: 'SUBMIT' });
  assert.equal(s.taskIndex, 3);
  assert.deepEqual(s.taskState, { from: null, edges: [], feedback: null });
  s = run(s, { type: 'PICK_NODE', id: 'A' }, { type: 'PICK_NODE', id: 'B' }, { type: 'SUBMIT' });
  assert.equal(s.screen, 'result');
  assert.equal(s.wrong, 1);
});

test('PICK_NODE：同節點忽略、重複邊不加、CLEAR_EDGES', () => {
  let s = run(toTasks());
  s.taskState = { from: null, edges: [], feedback: null };
  s.taskIndex = 3;
  s = run(s, { type: 'PICK_NODE', id: 'A' }, { type: 'PICK_NODE', id: 'A' });
  assert.equal(s.taskState.from, 'A');
  assert.deepEqual(s.taskState.edges, []);
  s = run(s, { type: 'PICK_NODE', id: 'B' });
  assert.deepEqual(s.taskState.edges, [{ from: 'A', to: 'B' }]);
  assert.equal(s.taskState.from, null);
  s = run(s, { type: 'PICK_NODE', id: 'A' }, { type: 'PICK_NODE', id: 'B' });
  assert.equal(s.taskState.edges.length, 1);
  s = run(s, { type: 'CLEAR_EDGES' });
  assert.deepEqual(s.taskState.edges, []);
});

test('藍圖開關、GO_HOME、未知 action', () => {
  const s0 = toTasks();
  let s = run(s0, { type: 'OPEN_BLUEPRINT' });
  assert.equal(s.screen, 'blueprint');
  assert.equal(s.returnScreen, 'level');
  s = run(s, { type: 'CLOSE_BLUEPRINT' });
  assert.equal(s.screen, 'level');
  assert.equal(run(s0, { type: 'GO_HOME' }).screen, 'home');
  assert.equal(run(s0, { type: 'GO_HOME' }).levelId, null);
  assert.equal(reduce(s0, { type: 'NOPE' }, ctx), s0);
});
