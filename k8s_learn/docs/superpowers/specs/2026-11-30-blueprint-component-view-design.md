# 藍圖新增「叢集元件」分頁 設計

日期：2026-11-30

## 目的

第 2～4 關教 API Server、etcd、scheduler、kubelet、kube-proxy，藍圖卻沒有這些元件，這幾關的 `blueprintFocus` 只能標 `pod`。
本次在藍圖新增一頁「叢集元件」，照使用者提供的參考圖畫：上方 Control Plane 指揮中心，下方 Worker Node 作戰基地。
原本的資源物件藍圖保留為另一頁「資源物件」。

## 目標

- 藍圖畫面加切換鈕：`[ 叢集元件 | 資源物件 ]`。
- 「叢集元件」頁照參考圖的分層：
  - 頂端：玩家／管理者（kubectl），在叢集外。
  - Control Plane 指揮中心：API Server、Scheduler、Controller Manager、etcd。
  - Worker Node 1、2 作戰基地：kubelet → Container Runtime → Pod，另有 kube-proxy。
- 第 1～4 關的 `blueprintFocus` 改標對應元件；關卡畫面的小地圖顯示該關焦點所在的那一頁。
- 每個元件可點，抽屜顯示說明、設定範例、指令，與現有零件一致。

## 不做

- 不把兩頁合成一張圖（使用者選了分頁做法 A）。
- 不改「資源物件」頁的版面（上一版剛修好）。
- 不新增連線題；第 1～4 關沒有 connect 題，不需要。
- 不畫 cloud-controller-manager（參考圖沒有，關卡也沒教）。

## 做法比較

- **A. 分兩頁，用切換鈕（採用）**：兩張圖各自清楚，前 4 關有元件可標，資源物件頁不用重排。代價是多一個切換鈕。
- B. 合成一張圖：一張看完整個系統，但零件約 30 個，手機太擠，且資源物件頁要整個重排。使用者未採用。

## 設計

### 資料

- 新檔 `src/data/components.js`，匯出 `COMPONENTS`，格式與 `BLUEPRINT` 相同（width、height、groups、nodes、edges、legend），沿用 `renderBlueprint` 畫圖。
- 元件節點 id 與資源物件頁不重複，例如 `apiserver`、`scheduler`、`ctrl-mgr`、`etcd`、`kubelet`、`runtime`、`kube-proxy`、`user`、`c-pod`。抽屜用合併後的 id 表查詢。
- Worker Node 2 的元件畫成 ghost 複本（不可點），做法比照現有 ghost pod：群組加 `mirrorOf: 'worker-1'`，renderer 把來源群組的節點平移複製一份。
- 連線（`own` 實線＝建立／控制，`ref` 虛線＝流量或引用）：
  - `user → apiserver`（ref）
  - `apiserver ↔ scheduler`、`apiserver ↔ ctrl-mgr`、`apiserver → etcd`（ref，API Server 是唯一讀寫 etcd 的元件）
  - `apiserver → kubelet`（ref）
  - `kubelet → runtime`（own）、`runtime → c-pod`（own）
  - `kube-proxy → apiserver`（ref，kube-proxy 監看 Service 變化）
- 解鎖：Control Plane 四個元件與 Node 上三個元件在第 2 關 `components`；`user`（kubectl）在第 3 關 `kubectl-basics`；`c-pod` 在第 1 關 `what-is-k8s`。

### 畫面

- 藍圖畫面標題列下加兩個分頁按鈕。目前分頁存在畫面狀態，不寫入存檔。
- 預設分頁：玩家還沒過第 5 關 `pod-basics` 時預設「叢集元件」，之後預設「資源物件」。
- 關卡小地圖：該關 `blueprintFocus` 全部屬於元件頁時，畫元件頁，否則畫資源物件頁。
- 兩頁都有圖例，元件頁的圖例改寫：藍框＝Control Plane、綠框＝Worker Node 等。

### 關卡焦點調整

| 關卡 | 原焦點 | 新焦點 |
|---|---|---|
| 1 什麼是 Kubernetes | pod | c-pod、apiserver |
| 2 叢集元件 | pod | apiserver、scheduler、ctrl-mgr、etcd、kubelet |
| 3 kubectl 與 context | pod | user、apiserver |
| 4 本機叢集 | pod | apiserver、kubelet、runtime |

### 測試

- `COMPONENTS` 節點 id 與 `BLUEPRINT` 不重複；所有連線端點存在。
- 連線不穿過其他節點（沿用資源物件頁的檢查，含 ghost 複本）。
- `mirrorOf` 群組畫出 ghost 複本，且沒有 `data-node`。
- 關卡 `blueprintFocus` 的 id 存在於兩頁其中一頁。
- flow：切換分頁不影響 `returnScreen`。

## 留給實作者決定

- 元件頁的實際座標與 viewBox 高度（以不穿線、手機可讀為準）。
- 各元件的說明文字、設定範例、指令內容（風格比照現有零件：一句話說明、≤ 15 行範例、一個真實指令）。
- 分頁按鈕的樣式。
