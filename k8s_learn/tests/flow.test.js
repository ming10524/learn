const test = require('node:test');
const assert = require('node:assert/strict');
const check = require('../src/engine/interactions.js');
const { initialState, reduce } = require('../src/engine/flow.js');

const L = {
  id: 'L',
  story: ['s1', 's2'],
  teach: [{ text: 't1' }],
  tasks: [
    { type: 'fill', prompt: '', yaml: '', chips: ['a', 'b'], answer: ['a', 'b'], explain: 'fe' },
    { type: 'order', prompt: '', items: ['x', 'y'], answer: [0, 1], explain: 'oe' },
    { type: 'diagnose', prompt: '', output: '', options: ['p', 'q'], answer: 1, explain: 'e', hint: 'h' },
    { type: 'connect', prompt: '', nodes: ['A', 'B'], edges: [{ from: 'A', to: 'B', kind: 'own' }], explain: 'ce' },
  ],
};
const ctx = { levels: [L], check };
const run = (s, ...as) => as.reduce((st, a) => reduce(st, a, ctx), s);
const NEXT = { type: 'NEXT_TASK' };
const toTasks = () => run(initialState([L], {}), { type: 'START_LEVEL', levelId: 'L' }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' });

test('initialState', () => {
  assert.deepEqual(initialState([L], {}), { screen: 'home', levelId: null, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null, bpView: null });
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
  // 答對不自動推進：顯示說明、保留輸入
  assert.equal(s.taskIndex, 0);
  assert.deepEqual(s.taskState.feedback, { ok: true, explain: 'fe' });
  assert.deepEqual(s.taskState.filled, ['a', 'b']);
  assert.equal(s.wrong, 1);
  s = run(s, NEXT);
  assert.equal(s.taskIndex, 1);
  assert.deepEqual(s.taskState, { sequence: [], feedback: null });
});

test('答對後鎖住作答；NEXT_TASK 只在答對時有效', () => {
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' });
  assert.equal(run(s, NEXT), s, 'feedback null 時 NEXT_TASK 無效');
  s = run(s, { type: 'CHIP', slot: 1, chip: 'x' }, { type: 'SUBMIT' });
  assert.equal(run(s, NEXT), s, '答錯時 NEXT_TASK 無效');
  s = run(s, { type: 'CHIP', slot: 1, chip: 'b' }, { type: 'SUBMIT' });
  const ok = s;
  assert.equal(run(ok, { type: 'CHIP', slot: 1, chip: 'a' }), ok, '答對後不可改答案');
  assert.equal(run(ok, { type: 'SUBMIT' }), ok, '答對後重複提交無效');
  assert.equal(run(ok, NEXT).taskIndex, 1);
});

test('order：toggle；不完整序列不算錯；排錯算錯', () => {
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' }, { type: 'CHIP', slot: 1, chip: 'b' }, { type: 'SUBMIT' }, NEXT);
  s = run(s, { type: 'PICK_ORDER', index: 1 }, { type: 'PICK_ORDER', index: 0 }, { type: 'PICK_ORDER', index: 1 });
  assert.deepEqual(s.taskState.sequence, [0]);
  s = run(s, { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.deepEqual(s.taskState.feedback, { ok: false, incomplete: true });
  s = run(s, { type: 'PICK_ORDER', index: 0 }, { type: 'PICK_ORDER', index: 1 }, { type: 'PICK_ORDER', index: 0 }, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  assert.deepEqual(s.taskState.feedback.wrong, [0, 1]);
  assert.deepEqual(s.taskState.sequence, [1, 0]);
  s = run(s, { type: 'PICK_ORDER', index: 1 }, { type: 'PICK_ORDER', index: 1 }, { type: 'SUBMIT' });
  assert.deepEqual(s.taskState.feedback, { ok: true, explain: 'oe' });
  s = run(s, NEXT);
  assert.equal(s.taskIndex, 2);
});

test('diagnose：選錯算錯且只給提示；選對顯示說明；最後 connect 對 + NEXT_TASK -> result', () => {
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' }, { type: 'CHIP', slot: 1, chip: 'b' }, { type: 'SUBMIT' }, NEXT,
    { type: 'PICK_ORDER', index: 0 }, { type: 'PICK_ORDER', index: 1 }, { type: 'SUBMIT' }, NEXT);
  assert.equal(s.taskIndex, 2);
  s = run(s, { type: 'PICK_OPTION', index: 0 }, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  assert.equal(s.taskState.feedback.ok, false);
  assert.equal(s.taskState.feedback.hint, 'h');
  assert.equal('explain' in s.taskState.feedback, false);
  s = run(s, { type: 'PICK_OPTION', index: 1 }, { type: 'SUBMIT' });
  assert.equal(s.taskIndex, 2);
  assert.deepEqual(s.taskState.feedback, { ok: true, explain: 'e' });
  s = run(s, NEXT);
  assert.equal(s.taskIndex, 3);
  assert.deepEqual(s.taskState, { from: null, edges: [], feedback: null });
  s = run(s, { type: 'PICK_NODE', id: 'B' }, { type: 'PICK_NODE', id: 'A' }, { type: 'SUBMIT' });
  assert.equal(s.wrong, 2);
  assert.equal(s.taskState.feedback.hint, null, '沒有 hint 時為 null');
  s = run(s, { type: 'CLEAR_EDGES' }, { type: 'PICK_NODE', id: 'A' }, { type: 'PICK_NODE', id: 'B' }, { type: 'SUBMIT' });
  assert.equal(s.screen, 'level');
  assert.deepEqual(s.taskState.feedback, { ok: true, explain: 'ce' });
  s = run(s, NEXT);
  assert.equal(s.screen, 'result');
  assert.equal(s.wrong, 2);
});

test('未作答完提交：四種題型都不算錯、不給解說', () => {
  const INC = { ok: false, incomplete: true };
  const at = (i, taskState) => ({ ...toTasks(), taskIndex: i, taskState });
  // fill：仍有空格
  let s = run(toTasks(), { type: 'CHIP', slot: 0, chip: 'a' }, { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.equal(s.taskIndex, 0);
  assert.deepEqual(s.taskState.feedback, INC);
  assert.deepEqual(s.taskState.filled, ['a', null]);
  // order：序列比 items 短（含空序列）
  s = run(at(1, { sequence: [], feedback: null }), { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.deepEqual(s.taskState.feedback, INC);
  s = run(at(1, { sequence: [1], feedback: null }), { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.deepEqual(s.taskState.feedback, INC);
  // diagnose：未選
  s = run(at(2, { choice: null, feedback: null }), { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.deepEqual(s.taskState.feedback, INC);
  assert.equal('explain' in s.taskState.feedback, false);
  // connect：零條邊
  s = run(at(3, { from: null, edges: [], feedback: null }), { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.equal(s.screen, 'level');
  assert.deepEqual(s.taskState.feedback, INC);
  // connect：有邊但不對 -> 算錯，回傳 missing/extra
  s = run(at(3, { from: null, edges: [{ from: 'B', to: 'A' }], feedback: null }), { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  assert.deepEqual(s.taskState.feedback.extra, [{ from: 'B', to: 'A' }]);
  assert.deepEqual(s.taskState.feedback.missing, [{ from: 'A', to: 'B', kind: 'own' }]);
});

test('PICK_NODE：再點起點取消、不產生自環、重複邊不加、CLEAR_EDGES', () => {
  let s = run(toTasks());
  s.taskState = { from: null, edges: [], feedback: null };
  s.taskIndex = 3;
  s = run(s, { type: 'PICK_NODE', id: 'A' }, { type: 'PICK_NODE', id: 'A' });
  assert.equal(s.taskState.from, null);
  assert.deepEqual(s.taskState.edges, []);
  s = run(s, { type: 'PICK_NODE', id: 'A' });
  assert.equal(s.taskState.from, 'A');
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

test('故事介紹頁：OPEN_INTRO / CLOSE_INTRO 記住並回到來源畫面', () => {
  const home = initialState([L], {});
  let s = run(home, { type: 'OPEN_INTRO' });
  assert.equal(s.screen, 'intro');
  assert.equal(s.returnScreen, 'home');
  s = run(s, { type: 'CLOSE_INTRO' });
  assert.equal(s.screen, 'home');
  assert.equal(s.returnScreen, null);
  // 沒有 returnScreen 時回首頁
  const bare = { ...initialState([L], {}), screen: 'intro', returnScreen: null };
  assert.equal(run(bare, { type: 'CLOSE_INTRO' }).screen, 'home');
  // 不修改輸入
  const frozen = Object.freeze({ ...home });
  assert.equal(run(frozen, { type: 'OPEN_INTRO' }).screen, 'intro');
  assert.equal(frozen.screen, 'home');
});

test('OPEN_INTRO 重入防呆：intro／blueprint 上忽略，從 level 開啟可回 level', () => {
  const home = initialState([L], {});
  const intro = run(home, { type: 'OPEN_INTRO' });
  assert.equal(run(intro, { type: 'OPEN_INTRO' }), intro);
  assert.equal(run(intro, { type: 'OPEN_BLUEPRINT' }), intro);
  const bp = run(toTasks(), { type: 'OPEN_BLUEPRINT' });
  assert.equal(run(bp, { type: 'OPEN_INTRO' }), bp);
  let s = run(toTasks(), { type: 'OPEN_INTRO' });
  assert.equal(s.screen, 'intro');
  assert.equal(s.returnScreen, 'level');
  s = run(s, { type: 'CLOSE_INTRO' });
  assert.equal(s.screen, 'level');
});

// ---------- M1～M5：match、slider、純小測驗、總關、結尾 ----------
const M = {
  id: 'M',
  final: true,
  story: ['s'],
  teach: [{ text: 't' }],
  tasks: [
    { type: 'match', prompt: '', items: ['a', 'b', 'c'], buckets: ['X', 'Y'], answer: [0, 1, 1], explain: 'me', hint: 'mh' },
    { type: 'slider', prompt: '', label: 'n', min: 1, max: 10, step: 1, answer: { min: 3, max: 4 }, explain: 'se' },
    { type: 'diagnose', prompt: '', options: ['p', 'q'], answer: 0, explain: 'qe' },
  ],
};
const P = { ...M, id: 'P', final: false };
const ctx2 = { levels: [M, P], check };
const run2 = (s, ...as) => as.reduce((st, a) => reduce(st, a, ctx2), s);
const toM = (id) => run2(initialState([M], {}), { type: 'START_LEVEL', levelId: id || 'M' }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' });

test('match：初始 taskState；PICK_ITEM -> PICK_BUCKET 指派；重指派；再點同一項取消選取', () => {
  let s = toM();
  assert.deepEqual(s.taskState, { assigned: [null, null, null], selectedItem: null, feedback: null });
  assert.equal(run2(s, { type: 'PICK_BUCKET', index: 0 }), s, '沒選項目時點桶無效');
  s = run2(s, { type: 'PICK_ITEM', index: 1 });
  assert.equal(s.taskState.selectedItem, 1);
  s = run2(s, { type: 'PICK_BUCKET', index: 0 });
  assert.deepEqual(s.taskState.assigned, [null, 0, null]);
  assert.equal(s.taskState.selectedItem, null);
  s = run2(s, { type: 'PICK_ITEM', index: 1 }, { type: 'PICK_BUCKET', index: 1 });
  assert.deepEqual(s.taskState.assigned, [null, 1, null], '已指派的項目可重點改桶');
  s = run2(s, { type: 'PICK_ITEM', index: 2 }, { type: 'PICK_ITEM', index: 2 });
  assert.equal(s.taskState.selectedItem, null);
  s = run2(s, { type: 'PICK_ITEM', index: 0 }, { type: 'PICK_ITEM', index: 2 });
  assert.equal(s.taskState.selectedItem, 2, '點另一項就改選該項');
});

test('match：未全部指派 SUBMIT 為 incomplete；放錯算錯並回傳 wrong；全對顯示說明', () => {
  let s = run2(toM(), { type: 'PICK_ITEM', index: 0 }, { type: 'PICK_BUCKET', index: 0 }, { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.deepEqual(s.taskState.feedback, { ok: false, incomplete: true });
  s = run2(s, { type: 'PICK_ITEM', index: 1 }, { type: 'PICK_BUCKET', index: 0 }, { type: 'PICK_ITEM', index: 2 }, { type: 'PICK_BUCKET', index: 1 }, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  assert.deepEqual(s.taskState.feedback, { ok: false, wrong: [1], hint: 'mh' });
  s = run2(s, { type: 'PICK_ITEM', index: 1 });
  assert.equal(s.taskState.feedback, null);
  s = run2(s, { type: 'PICK_BUCKET', index: 1 }, { type: 'SUBMIT' });
  assert.deepEqual(s.taskState.feedback, { ok: true, explain: 'me' });
  assert.equal(run2(s, { type: 'PICK_ITEM', index: 0 }), s, '答對後鎖住');
  assert.equal(run2(s, { type: 'PICK_BUCKET', index: 1 }), s, '答對後鎖住');
});

test('slider：初始為 min；未 touched 為 incomplete；區間外算錯；區間內答對', () => {
  let s = run2(toM(), { type: 'PICK_ITEM', index: 0 }, { type: 'PICK_BUCKET', index: 0 }, { type: 'PICK_ITEM', index: 1 }, { type: 'PICK_BUCKET', index: 1 },
    { type: 'PICK_ITEM', index: 2 }, { type: 'PICK_BUCKET', index: 1 }, { type: 'SUBMIT' }, NEXT);
  assert.equal(s.taskIndex, 1);
  assert.deepEqual(s.taskState, { value: 1, touched: false, feedback: null });
  s = run2(s, { type: 'SUBMIT' });
  assert.equal(s.wrong, 0);
  assert.deepEqual(s.taskState.feedback, { ok: false, incomplete: true });
  s = run2(s, { type: 'SET_SLIDER', value: 6 });
  assert.deepEqual(s.taskState, { value: 6, touched: true, feedback: null });
  s = run2(s, { type: 'SUBMIT' });
  assert.equal(s.wrong, 1);
  assert.equal(s.taskState.feedback.ok, false);
  assert.equal(s.taskState.feedback.hint, null);
  s = run2(s, { type: 'SET_SLIDER', value: '4' }, { type: 'SUBMIT' });
  assert.equal(s.taskState.value, 4, '字串值轉為數字');
  assert.deepEqual(s.taskState.feedback, { ok: true, explain: 'se' });
  assert.equal(run2(s, { type: 'SET_SLIDER', value: 9 }), s, '答對後鎖住');
});

test('slider：SET_SLIDER clamp 到 min..max 並對齊 step', () => {
  const S = { id: 'S', story: ['s'], teach: [{ text: 't' }], tasks: [
    { type: 'slider', prompt: '', label: 'w', min: 0, max: 100, step: 10, answer: 50, explain: 'e' },
  ] };
  const c = { levels: [S], check };
  const start = [{ type: 'START_LEVEL', levelId: 'S' }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' }]
    .reduce((st, a) => reduce(st, a, c), initialState([S], {}));
  assert.equal(start.phase, 'task');
  const val = (v) => reduce(start, { type: 'SET_SLIDER', value: v }, c).taskState.value;
  assert.equal(val(150), 100, '超過 max 夾到 max');
  assert.equal(val(-20), 0, '低於 min 夾到 min');
  assert.equal(val(44), 40, '對齊 step（往下）');
  assert.equal(val('46'), 50, '對齊 step（往上）、字串轉數字');
  assert.equal(val('abc'), 0, '非數字當成 min');
});

test('純小測驗（diagnose 無 output）、final 關卡 SHOW_ENDING 只在 result 有效；非 final 無效', () => {
  const finish = (id) => {
    let s = run2(toM(id), { type: 'PICK_ITEM', index: 0 }, { type: 'PICK_BUCKET', index: 0 }, { type: 'PICK_ITEM', index: 1 }, { type: 'PICK_BUCKET', index: 1 },
      { type: 'PICK_ITEM', index: 2 }, { type: 'PICK_BUCKET', index: 1 }, { type: 'SUBMIT' }, NEXT,
      { type: 'SET_SLIDER', value: 3 }, { type: 'SUBMIT' }, NEXT);
    assert.deepEqual(s.taskState, { choice: null, feedback: null });
    assert.equal(run2(s, { type: 'SHOW_ENDING' }), s, 'task 階段 SHOW_ENDING 無效');
    s = run2(s, { type: 'PICK_OPTION', index: 0 }, { type: 'SUBMIT' }, NEXT);
    assert.equal(s.screen, 'result');
    return s;
  };
  const r = finish('M');
  const e = run2(r, { type: 'SHOW_ENDING' });
  assert.equal(e.screen, 'launch', '先進起飛動畫');
  assert.equal(run2(e, { type: 'SHOW_ENDING' }), e, 'launch 畫面再送 SHOW_ENDING 無效');
  const credits = run2(e, { type: 'FINISH_LAUNCH' });
  assert.equal(credits.screen, 'ending');
  assert.equal(run2(r, { type: 'FINISH_LAUNCH' }), r, 'FINISH_LAUNCH 只在 launch 有效');
  assert.equal(run2(e, { type: 'GO_HOME' }).screen, 'home');
  assert.equal(run2(credits, { type: 'GO_HOME' }).screen, 'home');
  const rp = finish('P');
  assert.equal(run2(rp, { type: 'SHOW_ENDING' }), rp, '非 final 關卡 SHOW_ENDING 無效');
  assert.equal(run2(initialState([M], {}), { type: 'SHOW_ENDING' }).screen, 'home');
});

test('SHOW_AREA_CLEAR 只在「該區最後一關、非 final」的 result 有效', () => {
  // A1、A2 同區域 1；A2 是區域最後一關。F 是 final（區域 2）。
  const base = { ...P, final: false };
  const A1 = { ...base, id: 'A1', area: 1, order: 1 };
  const A2 = { ...base, id: 'A2', area: 1, order: 2 };
  const F = { ...M, id: 'F', area: 2, order: 3, final: true };
  const ctx3 = { levels: [A2, F, A1], check }; // 故意不排序
  const run3 = (s, ...as) => as.reduce((st, a) => reduce(st, a, ctx3), s);
  const finish3 = (id) => run3(initialState(ctx3.levels, {}), { type: 'START_LEVEL', levelId: id }, { type: 'NEXT_CARD' }, { type: 'NEXT_CARD' },
    { type: 'PICK_ITEM', index: 0 }, { type: 'PICK_BUCKET', index: 0 }, { type: 'PICK_ITEM', index: 1 }, { type: 'PICK_BUCKET', index: 1 },
    { type: 'PICK_ITEM', index: 2 }, { type: 'PICK_BUCKET', index: 1 }, { type: 'SUBMIT' }, NEXT,
    { type: 'SET_SLIDER', value: 3 }, { type: 'SUBMIT' }, NEXT, { type: 'PICK_OPTION', index: 0 }, { type: 'SUBMIT' }, NEXT);
  const r1 = finish3('A1');
  assert.equal(r1.screen, 'result');
  assert.equal(run3(r1, { type: 'SHOW_AREA_CLEAR' }), r1, 'A1 不是區域最後一關');
  const r2 = finish3('A2');
  const ac = run3(r2, { type: 'SHOW_AREA_CLEAR' });
  assert.equal(ac.screen, 'area-clear');
  assert.equal(ac.levelId, 'A2', '保留 levelId 讓畫面知道是哪一區');
  assert.equal(run3(ac, { type: 'SHOW_AREA_CLEAR' }), ac, '重複送無效');
  assert.equal(run3(ac, { type: 'GO_HOME' }).screen, 'home');
  const rf = finish3('F');
  assert.equal(run3(rf, { type: 'SHOW_AREA_CLEAR' }), rf, 'final 關卡走 SHOW_ENDING，不走區域動畫');
  // 非 result 畫面無效
  assert.equal(run3(initialState(ctx3.levels, {}), { type: 'SHOW_AREA_CLEAR' }).screen, 'home');
});

test('藍圖分頁：SET_BP_VIEW 只改 bpView，不動 screen／returnScreen', () => {
  const opened = run(toTasks(), { type: 'OPEN_BLUEPRINT' });
  const s = run(opened, { type: 'SET_BP_VIEW', view: 'components' });
  assert.equal(s.bpView, 'components');
  assert.equal(s.screen, 'blueprint');
  assert.equal(s.returnScreen, 'level');
  assert.equal(run(s, { type: 'CLOSE_BLUEPRINT' }).screen, 'level');
  assert.equal(run(s, { type: 'SET_BP_VIEW', view: 'nope' }), s, '未知分頁忽略');
});

test('藍圖分頁：OPEN_BLUEPRINT 帶 view 時設定 bpView，不帶時保留', () => {
  const s = run(toTasks(), { type: 'OPEN_BLUEPRINT', view: 'components' });
  assert.equal(s.bpView, 'components');
  assert.equal(s.returnScreen, 'level');
  const back = run(s, { type: 'CLOSE_BLUEPRINT' });
  assert.equal(run(back, { type: 'OPEN_BLUEPRINT' }).bpView, 'components');
});
