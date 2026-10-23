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

  if (!Array.isArray(level.tasks) || level.tasks.length < 1 || level.tasks.length > 3) {
    err('tasks must have 1..3 items');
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
        if (!isStr(t.output)) e('output missing');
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
      } else {
        e('unknown type ' + (t && t.type));
      }
    });
  }
  return errs;
}

if (typeof module !== 'undefined') module.exports = { validateLevel };
