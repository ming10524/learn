// 關卡驗證器：validateLevel(level) -> string[]（空陣列代表合法）
// 不可 require 任何東西（瀏覽器環境沒有 require）。
function validateLevel(level) {
  const errs = [];
  const id = level && level.id;
  const err = (m) => errs.push('[' + id + '] ' + m);
  if (!level || typeof level !== 'object') return ['level is not an object'];

  const isStr = (v) => typeof v === 'string' && v.length > 0;
  const lines = (s) => s.split('\n').length;
  const len = (s) => [...s].length;

  if (!isStr(level.id)) err('id missing');
  if (!Number.isInteger(level.order)) err('order must be integer');
  if (![1, 2, 3, 4, 5].includes(level.area)) err('area must be 1..5');
  if (!isStr(level.title)) err('title missing');
  if (!['red', 'yellow', 'blue'].includes(level.color)) err('color must be red|yellow|blue');
  if (!isStr(level.partName)) err('partName missing');
  if (!Array.isArray(level.blueprintFocus) || !level.blueprintFocus.every(isStr)) err('blueprintFocus must be string[]');
  if (!isStr(level.realWorld)) err('realWorld missing');

  if (!Array.isArray(level.story)) err('story must be array');
  else level.story.forEach((s, i) => {
    if (!isStr(s)) err('story[' + i + '] must be string');
    else if (len(s) > 80) err('story[' + i + '] exceeds 80 chars');
  });

  if (!Array.isArray(level.teach)) err('teach must be array');
  else level.teach.forEach((c, i) => {
    if (!c || !isStr(c.text)) return err('teach[' + i + '].text missing');
    if (len(c.text) > 80) err('teach[' + i + '].text exceeds 80 chars');
    if (c.yaml !== undefined) {
      if (typeof c.yaml !== 'string') err('teach[' + i + '].yaml must be string');
      else if (lines(c.yaml) > 15) err('teach[' + i + '].yaml exceeds 15 lines');
    }
  });

  if (level.final !== undefined && typeof level.final !== 'boolean') err('final must be boolean');
  const maxTasks = level.final === true ? 15 : 3; // 總關可串到 15 題
  if (!Array.isArray(level.tasks) || level.tasks.length < 1 || level.tasks.length > maxTasks) {
    err('tasks must have 1..' + maxTasks + ' items');
  } else {
    level.tasks.forEach((t, i) => {
      const e = (m) => err('tasks[' + i + '] ' + m);
      if (!t || !isStr(t.prompt)) return e('prompt missing');
      if (!isStr(t.explain)) e('explain missing');
      else if (len(t.explain) > 120) e('explain exceeds 120 chars');
      if (t.hint !== undefined) {
        if (!isStr(t.hint)) e('hint must be non-empty string');
        else if (len(t.hint) > 80) e('hint exceeds 80 chars');
      }
      if (t.yamlSnippet !== undefined) {
        if (!isStr(t.yamlSnippet)) e('yamlSnippet must be non-empty string');
        else if (lines(t.yamlSnippet) > 15) e('yamlSnippet exceeds 15 lines');
      }
      if (t.type === 'fill') {
        if (!isStr(t.yaml)) return e('yaml missing');
        if (lines(t.yaml) > 15) e('yaml exceeds 15 lines');
        if (!Array.isArray(t.chips) || !Array.isArray(t.answer)) return e('chips/answer must be arrays');
        const blanks = new Set((t.yaml.match(/___\d+___/g) || []));
        if (blanks.size !== t.answer.length) e('blank count ' + blanks.size + ' != answer count ' + t.answer.length);
        t.answer.forEach((a) => { if (!t.chips.includes(a)) e('answer not in chips: ' + a); });
      } else if (t.type === 'order') {
        if (!Array.isArray(t.items) || !Array.isArray(t.answer)) return e('items/answer must be arrays');
        const n = t.items.length;
        const sorted = [...t.answer].sort((a, b) => a - b);
        if (sorted.length !== n || !sorted.every((v, k) => v === k)) e('answer is not a permutation of items indexes');
      } else if (t.type === 'diagnose') {
        if (t.output !== undefined && !isStr(t.output)) e('output must be non-empty string'); // 選填：沒有就是純小測驗
        if (!Array.isArray(t.options)) return e('options must be array');
        if (!Number.isInteger(t.answer) || t.answer < 0 || t.answer >= t.options.length) e('answer out of options range');
      } else if (t.type === 'connect') {
        if (!Array.isArray(t.nodes) || !Array.isArray(t.edges)) return e('nodes/edges must be arrays');
        t.edges.forEach((ed) => {
          if (!t.nodes.includes(ed.from) || !t.nodes.includes(ed.to)) e('edge endpoint not in nodes: ' + ed.from + '->' + ed.to);
          if (ed.kind !== 'own' && ed.kind !== 'ref') e('edge kind must be own|ref');
        });
        (t.rules || []).forEach((r) => {
          if (r.kind !== 'equal' || !isStr(r.a) || !isStr(r.b) || !isStr(r.message)) e('invalid rule');
        });
      } else if (t.type === 'match') {
        if (!Array.isArray(t.items) || !Array.isArray(t.buckets) || !Array.isArray(t.answer)) return e('items/buckets/answer must be arrays');
        if (t.items.length < 1 || !t.items.every(isStr)) e('items must be non-empty string[]');
        if (t.buckets.length < 2 || !t.buckets.every(isStr)) e('buckets must have >= 2 strings');
        if (t.answer.length !== t.items.length) e('answer length ' + t.answer.length + ' != items ' + t.items.length);
        t.answer.forEach((b, k) => {
          if (!Number.isInteger(b) || b < 0 || b >= t.buckets.length) e('answer[' + k + '] out of buckets range');
        });
      } else if (t.type === 'slider') {
        const num = (v) => typeof v === 'number' && Number.isFinite(v);
        if (!isStr(t.label)) e('label missing');
        if (!num(t.min) || !num(t.max) || !num(t.step)) return e('min/max/step must be numbers');
        if (t.min >= t.max) e('min must be < max');
        if (t.step <= 0) return e('step must be > 0');
        if (t.unit !== undefined && !isStr(t.unit)) e('unit must be non-empty string');
        if (t.scene !== undefined && t.scene !== 'onion' && t.scene !== 'bar') e('scene must be onion|bar');
        const onStep = (v) => Math.abs((v - t.min) / t.step - Math.round((v - t.min) / t.step)) < 1e-9;
        const inRange = (v) => num(v) && v >= t.min && v <= t.max && onStep(v);
        const a = t.answer;
        if (num(a)) {
          if (!inRange(a)) e('answer must be within min..max on a step');
          else if (a <= t.min) e('slider answer 必須大於 min');
        } else if (a && typeof a === 'object') {
          if (!num(a.min) || !num(a.max) || a.min > a.max) e('answer range must be {min<=max}');
          else if (!inRange(a.min) || !inRange(a.max)) e('answer range must be within min..max on a step');
          else if (a.min <= t.min) e('slider answer 必須大於 min');
        } else {
          e('answer must be number or {min,max}');
        }
      } else {
        e('unknown type ' + (t && t.type));
      }
    });
  }
  return errs;
}

if (typeof module !== 'undefined') module.exports = { validateLevel };
