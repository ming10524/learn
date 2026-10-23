// DOM 接線：讀 LEVELS / BLUEPRINT / window.ASSETS，dispatch 後全量重繪 #app。
// 只在瀏覽器執行；其他引擎檔以全域函式提供（瀏覽器環境沒有 require）。
(function () {
  if (typeof document === 'undefined') return;

  const app = document.getElementById('app');
  const ASSETS = window.ASSETS || { sprites: { manifest: {}, dataUri: '' }, backgrounds: {} };
  const MANIFEST = ASSETS.sprites.manifest || {};
  const TOTAL_PARTS = 30;
  const CHECK = { applyChip, checkFill, checkOrder, checkDiagnose, checkConnect };
  const SORTED = LEVELS.slice().sort((a, b) => a.order - b.order);
  const NODE_BY_ID = new Map(BLUEPRINT.nodes.map((n) => [n.id, n]));
  const STAR_FLOWER = ['flower_leaf', 'flower_bud', 'flower_bloom'];

  let storage = null;
  try { storage = window.localStorage; } catch (e) { storage = null; }
  const save = createSave(storage);

  let state = initialState(LEVELS, save.load());
  let sprites = []; // mountSprite 回傳的 handle，重繪前全部 stop
  let panZoom = null;
  let ui = { taskKey: null, slot: 0 }; // fill 題目前選取的空格（reducer 無此 action，留在 UI 端）

  if (ASSETS.sprites.dataUri) app.style.setProperty('--sprite-sheet', 'url("' + ASSETS.sprites.dataUri + '")');

  // ---------- 小工具 ----------
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const levelById = (id) => LEVELS.find((l) => l.id === id);
  const starsOf = (id) => save.load().stars[id] || 0;
  const unlockedSet = () => new Set(Object.keys(save.load().stars).filter((id) => starsOf(id) >= 1));
  const hasSprite = (name) => !!MANIFEST[name];
  // 靜態 sprite（不動畫）：直接內嵌 style
  function staticSprite(name, scale, frameIndex) {
    if (!hasSprite(name)) return '';
    const f = frameAt(MANIFEST, name, 'idle', 0);
    const frame = { ...f, x: f.x + (frameIndex || 0) * f.w };
    return '<span class="sprite pixel" style="' + spriteStyle(frame, scale) + '"></span>';
  }
  // 動畫 sprite：先放佔位元素，render 後 mountSprite（位置由外層 wrapper 決定）
  const animSprite = (name, state, scale) =>
    hasSprite(name) ? '<span class="sprite-wrap"><span class="pixel" data-sprite="' + name + '" data-state="' + state + '" data-scale="' + scale + '"></span></span>' : '';
  const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const btn = (action, label, extra, cls) => '<button class="btn ' + (cls || '') + '" data-action="' + action + '" ' + (extra || '') + '>' + label + '</button>';

  // ---------- 畫面 ----------
  function renderHome() {
    const s = save.load();
    const parts = LEVELS.filter((l) => starsOf(l.id) >= 1).length;
    const open = unlockedCount(s, LEVELS);
    const items = SORTED.map((l, i) => {
      const locked = i >= open;
      const st = starsOf(l.id);
      return '<li><button class="level-item' + (locked ? ' locked' : '') + '" data-action="start" data-level="' + esc(l.id) + '"' + (locked ? ' disabled' : '') + '>' +
        '<span class="lv-dot" data-color="' + esc(l.color) + '"></span>' +
        '<span class="lv-name">第 ' + l.order + ' 關　' + esc(l.title) + '</span>' +
        '<span class="lv-stars">' + (st ? staticSprite(STAR_FLOWER[st - 1], 2) : '') + (locked ? '未解鎖' : starText(st)) + '</span>' +
        '</button></li>';
    }).join('');
    return '<header class="home-head"><h1>皮克敏 × Kubernetes</h1>' +
      '<p class="stats"><span>零件 ' + parts + '/' + TOTAL_PARTS + '</span><span>第 ' + open + ' 天</span></p></header>' +
      '<ul class="level-list">' + items + '</ul>' +
      '<p class="note">其餘關卡尚未開放</p>' +
      '<div class="row">' + btn('blueprint', '藍圖') + btn('reset', '重置進度', '', 'btn-ghost') + '</div>';
  }

  function renderCard(level) {
    if (state.phase === 'story') {
      const last = state.cardIndex + 1 >= level.story.length;
      return '<section class="card"><p>' + esc(level.story[state.cardIndex]) + '</p>' + btn('next', last ? '開始學習' : '下一步') + '</section>';
    }
    const card = level.teach[state.cardIndex];
    const last = state.cardIndex + 1 >= level.teach.length;
    return '<section class="card"><p>' + esc(card.text) + '</p>' + (card.yaml ? '<pre>' + esc(card.yaml) + '</pre>' : '') +
      btn('next', last ? '開始任務' : '下一步') + '</section>';
  }

  function renderFill(task, ts) {
    const wrong = new Set((ts.feedback && ts.feedback.wrong) || []);
    const yaml = task.yaml.split(/___(\d+)___/).map((part, i) => {
      if (i % 2 === 0) return esc(part);
      const slot = Number(part) - 1;
      const cls = ['slot'];
      if (slot === ui.slot) cls.push('selected');
      if (wrong.has(slot)) cls.push('wrong');
      return '<button class="' + cls.join(' ') + '" data-action="slot" data-slot="' + slot + '">' + esc(ts.filled[slot] || '＿' + part + '＿') + '</button>';
    }).join('');
    const chips = task.chips.map((c, i) => '<button class="chip" data-action="chip" data-index="' + i + '">' + esc(c) + '</button>').join('');
    return '<pre class="fill">' + yaml + '</pre><div class="chips">' + chips + '</div>';
  }

  function renderOrder(task, ts) {
    const wrong = new Set((ts.feedback && ts.feedback.wrong) || []);
    const seq = ts.sequence.map((idx, pos) => '<li class="' + (wrong.has(pos) ? 'wrong' : '') + '">' + esc(task.items[idx]) + '</li>').join('');
    const items = task.items.map((it, i) => {
      const pos = ts.sequence.indexOf(i);
      return '<button class="order-item' + (pos >= 0 ? ' picked' : '') + '" data-action="order" data-index="' + i + '">' +
        (pos >= 0 ? '<b>' + (pos + 1) + '</b> ' : '') + esc(it) + '</button>';
    }).join('');
    return '<div class="order-items">' + items + '</div><ol class="sequence">' + (seq || '<li class="hint">依序點選上方卡片；再點一次可取消</li>') + '</ol>';
  }

  function renderDiagnose(task, ts) {
    const opts = task.options.map((o, i) => '<button class="option' + (ts.choice === i ? ' picked' : '') + '" data-action="option" data-index="' + i + '">' + esc(o) + '</button>').join('');
    return '<pre>' + esc(task.output) + '</pre><div class="options">' + opts + '</div>';
  }

  // 玩家畫的連線：中心點取自 BLUEPRINT，端點縮到六角形邊緣；提交失敗時多的線標紅、少的線淡虛線提示
  function userEdges(ts) {
    const fb = ts.feedback || {};
    const k = (e) => e.from + '>' + e.to;
    const extra = new Set((fb.extra || []).map(k));
    const line = (e, cls, marker) => {
      const a = NODE_BY_ID.get(e.from), b = NODE_BY_ID.get(e.to);
      if (!a || !b) return '';
      const dx = b.x - a.x, dy = b.y - a.y, t = (BP_HEX_R + 2) / (Math.hypot(dx, dy) || 1);
      return '<line class="' + cls + '" x1="' + (a.x + dx * t).toFixed(1) + '" y1="' + (a.y + dy * t).toFixed(1) +
        '" x2="' + (b.x - dx * t).toFixed(1) + '" y2="' + (b.y - dy * t).toFixed(1) + '"' + (marker ? ' marker-end="url(#user-arrow-' + marker + ')"' : '') + '/>';
    };
    const marker = (id) => '<marker id="user-arrow-' + id + '" class="user-arrow-' + id + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z"/></marker>';
    return '<defs>' + marker('ok') + marker('wrong') + '</defs><g class="user-edges" style="pointer-events:none">' +
      (fb.missing || []).map((e) => line(e, 'edge user missing', '')).join('') +
      ts.edges.map((e) => extra.has(k(e)) ? line(e, 'edge user wrong', 'wrong') : line(e, 'edge user', 'ok')).join('') + '</g>';
  }

  function renderConnect(task, ts) {
    const unlocked = unlockedSet();
    task.nodes.forEach((id) => NODE_BY_ID.has(id) && unlocked.add(NODE_BY_ID.get(id).unlockLevel));
    // 局部視窗：只框住本題節點
    const pts = task.nodes.map((id) => NODE_BY_ID.get(id)).filter(Boolean);
    const xs = pts.map((n) => n.x), ys = pts.map((n) => n.y), pad = 70;
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
    const vb = x0 + ' ' + y0 + ' ' + (Math.max(...xs) + pad - x0) + ' ' + (Math.max(...ys) + pad - y0);
    const svg = renderBlueprint(BLUEPRINT, { unlocked, focus: task.nodes }).replace(/viewBox="[^"]*"/, 'viewBox="' + vb + '"')
      .replace('<g class="node', userEdges(ts) + '<g class="node'); // 玩家連線畫在節點下方
    const label = (id) => esc((NODE_BY_ID.get(id) || { label: id }).label);
    const edges = ts.edges.map((e) => '<li>' + label(e.from) + ' → ' + label(e.to) + '</li>').join('');
    return '<div class="connect-bp" data-from="' + esc(ts.from || '') + '">' + svg + '</div>' +
      '<p class="hint">' + (ts.from ? '起點：' + label(ts.from) + '，再點終點' : '先點起點，再點終點') + '</p>' +
      '<ul class="edges">' + (edges || '<li class="hint">尚未連線</li>') + '</ul>' + btn('clear', '清除', '', 'btn-ghost');
  }

  function renderFeedback(task, fb, color) {
    if (!fb) return '';
    if (fb.ok) {
      return '<div class="feedback ok">' + animSprite('pikmin_' + color, 'idle', 2) +
        '<div><p class="fb-title">答對了！</p><p>' + esc(task.explain || '') + '</p></div></div>';
    }
    if (fb.incomplete) return '<div class="feedback"><div><p>還沒作答完</p></div></div>';
    const lines = [];
    const label = (id) => (NODE_BY_ID.get(id) || { label: id }).label;
    if (task.type === 'fill') lines.push('紅色的空格不對，再想想。');
    if (task.type === 'order') lines.push(fb.wrong && fb.wrong.length ? '紅色的步驟順序不對。' : '還沒排完所有步驟。');
    if (task.type === 'diagnose') lines.push('這個判斷不對，再看一次輸出。');
    if (task.type === 'connect') {
      (fb.missing || []).forEach((e) => lines.push('少了：' + label(e.from) + ' → ' + label(e.to)));
      (fb.extra || []).forEach((e) => lines.push('多了：' + label(e.from) + ' → ' + label(e.to)));
      (fb.ruleErrors || []).forEach((m) => lines.push(m));
    }
    const hint = fb.hint ? '<p class="fb-hint">提示：' + esc(fb.hint) + '</p>' : '';
    return '<div class="feedback">' + animSprite('bulborb', 'bite', 2) + '<div>' + lines.map((l) => '<p>' + esc(l) + '</p>').join('') + hint + '</div></div>';
  }

  function renderLevel() {
    const level = levelById(state.levelId);
    const mini = '<button class="mini-bp" data-action="blueprint" aria-label="開啟藍圖">' +
      renderBlueprint(BLUEPRINT, { unlocked: unlockedSet(), focus: level.blueprintFocus, mini: true }) + '</button>';
    const head = '<header class="level-head">' + mini + '<div><p class="dim">第 ' + level.order + ' 關</p><h2>' + esc(level.title) + '</h2>' +
      '<p class="dim">' + (state.phase === 'task' ? '任務 ' + (state.taskIndex + 1) + '/' + level.tasks.length : '') + '</p></div>' +
      btn('home', '離開', '', 'btn-ghost') + '</header>';
    if (state.phase !== 'task') return head + renderCard(level);
    const task = level.tasks[state.taskIndex];
    const ts = state.taskState;
    const body = task.type === 'fill' ? renderFill(task, ts) : task.type === 'order' ? renderOrder(task, ts)
      : task.type === 'diagnose' ? renderDiagnose(task, ts) : renderConnect(task, ts);
    // 答對後鎖住作答區（fieldset disabled 讓內部按鈕全部停用），提交鈕換成下一題
    const done = !!(ts.feedback && ts.feedback.ok);
    const last = state.taskIndex + 1 >= level.tasks.length;
    const action = done ? btn('next-task', last ? '撿起零件' : '下一題', '', 'btn-wide btn-go') : btn('submit', '提交', '', 'btn-wide');
    return head + '<section class="task"><p class="prompt">' + esc(task.prompt) + '</p>' +
      '<fieldset class="task-body' + (done ? ' locked' : '') + '"' + (done ? ' disabled' : '') + '>' + body + '</fieldset>' +
      renderFeedback(task, ts.feedback, level.color) + '<div class="submit-bar">' + action + '</div></section>';
  }

  function renderResult() {
    const level = levelById(state.levelId);
    const stars = starsFor(state.wrong);
    const flowers = [0, 1, 2].map((i) => i < stars ? staticSprite(STAR_FLOWER[stars - 1], 4) : staticSprite('flower_leaf', 4).replace('class="sprite', 'class="sprite off')).join('');
    return '<section class="result"><h2>找回零件！</h2>' +
      '<div class="part">' + staticSprite('ship_part', 6, level.order - 1) + '<p>' + esc(level.partName) + '</p></div>' +
      '<div class="flowers">' + flowers + '</div><p class="stars">' + starText(stars) + '</p>' +
      '<p>真實世界的指令：</p><code class="real">' + esc(level.realWorld) + '</code>' +
      btn('home', '回首頁', '', 'btn-wide') + '</section>';
  }

  function renderBlueprintScreen() {
    return '<section class="bp-screen"><header class="row">' + btn('bp-reset', '重置視角', '', 'btn-ghost') + '<h2>太空船藍圖</h2>' + btn('close', '關閉') + '</header>' +
      '<div class="bp-full">' + renderBlueprint(BLUEPRINT, { unlocked: unlockedSet() }) + '</div>' +
      '<p class="hint">單指拖曳平移、雙指縮放；點節點看說明，灰色代表尚未解鎖</p><aside class="drawer" hidden></aside></section>';
  }

  function showDrawer(id) {
    const n = NODE_BY_ID.get(id);
    const d = app.querySelector('.drawer');
    if (!n || !d) return;
    if (!unlockedSet().has(n.unlockLevel)) {
      const lv = levelById(n.unlockLevel);
      d.innerHTML = '<header class="row"><h3>' + esc(n.label) + '（尚未解鎖）</h3>' + btn('drawer-close', '收起', '', 'btn-ghost') + '</header>' +
        '<p>' + (lv ? '撿到第 ' + lv.order + ' 關的零件後開放' : '之後的關卡開放') + '</p>';
      d.hidden = false;
      return;
    }
    d.innerHTML = '<header class="row"><h3>' + esc(n.label) + '</h3>' + btn('drawer-close', '收起', '', 'btn-ghost') + '</header>' +
      '<p>' + esc(n.blurb) + '</p><pre>' + esc(n.yaml) + '</pre><code class="real">' + esc(n.cmd) + '</code>';
    d.hidden = false;
  }

  // ---------- 重繪 ----------
  function render() {
    sprites.forEach((h) => h.stop());
    sprites = [];
    panZoom = null;
    const level = state.levelId && levelById(state.levelId);
    const view = state.screen === 'level' ? renderLevel() : state.screen === 'result' ? renderResult()
      : state.screen === 'blueprint' ? renderBlueprintScreen() : renderHome();
    const color = level ? level.color : 'red';
    app.className = 'screen-' + state.screen;
    app.innerHTML = view + '<div class="buddy">' + animSprite('pikmin_' + color, 'idle', 2) + '</div>';
    app.querySelectorAll('[data-sprite]').forEach((el) => {
      sprites.push(mountSprite(el, MANIFEST, el.dataset.sprite, el.dataset.state, Number(el.dataset.scale)));
    });
    const cbp = app.querySelector('.connect-bp');
    if (cbp) {
      const task = level.tasks[state.taskIndex];
      cbp.querySelectorAll('.edge:not(.user)').forEach((l) => l.remove()); // 不洩漏正解：連線題隱藏既有連線
      cbp.querySelectorAll('[data-node]').forEach((g) => {
        const id = g.getAttribute('data-node');
        if (!task.nodes.includes(id)) { g.style.pointerEvents = 'none'; g.classList.add('dim'); }
        if (id === cbp.dataset.from) g.classList.add('picked');
      });
    }
    const full = app.querySelector('.bp-full svg');
    if (full) {
      panZoom = attachPanZoom(full);
      // 拖曳超過 8px 後放開：吞掉接下來的一次 click，避免平移時誤開抽屜
      let down = null;
      full.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
      full.addEventListener('pointerup', (e) => {
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8) return;
        down = null;
        const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        full.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => full.removeEventListener('click', swallow, { capture: true }), 0);
      });
    }
  }

  function dispatch(action) {
    const prev = state;
    state = reduce(state, action, { levels: LEVELS, check: CHECK });
    if (prev.screen !== 'result' && state.screen === 'result') {
      save.recordStars(state.levelId, starsFor(state.wrong));
      save.setLastLevel(state.levelId);
    }
    const key = state.screen === 'level' && state.phase === 'task' ? state.levelId + '#' + state.taskIndex : null;
    if (key !== ui.taskKey) ui = { taskKey: key, slot: 0 };
    render();
    if (action.type === 'NEXT_CARD' || action.type === 'START_LEVEL' || action.type === 'NEXT_TASK') window.scrollTo(0, 0);
    else if (action.type === 'SUBMIT') {
      // 讓回饋卡與下方的按鈕一起進入畫面
      // sprite 在下一個 frame 才撐開高度，所以延後一個 frame 再捲動
      const bar = app.querySelector('.submit-bar');
      const go = () => bar && bar.isConnected && bar.scrollIntoView({ block: 'end' });
      if (window.requestAnimationFrame) window.requestAnimationFrame(go); else go();
    }
  }

  // ---------- 事件委派 ----------
  app.addEventListener('click', (ev) => {
    const nodeEl = ev.target.closest('.bp-full [data-node], .task-body:not(.locked) .connect-bp [data-node]');
    if (nodeEl) {
      const id = nodeEl.getAttribute('data-node');
      if (state.screen !== 'blueprint' && nodeEl.classList.contains('locked')) return;
      return state.screen === 'blueprint' ? showDrawer(id) : dispatch({ type: 'PICK_NODE', id });
    }
    const el = ev.target.closest('[data-action]');
    if (!el || el.disabled) return;
    const idx = Number(el.dataset.index);
    switch (el.dataset.action) {
      case 'start': return dispatch({ type: 'START_LEVEL', levelId: el.dataset.level });
      case 'next': return dispatch({ type: 'NEXT_CARD' });
      case 'slot': ui.slot = Number(el.dataset.slot); return render();
      case 'chip': {
        const task = levelById(state.levelId).tasks[state.taskIndex];
        const slot = ui.slot;
        const filled = state.taskState.filled.slice();
        filled[slot] = task.chips[idx];
        const nextEmpty = filled.findIndex((f, i) => f === null && i !== slot);
        ui.slot = nextEmpty >= 0 ? nextEmpty : slot;
        return dispatch({ type: 'CHIP', slot, chip: task.chips[idx] });
      }
      case 'order': return dispatch({ type: 'PICK_ORDER', index: idx });
      case 'option': return dispatch({ type: 'PICK_OPTION', index: idx });
      case 'clear': return dispatch({ type: 'CLEAR_EDGES' });
      case 'submit': return dispatch({ type: 'SUBMIT' });
      case 'next-task': return dispatch({ type: 'NEXT_TASK' });
      case 'blueprint': return state.screen === 'blueprint' ? undefined : dispatch({ type: 'OPEN_BLUEPRINT' });
      case 'close': return dispatch({ type: 'CLOSE_BLUEPRINT' });
      case 'bp-reset': return panZoom && panZoom.reset();
      case 'drawer-close': { const d = app.querySelector('.drawer'); if (d) d.hidden = true; return; }
      case 'home': return dispatch({ type: 'GO_HOME' });
      case 'reset':
        if (window.confirm('確定要重置所有進度嗎？此動作無法復原。')) { save.reset(); render(); }
        return;
    }
  });

  render();
})();
