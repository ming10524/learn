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
  if (String(n.label).toLowerCase() === String(n.abbr).toLowerCase()) return '';
  return '<text class="label" x="' + n.x + '" y="' + (n.y + BP_HEX_R + 14) + '">' + bpEsc(n.label) + '</text>';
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
  const vbW = mini ? bp.width : Math.min(BP_INITIAL_W, bp.width);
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
      (mini ? '' : '<text class="group-label" x="' + (g.x + 8) + '" y="' + (g.y + 18) + '">' + bpEsc(g.label) + '</text>') +
      '</g>');
  }

  // 連線：own 實線、ref 虛線；端點縮到六角形邊緣
  for (const e of bp.edges) {
    const a = nodes.get(e.from);
    const b = nodes.get(e.to);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const t = (BP_HEX_R + 2) / len;
    const isFocus = focus.has(e.from) || focus.has(e.to);
    const isLocked = !isOpen(a) || !isOpen(b);
    const cls = ['edge', e.kind];
    if (isLocked) cls.push('locked');
    if (isFocus) cls.push('focus');
    const marker = isFocus ? 'focus' : isLocked ? 'locked' : e.kind;
    out.push('<line class="' + cls.join(' ') + '" data-edge="' + bpEsc(e.from + '-' + e.to) + '"' +
      ' x1="' + (a.x + dx * t).toFixed(1) + '" y1="' + (a.y + dy * t).toFixed(1) + '"' +
      ' x2="' + (b.x - dx * t).toFixed(1) + '" y2="' + (b.y - dy * t).toFixed(1) + '"' +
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
        '<text class="abbr" x="' + n.x + '" y="' + (n.y + 5) + '">' + bpEsc(n.abbr) + '</text>' +
        bpLabel(n)) +
      '</g>');
  }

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

if (typeof module !== 'undefined') module.exports = { renderBlueprint, attachPanZoom };
