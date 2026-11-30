# M0 垂直切片 實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付可在手機離線試玩的單檔 `dist/k8s-pikmin.html`，含引擎、藍圖畫面、程式化 sprite、第 5／6／9 關，供使用者審稿。

**Architecture:** 純 vanilla JS，資料（`src/data/`）與引擎（`src/engine/`）分離；引擎核心全部是可在 node 測試的純函式（判題、存檔、藍圖 SVG 字串產生、流程 reducer），DOM 只在 `src/engine/game.js` 接線。`tools/build.py` 把所有 JS、CSS、PNG（data URI）內嵌成單一 HTML。

**Tech Stack:** HTML/CSS/JS（無框架、無 CDN）、node 24 內建 `node --test`、python3.14 標準函式庫（zlib 寫 PNG、unittest）。

**Spec:** `docs/superpowers/specs/2026-10-24-k8s-pikmin-game-design.md`

## Global Constraints

- 單一檔案 `dist/k8s-pikmin.html`，≤ 2 MB，`file://` 直開可玩，零外部連線（無 CDN、字型、fetch、Service Worker）。
- 手機直式，邏輯寬度 360px，觸控目標 ≥ 44×44 px，不依賴 hover，支援 `safe-area-inset`，系統字型。
- 不用 HTML5 drag-and-drop；「拖」一律兩段式點選（先點來源、再點目標）。
- 文案 zh-TW 台灣用語；YAML、物件名稱、kubectl 指令、錯誤訊息保留英文。教學卡 ≤ 80 字、YAML ≤ 15 行、每關互動 ≤ 3 題。
- YAML API 版本：`v1`、`apps/v1`、`gateway.networking.k8s.io/v1`。
- 存檔 key `k8s-pikmin`，格式 `{ version: 1, stars: { "<levelId>": n }, lastLevel }`，所有 localStorage 存取 try/catch。
- 星星：答錯 0 次 = 3、1～2 次 = 2、≥ 3 次 = 1；重玩取最高。
- sprite manifest：`{ "<name>": { w, h, fps, states: { "<state>": { x, y, frames } } } }`，名稱與尺寸依 spec §9。
- 像素整數倍放大、`image-rendering: pixelated`。
- 每個 JS 檔尾端加 `if (typeof module !== 'undefined') module.exports = {...}`，瀏覽器以全域變數使用、node 以 `require` 測試。
- Git：使用者已授權（2026-10-24）本專案每個 Task 結尾**直接 commit，不需逐次確認**，使用者在里程碑驗收。commit message 不加 Claude 協作標記；多行 message 用 heredoc。不 push。

## Review Focus

1. localStorage 不可用（iOS 私密瀏覽、`file://` 被封鎖）：遊戲照常可玩，只是不存檔，不可丟例外。→ Task 4 測試 `save` 在 storage 拋錯時回傳 false。
2. 存檔格式損壞或 `version` 不符：視為無存檔，不可整頁白屏。→ Task 4 測試。
3. YAML 填空的字塊被重複點選或點在已填的空格上：應取代而非新增、不可崩潰。→ Task 3 測試 `applyChip` 覆寫。
4. 藍圖連線時起點與終點相同、或點了未解鎖節點：忽略，不可產生自連線。→ Task 3 `checkConnect` 測試、Task 5 reducer 測試。
5. 桌機寬螢幕開啟：畫布置中、寬 360px，不拉伸像素。→ Task 1 CSS，Task 10 以 Playwright 1280px 截圖目視驗證。

---

### Task 1: 專案骨架、CSS 版面、建置腳本

**Files:**
- Create: `src/index.html`、`src/style.css`、`tools/build.py`、`tests/build.test.py`、`.gitignore`、`package.json`（只設 `"scripts": {"test": "node --test tests/"}`，無 dependencies）

**Interfaces:**
- Produces: `python3 tools/build.py` → 寫出 `dist/k8s-pikmin.html`。`src/index.html` 以 `<!-- BUILD:CSS -->`、`<!-- BUILD:JS -->`、`<!-- BUILD:ASSETS -->` 三個標記指示內嵌位置。內嵌順序固定：`data/levels.js`、`data/blueprint.js`、`engine/validate.js`（Task 2 新增，純測試用亦內嵌無妨）、`engine/interactions.js`、`engine/save.js`、`engine/blueprint.js`、`engine/sprites.js`、`engine/flow.js`、`engine/game.js`。ASSETS 內嵌為 `window.ASSETS = { sprites: { manifest: {...}, dataUri: "data:image/png;base64,..." }, backgrounds: { bg_1: "data:..." } }`。
- 開發模式：`src/index.html` 內同一順序用 `<script src>` 載入，並載入 `src/assets/assets.js`（由 Task 6 產生，內容同上述 `window.ASSETS`）。

- [ ] **Step 1: 寫失敗測試 `tests/build.test.py`**

```python
import subprocess, re, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
class BuildTest(unittest.TestCase):
    def test_build_single_file(self):
        subprocess.run(["python3", ROOT/"tools/build.py"], check=True)
        html = (ROOT/"dist/k8s-pikmin.html").read_text(encoding="utf-8")
        self.assertNotRegex(html, r'<(script|link|img)[^>]+(src|href)="(https?:)?//')
        self.assertNotRegex(html, r'<script[^>]+src=')
        self.assertNotRegex(html, r'<link[^>]+href=')
        self.assertIn('<meta name="viewport"', html)
        self.assertLess(len(html.encode("utf-8")), 2*1024*1024)
```

- [ ] **Step 2: 執行確認失敗**：`python3 -m unittest tests/build.test.py -v`，預期 FAIL（找不到 build.py）。
- [ ] **Step 3: 寫 `src/index.html`**：`<html lang="zh-TW">`、viewport `width=device-width, initial-scale=1, viewport-fit=cover`、`<title>皮克敏 × Kubernetes</title>`、三個 BUILD 標記、`<div id="app">`、開發用 `<script src>` 清單。
- [ ] **Step 4: 寫 `src/style.css`**：CSS 變數（紅／黃／藍皮克敏色、底色），`#app { width: 360px; margin: 0 auto; min-height: 100dvh; padding-bottom: env(safe-area-inset-bottom) }`，`.btn { min-height: 44px; min-width: 44px }`，`.pixel { image-rendering: pixelated }`，`body` 明確背景色，系統字型堆疊。
- [ ] **Step 5: 寫 `tools/build.py`**：`build(src_dir: Path, out_file: Path) -> None`。讀 index.html，去除開發用 `<script src>` 與 `<link rel="stylesheet">`，在標記處內嵌 CSS、JS（依固定順序）、ASSETS（若 `src/assets/sprites.png` 不存在則內嵌空物件，讓 Task 1 可先通過）。
- [ ] **Step 6: 執行測試通過**：`python3 -m unittest tests/build.test.py -v`，預期 OK。
- [ ] **Step 7: `git init`、`git add -A`，commit：`chore: 專案骨架與單檔建置腳本`**

---

### Task 2: 關卡資料 schema 與驗證器

**Files:**
- Create: `src/data/levels.js`（先放一個 `_sample` 關卡供測試）、`src/engine/validate.js`、`tests/levels.test.js`

**Interfaces:**
- Produces: `LEVELS: Level[]`，`validateLevel(level) -> string[]`（錯誤訊息陣列，空陣列代表合法）。
- Level 型別（JSDoc 寫在 `levels.js` 開頭）：

```js
// Level = { id: string, order: number, area: 1|2|3|4|5, title: string, color: 'red'|'yellow'|'blue',
//   partName: string, blueprintFocus: string[],   // 本關高亮的藍圖節點 id
//   story: string[],                              // 劇情卡，每張 ≤ 80 字
//   teach: { text: string, yaml?: string }[],     // 教學卡
//   tasks: Task[],                                // 1~3 題
//   realWorld: string }                           // 一行真實指令
// Task =
//   { type:'fill', prompt, yaml: string /* 以 ___1___ 標空格 */, chips: string[], answer: string[] /* 依空格序 */ }
// | { type:'order', prompt, items: string[], answer: number[] /* items 的正確索引順序 */ }
// | { type:'diagnose', prompt, output: string /* 模擬 kubectl 輸出 */, options: string[], answer: number, explain: string }
// | { type:'connect', prompt, nodes: string[], edges: {from,to,kind:'own'|'ref'}[] /* 正解 */, rules?: Rule[] }
// Rule = { kind:'equal', a: string, b: string, message: string }   // 例如 selector 與 labels
```

- [ ] **Step 1: 寫失敗測試 `tests/levels.test.js`**：`test('every level valid')` 逐關 `assert.deepEqual(validateLevel(l), [])`；`test('ids unique and order sequential')`；`test('validateLevel catches fill answer not in chips')` 用壞資料預期回傳含 `answer not in chips` 的訊息；`test('teach text <= 80 chars')`；`test('yaml <= 15 lines')`；`test('tasks 1..3')`。
- [ ] **Step 2: 執行確認失敗**：`node --test tests/levels.test.js`。
- [ ] **Step 3: 實作 `validateLevel`**：檢查欄位存在、`fill` 的每個 answer 都在 chips 且空格數 = answer 數、`order` 的 answer 是 items 索引的排列、`diagnose` 的 answer 在 options 範圍、`connect` 的 edges 端點都在 nodes、字數與行數限制。
- [ ] **Step 4: `levels.js` 放一個合法 `_sample` 關卡**，測試通過。
- [ ] **Step 5: git add，commit：`feat: 關卡資料 schema 與驗證器`**

---

### Task 3: 判題引擎（純函式）

**Files:**
- Create: `src/engine/interactions.js`、`tests/interactions.test.js`

**Interfaces:**
- Produces:
  - `applyChip(filled: (string|null)[], slotIndex: number, chip: string) -> (string|null)[]`（回傳新陣列，覆寫該格）
  - `checkFill(task, filled) -> { ok: boolean, wrong: number[] }`
  - `checkOrder(task, order: number[]) -> { ok, wrong: number[] }`
  - `checkDiagnose(task, choice: number) -> { ok, explain: string }`
  - `checkConnect(task, edges: {from,to}[], ctx?: object) -> { ok, missing: Edge[], extra: Edge[], ruleErrors: string[] }`；`from === to` 的邊一律視為 extra；`kind` 不比對（玩家不選 kind）。
  - `starsFor(wrongCount: number) -> 1|2|3`

- [ ] **Step 1: 寫失敗測試**：`applyChip` 覆寫已填格、不改原陣列；`checkFill` 全對 / 第 2 格錯；`checkOrder`；`checkDiagnose` 回傳 explain；`checkConnect` 缺一條、多一條、自連線視為 extra、`rules` 的 `equal` 規則由 `ctx` 取值（`ctx = { 'svc.selector.app': 'web', 'pod.labels.app': 'api' }` → ruleErrors 含 message）；`starsFor(0)=3, (1)=2, (2)=2, (3)=1`。
- [ ] **Step 2: 執行確認失敗**。
- [ ] **Step 3: 實作**。
- [ ] **Step 4: 測試通過**：`node --test tests/interactions.test.js`。
- [ ] **Step 5: git add，commit：`feat: 互動判題引擎`**

---

### Task 4: 存檔

**Files:**
- Create: `src/engine/save.js`、`tests/save.test.js`

**Interfaces:**
- Produces：`createSave(storage) -> { load(): SaveData, recordStars(levelId, stars): SaveData, setLastLevel(levelId): SaveData, reset(): void }`，`storage` 是具 `getItem/setItem/removeItem` 的物件（測試用假物件、瀏覽器用 `window.localStorage`）。`SaveData = { version: 1, stars: {}, lastLevel: string|null }`。`unlockedCount(save: SaveData, levels: Level[]) -> number`（已過關數 + 1，依 `order` 連續計算）。
- 任何 storage 例外都吞掉：`load` 回傳預設值，寫入失敗回傳當前記憶體狀態。

- [ ] **Step 1: 寫失敗測試**：預設值、`recordStars` 取最高、壞 JSON → 預設、`version: 2` → 預設、storage `setItem` 丟例外時 `recordStars` 不拋出且記憶體狀態仍更新、`reset` 呼叫 `removeItem('k8s-pikmin')`、`unlockedCount`。
- [ ] **Step 2: 失敗 → Step 3: 實作 → Step 4: 通過**。
- [ ] **Step 5: git add，commit：`feat: localStorage 存檔與解鎖計算`**

---

### Task 5: 藍圖資料與 SVG 產生

**Files:**
- Create: `src/data/blueprint.js`、`src/engine/blueprint.js`、`tests/blueprint.test.js`

**Interfaces:**
- `BLUEPRINT = { width: 720, height: 1100, groups: Group[], nodes: Node[], edges: Edge[] }`
  - `Group = { id:'cluster'|'ns-web'|'node-1'|'node-2'|'node-3', label, x, y, w, h, style:'dashed'|'soft'|'solid', parent?: string }`
  - `Node = { id, abbr, label, x, y, group?: string, outside?: 'left'|'right', color:'red'|'yellow'|'blue'|'grey', unlockLevel: string /* levelId */, blurb: string, yaml: string, cmd: string }`
  - 第一版節點 id：`internet, helm, gw, route, svc, deploy, rs, pod, sts, cm, secret, pvc, pv, sc, hpa, sa, role, rb, ns, metrics`；每個 Node 內 `pod` 以皮克敏 sprite 顯示（SVG `<image>` 指向 data URI，由 `renderBlueprint` 的 `assets` 參數提供）。
  - `Edge = { from, to, kind:'own'|'ref' }`（spec §6 連線清單）。
- `renderBlueprint(bp, opts: { unlocked: Set<string> /* levelId */, focus?: string[], assets?: object, mini?: boolean }) -> string`（SVG 字串；未解鎖節點加 class `locked` 且 `pointer-events:none`；focus 節點與相鄰邊加 class `focus`；`mini` 省略文字與 blurb）。
- `attachPanZoom(svgEl: SVGSVGElement) -> { reset(): void }`（pointer events：單指平移、雙指縮放、`reset` 回初始 viewBox）。DOM 相關，不寫單元測試，Task 10 目視驗證。

- [ ] **Step 1: 寫失敗測試**：每條 edge 端點存在；每個 node 的 `unlockLevel` 不為空；`renderBlueprint` 對未解鎖節點輸出 `class="node locked"`、對 focus 節點輸出 `focus`、`mini` 模式無 `<text>`；edges 數量與 spec §6 一致（至少含 `deploy→rs→pod`、`internet→gw→route→svc→pod`、`pvc↔pv`、`sc→pv`、`hpa→deploy`、`rb→role`、`rb→sa`、`sa→pod`、`cm→pod`、`secret→pod`、`sts→pod`）。
- [ ] **Step 2: 失敗 → Step 3: 寫資料（座標：cluster 虛線框包住 ns-web 淺色框包住三個 Node 實線框直向排列；外部節點左右兩側）與 `renderBlueprint`（六角形用 `<polygon>`，縮寫 `<text>`，箭頭用 `<marker>`，`own` 實線、`ref` 虛線）→ Step 4: 通過**。
- [ ] **Step 5: 實作 `attachPanZoom`**（純 DOM，無測試）。
- [ ] **Step 6: git add，commit：`feat: 藍圖資料與 SVG 繪製`**

---

### Task 6: 像素 sprite 產生器

**Files:**
- Create: `tools/gen_sprites.py`、`tests/gen_sprites.test.py`
- Output: `src/assets/sprites.png`、`src/assets/sprites.json`、`src/assets/bg_1.png`～`bg_5.png`、`src/assets/assets.js`

**Interfaces:**
- `python3 tools/gen_sprites.py` 產出上述檔案。manifest 依 Global Constraints；sprite 名稱與尺寸依 spec §9（`pikmin_red/yellow/blue` 24×24 states idle(2)/walk(2)/carry(2)/pluck(3)；`olimar` 24×32 idle(2)/whistle(2)；`onion_*` 48×48 idle(1)；`bulborb` 40×32 idle(2)/bite(2)；`ship_part` 16×16 idle(30)；`flower_leaf/bud/bloom` 12×12 idle(1)；`ship` 64×48 broken(1)/complete(1)）。
- `assets.js` 內容：`window.ASSETS = {...}`（同 Task 1 描述），供開發模式；`build.py` 改為讀 `sprites.json` 與 PNG 自行組裝（Task 1 的 fallback 保留）。
- PNG 寫入：純 python，`zlib` + 手刻 chunk（RGBA 8-bit）。
- 造型規則：皮克敏 = 圓頭 + 細身 + 頭頂葉子，三色只換調色盤；像素格乾淨、對稱、2 幀動畫靠腳位移 1px。

- [ ] **Step 1: 寫失敗測試**：執行腳本後 PNG 存在且 IHDR 寬高與 manifest 所有 state 的範圍相容；manifest 含 spec §9 全部名稱、尺寸正確、states 名稱正確；`bg_1`～`bg_5` 為 360×200；`assets.js` 以 `window.ASSETS =` 開頭。
- [ ] **Step 2: 失敗 → Step 3: 實作 → Step 4: 通過**：`python3 -m unittest tests/gen_sprites.test.py -v`。
- [ ] **Step 5: 更新 `tools/build.py` 讀真實資產，重跑 `tests/build.test.py` 通過。**
- [ ] **Step 6: git add，commit：`feat: 程式化像素 sprite 產生器與資產契約`**

---

### Task 7: sprite 動畫播放器

**Files:**
- Create: `src/engine/sprites.js`、`tests/sprites.test.js`

**Interfaces:**
- `frameAt(manifest, name, state, tMs) -> { x, y, w, h }`（依 fps 循環）
- `spriteStyle(frame, scale) -> string`（CSS：`width/height/background-position/background-size`，供 `<div class="pixel">` 使用，背景圖由 CSS 變數 `--sprite-sheet` 提供）
- `mountSprite(el, manifest, name, state, scale) -> { setState(state), stop() }`（requestAnimationFrame 迴圈，DOM）

- [ ] **Step 1: 寫失敗測試**：`frameAt` 在 t=0 為第 0 幀、t = 1000/fps 為第 1 幀、循環回 0；未知 state 回退 `idle`；`spriteStyle` 含 `background-position:-Xpx -Ypx`。
- [ ] **Step 2～4：失敗 → 實作 → 通過。**
- [ ] **Step 5: git add，commit：`feat: sprite 動畫播放器`**

---

### Task 8: 遊戲流程 reducer（純函式）

**Files:**
- Create: `src/engine/flow.js`、`tests/flow.test.js`

**Interfaces:**
- `initialState(levels, save) -> State`，`State = { screen:'home'|'level'|'result'|'blueprint', levelId, phase:'story'|'teach'|'task', cardIndex, taskIndex, wrong, taskState: object, returnScreen }`
- `reduce(state, action, ctx: { levels, check: interactions }) -> State`，actions：`START_LEVEL{levelId}`、`NEXT_CARD`、`CHIP{slot, chip}`、`PICK_ORDER{index}`、`PICK_OPTION{index}`、`PICK_NODE{id}`（兩段式：第一次記 from，第二次成邊；同節點忽略）、`SUBMIT`（判題：對 → 下一題或 `result`；錯 → `wrong+1`、`taskState.feedback`）、`OPEN_BLUEPRINT`、`CLOSE_BLUEPRINT`、`GO_HOME`。
- `SUBMIT` 進入 `result` 時 reducer 不寫存檔；`game.js` 看到 screen 變為 `result` 再呼叫 `save.recordStars(levelId, starsFor(wrong))`。

- [ ] **Step 1: 寫失敗測試**：story → teach → task 的卡片推進；fill 全對 SUBMIT 推進題目；錯一次 `wrong=1` 且停留；最後一題對 → `screen='result'`；`PICK_NODE` 同一節點兩次不成邊；`OPEN_BLUEPRINT` 記 `returnScreen`、`CLOSE_BLUEPRINT` 回去。
- [ ] **Step 2～4：失敗 → 實作 → 通過。**
- [ ] **Step 5: git add，commit：`feat: 遊戲流程 reducer`**

---

### Task 9: 第 5、6、9 關內容

**Files:**
- Modify: `src/data/levels.js`（移除 `_sample`，加入三關）、`src/data/blueprint.js`（節點 `unlockLevel` 指向對應關卡 id；M0 未實作的關卡 id 先填預留字串如 `L01`）

**Interfaces:**
- 關卡 id：`pod-basics`（第 5 關，red，`blueprintFocus:['pod']`）、`pod-lifecycle`（第 6 關，red，`['pod','rs']`）、`service`（第 9 關，yellow，`['svc','pod']`）。`order` 依 spec 為 5、6、9。
- 內容要求（spec §11）：每關 story 1～2 張、teach 2～4 張、tasks 1～3 題、realWorld 一行。
  - 第 5 關：teach 給最小 Pod YAML（`apiVersion: v1`、`kind: Pod`、`metadata.name`、`spec.containers[].name/image/ports.containerPort`）；task 1 `fill` 空格為 `kind`、`image`、`containerPort`，chips 含誘答 `Deployment`、`containerPorts`；task 2 `diagnose` 輸出 `kubectl get pod` 顯示 `ImagePullBackOff`，選「image 名稱打錯」。
  - 第 6 關：task 1 `order`：`Pending → ContainerCreating → Running → Succeeded/Failed`；task 2 `diagnose`：`kubectl describe pod` Events 顯示 `Back-off restarting failed container` → 選 `CrashLoopBackOff，看 kubectl logs --previous`；task 3 `diagnose`：`0/3 nodes are available: insufficient memory` → 選「Pending，requests 太大」。
  - 第 9 關：teach 講 ClusterIP／NodePort／LoadBalancer、`selector`、`port` vs `targetPort`；task 1 `connect`：nodes `['svc','pod','deploy']`，正解 `svc→pod (ref)`、`deploy→pod (own)`，rules `equal('svc.selector.app','pod.labels.app')`，ctx 由關卡資料提供兩組 label 讓玩家先用 `fill` 選 selector；task 2 `fill`：`targetPort` 空格。
- 劇情：第 5 關歐利馬第一次拔出紅皮克敏；第 6 關皮克敏被紅章魚蟲吃掉（Pod 掛了）；第 9 關黃皮克敏搭橋（Service 把流量帶到 Pod）。

- [ ] **Step 1: 寫內容**，`node --test tests/levels.test.js` 通過（驗證器即是測試）。
- [ ] **Step 2: 自審技術正確性**：對照 kubernetes.io 的 Pod、Pod Lifecycle、Service 文件逐欄檢查 YAML 欄位名稱與 API 版本。
- [ ] **Step 3: git add，commit：`content: 第 5、6、9 關`**

---

### Task 10: DOM 接線、建置、手機驗證

**Files:**
- Create: `src/engine/game.js`
- Modify: `src/index.html`、`src/style.css`

**Interfaces:**
- `game.js`：讀 `LEVELS`、`BLUEPRINT`、`window.ASSETS`；建 `save = createSave(window.localStorage)`（取 `localStorage` 本身也要 try/catch）；維持 `state`，每次 `dispatch(action)` 後 `render(state)` 全量重繪 `#app`。
- 畫面：
  - home：標題、`零件 n/30`、`第 n 天`、關卡列表（已解鎖可點、未解鎖灰、M0 未實作的關卡顯示「尚未開放」）、藍圖按鈕、重置進度（二次確認 `confirm`）。
  - level：頂部 mini 藍圖（`renderBlueprint(..., {mini:true, focus})`）、卡片區、互動區（fill：YAML `<pre>` 空格為按鈕 + 字塊列；order：卡片列 + 上下移鍵；diagnose：`<pre>` 輸出 + 選項；connect：藍圖局部 + 兩段式點選）、底部「提交」。答錯：顯示 `bulborb` sprite + feedback 文字。
  - result：零件 sprite、星星（`flower_*` sprite）、`realWorld` 指令、「回首頁」。
  - blueprint 覆蓋層：全幅 SVG + `attachPanZoom` + 重置視角按鈕 + 點節點顯示 blurb/yaml/cmd 的底部抽屜。
- 每個畫面左下角有一隻對應顏色的皮克敏 idle 動畫（`mountSprite`）。

- [ ] **Step 1: 實作 `game.js` 與 CSS**。
- [ ] **Step 2: `python3 tools/build.py`，全部測試通過**：`npm test && python3 -m unittest discover -s tests -p '*.test.py' -v`。
- [ ] **Step 3: Playwright 驗證**（用本 session 的 `mcp__playwright__*` 工具開 `file:///home/mickjiang/projects/k8s_learn/dist/k8s-pikmin.html`）：視窗 360×740 完整走完第 5 關到 result 並截圖；開藍圖截圖；視窗 1280×800 截圖確認置中不拉伸。console 無錯誤。
- [ ] **Step 4: 檢查 `dist/k8s-pikmin.html` 大小 < 2 MB**。
- [ ] **Step 5: git add，commit：`feat: 遊戲畫面接線與 M0 單檔建置`**
- [ ] **Step 6: 回報使用者**：檔案路徑、三關試玩方式、請審稿的重點（文案、YAML）。
