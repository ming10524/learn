// 遊戲流程 reducer：純函式，不修改輸入。不可 require 任何東西（瀏覽器環境沒有 require）。

const BP_VIEWS = ['components', 'objects']; // 藍圖分頁

function initialState(levels, save) {
  return { screen: 'home', levelId: null, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null, bpView: null };
}

function freshTaskState(task) {
  switch (task.type) {
    case 'fill': return { filled: Array(task.answer.length).fill(null), selectedSlot: 0, feedback: null };
    case 'order': return { sequence: [], feedback: null };
    case 'diagnose': return { choice: null, feedback: null };
    case 'connect': return { from: null, edges: [], feedback: null };
    case 'match': return { assigned: Array(task.items.length).fill(null), selectedItem: null, feedback: null };
    case 'slider': return { value: task.min, touched: false, feedback: null };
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
    case 'PICK_ITEM': {
      if (!task || task.type !== 'match') return state;
      if (locked) return state;
      // 再點同一項＝取消選取；點已配對的項目可重選後改桶
      return withTs({ selectedItem: ts.selectedItem === action.index ? null : action.index, feedback: null });
    }
    case 'PICK_BUCKET': {
      if (!task || task.type !== 'match') return state;
      if (locked || ts.selectedItem === null) return state;
      const assigned = ts.assigned.slice();
      assigned[ts.selectedItem] = action.index;
      return withTs({ assigned, selectedItem: null, feedback: null });
    }
    case 'SET_SLIDER': {
      if (!task || task.type !== 'slider') return state;
      if (locked) return state;
      // clamp 到 min..max，並對齊 step（以 min 為基準）
      const { min, max, step } = task;
      let v = Number(action.value);
      if (!Number.isFinite(v)) v = min;
      v = Math.min(max, Math.max(min, v));
      if (step > 0) {
        v = min + Math.round((v - min) / step) * step;
        if (v > max) v -= step;
        v = Number(v.toFixed(10));
      }
      return withTs({ value: v, touched: true, feedback: null });
    }
    case 'SUBMIT': {
      if (!task || locked) return state;
      // 尚未作答完：不算錯、不揭露解說
      const incomplete = task.type === 'fill' ? ts.filled.some((f) => f === null)
        : task.type === 'order' ? ts.sequence.length < task.items.length
        : task.type === 'diagnose' ? ts.choice === null
        : task.type === 'connect' ? ts.edges.length === 0
        : task.type === 'match' ? ts.assigned.some((a) => a === null)
        : task.type === 'slider' ? !ts.touched : false;
      if (incomplete) return withTs({ feedback: { ok: false, incomplete: true } });
      let result;
      if (task.type === 'fill') result = check.checkFill(task, ts.filled);
      else if (task.type === 'order') result = check.checkOrder(task, ts.sequence);
      else if (task.type === 'diagnose') result = check.checkDiagnose(task, ts.choice);
      else if (task.type === 'match') result = check.checkMatch(task, ts.assigned);
      else if (task.type === 'slider') result = check.checkSlider(task, ts.value);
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
    case 'SHOW_ENDING':
      // 只有總關（final）的結算畫面能進起飛動畫；動畫結束後 FINISH_LAUNCH 進結尾頁
      if (state.screen !== 'result' || !level || !level.final) return state;
      return { ...state, screen: 'launch' };
    case 'FINISH_LAUNCH':
      if (state.screen !== 'launch') return state;
      return { ...state, screen: 'ending' };
    case 'SHOW_AREA_CLEAR': {
      // 只有「該區域最後一關（order 最大）且非 final」的結算畫面能進區域完成動畫
      if (state.screen !== 'result' || !level || level.final) return state;
      const last = ctx.levels.filter((l) => l.area === level.area).reduce((m, l) => (!m || l.order > m.order ? l : m), null);
      if (!last || last.id !== level.id) return state;
      return { ...state, screen: 'area-clear' };
    }
    case 'OPEN_BLUEPRINT':
      if (state.screen === 'intro') return state;
      return { ...state, returnScreen: state.screen, screen: 'blueprint', bpView: BP_VIEWS.includes(action.view) ? action.view : state.bpView };
    case 'SET_BP_VIEW':
      // 藍圖分頁：只改 bpView（null 表示由畫面決定預設分頁）
      if (!BP_VIEWS.includes(action.view)) return state;
      return { ...state, bpView: action.view };
    case 'CLOSE_BLUEPRINT':
      return { ...state, screen: state.returnScreen || 'home', returnScreen: null };
    case 'OPEN_INTRO':
      // 已在 intro／blueprint 上：忽略，避免 returnScreen 被覆蓋後回不去
      if (state.screen === 'intro' || state.screen === 'blueprint') return state;
      return { ...state, returnScreen: state.screen, screen: 'intro' };
    case 'CLOSE_INTRO':
      return { ...state, screen: state.returnScreen || 'home', returnScreen: null };
    case 'GO_HOME':
      return { ...state, screen: 'home', levelId: null, phase: 'story', cardIndex: 0, taskIndex: 0, wrong: 0, taskState: {}, returnScreen: null };
    default:
      return state;
  }
}

if (typeof module !== 'undefined') module.exports = { initialState, reduce };
