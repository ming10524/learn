# 設計文件：皮克敏 × Kubernetes 通勤學習遊戲

- 日期：2026-10-24
- 狀態：已核准（2026-10-24）
- 專案目錄：`~/projects/k8s_learn`

## 1. 目的與動機

讓完全沒碰過 Kubernetes 的工程師，用通勤時間（每次 5～10 分鐘、單手、手機、無鍵盤、可能離線）把 Kubernetes 從概念學到「能自己從零部署一套服務」。

學習綱要以 iThome 2022 鐵人賽《Kubernetes 30 天》（MikeHsu0618/2022-ithelp）為骨架，內容更新為 2026 年主流作法。

用《皮克敏》（2001，GameCube）的故事包裝：歐利馬太空船墜毀，30 個零件散落，必須在 30 天內集齊才能回家。每一關 = 一天 = 撿回一個零件 = 學會一個 Kubernetes 主題。

## 2. 目標、非目標、反目標

### 目標
1. 玩完 30 關後，玩家能看懂並寫出一套最小可用的服務部署：Namespace、Deployment、Service、Gateway/HTTPRoute、ConfigMap、Secret、PVC、StatefulSet、HPA、RBAC。
2. 遊戲內永遠看得到「自己在整張架構圖的哪個位置」（藍圖畫面，見 §6）。
3. 單一 HTML 檔，傳到手機就能離線玩。
4. 美術（sprite）可由他人整包替換，不動遊戲邏輯。

### 非目標
- 不連真實叢集、不執行真的 kubectl。
- 不做帳號、排行榜、後端。
- 不做英文介面（文案全 zh-TW，YAML、物件名稱、指令保留英文）。
- 不做音效（第一版）。

### 反目標（做到這些就算失敗）
- 要求玩家在手機上打長指令或整段 YAML。
- 任何畫面需要網路（CDN、字型、圖片外連）。
- 使用任天堂的原始圖像、音樂或角色名稱的商標性使用。角色為「致敬風格」原創像素圖，遊戲內稱呼沿用「皮克敏」「歐利馬」作為故事引用。
- 教過時作法（Ingress NGINX、PodSecurityPolicy、Docker shim、Dashboard）當作主流。

## 3. 限制條件

- 平台：手機瀏覽器（iOS Safari、Android Chrome），直式，最小寬度 360px。桌機瀏覽器也要能開。
- 單一檔案：`dist/k8s-pikmin.html`，所有 CSS、JS、圖片（data URI）內嵌。目標 ≤ 2 MB。
- 零相依：純 HTML/CSS/JS，不用框架、不用 CDN。
- 離線：以 `file://` 直接開啟也要能玩（因此不能用 fetch 讀外部 JSON、不能用 Service Worker）。
- 進度存 `localStorage`，讀寫一律 try/catch，失敗時仍可玩（只是不存檔）。
- 觸控目標 ≥ 44×44 px，不依賴 hover，支援 `safe-area-inset`。
- 字型只用系統字型。

## 4. 故事與角色對應

| 遊戲 | Kubernetes | 備註 |
|---|---|---|
| 歐利馬（玩家） | kubectl / 操作者 | 吹口哨 = `kubectl apply` |
| 皮克敏 | Pod | 一隻皮克敏 = 一個 Pod |
| 紅皮克敏 | 運算類：Pod、Probe、資源、排程 | |
| 黃皮克敏 | 網路類：Service、Gateway、HTTPRoute、Namespace | |
| 藍皮克敏 | 儲存／設定類：Volume、ConfigMap、Secret、PVC/PV、StatefulSet | |
| 洋蔥（Onion） | Deployment / ReplicaSet | 洋蔥裡的數量 = replicas |
| 太空船零件 | 每關的學習主題 | 30 個 |
| 太空船藍圖 | 架構拓撲圖 | 見 §6 |
| 紅章魚蟲（敵人） | 事故：CrashLoopBackOff、OOMKilled、ImagePullBackOff、Pending | 答錯時出現 |
| 日落 | 關卡計時 | 只影響星星數，不會失敗 |
| 五個區域 | 五個章節 | 衝擊地點、希望之森、森之臍、遙遠的泉水、最終試煉 |

## 5. 關卡表（30 關）

每關一個零件。「原綱要」欄標示對應的 iThome Day；「2026 調整」欄說明剔除或改寫理由。

### 區域一：衝擊地點（概念）
| # | 主題 | 互動 | 原綱要 | 2026 調整 |
|---|---|---|---|---|
| 1 | 什麼是 Kubernetes：容器、Pod、編排 | 配對 | Day 2 | |
| 2 | 叢集元件：api-server、etcd、scheduler、controller-manager、kubelet、kube-proxy、containerd | 點選放到正確位置 | Day 3 | 執行階段固定為 containerd，不提 Docker shim |
| 3 | kubectl 基本功：kubeconfig、context、get/describe/logs/apply/delete、`-n` | 指令填空 | Day 11、Day 28（context 部分） | |
| 4 | 本機叢集：kind / minikube / k3d 選一個 | 資訊卡 + 小測驗 | Day 4 | 剔除 Docker Desktop on Mac 教學，改為工具總覽 |

Day 5 Dashboard：剔除（手機上無法操作，且已非主流）。

### 區域二：希望之森（核心物件）
| # | 主題 | 互動 | 原綱要 | 2026 調整 |
|---|---|---|---|---|
| 5 | Pod 最小 YAML：apiVersion/kind/metadata/spec/containers/image/ports | YAML 填空 | Day 6 | |
| 6 | Pod 生命週期與狀態：Pending/Running/Succeeded/Failed、CrashLoopBackOff、ImagePullBackOff | 事件排序 + 診斷 | Day 10 | |
| 7 | Probe：startup/readiness/liveness | YAML 填空 + 診斷 | 新增（原 Day 10 有提） | |
| 8 | Deployment 與 ReplicaSet：replicas、labels/selector 配對 | 洋蔥拉桿 + 連線 | Day 8 | |
| 9 | Service：ClusterIP/NodePort/LoadBalancer、selector、port/targetPort | 藍圖連線 | Day 7 | |
| 10 | Gateway API：GatewayClass/Gateway/HTTPRoute；Ingress 當「舊零件」提一句 | 藍圖連線 | Day 9 | 以 Gateway API 取代 Ingress 為主軸 |
| 11 | Namespace 與 Label：分類與隔離 | 分類 | Day 22 | 從資源章節提前，因 §30 總關需要 |
| 12 | 多容器 Pod：initContainers、native sidecar（`restartPolicy: Always`） | YAML 填空 | 新增 | sidecar 已 GA |

### 區域三：森之臍（部署策略）
| # | 主題 | 互動 | 原綱要 | 2026 調整 |
|---|---|---|---|---|
| 13 | 部署策略總覽：Recreate vs RollingUpdate | 配對 | Day 12 | |
| 14 | RollingUpdate 參數：maxSurge/maxUnavailable；`rollout status/undo` | 拉桿 + 事件排序 | Day 13 | |
| 15 | Blue/Green：兩組 Deployment，切換 Service selector 或 HTTPRoute backendRefs | 藍圖連線 | Day 14 | |
| 16 | Canary：HTTPRoute `backendRefs[].weight` | 拉桿 | Day 15 | 原文用 Ingress annotation，改為 Gateway API 權重 |

### 區域四：遙遠的泉水（儲存與資源）
| # | 主題 | 互動 | 原綱要 | 2026 調整 |
|---|---|---|---|---|
| 17 | Volume 概念與 emptyDir | YAML 填空 | Day 16、17 | 合併 |
| 18 | ConfigMap：env 與 volume 兩種掛法 | YAML 填空 | Day 18 | |
| 19 | Secret：base64 不是加密、stringData；外部 secret 工具提一句 | YAML 填空 + 是非 | Day 19 | |
| 20 | PV / PVC / StorageClass：動態供應、accessModes | 藍圖連線 | Day 20 | |
| 21 | StatefulSet：穩定名稱、volumeClaimTemplates、headless Service | 藍圖連線 | 新增 | 總關的資料庫需要 |
| 22 | requests / limits、QoS class、OOMKilled | 拉桿 + 診斷 | Day 21 | |
| 23 | LimitRange 與 ResourceQuota | 拉桿 | Day 23 | 補 ResourceQuota |
| 24 | Metrics Server 與 `kubectl top` | 資訊卡 + 診斷 | Day 24 | |
| 25 | HPA：`autoscaling/v2`、目標 CPU、behavior | 拉桿 | Day 25、26 | 合併 |
| 26 | VPA 簡介；in-place Pod resize 提一句 | 資訊卡 + 小測驗 | Day 27 | |

### 區域五：最終試煉（安全與總關）
| # | 主題 | 互動 | 原綱要 | 2026 調整 |
|---|---|---|---|---|
| 27 | RBAC：ServiceAccount、Role、RoleBinding、ClusterRole | 連線 | Day 29 | |
| 28 | Pod Security Admission（baseline/restricted labels）與 securityContext | YAML 填空 | 新增 | 取代 PSP |
| 29 | Helm 與 Kustomize：為何不手動 apply 30 個檔 | 配對 | 新增 | |
| 30 | 總關：從零部署一套服務（web + api + db）| 藍圖自由建構 | 全部 | |

Day 30「之後學什麼」：改為破關後的結尾字幕（Operator/CRD、GitOps、Observability、Service Mesh 各一句）。

## 6. 藍圖畫面（架構拓撲圖）

這是遊戲最重要的常駐畫面，風格比照 Kubernetes 官方圖示：六角／七角形圖示 + 縮寫，圈圈套圈圈表示包含關係。

### 版面（直式，由外到內）
- 最外層虛線框：`cluster`
- 內層淺色框：`Namespace`（總關只有一個：`shop`，web、api、db 都放在裡面）
- Namespace 內 1～3 個實線框：`Node`；Node 裡面站著皮克敏 = Pod
- cluster 外左側：Internet / Load balancer、Helm；外右側：外部儲存（StorageClass 對接）

### 節點清單（縮寫）
pod、deploy、rs、sts、svc、gw、route、ns、cm、secret、pvc、pv、sc、hpa、sa、role、rb、limitrange、quota、metrics

### 連線語意
- 實線箭頭 = 控制／擁有：deploy → rs → pod；sts → pod；pvc ↔ pv ← sc；hpa → deploy
- 虛線箭頭 = 流量或參照：Internet → gw → route → svc → pod；cm / secret → pod；sa → pod；role ← rb → sa

### 行為
- 未解鎖節點：灰色剪影，不可點。
- 已解鎖節點：亮色，點開顯示「一句話解釋」+「最小 YAML（≤ 15 行）」+「對應的 kubectl 指令」。
- 每關開場：藍圖縮小版置於畫面上方，**高亮本關節點與其連線**。
- 手機操作：雙指縮放、單指拖曳；提供「重置視角」按鈕。
- 實作：SVG，節點座標與連線寫在資料檔，不手刻。

### 總關（第 30 關）用法
**引導式建構**（使用者決定）：總關是一串固定順序的步驟（約 12～15 步），每步歐利馬提示「現在要做什麼」，玩家在藍圖上做出對應動作（點 Namespace 建立、點 Node 放皮克敏並設 replicas、點兩節點拉線接 svc → route → gw、幫 db 掛 sts + pvc、設 HPA 與 RBAC）。每步只接受預期動作，但畫面上提供 2～3 個誘答選項（例如錯的節點、錯的 selector）。每一步完成後系統顯示對應的 YAML 片段並累積成完整 manifest。做錯會冒出紅章魚蟲，點它看錯誤訊息（模擬 `kubectl describe` 的 Events）。不做自由建構與規則引擎。全部接對後太空船起飛，進結尾。

## 7. 互動類型

| 代號 | 名稱 | 操作 | 用在 |
|---|---|---|---|
| A | YAML 填空 | 空格處點選下方「字塊」填入；字塊含 2～3 個誘答 | 5、7、12、17、18、19、28 |
| B | 事件排序 | 點選卡片依序排列，或上下移動 | 6、14 |
| C | 藍圖連線 | 在藍圖上先點起點再點終點拉線；錯線變紅 | 8、9、10、15、20、21、27、30 |
| D | 拉桿 | 滑桿調 replicas / requests / weight，右側即時顯示洋蔥內皮克敏數量或狀態 | 8、14、16、22、23、25 |
| E | 診斷 | 顯示模擬的 `kubectl get` / `describe` / `logs` 輸出，選出原因與修法 | 6、7、22、24 |
| F | 配對／分類 | 先點名詞再點目標桶（兩段式點選） | 1、2、11、13、29 |
| G | 資訊卡 + 小測驗 | 3～5 張卡片後 2～3 題單選 | 4、24、26 |

每關結構固定：**劇情卡（1～2 張）→ 教學卡（2～4 張）→ 互動（1～3 題）→ 撿到零件 → 藍圖亮起**。

## 8. 進度、計分、存檔

- 每關撿回一個零件；首頁顯示「零件 n/30」與「第 n 天」。
- 星星：每關 1～3 顆。答錯 0 次 = 3 顆；1～2 次 = 2 顆；≥ 3 次 = 1 顆。日落計時只是畫面氣氛，不扣星。
- 關卡順序：必須依序解鎖（學習有先後）；已過關可自由重玩。
- 存檔：`localStorage` key `k8s-pikmin`，內容 `{ version: 1, stars: { "<levelId>": n }, lastLevel }`。`unlocked` 不存，由 stars 推算（最後一個有星的關卡 + 1）。關卡以穩定的字串 id（如 `pod-basics`）識別，不用序號，日後增刪或調換順序不需遷移；讀到 `version` 不符或格式錯誤時視為無存檔。重玩時星星只取歷史最高，答錯次數每次重新計算。「重置進度」只清這一個 key（需二次確認）。
- 無失敗狀態：答錯只會跳出紅章魚蟲與提示，可一直重試。

## 9. 美術資產契約（給 Codex 替換用）

- 所有像素圖集中在一張 sprite sheet PNG（data URI）+ 一份 manifest，兩者放在 `src/assets/`，由建置腳本內嵌。
- Manifest 格式：`{ "<name>": { "w", "h", "fps", "states": { "<state>": { "x", "y", "frames" } } } }`。每個 state 的格子在 sheet 上水平排列，從 `(x, y)` 起算 `frames` 格。名稱、state 名稱、尺寸是契約；換圖時只能換像素內容，不能改名稱與尺寸。
- 必要 sprite 與尺寸（第一版，像素單位）：
  - `pikmin_red` / `pikmin_yellow` / `pikmin_blue`：24×24，狀態 idle(2)、walk(2)、carry(2)、pluck(3)
  - `olimar`：24×32，idle(2)、whistle(2)
  - `onion_red` / `onion_yellow` / `onion_blue`：48×48，1 格
  - `bulborb`：40×32，idle(2)、bite(2)
  - `ship_part`：16×16，共 30 格（各關不同零件，可用同一張輪替）
  - `flower_leaf` / `flower_bud` / `flower_bloom`：12×12，對應 1～3 星
  - `blueprint` / `sunset`：16×16，介紹頁角色表用（藍圖、日落）
  - `ship`：64×48，broken(1)、complete(1)
- 背景：五個區域各一張 360×200 的像素背景，名稱 `bg_1`～`bg_5`，第一版用純色漸層 + 簡單地面即可，由 Codex 替換。
- 藍圖節點圖示：不是像素圖，是 SVG 內嵌 symbol（六角形 + 縮寫），顏色用 CSS 變數，與 sprite 契約分開。
- 第一版 sprite 由建置工具 `tools/gen_sprites.py`（純 python3，不依賴 PIL）程式化產生，確保看起來「像素風、整齊」而非手繪。

## 10. 程式結構

```
k8s_learn/
├── src/
│   ├── index.html          # 骨架
│   ├── style.css
│   ├── data/levels.js      # 30 關的文案、題目、答案（純資料）
│   ├── data/blueprint.js   # 藍圖節點、座標、連線、每關高亮（純資料）
│   ├── engine/game.js      # 狀態機：首頁 → 關卡 → 結算
│   ├── engine/interactions.js  # 互動 A～G
│   ├── engine/blueprint.js # SVG 繪製、縮放拖曳、高亮
│   ├── engine/sprites.js   # sprite 動畫播放
│   └── assets/             # sprites.png、sprites.json、bg_*.png
├── tools/
│   ├── gen_sprites.py      # 產生第一版像素圖
│   └── build.py            # 內嵌所有東西 → dist/k8s-pikmin.html
├── dist/k8s-pikmin.html    # 交付物
├── tests/                  # 資料驗證：每關答案存在於字塊、藍圖連線的節點存在、manifest 尺寸正確
└── docs/superpowers/specs/
```

- 遊戲邏輯與資料嚴格分離：新增或修改關卡只改 `data/`。
- 測試以 node 執行（純資料檢查 + 互動判題函式的單元測試），不需瀏覽器。
- 開發時可直接用瀏覽器開 `src/index.html`（`<script>` 依序載入）；交付時跑 `build.py`。

## 11. 內容撰寫準則

- 文案 zh-TW，台灣用語；YAML、物件名稱、kubectl 指令、錯誤訊息保留英文。
- 每張教學卡 ≤ 80 字；每段 YAML ≤ 15 行；每關互動 ≤ 3 題；一關目標 3～5 分鐘。
- YAML 一律用目前穩定 API：`apps/v1`、`autoscaling/v2`、`gateway.networking.k8s.io/v1`、`rbac.authorization.k8s.io/v1`。
- 每關結尾給一行「真實世界指令」（例如 `kubectl rollout undo deploy/web`），供玩家回到電腦時練習。

## 12. 交付里程碑與審稿檢查點（使用者決定）

| 里程碑 | 內容 | 驗收 |
|---|---|---|
| M0 垂直切片 | 引擎骨架、藍圖畫面、sprite 產生器、建置腳本、**第 5、6、9 關**（涵蓋互動 A、B、E、C） | 使用者在手機上試玩並**審稿文案與 YAML**；通過後才量產 |
| M1 區域一 | 第 1～4 關 + 首頁 + 存檔 | 手機試玩 |
| M2 區域二 | 第 7、8、10、11、12 關 | 手機試玩 |
| M3 區域三 | 第 13～16 關 | 手機試玩 |
| M4 區域四 | 第 17～26 關 | 手機試玩 |
| M5 區域五 | 第 27～29 關 + 總關 + 結尾字幕 | 手機試玩、全程通關 |

每個里程碑交付可玩的 `dist/k8s-pikmin.html`；未解鎖的區域在首頁顯示「尚未開放」。

## 13. 已決定事項（使用者）

- 使用對象：本人與同事，通勤時手機單手玩。
- 交付：單一 HTML 檔，各自傳到手機開。
- 學習目標：能從零部署一套服務。
- 美術：像素風，第一版程式產生，之後由 Codex 替換人物與背景；sprite 契約固定。
- 藍圖：拓撲圖（包含關係 + 箭頭），風格比照 Kubernetes 官方圖示；遊戲內常駐可看。
- 文案中文、YAML 與物件名稱英文。
- 綱要以 iThome 30 天為骨架，過時內容剔除或改寫為 2026 作法。
- 總關採引導式建構，不做自由建構。
- 先做 3 關垂直切片交使用者審稿，再量產。
- 分里程碑交付（§12）。

## 14. 我的判斷（使用者未指定，可推翻）

- 純 vanilla JS，不用框架：單檔、零相依、離線最省事。
- 關卡強制依序解鎖。
- 無音效、無失敗狀態、無時間懲罰。
- Namespace 從資源章節提前到第 11 關。
- 新增 StatefulSet、Sidecar、PSA、Helm/Kustomize 四關，剔除 Docker Desktop 與 Dashboard 兩關，合併 Volume 概念+emptyDir、HPA 概念+HPA，使總數維持 30。
- 總關服務形狀固定為 web（Deployment）+ api（Deployment + ConfigMap + Secret）+ db（StatefulSet + PVC），對外走 Gateway/HTTPRoute。

## 15. 留給施工者決定

- 像素圖的具體造型、配色細節（符合 §9 尺寸即可）。
- 每關具體題目、誘答字塊、劇情對白。
- SVG 縮放拖曳的實作方式。
- 動畫幀率與過場效果。
- 建置腳本的細節（只要產出符合 §3 的單檔）。

## 16. 操作與呈現的固定規則（我的判斷）

- 全遊戲不使用 HTML5 drag-and-drop，所有「拖」一律是兩段式點選（先點來源、再點目標），用 pointer events；只有藍圖的平移縮放用手勢。
- 像素圖以整數倍放大、`image-rendering: pixelated`；遊戲畫布固定邏輯寬度 360px，桌機置中顯示，不拉伸。
- 互動 C 的判定模型：每關在 `data/levels.js` 定義允許的連線白名單 `(from, to, kind)`，另可宣告簡單規則檢查（例如 `selector` 與 `labels` 相等、`targetPort` 等於 container port）。不做完整 Kubernetes 語意模擬。
