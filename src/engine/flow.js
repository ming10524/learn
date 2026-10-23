// 遊戲流程 reducer：純函式，不修改輸入。不可 require 任何東西（瀏覽器環境沒有 require）。

function initialState(levels, save) {
  return { screen: 'home', levelId: null, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null };
}

function freshTaskState(task) {
  switch (task.type) {
    case 'fill': return { filled: Array(task.answer.length).fill(null), selectedSlot: 0, feedback: null };
    case 'order': return { sequence: [], feedback: null };
    case 'diagnose': return { choice: null, feedback: null };
    case 'connect': return { from: null, edges: [], feedback: null };
    default: return {};
  }
}

function reduce(state, action, ctx) {
  const levels = ctx.levels;
  const check = ctx.check;
  const level = state.levelId ? levels.find((l) => l.id === state.levelId) : null;
  const task = level && state.phase === 'task' ? level.tasks[state.taskIndex] : null;
  const ts = state.taskState;
  const withTs = (patch) => ({ ...state, taskState: { ...ts, ...patch } });
  // 答對後顯示說明卡：鎖住作答，只接受 NEXT_TASK
  const locked = !!(ts && ts.feedback && ts.feedback.ok === true);

  switch (action.type) {
    case 'START_LEVEL':
      return { ...state, screen: 'level', levelId: action.levelId, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null };
    case 'NEXT_CARD': {
      if (!level) return state;
      if (state.phase === 'story') {
        if (state.cardIndex + 1 < level.story.length) return { ...state, cardIndex: state.cardIndex + 1 };
        return { ...state, phase: 'teach', cardIndex: 0 };
      }
      if (state.phase === 'teach') {
        if (state.cardIndex + 1 < level.teach.length) return { ...state, cardIndex: state.cardIndex + 1 };
        return { ...state, phase: 'task', cardIndex: 0, taskIndex: 0, taskState: freshTaskState(level.tasks[0]) };
      }
      return state;
    }
    case 'CHIP':
      if (!task || task.type !== 'fill') return state;
      if (locked) return state;
      return withTs({ filled: check.applyChip(ts.filled, action.slot, action.chip), feedback: null });
    case 'PICK_ORDER': {
      if (!task || task.type !== 'order') return state;
      if (locked) return state;
      const seq = ts.sequence.includes(action.index)
        ? ts.sequence.filter((i) => i !== action.index)
        : ts.sequence.concat(action.index);
      return withTs({ sequence: seq, feedback: null });
    }
    case 'PICK_OPTION':
      if (!task || task.type !== 'diagnose') return state;
      if (locked) return state;
      return withTs({ choice: action.index, feedback: null });
    case 'PICK_NODE': {
      if (!task || task.type !== 'connect') return state;
      if (locked) return state;
      if (ts.from === null) return withTs({ from: action.id, feedback: null });
      if (action.id === ts.from) return withTs({ from: null, feedback: null }); // 再點一次起點＝取消
      const dup = ts.edges.some((e) => e.from === ts.from && e.to === action.id);
      const edges = dup ? ts.edges : ts.edges.concat({ from: ts.from, to: action.id });
      return withTs({ from: null, edges, feedback: null });
    }
    case 'CLEAR_EDGES':
      if (!task || task.type !== 'connect') return state;
      if (locked) return state;
      return withTs({ edges: [], from: null, feedback: null });
    case 'SUBMIT': {
      if (!task || locked) return state;
      // 尚未作答完：不算錯、不揭露解說
      const incomplete = task.type === 'fill' ? ts.filled.some((f) => f === null)
        : task.type === 'order' ? ts.sequence.length < task.items.length
        : task.type === 'diagnose' ? ts.choice === null
        : task.type === 'connect' ? ts.edges.length === 0 : false;
      if (incomplete) return withTs({ feedback: { ok: false, incomplete: true } });
      let result;
      if (task.type === 'fill') result = check.checkFill(task, ts.filled);
      else if (task.type === 'order') result = check.checkOrder(task, ts.sequence);
      else if (task.type === 'diagnose') result = check.checkDiagnose(task, ts.choice);
      else result = check.checkConnect(task, ts.edges, task.ctx || {});
      if (!result.ok) {
        // 答錯只給提示，不揭露說明（explain 含答案）
        const { explain, ...detail } = result;
        return { ...state, wrong: state.wrong + 1, taskState: { ...ts, feedback: { ...detail, ok: false, hint: task.hint || null } } };
      }
      // 答對：停在本題顯示說明卡，等 NEXT_TASK
      return withTs({ feedback: { ok: true, explain: task.explain } });
    }
    case 'NEXT_TASK': {
      if (!task || !locked) return state;
      const next = state.taskIndex + 1;
      if (next >= level.tasks.length) return { ...state, screen: 'result' };
      return { ...state, taskIndex: next, taskState: freshTaskState(level.tasks[next]) };
    }
    case 'OPEN_BLUEPRINT':
      return { ...state, returnScreen: state.screen, screen: 'blueprint' };
    case 'CLOSE_BLUEPRINT':
      return { ...state, screen: state.returnScreen || 'home', returnScreen: null };
    case 'GO_HOME':
      return { ...state, screen: 'home', levelId: null, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null };
    default:
      return state;
  }
}

if (typeof module !== 'undefined') module.exports = { initialState, reduce };
