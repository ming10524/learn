// 藍圖 SVG 產生（純字串，node 可測）與手機平移縮放（純 DOM）。
// 本檔載入時不執行任何 DOM 操作。

const BP_HEX_R = 32; // 平頂六角形外接圓半徑：寬 64、高約 55
const BP_HIT_R = 44; // 透明觸控圓半徑；完整版初始 2 倍縮放時約 44px
const BP_INITIAL_W = 360; // 完整版初始 viewBox 寬度（2 倍縮放，置於上方中央）

function bpEsc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bpHexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
  }
  return pts.join(' ');
}

function bpPikminImage(cx, cy, href) {
  // 24×24 皮克敏放在 pod 六角形左側
  return '<image class="pikmin pixel" href="' + bpEsc(href) + '" x="' + (cx - BP_HEX_R - 32) +
    '" y="' + (cy - 12) + '" width="24" height="24"/>';
}

// 節點名稱：畫在六角形下方。名稱與縮寫相同時不畫（避免重複，也避免被連線穿過）。
function bpLabel(n) {
  if (!bpHasLabel(n)) return '';
  return '<text class="label" x="' + n.x + '" y="' + (n.y + BP_HEX_R + 14) + '">' + bpEsc(n.label) + '</text>';
}

// 六角形內的縮寫；超過 6 個字改用小字級（class long），避免超出六角形。
function bpAbbr(x, y, abbr) {
  const cls = String(abbr).length > 6 ? 'abbr long' : 'abbr';
  return '<text class="' + cls + '" x="' + x + '" y="' + (y + 5) + '">' + bpEsc(abbr) + '</text>';
}

// 名稱是否會畫出來（與 bpLabel 同條件）；名稱框半寬為估計值（11px 字，約 6.6px／字）。
function bpHasLabel(n) {
  return String(n.label).toLowerCase() !== String(n.abbr).toLowerCase();
}
const BP_LABEL_BOTTOM = BP_HEX_R + 22; // 名稱文字下緣（相對中心點）

// bpEdgeEnds(a, b) -> [x1, y1, x2, y2]：連線兩端縮到六角形邊緣；
// 線往下穿過自己的名稱時，起點（或終點）退到名稱下方，避免線壓字。
function bpEdgeEnds(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const crossesLabel = (n, dirY, dirX) => {
    if (!bpHasLabel(n) || dirY <= 0) return false;
    const atY = BP_HEX_R + 10; // 名稱文字中線
    const half = String(n.label).length * 3.3 + 12;
    return Math.abs(dirX * atY / dirY) < half;
  };
  let s = BP_HEX_R + 2;
  let t = BP_HEX_R + 2;
  if (crossesLabel(a, dy, dx)) s = Math.max(s, BP_LABEL_BOTTOM * len / dy);
  if (crossesLabel(b, -dy, -dx)) t = Math.max(t, BP_LABEL_BOTTOM * len / -dy);
  return [a.x + dx * s / len, a.y + dy * s / len, b.x - dx * t / len, b.y - dy * t / len];
}

// 圖例：顏色、線型、框線各代表什麼（只在完整版畫）。
function bpLegend(lg) {
  const out = ['<g class="legend">'];
  out.push('<text class="legend-title" x="' + lg.x + '" y="' + lg.y + '">圖例</text>');
  const rowH = 20;
  lg.colors.forEach(([color, text], i) => {
    const cx = lg.x + 8;
    const cy = lg.y + 18 + i * rowH;
    out.push('<g data-color="' + bpEsc(color) + '"><polygon points="' + bpHexPoints(cx, cy, 7) + '"/></g>' +
      '<text class="legend-text" x="' + (cx + 14) + '" y="' + (cy + 4) + '">' + bpEsc(text) + '</text>');
  });
  const x2 = lg.x + lg.colWidth;
  lg.lines.forEach(([kind, text], i) => {
    const y = lg.y + 18 + i * rowH;
    out.push('<line class="edge ' + bpEsc(kind) + '" x1="' + x2 + '" y1="' + y + '" x2="' + (x2 + 26) + '" y2="' + y + '"' +
      ' marker-end="url(#bp-arrow-' + bpEsc(kind) + ')"/>' +
      '<text class="legend-text" x="' + (x2 + 34) + '" y="' + (y + 4) + '">' + bpEsc(text) + '</text>');
  });
  lg.boxes.forEach(([style, text], i) => {
    const y = lg.y + 18 + (lg.lines.length + i) * rowH;
    out.push('<g class="group ' + bpEsc(style) + '"><rect x="' + x2 + '" y="' + (y - 7) + '" width="26" height="14" rx="3"/></g>' +
      '<text class="legend-text" x="' + (x2 + 34) + '" y="' + (y + 4) + '">' + bpEsc(text) + '</text>');
  });
  out.push('</g>');
  return out.join('');
}

// renderBlueprint(bp, { unlocked: Set<levelId>, focus?: string[], assets?: { pikmin?: string }, mini?: boolean }) -> SVG 字串
function renderBlueprint(bp, opts) {
  const o = opts || {};
  const unlocked = o.unlocked || new Set();
  const focus = new Set(o.focus || []);
  const mini = !!o.mini;
  const pikmin = o.assets && o.assets.pikmin;
  const nodes = new Map(bp.nodes.map((n) => [n.id, n]));
  const isOpen = (n) => !!n && unlocked.has(n.unlockLevel);
  const out = [];

  // mini：整張圖。完整版：寬 360 的 2 倍縮放視窗，置於上方中央，其餘靠 attachPanZoom 平移。
  const vbW = mini ? bp.width : Math.min(bp.initialWidth || BP_INITIAL_W, bp.width);
  const vbH = mini ? bp.height : Math.round(bp.height * vbW / bp.width);
  const vbX = mini ? 0 : (bp.width - vbW) / 2;
  out.push('<svg xmlns="http://www.w3.org/2000/svg" class="blueprint' + (mini ? ' mini' : '') +
    '" viewBox="' + vbX + ' 0 ' + vbW + ' ' + vbH + '" preserveAspectRatio="xMidYMin meet">');
  out.push('<defs>' +
    ['own', 'ref', 'focus', 'locked'].map((k) =>
      '<marker id="bp-arrow-' + k + '" class="arrow-' + k + '" viewBox="0 0 10 10" refX="9" refY="5"' +
      ' markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker>'
    ).join('') + '</defs>');

  // 群組框：cluster ⊃ namespace ⊃ Node
  for (const g of bp.groups) {
    out.push('<g class="group ' + bpEsc(g.style) + '" data-group="' + bpEsc(g.id) + '">' +
      '<rect x="' + g.x + '" y="' + g.y + '" width="' + g.w + '" height="' + g.h + '" rx="12"/>' +
      (mini ? '' : '<text class="group-label" x="' + (g.labelX != null ? g.labelX : g.x + 8) + '" y="' +
        (g.labelBottom ? g.y + g.h - 8 : g.y + 18) + '">' + bpEsc(g.label) + '</text>') +
      '</g>');
  }

  // 連線：own 實線、ref 虛線；端點縮到六角形邊緣
  for (const e of bp.edges) {
    const a = nodes.get(e.from);
    const b = nodes.get(e.to);
    if (!a || !b) continue;
    const [x1, y1, x2, y2] = bpEdgeEnds(a, b);
    const isFocus = focus.has(e.from) || focus.has(e.to);
    const isLocked = !isOpen(a) || !isOpen(b);
    const cls = ['edge', e.kind];
    if (isLocked) cls.push('locked');
    if (isFocus) cls.push('focus');
    const marker = isFocus ? 'focus' : isLocked ? 'locked' : e.kind;
    out.push('<line class="' + cls.join(' ') + '" data-edge="' + bpEsc(e.from + '-' + e.to) + '"' +
      ' x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '"' +
      ' x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"' +
      ' marker-end="url(#bp-arrow-' + marker + ')"/>');
  }

  // ghost pod：其他 Node 框內的 pod 複本（無 data-node，不可點）
  const pod = nodes.get('pod');
  if (pod) {
    const home = bp.groups.find((g) => g.id === pod.group);
    for (const gid of bp.podSlots || []) {
      const g = bp.groups.find((x) => x.id === gid);
      if (!g || !home) continue;
      const cx = pod.x - home.x + g.x;
      const cy = pod.y - home.y + g.y;
      const cls = 'ghost-pod' + (isOpen(pod) ? '' : ' locked');
      out.push('<g class="' + cls + '" data-color="' + bpEsc(pod.color) + '" style="pointer-events:none">' +
        '<polygon points="' + bpHexPoints(cx, cy, BP_HEX_R) + '"/>' +
        (pikmin ? bpPikminImage(cx, cy, pikmin) : '') +
        (mini ? '' : '<text class="abbr" x="' + cx + '" y="' + (cy + 5) + '">pod</text>') +
        '</g>');
    }
  }

  // mirrorOf 群組：把來源群組的節點與內部連線平移，畫成不可點的 ghost 複本
  for (const g of bp.groups) {
    const src = g.mirrorOf && bp.groups.find((x) => x.id === g.mirrorOf);
    if (!src) continue;
    const dx = g.x - src.x;
    const dy = g.y - src.y;
    const shift = (n) => Object.assign({}, n, { x: n.x + dx, y: n.y + dy });
    const inSrc = (n) => !!n && n.group === src.id;
    for (const e of bp.edges) {
      const a = nodes.get(e.from);
      const b = nodes.get(e.to);
      if (!inSrc(a) || !inSrc(b)) continue;
      const [x1, y1, x2, y2] = bpEdgeEnds(shift(a), shift(b));
      const locked = !isOpen(a) || !isOpen(b);
      out.push('<line class="edge ' + bpEsc(e.kind) + ' ghost' + (locked ? ' locked' : '') + '"' +
        ' x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"' +
        ' marker-end="url(#bp-arrow-' + (locked ? 'locked' : bpEsc(e.kind)) + ')"/>');
    }
    for (const n of bp.nodes) {
      if (!inSrc(n)) continue;
      const m = shift(n);
      out.push('<g class="ghost-node' + (isOpen(n) ? '' : ' locked') + '" data-color="' + bpEsc(n.color) + '" style="pointer-events:none">' +
        '<polygon points="' + bpHexPoints(m.x, m.y, BP_HEX_R) + '"/>' +
        (mini ? '' : bpAbbr(m.x, m.y, n.abbr) + bpLabel(m)) +
        '</g>');
    }
  }

  // 節點：六角形 + 縮寫 + 名稱
  for (const n of bp.nodes) {
    const open = isOpen(n);
    const cls = ['node'];
    if (!open) cls.push('locked');
    if (focus.has(n.id)) cls.push('focus');
    out.push('<g class="' + cls.join(' ') + '" data-node="' + bpEsc(n.id) + '" data-color="' + bpEsc(n.color) + '"' +
      (open || !mini ? '' : ' style="pointer-events:none"') + '>' +
      '<polygon points="' + bpHexPoints(n.x, n.y, BP_HEX_R) + '"/>' +
      (n.id === 'pod' && pikmin ? bpPikminImage(n.x, n.y, pikmin) : '') +
      (mini ? '' :
        '<circle class="hit" cx="' + n.x + '" cy="' + n.y + '" r="' + BP_HIT_R + '" fill="transparent"/>' +
        bpAbbr(n.x, n.y, n.abbr) +
        bpLabel(n)) +
      '</g>');
  }

  if (!mini && bp.legend) out.push(bpLegend(bp.legend));

  out.push('</svg>');
  return out.join('');
}

// attachPanZoom(svgEl) -> { reset() }：單指平移、雙指縮放（調整 viewBox）。只在瀏覽器呼叫。
// reset() 回到 svgEl 掛上時的 viewBox（完整版即 2 倍縮放的初始視窗）。
function attachPanZoom(svgEl) {
  const vb0 = svgEl.getAttribute('viewBox').split(/[\s,]+/).map(Number);
  const W = vb0[2];
  const H = vb0[3];
  let vb = vb0.slice();
  const pointers = new Map();
  let last = null; // { cx, cy, dist }

  const apply = () => svgEl.setAttribute('viewBox', vb.map((v) => v.toFixed(1)).join(' '));
  // 螢幕像素 → SVG 單位比例
  const unitsPerPx = () => {
    const r = svgEl.getBoundingClientRect();
    return r.width > 0 ? Math.max(vb[2] / r.width, vb[3] / r.height) : 1;
  };
  const toSvg = (clientX, clientY) => {
    const r = svgEl.getBoundingClientRect();
    const k = unitsPerPx();
    // preserveAspectRatio xMidYMin meet：水平置中、垂直靠上
    const offX = (r.width - vb[2] / k) / 2;
    return [vb[0] + (clientX - r.left - offX) * k, vb[1] + (clientY - r.top) * k];
  };
  const snapshot = () => {
    const ps = Array.from(pointers.values());
    if (ps.length === 0) return null;
    if (ps.length === 1) return { cx: ps[0].x, cy: ps[0].y, dist: 0 };
    const [p, q] = ps;
    return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, dist: Math.hypot(p.x - q.x, p.y - q.y) };
  };

  const onDown = (ev) => {
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    last = snapshot();
  };
  const onMove = (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const cur = snapshot();
    if (!cur || !last) { last = cur; return; }
    const k = unitsPerPx();
    // 平移：中心點位移
    vb[0] -= (cur.cx - last.cx) * k;
    vb[1] -= (cur.cy - last.cy) * k;
    // 縮放：以雙指中心為錨點
    if (pointers.size >= 2 && last.dist > 0 && cur.dist > 0) {
      const s = last.dist / cur.dist;
      const nw = Math.min(W * 2, Math.max(W / 6, vb[2] * s));
      const f = nw / vb[2];
      const [ax, ay] = toSvg(cur.cx, cur.cy);
      vb = [ax - (ax - vb[0]) * f, ay - (ay - vb[1]) * f, vb[2] * f, vb[3] * f];
    }
    apply();
    last = cur;
  };
  const onUp = (ev) => {
    pointers.delete(ev.pointerId);
    last = snapshot();
  };

  svgEl.style.touchAction = 'none';
  svgEl.addEventListener('pointerdown', onDown);
  svgEl.addEventListener('pointermove', onMove);
  svgEl.addEventListener('pointerup', onUp);
  svgEl.addEventListener('pointercancel', onUp);
  svgEl.addEventListener('pointerleave', onUp);

  return {
    reset() {
      vb = vb0.slice();
      pointers.clear();
      last = null;
      apply();
    },
  };
}

if (typeof module !== 'undefined') module.exports = { renderBlueprint, attachPanZoom, bpEdgeEnds };
