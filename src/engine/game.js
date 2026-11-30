// DOM 接線：讀 LEVELS / BLUEPRINT / COMPONENTS / window.ASSETS，dispatch 後全量重繪 #app。
// 只在瀏覽器執行；其他引擎檔以全域函式提供（瀏覽器環境沒有 require）。
(function () {
  if (typeof document === 'undefined') return;

  const app = document.getElementById('app');
  const ASSETS = window.ASSETS || { sprites: { manifest: {}, dataUri: '' }, backgrounds: {} };
  const MANIFEST = ASSETS.sprites.manifest || {};
  const TOTAL_PARTS = 30;
  const CHECK = { applyChip, checkFill, checkOrder, checkDiagnose, checkConnect, checkMatch, checkSlider };
  const SORTED = LEVELS.slice().sort((a, b) => a.order - b.order);
  // 藍圖兩個分頁：叢集元件（COMPONENTS）與資源物件（BLUEPRINT）；節點 id 不重複，抽屜共用一張表
  const BP_DATA = { components: COMPONENTS, objects: BLUEPRINT };
  const NODE_BY_ID = new Map(BLUEPRINT.nodes.concat(COMPONENTS.nodes).map((n) => [n.id, n]));
  const COMP_IDS = new Set(COMPONENTS.nodes.map((n) => n.id));
  // 焦點全部是元件 → 元件頁；否則資源物件頁
  const viewOf = (ids) => (ids.length && ids.every((id) => COMP_IDS.has(id)) ? 'components' : 'objects');
  const STAR_FLOWER = ['flower_leaf', 'flower_bud', 'flower_bloom'];
  const AREA_NAMES = { 1: '衝擊地點', 2: '希望之森', 3: '森之臍', 4: '遙遠的泉水', 5: '最終試煉' };
  const NEXT_LEARN = [
    ['Operator／CRD', '用自訂資源把維運經驗寫成程式，讓叢集自己照顧資料庫這類複雜服務。'],
    ['GitOps（Argo CD／Flux）', '把 YAML 放進 Git，由工具自動同步到叢集，每次變更都有紀錄可回溯。'],
    ['Observability（Prometheus／OpenTelemetry）', '收集指標、log 與追蹤，看清楚系統裡到底發生什麼事。'],
    ['Service Mesh（Istio／Linkerd）', '在服務之間加上加密、重試與流量控制，不必改應用程式。'],
  ];

  let storage = null;
  try { storage = window.localStorage; } catch (e) { storage = null; }
  const save = createSave(storage);

  // 第一次開啟：沒有任何星星且沒看過介紹頁 → 先顯示介紹頁
  const INTRO_KEY = 'k8s-pikmin.introSeen';
  const introSeen = () => { try { return !!(storage && storage.getItem(INTRO_KEY)); } catch (e) { return false; } };
  const markIntroSeen = () => { try { if (storage) storage.setItem(INTRO_KEY, '1'); } catch (e) { /* 無法寫入就下次再顯示 */ } };

  let state = initialState(LEVELS, save.load());
  if (Object.keys(save.load().stars).length === 0 && !introSeen()) state = reduce(state, { type: 'OPEN_INTRO' }, { levels: LEVELS, check: CHECK });
  let sprites = []; // mountSprite 回傳的 handle，重繪前全部 stop
  let panZoom = null;
  let ui = { taskKey: null, slot: 0 }; // fill 題目前選取的空格（reducer 無此 action，留在 UI 端）

  if (ASSETS.sprites.dataUri) app.style.setProperty('--sprite-sheet', 'url("' + ASSETS.sprites.dataUri + '")');
  // 區域背景：只設一次 CSS 變數，header 用 data-area 選用
  Object.keys(ASSETS.backgrounds || {}).forEach((k) => app.style.setProperty('--' + k.replace('_', '-'), 'url("' + ASSETS.backgrounds[k] + '")'));

  // 藍圖用的皮克敏：從 sprite sheet 裁出 pikmin_red idle 第 0 幀（24×24）。失敗就不畫。
  let bpAssets = {};
  (function cropPikmin() {
    const sp = MANIFEST.pikmin_red;
    if (!sp || !ASSETS.sprites.dataUri || typeof Image === 'undefined') return;
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const st = sp.states.idle;
          const c = document.createElement('canvas');
          c.width = sp.w;
          c.height = sp.h;
          const g = c.getContext('2d');
          g.imageSmoothingEnabled = false;
          g.drawImage(img, st.x, st.y, sp.w, sp.h, 0, 0, sp.w, sp.h);
          bpAssets = { pikmin: c.toDataURL('image/png') };
          if (state.screen === 'blueprint' || state.screen === 'level') render();
        } catch (e) { /* 裁切失敗：藍圖不畫皮克敏 */ }
      };
      img.src = ASSETS.sprites.dataUri;
    } catch (e) { /* ignore */ }
  })();

  // ---------- 小工具 ----------
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const levelById = (id) => LEVELS.find((l) => l.id === id);
  const starsOf = (id) => save.load().stars[id] || 0;
  const unlockedSet = () => new Set(Object.keys(save.load().stars).filter((id) => starsOf(id) >= 1));
  const hasSprite = (name) => !!MANIFEST[name];
  // 靜態 sprite（不動畫）：直接內嵌 style
  function staticSprite(name, scale, frameIndex, spriteState) {
    if (!hasSprite(name)) return '';
    const f = frameAt(MANIFEST, name, spriteState || 'idle', 0);
    const frame = { ...f, x: f.x + (frameIndex || 0) * f.w };
    return '<span class="sprite pixel" style="' + spriteStyle(frame, scale) + '"></span>';
  }
  // 動畫 sprite：先放佔位元素，render 後 mountSprite（位置由外層 wrapper 決定）
  const animSprite = (name, state, scale) =>
    hasSprite(name) ? '<span class="sprite-wrap"><span class="pixel" data-sprite="' + name + '" data-state="' + state + '" data-scale="' + scale + '"></span></span>' : '';
  const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  const partsCount = () => LEVELS.filter((l) => starsOf(l.id) >= 1).length;
  const btn = (action, label, extra, cls) => '<button class="btn ' + (cls || '') + '" data-action="' + action + '" ' + (extra || '') + '>' + label + '</button>';

  // ---------- 畫面 ----------
  function renderHome() {
    const s = save.load();
    const parts = partsCount();
    const open = unlockedCount(s, LEVELS);
    const openIds = new Set(SORTED.slice(0, open).map((l) => l.id));
    const slot = (l) => {
      const locked = !openIds.has(l.id);
      const st = starsOf(l.id);
      return '<li><button class="level-item' + (locked ? ' locked' : '') + '" data-action="start" data-level="' + esc(l.id) + '"' + (locked ? ' disabled' : '') + '>' +
        '<span class="lv-dot" data-color="' + esc(l.color) + '"></span>' +
        '<span class="lv-name">第 ' + l.order + ' 關　' + esc(l.title) + '</span>' +
        '<span class="lv-stars">' + (st ? staticSprite(STAR_FLOWER[st - 1], 2) : '') + (locked ? '未解鎖' : starText(st)) + '</span>' +
        '</button></li>';
    };
    const areas = [1, 2, 3, 4, 5].map((a) => '<section class="area"><h2 class="area-title">區域 ' + a + '　' + esc(AREA_NAMES[a]) + '</h2>' +
      '<ul class="level-list">' + SORTED.filter((l) => l.area === a).map(slot).join('') + '</ul></section>').join('');
    return '<header class="home-head"><h1>皮克敏 × Kubernetes</h1>' +
      '<p class="stats"><span>零件 ' + parts + '/' + TOTAL_PARTS + '</span><span>第 ' + open + ' 天</span></p></header>' +
      '<div class="row">' + btn('intro', '故事與角色') + btn('blueprint', '藍圖') + btn('reset', '重置進度', '', 'btn-ghost') + '</div>' + areas;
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
    // 沒有 output：純小測驗
    return (task.output ? '<pre>' + esc(task.output) + '</pre>' : '') + '<div class="options">' + opts + '</div>';
  }

  // 配對：先點項目（高亮），再點下方的桶；已配對的項目可再點一次改桶
  function renderMatch(task, ts) {
    const wrong = new Set((ts.feedback && ts.feedback.wrong) || []);
    const items = task.items.map((it, i) => {
      const b = ts.assigned[i];
      const cls = ['match-item'];
      if (ts.selectedItem === i) cls.push('selected');
      if (b !== null) cls.push('assigned');
      if (wrong.has(i)) cls.push('wrong');
      return '<button class="' + cls.join(' ') + '" data-action="item" data-index="' + i + '">' + esc(it) +
        (b !== null ? '<span class="tag">→ ' + esc(task.buckets[b]) + '</span>' : '') + '</button>';
    }).join('');
    const buckets = task.buckets.map((name, k) => {
      const inside = task.items.filter((_, i) => ts.assigned[i] === k).map((it) => '<span>' + esc(it) + '</span>').join('');
      return '<button class="bucket' + (ts.selectedItem !== null ? ' ready' : '') + '" data-action="bucket" data-index="' + k + '">' +
        '<b>' + esc(name) + '</b>' + (inside ? '<span class="bucket-list">' + inside + '</span>' : '') + '</button>';
    }).join('');
    const tip = ts.selectedItem !== null ? '已選「' + esc(task.items[ts.selectedItem]) + '」，點一個桶放進去' : '先點項目，再點下方的桶';
    return '<div class="match-items">' + items + '</div><p class="hint">' + tip + '</p><div class="match-buckets">' + buckets + '</div>';
  }

  // 拉桿：input 時即時更新數字與場景（不重繪，避免失去焦點），change 時 dispatch
  function sliderScene(task, value) {
    if (task.scene === 'onion') {
      const color = (levelById(state.levelId) || {}).color || 'red';
      const n = Math.max(0, Math.round(value));
      const shown = Math.min(n, 10);
      return staticSprite('onion_' + color, 2) + '<span class="crowd">' + Array(shown).fill(staticSprite('pikmin_' + color, 1)).join('') +
        (n > 10 ? '<b class="more">×' + n + '</b>' : '') + '</span>';
    }
    if (task.scene === 'bar') {
      const pct = ((value - task.min) / (task.max - task.min)) * 100;
      return '<span class="bar"><span style="width:' + pct.toFixed(1) + '%"></span></span>';
    }
    return '';
  }
  function sliderText(task, value) {
    return esc(String(+Number(value).toFixed(6))) + (task.unit ? ' ' + esc(task.unit) : '');
  }
  function renderSlider(task, ts) {
    const wrong = ts.feedback && ts.feedback.ok === false && !ts.feedback.incomplete;
    return '<div class="slider' + (wrong ? ' wrong' : '') + '">' +
      '<label class="slider-label"><span>' + esc(task.label) + '</span><output class="slider-value">' + sliderText(task, ts.value) + '</output></label>' +
      '<input class="slider-input" type="range" min="' + task.min + '" max="' + task.max + '" step="' + task.step + '" value="' + ts.value + '" aria-label="' + esc(task.label) + '">' +
      '<div class="slider-range dim"><span>' + sliderText(task, task.min) + '</span><span>' + sliderText(task, task.max) + '</span></div>' +
      (task.scene ? '<div class="slider-scene scene-' + esc(task.scene) + '">' + sliderScene(task, ts.value) + '</div>' : '') + '</div>';
  }

  // 總關：已答對題目的 yamlSnippet 依序累積（可捲動）
  function renderManifest(level, done) {
    if (!level.tasks.some((t) => t.yamlSnippet)) return '';
    const upto = state.taskIndex + (done ? 1 : 0);
    const parts = level.tasks.slice(0, upto).map((t) => t.yamlSnippet).filter(Boolean);
    return '<section class="manifest"><h3>已部署 manifest（' + parts.length + '）</h3>' +
      (parts.length ? '<pre class="manifest-yaml">' + esc(parts.join('\n---\n')) + '</pre>' : '<p class="hint">答對後 YAML 會累積在這裡</p>') + '</section>';
  }

  // 玩家畫的連線：中心點取自 BLUEPRINT，端點縮到六角形邊緣；提交失敗時多的線標紅、少的線淡虛線提示
  function userEdges(ts) {
    const fb = ts.feedback || {};
    const k = (e) => e.from + '>' + e.to;
    const extra = new Set((fb.extra || []).map(k));
    const line = (e, cls, marker) => {
      const a = NODE_BY_ID.get(e.from), b = NODE_BY_ID.get(e.to);
      if (!a || !b) return '';
      const [x1, y1, x2, y2] = bpEdgeEnds(a, b);
      return '<line class="' + cls + '" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) +
        '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"' + (marker ? ' marker-end="url(#user-arrow-' + marker + ')"' : '') + '/>';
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
    const svg = renderBlueprint(BLUEPRINT, { unlocked, focus: task.nodes, assets: bpAssets }).replace(/viewBox="[^"]*"/, 'viewBox="' + vb + '"')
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
    if (task.type === 'diagnose') lines.push(task.output ? '這個判斷不對，再看一次輸出。' : '這個答案不對，再想想。');
    if (task.type === 'match') lines.push('紅色的項目放錯桶了。');
    if (task.type === 'slider') lines.push('數值不對，再調調看。');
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
    const view = viewOf(level.blueprintFocus);
    const mini = '<button class="mini-bp" data-action="blueprint" data-view="' + view + '" aria-label="開啟藍圖">' +
      renderBlueprint(BP_DATA[view], { unlocked: unlockedSet(), focus: level.blueprintFocus, mini: true, assets: bpAssets }) + '</button>';
    const head = '<header class="level-head" data-area="' + esc(level.area) + '">' + mini + '<div><p class="dim">第 ' + level.order + ' 關</p><h2>' + esc(level.title) + '</h2>' +
      '<p class="dim">' + (state.phase === 'task' ? '任務 ' + (state.taskIndex + 1) + '/' + level.tasks.length : '') + '</p></div>' +
      btn('home', '離開', '', 'btn-ghost') + '</header>';
    if (state.phase !== 'task') return head + renderCard(level);
    const task = level.tasks[state.taskIndex];
    const ts = state.taskState;
    const body = task.type === 'fill' ? renderFill(task, ts) : task.type === 'order' ? renderOrder(task, ts)
      : task.type === 'diagnose' ? renderDiagnose(task, ts) : task.type === 'match' ? renderMatch(task, ts)
      : task.type === 'slider' ? renderSlider(task, ts) : renderConnect(task, ts);
    // 答對後鎖住作答區（fieldset disabled 讓內部按鈕全部停用），提交鈕換成下一題
    const done = !!(ts.feedback && ts.feedback.ok);
    const last = state.taskIndex + 1 >= level.tasks.length;
    const action = done ? btn('next-task', last ? '撿起零件' : '下一題', '', 'btn-wide btn-go') : btn('submit', '提交', '', 'btn-wide');
    return head + '<section class="task"><p class="prompt">' + esc(task.prompt) + '</p>' +
      '<fieldset class="task-body' + (done ? ' locked' : '') + '"' + (done ? ' disabled' : '') + '>' + body + '</fieldset>' +
      renderFeedback(task, ts.feedback, level.color) + '<div class="submit-bar">' + action + '</div></section>' + renderManifest(level, done);
  }

  function renderResult() {
    const level = levelById(state.levelId);
    const stars = starsFor(state.wrong);
    const flowers = [0, 1, 2].map((i) => i < stars ? staticSprite(STAR_FLOWER[stars - 1], 4) : staticSprite('flower_leaf', 4).replace('class="sprite', 'class="sprite off')).join('');
    return '<section class="result"><h2>找回零件！</h2>' +
      '<div class="part">' + staticSprite('ship_part', 6, level.order - 1) + '<p>' + esc(level.partName) + '</p></div>' +
      '<div class="flowers">' + flowers + '</div><p class="stars">' + starText(stars) + '</p>' +
      '<p>真實世界的指令：</p><code class="real">' + esc(level.realWorld) + '</code>' +
      (level.final ? btn('ending', '起飛', '', 'btn-wide btn-go')
        : isLastOfArea(level) && ui.firstClear ? btn('area-clear', '繼續', '', 'btn-wide btn-go')
          : btn('home', '回首頁', '', 'btn-wide')) + '</section>';
  }
  const areaLevels = (area) => SORTED.filter((l) => l.area === area);
  const isLastOfArea = (level) => areaLevels(level.area).slice(-1)[0].id === level.id;

  // ---------- 過場動畫（純 CSS keyframes + 現有 sprite；「跳過」直接跳到最後一幀） ----------
  // 區域主題色：每隻皮克敏依序取色
  const AREA_COLORS = { 1: ['red'], 2: ['red', 'red', 'yellow'], 3: ['yellow', 'red'], 4: ['blue', 'blue', 'red'], 5: ['red', 'yellow', 'blue'] };
  function stagePikmin(colors, count, partFrom, walkSec) {
    let html = '';
    for (let i = 0; i < count; i++) {
      const color = colors[i % colors.length];
      const part = partFrom === null ? '' : '<span class="st-part">' + staticSprite('ship_part', 2, partFrom + i) + '</span>';
      const row = count <= 6 ? 0 : i % 2; // 回程列隊：6 隻以內排一列，更多排兩列
      const col = count <= 6 ? i : Math.floor(i / 2);
      html += '<div class="st-pikmin" style="--d:' + (i * 0.15).toFixed(2) + 's;--walk:' + walkSec + 's;--lane:' + row + ';--home:' + (30 + col * 24 + row * 12) + 'px">' + part + animSprite('pikmin_' + color, 'carry', 2) + '</div>';
    }
    return html;
  }
  const stageButtons = (goAction) => '<div class="row stage-row">' + btn('skip', '跳過', '', 'btn-ghost') + btn(goAction, '繼續', '', 'btn-go') + '</div>';
  function renderAreaClear() {
    const level = levelById(state.levelId);
    const levels = areaLevels(level.area);
    const parts = levels.map((l, i) => '<li style="--d:' + (i * 0.15 + 1.85).toFixed(2) + 's">' + staticSprite('ship_part', 2, l.order - 1) + '<span>' + esc(l.partName) + '</span></li>').join('');
    return '<section class="cut"><h2>區域 ' + level.area + ' 完成　' + esc(AREA_NAMES[level.area]) + '</h2>' +
      '<div class="stage stage-area" data-area="' + esc(level.area) + '" style="--n:' + levels.length + '">' +
      '<div class="st-ship" style="--n:' + levels.length + '">' + staticSprite('ship', 2, 0, 'broken') + '</div>' +
      '<div class="st-olimar">' + animSprite('olimar', 'whistle', 2) + '</div>' +
      stagePikmin(AREA_COLORS[level.area], levels.length, levels[0].order - 1, 4.4) + '</div>' +
      '<p class="dim">皮克敏把這一區找回的零件扛回太空船：</p><ul class="st-parts">' + parts + '</ul>' + stageButtons('home') + '</section>';
  }
  function renderLaunch() {
    const level = levelById(state.levelId);
    return '<section class="cut"><h2>最後一個零件：' + esc(level.partName) + '</h2>' +
      '<div class="stage stage-launch" data-area="5">' +
      '<div class="st-night"></div>' +
      '<div class="st-ship st-broken">' + staticSprite('ship', 2, 0, 'broken') + '</div>' +
      '<div class="st-rocket"><div class="st-ship st-fixed">' + staticSprite('ship', 2, 0, 'complete') + '</div><div class="st-flame"></div></div>' +
      '<div class="st-olimar st-board">' + animSprite('olimar', 'whistle', 2) + '</div>' +
      stagePikmin(AREA_COLORS[5], 6, level.order - 1, 3) +
      '<p class="st-title">起飛！</p></div>' +
      '<p class="dim">零件 ' + partsCount() + '/' + TOTAL_PARTS + '　太空船修好了，歐利馬要回家了。</p>' + stageButtons('launch-done') + '</section>';
  }

  function renderEnding() {
    const items = NEXT_LEARN.map(([k, v]) => '<li><b>' + esc(k) + '</b><span>' + esc(v) + '</span></li>').join('');
    return '<section class="ending"><h2>太空船修好了！</h2>' +
      '<div class="ship">' + staticSprite('ship', 4, 0, 'complete') + '</div>' +
      '<p class="stars">零件 ' + partsCount() + '/' + TOTAL_PARTS + '</p>' +
      '<p>歐利馬帶著皮克敏們找回的零件，駕著太空船起飛了。你也把 Kubernetes 的基本功一路練完了！</p>' +
      '<h3>之後學什麼</h3><ul class="next-learn">' + items + '</ul>' +
      btn('home', '回首頁', '', 'btn-wide') + '</section>';
  }

  // 故事介紹頁：故事／角色／目標三張卡片，底部「出發」回首頁
  const INTRO_ROLES = [
    ['olimar', '歐利馬', 'kubectl／你：吹口哨就是 kubectl apply'],
    ['pikmin_red', '皮克敏', 'Pod：一隻皮克敏就是一個 Pod'],
    ['pikmin_red', '紅皮克敏', '運算：Pod、Probe、資源、排程'],
    ['pikmin_yellow', '黃皮克敏', '網路：Service、Gateway、Namespace'],
    ['pikmin_blue', '藍皮克敏', '儲存：Volume、ConfigMap、Secret、PVC'],
    ['onion_red', '洋蔥', 'Deployment／ReplicaSet：裡面的數量就是 replicas'],
    ['bulborb', '紅章魚蟲', '事故：CrashLoopBackOff、OOMKilled 等'],
    ['blueprint', '太空船藍圖', '架構圖：零件越多，看得越完整'],
    ['sunset', '日落', '關卡計時：只影響星星數，不會失敗'],
  ];
  function renderIntro() {
    const rows = INTRO_ROLES.map(([sp, name, k8s]) => '<tr><th scope="row"><span class="intro-icon">' + staticSprite(sp, sp.startsWith('onion') || sp === 'bulborb' ? 1 : 2) + '</span>' + esc(name) + '</th>' +
      '<td>' + esc(k8s) + '</td></tr>').join('');
    return '<section class="intro"><h2>皮克敏 × Kubernetes</h2>' +
      '<article class="card intro-card"><h3>故事</h3>' +
      '<div class="intro-art">' + staticSprite('ship', 2, 0, 'broken') + staticSprite('olimar', 2) + '</div>' +
      '<p>歐利馬的太空船墜毀在陌生星球，30 個零件散落各處，氧氣只夠撐 30 天。</p>' +
      '<p>好在這裡住著皮克敏。每撿回一個零件，你就學會一個 Kubernetes 主題。</p></article>' +
      '<article class="card intro-card"><h3>角色</h3>' +
      '<div class="intro-art">' + staticSprite('pikmin_red', 2) + staticSprite('pikmin_yellow', 2) + staticSprite('pikmin_blue', 2) +
      staticSprite('onion_red', 1) + staticSprite('bulborb', 1) + '</div>' +
      '<table class="intro-table"><thead><tr><th scope="col">遊戲</th><th scope="col">Kubernetes</th></tr></thead><tbody>' + rows + '</tbody></table></article>' +
      '<article class="card intro-card"><h3>目標</h3>' +
      '<div class="intro-art">' + staticSprite('ship', 2, 0, 'complete') + staticSprite('flower_bloom', 3) + '</div>' +
      '<p>集滿 30 個零件。最後一關親手把整套服務部署起來，太空船就能起飛回家。</p>' +
      '<p>每關 3～5 分鐘。答對會看到說明；答錯只扣星，不會失敗。</p></article>' +
      btn('intro-go', '出發', '', 'btn-wide btn-go') + '</section>';
  }

  // 還沒過第 5 關（第一個 Pod）時先看叢集元件，之後先看資源物件
  const bpDefaultView = () => (save.load().stars['pod-basics'] ? 'objects' : 'components');

  function renderBlueprintScreen() {
    const view = state.bpView || bpDefaultView();
    const tab = (v, text) => '<button class="bp-tab' + (v === view ? ' on' : '') + '" data-action="bp-view" data-view="' + v + '"' +
      ' aria-pressed="' + (v === view) + '">' + text + '</button>';
    return '<section class="bp-screen"><header class="row">' + btn('bp-reset', '重置視角', '', 'btn-ghost') + '<h2>太空船藍圖</h2>' + btn('close', '關閉') + '</header>' +
      '<nav class="bp-tabs">' + tab('components', '叢集元件') + tab('objects', '資源物件') + '</nav>' +
      '<div class="bp-full">' + renderBlueprint(BP_DATA[view], { unlocked: unlockedSet(), assets: bpAssets }) + '</div>' +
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
      : state.screen === 'ending' ? renderEnding() : state.screen === 'blueprint' ? renderBlueprintScreen()
      : state.screen === 'area-clear' ? renderAreaClear() : state.screen === 'launch' ? renderLaunch()
      : state.screen === 'intro' ? renderIntro() : renderHome();
    const color = level ? level.color : 'red';
    app.className = 'screen-' + state.screen;
    // 右上角的皮克敏：作答時與藍圖畫面隱藏，避免擋住題目與按鈕
    const buddy = (state.screen === 'level' && state.phase === 'task') || ['blueprint', 'intro', 'area-clear', 'launch'].includes(state.screen) ? '' : '<div class="buddy">' + animSprite('pikmin_' + color, 'idle', 2) + '</div>';
    app.innerHTML = view + buddy;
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
    const entering = prev.screen !== 'result' && state.screen === 'result';
    const firstClear = entering && !save.load().stars[state.levelId]; // 重玩舊關卡不重播區域動畫
    if (entering) save.recordResult(state.levelId, starsFor(state.wrong));
    const key = state.screen === 'level' && state.phase === 'task' ? state.levelId + '#' + state.taskIndex : null;
    if (key !== ui.taskKey) ui = { taskKey: key, slot: 0 };
    if (entering) ui.firstClear = firstClear;
    render();
    if (['NEXT_CARD', 'START_LEVEL', 'NEXT_TASK', 'SHOW_ENDING', 'FINISH_LAUNCH', 'SHOW_AREA_CLEAR', 'OPEN_INTRO', 'CLOSE_INTRO'].includes(action.type)) window.scrollTo(0, 0);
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
      case 'item': return dispatch({ type: 'PICK_ITEM', index: idx });
      case 'bucket': return dispatch({ type: 'PICK_BUCKET', index: idx });
      case 'ending': return dispatch({ type: 'SHOW_ENDING' });
      case 'area-clear': return dispatch({ type: 'SHOW_AREA_CLEAR' });
      case 'launch-done': return dispatch({ type: 'FINISH_LAUNCH' });
      case 'skip': { const st = app.querySelector('.stage'); if (st) st.classList.add('skip'); return; }
      case 'clear': return dispatch({ type: 'CLEAR_EDGES' });
      case 'submit': return dispatch({ type: 'SUBMIT' });
      case 'next-task': return dispatch({ type: 'NEXT_TASK' });
      case 'blueprint': return state.screen === 'blueprint' ? undefined : dispatch({ type: 'OPEN_BLUEPRINT', view: el.dataset.view });
      case 'bp-view': return dispatch({ type: 'SET_BP_VIEW', view: el.dataset.view });
      case 'close': return dispatch({ type: 'CLOSE_BLUEPRINT' });
      case 'intro': return dispatch({ type: 'OPEN_INTRO' });
      case 'intro-go': markIntroSeen(); return dispatch({ type: 'CLOSE_INTRO' });
      case 'bp-reset': return panZoom && panZoom.reset();
      case 'drawer-close': { const d = app.querySelector('.drawer'); if (d) d.hidden = true; return; }
      case 'home': return dispatch({ type: 'GO_HOME' });
      case 'reset':
        if (window.confirm('確定要重置所有進度嗎？此動作無法復原。')) { save.reset(); render(); }
        return;
    }
  });

  // 拉桿：input 只更新數字與場景（保留焦點）；change（放開）才 dispatch 並重繪
  const sliderTask = () => {
    const level = state.screen === 'level' && state.phase === 'task' && levelById(state.levelId);
    const task = level && level.tasks[state.taskIndex];
    return task && task.type === 'slider' ? task : null;
  };
  app.addEventListener('input', (ev) => {
    if (!ev.target.classList || !ev.target.classList.contains('slider-input')) return;
    const task = sliderTask();
    if (!task) return;
    const v = Number(ev.target.value);
    const out = app.querySelector('.slider-value');
    if (out) out.innerHTML = sliderText(task, v);
    const scene = app.querySelector('.slider-scene');
    if (scene) scene.innerHTML = sliderScene(task, v);
  });
  app.addEventListener('change', (ev) => {
    if (!ev.target.classList || !ev.target.classList.contains('slider-input')) return;
    if (!sliderTask()) return;
    const hadFocus = document.activeElement === ev.target; // 鍵盤調整時，重繪後把焦點還給拉桿
    dispatch({ type: 'SET_SLIDER', value: Number(ev.target.value) });
    if (hadFocus) { const el = app.querySelector('.slider-input'); if (el) el.focus({ preventScroll: true }); }
  });

  render();
})();
