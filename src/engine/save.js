// 存檔：createSave(storage) 與 unlockedCount(save, levels)
// 不可 require 任何東西（瀏覽器環境沒有 require）。
const SAVE_KEY = 'k8s-pikmin';

function defaultSave() {
  return { version: 1, stars: {}, lastLevel: null };
}

function createSave(storage) {
  let state = defaultSave();

  function readStorage() {
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (raw != null) {
        const d = JSON.parse(raw);
        if (d && d.version === 1 && d.stars && typeof d.stars === 'object' && !Array.isArray(d.stars)) {
          state = {
            version: 1,
            stars: d.stars,
            lastLevel: typeof d.lastLevel === 'string' ? d.lastLevel : null,
          };
        }
      }
    } catch (e) {
      // 讀取失敗：保留目前記憶體狀態
    }
  }

  // 只在建立時讀一次 storage；之後 load() 回傳記憶體狀態
  function load() {
    return state;
  }

  function persist() {
    try {
      storage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      // 寫入失敗：保留記憶體狀態
    }
    return state;
  }

  function recordStars(levelId, stars) {
    const prev = state.stars[levelId] || 0;
    if (stars > prev) state.stars[levelId] = stars;
    return persist();
  }

  function setLastLevel(levelId) {
    state.lastLevel = levelId;
    return persist();
  }

  // 通關：星數取最大值、記下 lastLevel，只寫一次 storage
  function recordResult(levelId, stars) {
    const prev = state.stars[levelId] || 0;
    if (stars > prev) state.stars[levelId] = stars;
    state.lastLevel = levelId;
    return persist();
  }

  function reset() {
    state = defaultSave();
    try {
      storage.removeItem(SAVE_KEY);
    } catch (e) {
      // ignore
    }
  }

  readStorage();
  return { load, recordStars, setLastLevel, recordResult, reset };
}

function unlockedCount(save, levels) {
  const sorted = levels.slice().sort((a, b) => a.order - b.order);
  let n = 0;
  for (const l of sorted) {
    if ((save.stars[l.id] || 0) >= 1) n++;
    else break;
  }
  return Math.min(n + 1, levels.length);
}

if (typeof module !== 'undefined') module.exports = { createSave, unlockedCount };
