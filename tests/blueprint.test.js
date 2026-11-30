const test = require('node:test');
const assert = require('node:assert/strict');
const { BLUEPRINT } = require('../src/data/blueprint.js');
const { renderBlueprint } = require('../src/engine/blueprint.js');

const IDS = ['internet', 'helm', 'gw', 'route', 'svc', 'deploy', 'rs', 'pod', 'sts', 'cm',
  'secret', 'pvc', 'pv', 'sc', 'hpa', 'sa', 'role', 'rb', 'ns', 'metrics', 'lr', 'quota'];
const byId = new Map(BLUEPRINT.nodes.map((n) => [n.id, n]));
const hasEdge = (from, to, kind) =>
  BLUEPRINT.edges.some((e) => e.from === from && e.to === to && (!kind || e.kind === kind));
const nodeTag = (svg, id) => {
  const m = svg.match(new RegExp('<g [^>]*data-node="' + id + '"[^>]*>'));
  assert.ok(m, 'node element for ' + id);
  return m[0];
};

test('blueprint has viewBox size and the 22 node ids', () => {
  assert.equal(BLUEPRINT.width, 720);
  assert.equal(BLUEPRINT.height, 1100);
  assert.deepEqual(BLUEPRINT.nodes.map((n) => n.id).sort(), IDS.slice().sort());
});

test('groups: cluster 底下並列 ns-web 與 node-1..3（Namespace 是邏輯分組，不包含 Node）', () => {
  const g = new Map(BLUEPRINT.groups.map((x) => [x.id, x]));
  assert.equal(g.get('cluster').style, 'dashed');
  assert.equal(g.get('ns-web').style, 'soft');
  assert.equal(g.get('ns-web').parent, 'cluster');
  const ns = g.get('ns-web');
  for (const id of ['node-1', 'node-2', 'node-3']) {
    const n = g.get(id);
    assert.equal(n.style, 'solid');
    assert.equal(n.parent, 'cluster');
    const overlap = n.x < ns.x + ns.w && n.x + n.w > ns.x && n.y < ns.y + ns.h && n.y + n.h > ns.y;
    assert.ok(!overlap, id + ' 框不可與 ns-web 框重疊');
  }
});

test('連線不穿過其他節點的六角形（含 ghost pod）', () => {
  const { bpEdgeEnds } = require('../src/engine/blueprint.js');
  const g = new Map(BLUEPRINT.groups.map((x) => [x.id, x]));
  const pod = byId.get('pod');
  const home = g.get(pod.group);
  const hexes = BLUEPRINT.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }))
    .concat(BLUEPRINT.podSlots.map((id) => ({ id: 'ghost:' + id, x: pod.x - home.x + g.get(id).x, y: pod.y - home.y + g.get(id).y })));
  for (const e of BLUEPRINT.edges) {
    const [ax, ay, bx, by] = bpEdgeEnds(byId.get(e.from), byId.get(e.to));
    const dx = bx - ax, dy = by - ay;
    for (const h of hexes) {
      if (h.id === e.from || h.id === e.to) continue;
      const t = Math.max(0, Math.min(1, ((h.x - ax) * dx + (h.y - ay) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(ax + t * dx - h.x, ay + t * dy - h.y);
      assert.ok(d >= 40, e.from + '->' + e.to + ' 擦過 ' + h.id + '（距 ' + d.toFixed(0) + '）');
    }
  }
});

test('bpEdgeEnds：往下的線從名稱下方開始，不壓到自己的名稱', () => {
  const { bpEdgeEnds } = require('../src/engine/blueprint.js');
  const a = { x: 100, y: 100, abbr: 'svc', label: 'Service' };
  const b = { x: 100, y: 300, abbr: 'pod', label: 'Pod' };
  const [, y1, , y2] = bpEdgeEnds(a, b);
  assert.ok(y1 >= 100 + 32 + 22, 'start below label, got ' + y1);
  assert.equal(y2, 300 - 34);
  const c = { x: 300, y: 100, abbr: 'deploy', label: 'Deployment' };
  assert.equal(bpEdgeEnds(a, c)[0], 100 + 34, 'horizontal line keeps hex-edge start');
});

test('renderBlueprint: 完整版畫圖例，mini 不畫', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set() });
  assert.match(svg, /<g class="legend">/);
  for (const [, text] of BLUEPRINT.legend.colors.concat(BLUEPRINT.legend.lines, BLUEPRINT.legend.boxes)) {
    assert.ok(svg.includes(text), text);
  }
  assert.doesNotMatch(renderBlueprint(BLUEPRINT, { unlocked: new Set(), mini: true }), /class="legend"/);
});

test('every edge endpoint exists and kind is own|ref', () => {
  for (const e of BLUEPRINT.edges) {
    assert.ok(byId.has(e.from), 'from ' + e.from);
    assert.ok(byId.has(e.to), 'to ' + e.to);
    assert.ok(e.kind === 'own' || e.kind === 'ref', e.kind);
  }
});

test('every node has non-empty unlockLevel, blurb, yaml, cmd and valid color', () => {
  for (const n of BLUEPRINT.nodes) {
    for (const k of ['unlockLevel', 'abbr', 'label', 'blurb', 'yaml', 'cmd']) {
      assert.ok(typeof n[k] === 'string' && n[k].length > 0, n.id + '.' + k);
    }
    assert.ok(['red', 'yellow', 'blue', 'grey'].includes(n.color), n.id + '.color');
    assert.ok(n.yaml.split('\n').length <= 15, n.id + ' yaml <= 15 lines');
  }
});

test('edges match spec section 6', () => {
  const own = [['deploy', 'rs'], ['rs', 'pod'], ['sts', 'pod'], ['pvc', 'pv'], ['pv', 'pvc'],
    ['sc', 'pv'], ['hpa', 'deploy']];
  const ref = [['internet', 'gw'], ['gw', 'route'], ['route', 'svc'], ['svc', 'pod'],
    ['cm', 'pod'], ['secret', 'pod'], ['sa', 'pod'], ['rb', 'role'], ['rb', 'sa']];
  for (const [a, b] of own) assert.ok(hasEdge(a, b, 'own'), a + '->' + b + ' own');
  for (const [a, b] of ref) assert.ok(hasEdge(a, b, 'ref'), a + '->' + b + ' ref');
  assert.equal(BLUEPRINT.edges.length, own.length + ref.length);
});

test('renderBlueprint: locked nodes get class "node locked" ; tappable in full mode, pointer-events:none in mini', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set(['pod-basics']) });
  const pod = nodeTag(svg, 'pod');
  assert.doesNotMatch(pod, /locked/);
  const svc = nodeTag(svg, 'svc');
  assert.match(svc, /class="node locked"/);
  assert.doesNotMatch(svc, /pointer-events:none/);
  const mini = nodeTag(renderBlueprint(BLUEPRINT, { unlocked: new Set(['pod-basics']), mini: true }), 'svc');
  assert.match(mini, /class="node locked"/);
  assert.match(mini, /pointer-events:none/);
});

test('renderBlueprint: focus nodes and incident edges get class focus', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set(['pod-basics', 'service']), focus: ['svc'] });
  assert.match(nodeTag(svg, 'svc'), /class="node[^"]*\bfocus\b/);
  assert.doesNotMatch(nodeTag(svg, 'pod'), /\bfocus\b/);
  assert.match(svg, /<line [^>]*class="edge ref[^"]*\bfocus\b[^"]*"[^>]*data-edge="svc-pod"/);
  assert.match(svg, /<line [^>]*class="edge ref[^"]*\bfocus\b[^"]*"[^>]*data-edge="route-svc"/);
  assert.doesNotMatch(svg, /<line [^>]*class="[^"]*\bfocus\b[^"]*"[^>]*data-edge="deploy-rs"/);
});

test('renderBlueprint: mini mode has no <text>, normal mode has text', () => {
  const opts = { unlocked: new Set() };
  assert.match(renderBlueprint(BLUEPRINT, opts), /<text/);
  assert.doesNotMatch(renderBlueprint(BLUEPRINT, { ...opts, mini: true }), /<text/);
});

test('renderBlueprint: pikmin image only when assets.pikmin is given', () => {
  const plain = renderBlueprint(BLUEPRINT, { unlocked: new Set() });
  assert.doesNotMatch(plain, /<image/);
  const withImg = renderBlueprint(BLUEPRINT, { unlocked: new Set(), assets: { pikmin: 'data:image/png;base64,AAA' } });
  assert.match(withImg, /<image [^>]*href="data:image\/png;base64,AAA"/);
});

test('renderBlueprint escapes text', () => {
  const bp = { width: 100, height: 100, groups: [{ id: 'cluster', label: 'a<b&"c', x: 0, y: 0, w: 50, h: 50, style: 'dashed' }],
    nodes: [], edges: [] };
  const svg = renderBlueprint(bp, { unlocked: new Set() });
  assert.match(svg, /a&lt;b&amp;&quot;c/);
});

test('renderBlueprint: full mode starts at 2x zoom (viewBox width 360, top-center); mini shows all', () => {
  const vb = (svg) => svg.match(/^<svg[^>]*viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const [x, y, w, h] = vb(renderBlueprint(BLUEPRINT, { unlocked: new Set() }));
  assert.equal(w, 360);
  assert.equal(y, 0);
  assert.equal(x, (720 - 360) / 2);
  assert.equal(h, 550);
  assert.deepEqual(vb(renderBlueprint(BLUEPRINT, { unlocked: new Set(), mini: true })), [0, 0, 720, 1100]);
});

test('renderBlueprint: every non-mini node has a transparent hit circle r >= 44; mini has none', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set() });
  for (const n of BLUEPRINT.nodes) {
    const m = svg.match(new RegExp('<g [^>]*data-node="' + n.id + '"[^>]*>(.*?)</g>'));
    assert.ok(m, n.id);
    const c = m[1].match(/<circle class="hit"[^>]*r="(\d+(?:\.\d+)?)"[^>]*fill="transparent"/);
    assert.ok(c, 'hit circle for ' + n.id);
    assert.ok(Number(c[1]) >= 44, n.id + ' r >= 44');
  }
  assert.doesNotMatch(renderBlueprint(BLUEPRINT, { unlocked: new Set(), mini: true }), /class="hit"/);
});

test('hit circles (r=44) of different nodes do not overlap', () => {
  const ns = BLUEPRINT.nodes;
  for (let i = 0; i < ns.length; i++) {
    for (let j = i + 1; j < ns.length; j++) {
      const d = Math.hypot(ns[i].x - ns[j].x, ns[i].y - ns[j].y);
      assert.ok(d >= 88, ns[i].id + '/' + ns[j].id + ' distance ' + d);
    }
  }
});

test('renderBlueprint: locked edges use the grey locked marker, focus wins over locked', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set(['pod-basics']), focus: ['svc'] });
  assert.match(svg, /<marker id="bp-arrow-locked"/);
  assert.match(svg, /data-edge="deploy-rs"[^>]*marker-end="url\(#bp-arrow-locked\)"/);
  assert.match(svg, /data-edge="svc-pod"[^>]*marker-end="url\(#bp-arrow-focus\)"/);
  const open = renderBlueprint(BLUEPRINT, { unlocked: new Set(['deployment', 'pod-basics']) });
  assert.match(open, /data-edge="deploy-rs"[^>]*marker-end="url\(#bp-arrow-own\)"/);
});

test('storage labels are short so they fit their box', () => {
  for (const id of ['pvc', 'pv', 'sc']) {
    assert.ok(BLUEPRINT.nodes.find((n) => n.id === id).label.length <= 12, id);
  }
});

test('lr / quota：在 ns-web 框內、由 limitrange 解鎖、與其他節點中心距 ≥ 100', () => {
  const ns = BLUEPRINT.groups.find((g) => g.id === 'ns-web');
  for (const id of ['lr', 'quota']) {
    const n = byId.get(id);
    assert.equal(n.unlockLevel, 'limitrange');
    assert.equal(n.group, 'ns-web');
    assert.ok(n.x - 32 >= ns.x && n.x + 32 <= ns.x + ns.w && n.y - 32 >= ns.y && n.y + 46 <= ns.y + ns.h, id + ' inside ns-web');
    for (const o of BLUEPRINT.nodes) {
      if (o.id !== id) assert.ok(Math.hypot(o.x - n.x, o.y - n.y) >= 100, id + '/' + o.id);
    }
  }
});

test('renderBlueprint: 每個 Node 框的 pod 旁各一隻皮克敏', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set(['pod-basics']), assets: { pikmin: 'data:image/png;base64,AAA' } });
  assert.equal((svg.match(/<image class="pikmin/g) || []).length, 1 + BLUEPRINT.podSlots.length);
});

test('renderBlueprint: mirrorOf 群組畫出 ghost 複本，沒有 data-node', () => {
  const bp = {
    width: 400, height: 300,
    groups: [
      { id: 'a', label: 'A', x: 0, y: 0, w: 150, h: 250, style: 'solid' },
      { id: 'b', label: 'B', x: 200, y: 0, w: 150, h: 250, style: 'solid', mirrorOf: 'a' },
    ],
    nodes: [
      { id: 'k', abbr: 'k', label: 'kubelet', x: 75, y: 60, group: 'a', color: 'grey', unlockLevel: 'x' },
      { id: 'r', abbr: 'r', label: 'runtime', x: 75, y: 180, group: 'a', color: 'grey', unlockLevel: 'x' },
    ],
    edges: [{ from: 'k', to: 'r', kind: 'own' }],
  };
  const svg = renderBlueprint(bp, { unlocked: new Set(['x']) });
  const ghosts = svg.match(/<g class="ghost-node[^"]*"[^>]*>.*?<\/g>/g) || [];
  assert.equal(ghosts.length, 2);
  for (const g of ghosts) assert.doesNotMatch(g, /data-node|class="hit"/);
  assert.match(ghosts[0], /x="275"/, 'ghost 平移 200');
  assert.equal((svg.match(/class="edge own ghost/g) || []).length, 1);
  const locked = renderBlueprint(bp, { unlocked: new Set() });
  assert.match(locked, /class="ghost-node locked"/);
});

test('renderBlueprint: 縮寫超過 6 個字時縮小字級，避免超出六角形', () => {
  const bp = { width: 200, height: 200, groups: [], edges: [],
    nodes: [{ id: 'k', abbr: 'kubelet', label: 'kubelet', x: 50, y: 50, color: 'grey', unlockLevel: 'x' },
      { id: 'd', abbr: 'deploy', label: 'Deployment', x: 150, y: 50, color: 'red', unlockLevel: 'x' }] };
  const svg = renderBlueprint(bp, { unlocked: new Set(['x']) });
  assert.match(svg, /<text class="abbr long"[^>]*>kubelet</);
  assert.match(svg, /<text class="abbr"[^>]*>deploy</);
});
