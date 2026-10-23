// sprite 動畫播放器：frameAt / spriteStyle / mountSprite
// 不可 require 任何東西；載入時不碰 DOM/window。
const SHEET_DEFAULT = { w: 512, h: 136 };

function frameAt(manifest, name, state, tMs) {
  const sp = manifest[name];
  if (!sp) throw new Error('unknown sprite: ' + name);
  const st = sp.states[state] || sp.states.idle;
  if (!st) throw new Error('sprite ' + name + ' has no state "' + state + '" and no idle');
  const idx = Math.floor((tMs * sp.fps) / 1000) % st.frames;
  return { x: st.x + idx * sp.w, y: st.y, w: sp.w, h: sp.h };
}

function spriteStyle(frame, scale, sheet) {
  const s = sheet || SHEET_DEFAULT;
  return 'width:' + frame.w * scale + 'px;height:' + frame.h * scale + 'px;' +
    'background-image:var(--sprite-sheet);background-repeat:no-repeat;' +
    'background-position:-' + frame.x * scale + 'px -' + frame.y * scale + 'px;' +
    'background-size:' + s.w * scale + 'px ' + s.h * scale + 'px;';
}

function mountSprite(el, manifest, name, state, scale, sheet) {
  const sh = sheet ||
    (typeof window !== 'undefined' && window.ASSETS && window.ASSETS.sprites && window.ASSETS.sprites.sheet) ||
    SHEET_DEFAULT;
  const hasRaf = typeof requestAnimationFrame === 'function';
  let cur = state;
  let stopped = false;
  let start = null;
  let rafId = null;

  function render(t) {
    el.style.cssText = spriteStyle(frameAt(manifest, name, cur, t), scale, sh);
  }
  function tick(now) {
    if (stopped) return;
    if (start === null) start = now;
    render(now - start);
    rafId = requestAnimationFrame(tick);
  }

  if (hasRaf) rafId = requestAnimationFrame(tick);
  else render(0);

  return {
    setState(s) {
      cur = s;
      start = null;
      if (!hasRaf) render(0);
    },
    stop() {
      stopped = true;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    },
  };
}

if (typeof module !== 'undefined') module.exports = { frameAt, spriteStyle, mountSprite, SHEET_DEFAULT };
