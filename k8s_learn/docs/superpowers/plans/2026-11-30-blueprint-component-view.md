# 藍圖「叢集元件」分頁 實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 藍圖畫面新增「叢集元件」分頁（Control Plane＋Worker Node），與現有「資源物件」分頁切換。

**Architecture:** 新資料檔 `COMPONENTS` 沿用 `BLUEPRINT` 格式，由同一個 `renderBlueprint` 畫圖；renderer 新增 `mirrorOf` 群組畫 ghost 複本。flow 新增 `bpView` 狀態與 `SET_BP_VIEW` action；game.js 依 `bpView` 畫對應分頁，小地圖依關卡焦點選頁。

**Tech Stack:** 原生 JS（瀏覽器＋node --test）、Python 打包腳本 `tools/build.py`。

**Spec:** `docs/superpowers/specs/2026-11-30-blueprint-component-view-design.md`

## Global Constraints

- 元件節點 id：`user`、`apiserver`、`scheduler`、`ctrl-mgr`、`etcd`、`kubelet`、`runtime`、`kube-proxy`、`c-pod`；不得與 `BLUEPRINT` 節點 id 重複。
- 群組名稱：`Control Plane 指揮中心`、`Worker Node 1 作戰基地`、`Worker Node 2 作戰基地`。
- 解鎖：`c-pod` → `what-is-k8s`；`apiserver`、`scheduler`、`ctrl-mgr`、`etcd`、`kubelet`、`runtime`、`kube-proxy` → `components`；`user` → `kubectl-basics`。
- 連線：`user→apiserver` ref；`apiserver→scheduler`、`scheduler→apiserver`、`apiserver→ctrl-mgr`、`ctrl-mgr→apiserver`、`apiserver→etcd` ref；`apiserver→kubelet` ref；`kubelet→runtime` own；`runtime→c-pod` own；`kube-proxy→apiserver` ref。
- 節點欄位比照 `BLUEPRINT`：blurb 一句、yaml ≤ 15 行、cmd 一個真實指令。
- 預設分頁：`pod-basics` 未有星數 → `components`，否則 `objects`。

## Review Focus

- 從關卡小地圖點進藍圖：應開在該關焦點所在的分頁（元件關開元件頁）。
- 元件頁未解鎖節點點開抽屜：顯示「尚未解鎖」與解鎖關卡，不可報錯。
- 切換分頁後按「重置視角」：重置的是目前分頁的 SVG。
- 切換分頁後按「關閉」：回到原畫面（`returnScreen` 不被覆蓋）。
- ghost 複本不可點、不觸發抽屜。

---

### Task 1: renderer 支援 `mirrorOf` ghost 群組

**Files:**
- Modify: `src/engine/blueprint.js`（renderBlueprint 群組／ghost 區段）
- Test: `tests/blueprint.test.js`

**Interfaces:**
- Produces: Group 欄位 `mirrorOf?: string`。renderer 對每個帶 `mirrorOf` 的群組，把來源群組內所有節點以 `(g.x - src.x, g.y - src.y)` 平移，畫成 `<g class="ghost-node[ locked]" data-color=… style="pointer-events:none">`（六角形＋縮寫＋名稱，無 `data-node`、無 hit circle），並把來源群組內兩端都在來源群組的連線也平移畫成 `class="edge <kind> ghost"`。

- [ ] **Step 1: 寫失敗測試** `renderBlueprint: mirrorOf 群組畫出 ghost 複本，沒有 data-node`：小型 bp（群組 a、b `mirrorOf:'a'`，a 內兩節點一條 own 連線），斷言 SVG 含 2 個 `class="ghost-node`、ghost 內無 `data-node`、含 1 條 `class="edge own ghost`。
- [ ] **Step 2: 執行** `node --test tests/blueprint.test.js`，預期該測試 FAIL。
- [ ] **Step 3: 實作**；CSS 在 `src/style.css` 加 `svg.blueprint .ghost-node { opacity: 0.6; }`，locked 樣式比照 `.ghost-pod.locked`。
- [ ] **Step 4: 執行** `npm test`，預期全部 PASS。
- [ ] **Step 5: Commit** `feat: 藍圖 renderer 支援 mirrorOf ghost 群組`

### Task 2: `COMPONENTS` 資料與打包

**Files:**
- Create: `src/data/components.js`（匯出 `{ COMPONENTS }`，瀏覽器為全域 `COMPONENTS`）
- Modify: `tools/build.py` JS_ORDER（`data/blueprint.js` 之後加 `data/components.js`）
- Test: `tests/components.test.js`

**Interfaces:**
- Produces: `COMPONENTS = { width: 720, height, groups, nodes, edges, legend }`，格式同 `BLUEPRINT`；`podSlots: []`。群組 `cp`（Control Plane，style solid）、`worker-1`、`worker-2`（`mirrorOf: 'worker-1'`）。

- [ ] **Step 1: 寫失敗測試**（`tests/components.test.js`）：
  - 節點 id 集合等於 Global Constraints 的 9 個；與 `BLUEPRINT` 無交集。
  - 連線集合等於 Global Constraints 的 11 條（含 kind）。
  - 每個節點 unlockLevel 符合 Global Constraints；blurb／yaml／cmd 非空、yaml ≤ 15 行。
  - 節點中心距 ≥ 88；連線（經 `bpEdgeEnds`）距其他六角形與 worker-2 ghost 複本中心 ≥ 40。
  - `renderBlueprint(COMPONENTS, …)` 完整版含圖例文字、群組名稱 `Control Plane 指揮中心`。
- [ ] **Step 2: 執行** `node --test tests/components.test.js`，預期 FAIL（檔案不存在）。
- [ ] **Step 3: 建立資料檔**，座標以 scratchpad 的 `check.js` 檢查無穿線；更新 `tools/build.py`。
- [ ] **Step 4: 執行** `npm test` 與 `python3 tests/build.test.py`，預期 PASS。
- [ ] **Step 5: Commit** `feat: 新增叢集元件藍圖資料`

### Task 3: 分頁切換、小地圖選頁、抽屜查詢

**Files:**
- Modify: `src/engine/flow.js`（state 加 `bpView`；新 action）
- Modify: `src/engine/game.js`（藍圖畫面、小地圖、`NODE_BY_ID`、`showDrawer`、click 處理）
- Modify: `src/style.css`（分頁按鈕）
- Test: `tests/flow.test.js`

**Interfaces:**
- Produces: flow action `{ type: 'OPEN_BLUEPRINT', view?: 'components'|'objects' }`（有 view 就設 `bpView`）、`{ type: 'SET_BP_VIEW', view }`（只改 `bpView`，不動 `returnScreen`／`screen`）。initial state `bpView: null`（null 表示用預設）。
- game.js：`bpDefaultView()` 依 `pod-basics` 星數回傳預設；`viewOf(ids)` → ids 全在 COMPONENTS 回 `'components'`，否則 `'objects'`；`NODE_BY_ID` 合併兩份資料。小地圖按鈕帶 `data-view`，點擊時 dispatch `OPEN_BLUEPRINT` 帶該 view。分頁按鈕 `data-action="bp-view" data-view="…"`，切換後重新掛 `attachPanZoom`。

- [ ] **Step 1: 寫失敗測試**（flow.test.js）：
  - `SET_BP_VIEW` 只改 `bpView`，`screen`、`returnScreen` 不變。
  - `OPEN_BLUEPRINT` 帶 `view:'components'` → `bpView === 'components'`、`returnScreen` 為原畫面；不帶 view → `bpView` 不變。
- [ ] **Step 2: 執行** `node --test tests/flow.test.js`，預期 FAIL。
- [ ] **Step 3: 實作 flow 與 game.js、CSS。**
- [ ] **Step 4: 執行** `npm test`，預期 PASS。
- [ ] **Step 5: Commit** `feat: 藍圖分頁切換（叢集元件／資源物件）`

### Task 4: 第 1～4 關焦點改標元件、打包與實測

**Files:**
- Modify: `src/data/levels.js`（4 關的 `blueprintFocus`）
- Modify: `tests/levels.test.js:134-147`（nodeIds 改為兩份資料聯集；unlockLevel 檢查也涵蓋 COMPONENTS）
- Modify: `dist/k8s-pikmin.html`（重新打包）

- [ ] **Step 1: 改測試**：`blueprintFocus` 斷言 `what-is-k8s` 為 `['c-pod','apiserver']`、`components` 為 `['apiserver','scheduler','ctrl-mgr','etcd','kubelet']`、`kubectl-basics` 為 `['user','apiserver']`、`local-cluster` 為 `['apiserver','kubelet','runtime']`。
- [ ] **Step 2: 執行** `npm test`，預期 FAIL。
- [ ] **Step 3: 改 levels.js。**
- [ ] **Step 4: 執行** `npm test`、`python3 tools/build.py`、兩個 Python 測試，預期 PASS。
- [ ] **Step 5: 實測**：headless Chromium 截圖藍圖兩分頁、第 2 關小地圖；本機伺服器 `localhost:8765` 更新 dist。
- [ ] **Step 6: Commit** `feat: 第 1～4 關藍圖焦點改標叢集元件`
