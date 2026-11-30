const test = require('node:test');
const assert = require('node:assert/strict');
const { COMPONENTS } = require('../src/data/components.js');
const { BLUEPRINT } = require('../src/data/blueprint.js');
const { renderBlueprint, bpEdgeEnds } = require('../src/engine/blueprint.js');

const IDS = ['user', 'apiserver', 'scheduler', 'ctrl-mgr', 'etcd', 'kubelet', 'runtime', 'kube-proxy', 'c-pod'];
const UNLOCK = { 'c-pod': 'what-is-k8s', user: 'kubectl-basics' };
const byId = new Map(COMPONENTS.nodes.map((n) => [n.id, n]));

test('COMPONENTS：9 個元件 id，且不與 BLUEPRINT 重複', () => {
  assert.deepEqual(COMPONENTS.nodes.map((n) => n.id).sort(), IDS.slice().sort());
  const bpIds = new Set(BLUEPRINT.nodes.map((n) => n.id));
  for (const id of IDS) assert.ok(!bpIds.has(id), id + ' 與 BLUEPRINT 重複');
});

test('COMPONENTS：連線符合設計', () => {
  const want = [['user', 'apiserver', 'ref'], ['apiserver', 'scheduler', 'ref'], ['scheduler', 'apiserver', 'ref'],
    ['apiserver', 'ctrl-mgr', 'ref'], ['ctrl-mgr', 'apiserver', 'ref'], ['apiserver', 'etcd', 'ref'],
    ['apiserver', 'kubelet', 'ref'], ['kubelet', 'runtime', 'own'], ['runtime', 'c-pod', 'own'], ['kube-proxy', 'apiserver', 'ref']];
  const key = (e) => e.join('|');
  assert.deepEqual(COMPONENTS.edges.map((e) => key([e.from, e.to, e.kind])).sort(), want.map(key).sort());
});

test('COMPONENTS：解鎖關卡與節點欄位', () => {
  for (const n of COMPONENTS.nodes) {
    assert.equal(n.unlockLevel, UNLOCK[n.id] || 'components', n.id);
    for (const k of ['abbr', 'label', 'blurb', 'yaml', 'cmd']) assert.ok(typeof n[k] === 'string' && n[k].length > 0, n.id + '.' + k);
    assert.ok(['red', 'yellow', 'blue', 'grey'].includes(n.color), n.id + '.color');
    assert.ok(n.yaml.split('\n').length <= 15, n.id + ' yaml <= 15 行');
  }
});

test('COMPONENTS：worker-2 為 worker-1 的 ghost 複本', () => {
  const g = new Map(COMPONENTS.groups.map((x) => [x.id, x]));
  assert.equal(g.get('cp').label, 'Control Plane 指揮中心');
  assert.equal(g.get('worker-1').label, 'Worker Node 1 作戰基地');
  assert.equal(g.get('worker-2').label, 'Worker Node 2 作戰基地');
  assert.equal(g.get('worker-2').mirrorOf, 'worker-1');
  for (const id of ['kubelet', 'runtime', 'kube-proxy', 'c-pod']) assert.equal(byId.get(id).group, 'worker-1', id);
});

test('COMPONENTS：節點間距 ≥ 88，連線不擦過其他六角形（含 ghost 複本）', () => {
  const ns = COMPONENTS.nodes;
  for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
    const d = Math.hypot(ns[i].x - ns[j].x, ns[i].y - ns[j].y);
    assert.ok(d >= 88, ns[i].id + '/' + ns[j].id + ' ' + d.toFixed(0));
  }
  const g = new Map(COMPONENTS.groups.map((x) => [x.id, x]));
  const w1 = g.get('worker-1'), w2 = g.get('worker-2');
  const hexes = ns.map((n) => ({ id: n.id, x: n.x, y: n.y }))
    .concat(ns.filter((n) => n.group === 'worker-1').map((n) => ({ id: 'ghost:' + n.id, x: n.x + w2.x - w1.x, y: n.y + w2.y - w1.y })));
  for (const e of COMPONENTS.edges) {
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

test('COMPONENTS：完整版畫出群組名稱與圖例', () => {
  const svg = renderBlueprint(COMPONENTS, { unlocked: new Set() });
  assert.ok(svg.includes('Control Plane 指揮中心'));
  assert.match(svg, /<g class="legend">/);
  for (const [, text] of COMPONENTS.legend.colors.concat(COMPONENTS.legend.lines, COMPONENTS.legend.boxes)) assert.ok(svg.includes(text), text);
});

test('COMPONENTS：完整版一開啟就顯示整張寬度（initialWidth 720）', () => {
  const vb = renderBlueprint(COMPONENTS, { unlocked: new Set() }).match(/^<svg[^>]*viewBox="([^"]+)"/)[1].split(' ').map(Number);
  assert.deepEqual(vb.slice(0, 3), [0, 0, 720]);
});

test('COMPONENTS：連線不穿過群組名稱', () => {
  for (const g of COMPONENTS.groups) {
    const lx = g.labelX != null ? g.labelX : g.x + 8;
    const ly = g.labelBottom ? g.y + g.h - 8 : g.y + 18;
    const box = { x0: lx - 3, x1: lx + g.label.length * 10 + 3, y0: ly - 14, y1: ly + 4 }; // 13px 字，中文約 10px／字（保守估計）
    for (const e of COMPONENTS.edges) {
      const [ax, ay, bx, by] = bpEdgeEnds(byId.get(e.from), byId.get(e.to));
      for (let i = 0; i <= 200; i++) {
        const x = ax + (bx - ax) * i / 200, y = ay + (by - ay) * i / 200;
        assert.ok(!(x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1), e.from + '->' + e.to + ' 穿過 ' + g.id + ' 名稱');
      }
    }
  }
});
