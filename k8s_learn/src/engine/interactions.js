// 互動判題引擎：純函式，不修改輸入。

function applyChip(filled, slotIndex, chip) {
  const next = filled.slice();
  next[slotIndex] = chip;
  return next;
}

function checkFill(task, filled) {
  const wrong = [];
  task.answer.forEach((ans, i) => {
    if (filled[i] !== ans) wrong.push(i);
  });
  return { ok: wrong.length === 0, wrong };
}

function checkOrder(task, order) {
  const wrong = [];
  task.answer.forEach((ans, i) => {
    if (order[i] !== ans) wrong.push(i);
  });
  return { ok: wrong.length === 0, wrong };
}

function checkDiagnose(task, choice) {
  return { ok: choice === task.answer, explain: task.explain };
}

function checkConnect(task, edges, ctx) {
  const context = ctx || {};
  const key = (e) => e.from + '\u0000' + e.to;
  const expected = new Set(task.edges.map(key));
  const given = new Set();
  const extra = [];
  edges.forEach((e) => {
    if (e.from === e.to || !expected.has(key(e))) {
      extra.push({ from: e.from, to: e.to });
    } else {
      given.add(key(e));
    }
  });
  const missing = task.edges.filter((e) => !given.has(key(e))).map((e) => ({ ...e }));
  const ruleErrors = [];
  (task.rules || []).forEach((rule) => {
    if (rule.kind === 'equal') {
      const a = context[rule.a];
      const b = context[rule.b];
      if (a === undefined || b === undefined || a !== b) ruleErrors.push(rule.message);
    }
  });
  return {
    ok: missing.length === 0 && extra.length === 0 && ruleErrors.length === 0,
    missing,
    extra,
    ruleErrors,
  };
}

function checkMatch(task, assigned) {
  const wrong = [];
  task.answer.forEach((ans, i) => {
    if (assigned[i] !== ans) wrong.push(i);
  });
  return { ok: wrong.length === 0, wrong };
}

// 數字相等（容許浮點誤差）或落在 {min,max} 區間（含端點）
function checkSlider(task, value) {
  const v = Number(value);
  const EPS = 1e-9;
  const a = task.answer;
  if (typeof a === 'number') return { ok: Math.abs(v - a) < EPS };
  return { ok: v >= a.min - EPS && v <= a.max + EPS };
}

function starsFor(wrong) {
  if (wrong === 0) return 3;
  if (wrong <= 2) return 2;
  return 1;
}

if (typeof module !== 'undefined') {
  module.exports = { applyChip, checkFill, checkOrder, checkDiagnose, checkConnect, checkMatch, checkSlider, starsFor };
}
