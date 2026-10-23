const test = require('node:test');
const assert = require('node:assert/strict');
const { BLUEPRINT } = require('../src/data/blueprint.js');
const { renderBlueprint } = require('../src/engine/blueprint.js');

const IDS = ['internet', 'helm', 'gw', 'route', 'svc', 'deploy', 'rs', 'pod', 'sts', 'cm',
  'secret', 'pvc', 'pv', 'sc', 'hpa', 'sa', 'role', 'rb', 'ns', 'metrics'];
const byId = new Map(BLUEPRINT.nodes.map((n) => [n.id, n]));
const hasEdge = (from, to, kind) =>
  BLUEPRINT.edges.some((e) => e.from === from && e.to === to && (!kind || e.kind === kind));
const nodeTag = (svg, id) => {
  const m = svg.match(new RegExp('<g [^>]*data-node="' + id + '"[^>]*>'));
  assert.ok(m, 'node element for ' + id);
  return m[0];
};

test('blueprint has viewBox size and the 20 node ids', () => {
  assert.equal(BLUEPRINT.width, 720);
  assert.equal(BLUEPRINT.height, 1100);
  assert.deepEqual(BLUEPRINT.nodes.map((n) => n.id).sort(), IDS.slice().sort());
});

test('groups: cluster > ns-web > node-1..3', () => {
  const g = new Map(BLUEPRINT.groups.map((x) => [x.id, x]));
  assert.equal(g.get('cluster').style, 'dashed');
  assert.equal(g.get('ns-web').style, 'soft');
  assert.equal(g.get('ns-web').parent, 'cluster');
  for (const id of ['node-1', 'node-2', 'node-3']) {
    assert.equal(g.get(id).style, 'solid');
    assert.equal(g.get(id).parent, 'ns-web');
  }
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

test('renderBlueprint: locked nodes get class "node locked" and pointer-events:none', () => {
  const svg = renderBlueprint(BLUEPRINT, { unlocked: new Set(['pod-basics']) });
  assert.match(svg, /^<svg[^>]*viewBox="0 0 720 1100"/);
  const pod = nodeTag(svg, 'pod');
  assert.doesNotMatch(pod, /locked/);
  const svc = nodeTag(svg, 'svc');
  assert.match(svc, /class="node locked"/);
  assert.match(svc, /pointer-events:none/);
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
