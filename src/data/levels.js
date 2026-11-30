// Level = { id: string, order: number, area: 1|2|3|4|5, title: string, color: 'red'|'yellow'|'blue',
//   partName: string, blueprintFocus: string[],   // 本關高亮的藍圖節點 id
//   story: string[],                              // 劇情卡，每張 ≤ 80 字
//   teach: { text: string, yaml?: string }[],     // 教學卡
//   tasks: Task[],                                // 1~3 題；final 關卡 1~15 題
//   final?: boolean,                              // 總關：結算畫面按「起飛」進結尾
//   realWorld: string }                           // 一行真實指令
// Task = TaskBody & {
//   explain: string,       // 必填：答對後顯示的說明卡（教學重點），≤ 120 字
//   hint?: string,         // 選填：答錯時的提示，≤ 80 字，不可直接說出答案
//   yamlSnippet?: string } // 選填（總關用）：答對後附加到「已部署 manifest」面板，≤ 15 行
// TaskBody =
//   { type:'fill', prompt, yaml: string /* 以 ___1___ 標空格 */, chips: string[], answer: string[] /* 依空格序 */ }
// | { type:'order', prompt, items: string[], answer: number[] /* items 的正確索引順序 */ }
// | { type:'diagnose', prompt, output?: string /* 模擬 kubectl 輸出；省略＝純小測驗 */, options: string[], answer: number }
// | { type:'connect', prompt, nodes: string[] /* 藍圖節點 id */, edges: {from,to,kind:'own'|'ref'}[] /* 正解 */,
//     rules?: Rule[], ctx?: { [path: string]: string } /* rules 比對用的靜態值，例如 {'svc.selector.app':'web'} */ }
// | { type:'match', prompt, items: string[], buckets: string[] /* ≥ 2 */, answer: number[] /* 每個 item 的桶索引 */ }
// | { type:'slider', prompt, label: string, min: number, max: number, step: number, unit?: string,
//     answer: number | { min: number, max: number } /* 數字相等或落在區間（含端點）；須在 min..max 且對齊 step */,
//     scene?: 'onion' /* 洋蔥旁顯示 value 隻皮克敏 */ | 'bar' /* 長條 */ }
// Rule = { kind:'equal', a: string, b: string, message: string }   // 例如 selector 與 labels
const LEVELS = [
  {
    id: 'what-is-k8s',
    order: 1,
    area: 1,
    title: '什麼是 Kubernetes',
    color: 'red',
    partName: '雷達',
    blueprintFocus: ['c-pod', 'apiserver'],
    story: [
      '歐利馬的太空船撞上一顆陌生星球，零件散落一地。',
      '他聽說這裡有一群會聽指揮的小生物：皮克敏。要找回雷達，得先懂指揮牠們的規則：Kubernetes。',
    ],
    teach: [
      {
        text: '映像檔把程式和它需要的檔案打包在一起；容器就是映像檔跑起來的樣子，搬到哪台機器跑都一樣。',
      },
      {
        text: 'Kubernetes 不直接管單一容器，而是管 Pod。Pod 是最小的部署單位，裡面放一個或多個容器。',
      },
      {
        text: 'Node 是實際跑 Pod 的機器，可以是實體機或虛擬機。Control Plane 加上一群 Node，就是一座叢集。',
      },
      {
        text: '你寫下「想要的狀態」，例如要 3 個 Pod。Kubernetes 會一直比對實際狀態，不一樣就自動修正。',
      },
    ],
    tasks: [
      {
        type: 'match',
        prompt: '把每個名詞放到對的定義。',
        items: ['容器', 'Pod', 'Node', '叢集'],
        buckets: ['實際跑 Pod 的機器', 'Control Plane 加上一群 Node', '最小部署單位，包一個或多個容器', '打包好的程式與執行環境'],
        answer: [3, 2, 0, 1],
        explain: '由小到大：容器裝在 Pod 裡，Pod 跑在 Node 上，Node 加上 Control Plane 組成叢集。Kubernetes 排程的單位是 Pod，不是單一容器。',
        hint: '想像一層一層包起來：誰裝在誰裡面？',
      },
      {
        type: 'diagnose',
        prompt: '用 docker run 也能跑容器。為什麼還需要 Kubernetes 這種編排工具？',
        options: [
          '它讓單一容器跑得比較快',
          '它持續維持想要的狀態：容器掛了重建、工作分散到多台機器',
          '它取代映像檔，程式不用再打包',
          '它只能在雲端上使用',
        ],
        answer: 1,
        explain: '編排的核心是宣告式：你說要 3 個副本，控制器會持續比對並修正。容器掛了自動重建、機器壞了換地方跑，不用人半夜起床處理。',
        hint: '想想十台機器、上百個容器時，誰來處理「有東西壞掉」？',
      },
    ],
    realWorld: 'kubectl get nodes',
  },
  {
    id: 'components',
    order: 2,
    area: 1,
    title: '叢集元件',
    color: 'red',
    partName: '控制面板',
    blueprintFocus: ['apiserver', 'scheduler', 'ctrl-mgr', 'etcd', 'kubelet'],
    story: [
      '太空船的控制面板亮了起來，上面畫著整座叢集的分工圖。',
      '指揮中心叫 Control Plane，前線工地叫 Node。歐利馬得先搞懂誰負責什麼。',
    ],
    teach: [
      {
        text: 'Control Plane 是叢集的大腦。kube-apiserver 是唯一的入口；etcd 存放叢集的所有狀態資料。',
      },
      {
        text: 'kube-scheduler 幫新 Pod 挑 Node；kube-controller-manager 執行各種控制器，把實際狀態拉回想要的狀態。',
      },
      {
        text: '每個 Node 上有 kubelet 照顧 Pod、kube-proxy 維護 Service 的網路規則，容器執行階段用 containerd。',
      },
      {
        text: 'Control Plane 元件不在本遊戲的藍圖裡。藍圖畫的是你部署到叢集裡的物件，例如 Pod。',
      },
    ],
    tasks: [
      {
        type: 'match',
        prompt: '把每個元件放到它工作的位置。',
        items: ['kubelet', 'etcd', 'kube-proxy', 'kube-scheduler', 'containerd', 'kube-apiserver', 'kube-controller-manager'],
        buckets: ['Control Plane', 'Node'],
        answer: [1, 0, 1, 0, 1, 0, 0],
        explain: 'Control Plane 負責做決定與保存狀態；Node 負責把容器真的跑起來。kubelet 透過 CRI 呼叫 containerd 拉映像檔、啟動容器。',
        hint: '問自己：這個元件是在「做決定、記帳」，還是「在機器上動手做事」？',
      },
      {
        type: 'diagnose',
        prompt: '新的皮克敏（Pod）剛建立，還沒決定去哪個 Node。誰幫它挑 Node？',
        options: ['kube-scheduler', 'kubelet', 'etcd', 'kube-proxy'],
        answer: 0,
        explain: 'scheduler 只負責決定：挑好 Node 後透過 kube-apiserver 把結果寫進 Pod 的 nodeName。真正啟動容器的是那個 Node 上的 kubelet。',
        hint: '分清「做決定」和「動手做」：挑位置屬於哪一種？',
      },
      {
        type: 'diagnose',
        prompt: '歐利馬用 kubectl 下指令。這個請求第一站送到哪個元件？',
        options: ['kube-apiserver', 'etcd', 'kube-scheduler', '目標 Node 上的 kubelet'],
        answer: 0,
        explain: 'kubectl 只跟 kube-apiserver 溝通。apiserver 驗證請求後把資料存進 etcd；其他元件也都透過 apiserver 讀寫，不直接碰 etcd。',
        hint: '叢集只有一個正門，所有人都從那裡進出。',
      },
    ],
    realWorld: 'kubectl get pods -n kube-system',
  },
  {
    id: 'kubectl-basics',
    order: 3,
    area: 1,
    title: 'kubectl 與 context',
    color: 'red',
    partName: '通訊天線',
    blueprintFocus: ['user', 'apiserver'],
    story: [
      '歐利馬撿到一支遙控器，一按下去皮克敏就有回應。這支遙控器就是 kubectl。',
      '通訊天線就在前方。遙控器能切換頻道，對不同叢集下指令，按錯頻道可就糟了！',
    ],
    teach: [
      {
        text: 'kubectl 讀 kubeconfig（預設 ~/.kube/config）找到叢集位址與憑證。一份 kubeconfig 可以放好幾個 context。',
      },
      {
        text: 'context 把叢集、使用者、預設 namespace 綁在一起。kubectl config get-contexts 列出全部，標 * 的是目前使用的。',
      },
      {
        text: '常用動詞：get 列出、describe 看細節與 Events、logs 看容器輸出、apply -f 套用 YAML、delete 刪除。',
      },
      {
        text: '物件分散在不同 namespace。加 -n <namespace> 指定範圍；不加就用 context 設定的預設 namespace。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '切到正式環境 prod-tw，列出 namespace shop 的 Pod。',
        yaml: '$ kubectl config get-contexts\nCURRENT   NAME       CLUSTER    AUTHINFO   NAMESPACE\n*         kind-dev   kind-dev   kind-dev\n          prod-tw    prod-tw    admin      shop\n\n$ kubectl config ___1___ prod-tw\n$ kubectl get pods -n ___2___',
        chips: ['use-context', 'set-context', 'get-contexts', 'shop', 'default'],
        answer: ['use-context', 'shop'],
        explain: 'use-context 改的是 kubeconfig 的 current-context，之後每個指令都打到 prod-tw。set-context 只修改 context 內容，不會切換。下指令前先確認 context，避免誤動正式環境。',
        hint: '一個指令是「切換」，一個是「修改」，一個是「列出」。',
      },
      {
        type: 'fill',
        prompt: '皮克敏裡的容器剛重啟過。看它「上一次」當掉前的 log。',
        yaml: '$ kubectl get pods -n shop\nNAME                   READY   STATUS    RESTARTS      AGE\napi-7d9f8c6b5d-x2k4p   1/1     Running   3 (40s ago)   10m\n\n$ kubectl logs ___1___ -n shop ___2___',
        chips: ['api-7d9f8c6b5d-x2k4p', 'api', '--previous', '--follow', '--all-containers'],
        answer: ['api-7d9f8c6b5d-x2k4p', '--previous'],
        explain: 'logs 要給完整 Pod 名稱，或 deploy/api 這種「類型/名稱」。--previous 讀上一個已結束容器的 log；新容器剛啟動，通常還看不到當掉的原因。',
        hint: 'RESTARTS 不是 0，代表現在的容器是新的。你要看的是哪一個容器？',
      },
      {
        type: 'diagnose',
        prompt: 'Pod 卡在 Pending，kubectl logs 什麼都印不出來。下一步該用哪個指令？',
        options: ['kubectl describe pod，看 Events', 'kubectl logs --previous', 'kubectl delete pod 再重建', 'kubectl apply -f 同一份 YAML'],
        answer: 0,
        explain: 'Pending 時容器還沒啟動，沒有 log 可看。describe 會列出 Events，例如 FailedScheduling。記法：logs 是容器自己說的話，describe 是 Kubernetes 替它寫的紀錄。',
        hint: '容器還沒跑起來，誰會替它留下紀錄？',
      },
    ],
    realWorld: 'kubectl config get-contexts',
  },
  {
    id: 'local-cluster',
    order: 4,
    area: 1,
    title: '本機叢集',
    color: 'red',
    partName: '起落架',
    blueprintFocus: ['apiserver', 'kubelet', 'runtime'],
    story: [
      '想練習指揮皮克敏，又不想碰正式環境？歐利馬決定先在自己的電腦上蓋一座迷你叢集。',
      '三位工匠推薦 kind、minikube、k3d。挑一個順手的，練熟了再去扛起落架！',
    ],
    teach: [
      {
        text: 'kind 是 Kubernetes IN Docker：每個 Node 是一個容器。它主要為測試 Kubernetes 本身而設計，也適合本機開發與 CI。',
      },
      {
        text: 'minikube 可用 VM 或容器當 driver 跑本機叢集，內建 addons（例如 metrics-server）與 dashboard，適合學習。',
      },
      {
        text: 'k3d 把輕量發行版 k3s 跑在 Docker 容器裡，資源吃得少，建立很快。',
      },
      {
        text: '不一定要 Docker Desktop：Linux 的 Docker Engine 就能跑 kind 與 k3d；minikube 也能用 VM driver。',
      },
    ],
    tasks: [
      {
        type: 'diagnose',
        prompt: '哪個工具主要為測試 Kubernetes 本身而設計，而且每個 Node 都是一個容器？',
        options: ['kind', 'minikube', 'k3d', 'Docker Desktop 內建的 Kubernetes'],
        answer: 0,
        explain: 'kind 用容器模擬 Node，kind create cluster 一行就建好，設定檔還能宣告多個 Node。k3d 也用容器當 Node，但它跑的是 k3s 發行版。',
        hint: '比較每個工具的「設計初衷」：誰是給 Kubernetes 開發者自己用的？',
      },
      {
        type: 'diagnose',
        prompt: '同事說：「沒有 Docker Desktop 就不能在本機跑 Kubernetes。」哪句話才正確？',
        options: [
          'Docker Desktop 是必需的，沒得選',
          '不是必需：Linux 上裝 Docker Engine 就能跑 kind，minikube 也能用 VM driver',
          '一定要租雲端叢集才能練習',
          '只要裝好 kubectl 就自帶一座叢集',
        ],
        answer: 1,
        explain: 'Docker Desktop 只是方便的選項之一。kind、k3d 需要容器引擎，Linux 上的 Docker Engine 就夠；minikube 還能用 VM driver。kubectl 只是客戶端，本身不帶叢集。',
        hint: '分清「容器引擎」和「某個桌面應用程式」是兩件事。',
      },
    ],
    realWorld: 'kind create cluster --name dev',
  },
  {
    id: 'pod-basics',
    order: 5,
    area: 2,
    title: '第一個 Pod',
    color: 'red',
    partName: '主引擎',
    blueprintFocus: ['pod'],
    story: [
      '歐利馬在草叢裡拔出第一隻紅皮克敏！在 Kubernetes 裡，這隻小傢伙就是一個 Pod。',
      '主引擎掉在前方。用 kubectl 下指令，叫紅皮克敏把它扛回來吧。',
    ],
    teach: [
      {
        text: 'Pod 是 Kubernetes 最小的部署單位。一個 Pod 裡放一個或多個容器，共用網路與儲存空間。',
      },
      {
        text: '最小的 Pod YAML：apiVersion 是 v1，kind 是 Pod，containers 列出容器名稱與 image。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27\n    ports:\n    - containerPort: 80',
      },
      {
        text: 'containerPort 只是說明容器聽哪個 port，不寫也能連。用 kubectl apply -f 建立 Pod。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '補上空格，讓紅皮克敏（Pod）跑起 nginx。',
        yaml: 'apiVersion: v1\nkind: ___1___\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    ___2___: nginx:1.27\n    ports:\n    - ___3___: 80',
        chips: ['Pod', 'Deployment', 'image', 'containerPort', 'containerPorts', 'port'],
        answer: ['Pod', 'image', 'containerPort'],
        explain: 'kind 決定這份 YAML 建立什麼物件；image 指定容器要跑的映像檔；containerPort 只是宣告容器聽的 port，實際對外還要靠 Service。',
      },
      {
        type: 'diagnose',
        prompt: '紅皮克敏一直站著不動。看看輸出，問題出在哪？',
        output: '$ kubectl get pod web\nNAME   READY   STATUS             RESTARTS   AGE\nweb    0/1     ImagePullBackOff   0          2m\n\n$ kubectl describe pod web | grep Image:\n    Image:          ngnix:1.27',
        options: ['image 名稱打錯', '節點記憶體不夠', '程式啟動後當掉', 'Service 沒有建立'],
        answer: 0,
        explain: 'ImagePullBackOff 代表拉不到 image。仔細看：ngnix 應該是 nginx。改好 image 名稱再 apply 一次。',
        hint: 'STATUS 欄的名稱已經說出卡在哪個步驟，再回頭看一次輸出。',
      },
    ],
    realWorld: 'kubectl describe pod <name>',
  },
  {
    id: 'pod-lifecycle',
    order: 6,
    area: 2,
    title: 'Pod 的一生',
    color: 'red',
    partName: '無線電',
    blueprintFocus: ['pod', 'rs'],
    story: [
      '糟了！紅章魚蟲一口吞掉了皮克敏。這就是 Pod 掛掉的時候。',
      '洋蔥會再生出新的皮克敏。歐利馬得先查清楚牠怎麼被吃掉的，才能從章魚蟲那裡搶回無線電。',
    ],
    teach: [
      {
        text: 'Pod 的 phase 有五種：Pending、Running、Succeeded、Failed、Unknown。',
      },
      {
        text: 'Pending 代表還沒排到節點，或容器還在準備。這時 STATUS 欄可能顯示 ContainerCreating。',
      },
      {
        text: '容器一直當掉又重啟，STATUS 會變成 CrashLoopBackOff，重啟間隔越拉越長。',
      },
      {
        text: '查原因先看 kubectl describe pod 的 Events，再用 kubectl logs --previous 看上一次的 log。',
      },
    ],
    tasks: [
      {
        type: 'order',
        prompt: '排出 Pod 從建立到結束依序經過的狀態。',
        items: ['Running', 'Pending', 'Succeeded / Failed', 'ContainerCreating'],
        answer: [1, 3, 0, 2],
        explain: 'kubectl 顯示的 STATUS：先是 Pending 等排程；排到節點後顯示 ContainerCreating；容器啟動成功變 Running；結束時 phase 依結果變成 Succeeded 或 Failed。',
      },
      {
        type: 'diagnose',
        prompt: '皮克敏一直倒下又爬起來。下一步該怎麼查？',
        output: '$ kubectl describe pod web\n...\n    Last State:     Terminated\n      Reason:       Error\n      Exit Code:    1\n    Restart Count:  5\nEvents:\n  Type     Reason   Age                From     Message\n  ----     ------   ----               ----     -------\n  Warning  BackOff  12s (x20 over 4m)  kubelet  Back-off restarting failed container web in pod web_default',
        options: ['CrashLoopBackOff，看 kubectl logs --previous', 'ImagePullBackOff，改 image 名稱', 'Pending，加開節點', '節點壞了，重開節點'],
        answer: 0,
        explain: '容器啟動後以 Exit Code 1 結束，kubelet 一再重啟它，這就是 CrashLoopBackOff。用 --previous 看上一次當掉前的 log。',
        hint: '注意 Restart Count 和 BackOff 事件：容器有拉到 image，也真的啟動過。',
      },
      {
        type: 'diagnose',
        prompt: '新的皮克敏一直沒出洋蔥。看看 Events，原因是什麼？',
        output: '$ kubectl get pod web\nNAME   READY   STATUS    RESTARTS   AGE\nweb    0/1     Pending   0          5m\n\n$ kubectl describe pod web\n...\nEvents:\n  Type     Reason            Age  From               Message\n  ----     ------            ---  ----               -------\n  Warning  FailedScheduling  30s  default-scheduler  0/3 nodes are available: 3 Insufficient memory.',
        options: ['CrashLoopBackOff，程式有錯', 'Pending，requests 太大', 'ImagePullBackOff，image 不存在', 'Succeeded，工作已完成'],
        answer: 1,
        explain: '3 個節點都沒有足夠的記憶體放下這個 Pod 的 requests，scheduler 排不進去，Pod 停在 Pending。調小 requests 或加大節點。',
        hint: '看 Events 的 FailedScheduling 訊息：scheduler 為什麼找不到能放的節點？',
      },
    ],
    realWorld: 'kubectl logs <pod> --previous',
  },
  {
    id: 'probes',
    order: 7,
    area: 2,
    title: 'Probe：拍拍肩膀',
    color: 'red',
    partName: '燃料箱',
    blueprintFocus: ['pod'],
    story: [
      '紅皮克敏扛著燃料箱，走到一半突然愣住。牠還活著嗎？還是只是累了？',
      '歐利馬決定每隔幾秒拍拍牠：還好嗎？能接工作嗎？這就是 Probe。',
    ],
    teach: [
      {
        text: 'kubelet 用 Probe 定期檢查容器。livenessProbe 連續失敗，kubelet 就重啟容器。',
        yaml: 'livenessProbe:\n  httpGet:\n    path: /healthz\n    port: 8080\n  periodSeconds: 10\n  failureThreshold: 3',
      },
      {
        text: 'readinessProbe 失敗不會重啟容器。Pod 會變成未就緒，Service 暫時不送流量給它。',
      },
      {
        text: 'startupProbe 給啟動慢的程式時間。它成功之前，kubelet 不執行 liveness 與 readiness。',
      },
      {
        text: '檢查方式有四種：httpGet、tcpSocket、exec、grpc。httpGet 回 200～399 算成功。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '程式卡死時要自動重啟。程式在 8080 的 /healthz 回報健康，補上空格。',
        yaml: 'containers:\n- name: web\n  image: registry.example.com/web:1.0\n  ___1___:\n    httpGet:\n      ___2___: /healthz\n      port: ___3___\n    periodSeconds: 10\n    failureThreshold: 3',
        chips: ['livenessProbe', 'readinessProbe', 'path', 'url', '8080', '80'],
        answer: ['livenessProbe', 'path', '8080'],
        explain: '連續失敗 failureThreshold 次，kubelet 才重啟容器，這裡約 30 秒（10 秒 × 3 次）。要「重啟」用 liveness；readiness 只管流量。port 填容器實際聽的 port。',
      },
      {
        type: 'diagnose',
        prompt: '皮克敏沒倒下，Service 卻一直連不到牠。原因是什麼？',
        output: '$ kubectl get pods -l app=web\nNAME                   READY   STATUS    RESTARTS   AGE\nweb-7d4b9c8f6d-x2k9p   0/1     Running   0          3m\n\n$ kubectl describe pod web-7d4b9c8f6d-x2k9p\n...\nEvents:\n  Type     Reason     Age                From     Message\n  ----     ------     ----               ----     -------\n  Warning  Unhealthy  5s (x18 over 3m)   kubelet  Readiness probe failed: HTTP probe failed with statuscode: 503',
        options: ['readinessProbe 失敗，Pod 未就緒，Service 不送流量', 'livenessProbe 失敗，容器一直重啟', 'image 拉不到', 'Pod 排不到節點'],
        answer: 0,
        explain: 'STATUS 是 Running、RESTARTS 是 0，但 READY 是 0/1。未就緒的 Pod 不會被當成可用的端點，Service 不送流量；readiness 失敗也不會重啟容器。',
        hint: '比對 READY 與 RESTARTS 兩欄，再看 Events 是哪一種 Probe 失敗。',
      },
      {
        type: 'diagnose',
        prompt: '程式啟動要 2 分鐘，livenessProbe 總在啟動途中把它重啟。最好的做法是？',
        options: ['加一個 startupProbe', '拿掉 readinessProbe', '把 replicas 調高', '把 httpGet 改成 tcpSocket'],
        answer: 0,
        explain: 'startupProbe 成功前，liveness 與 readiness 都不執行。讓 failureThreshold × periodSeconds 涵蓋最長啟動時間，例如 30 × 10 秒＝5 分鐘。',
        hint: '問題只發生在「剛啟動」那段時間。哪一種 Probe 專門處理這段？',
      },
    ],
    realWorld: "kubectl get pod <name> -o jsonpath='{.status.conditions}'",
  },
  {
    id: 'deployment',
    order: 8,
    area: 2,
    title: 'Deployment：洋蔥與皮克敏',
    color: 'red',
    partName: '推進器',
    blueprintFocus: ['deploy', 'rs', 'pod'],
    story: [
      '歐利馬找到紅色洋蔥！只要告訴洋蔥要幾隻，牠就會一直維持這個數量。',
      '洋蔥就是 Deployment。章魚蟲吃掉一隻，洋蔥馬上補一隻回來，推進器也搬得動了。',
    ],
    teach: [
      {
        text: 'Deployment 宣告「要幾個一樣的 Pod」。它建立 ReplicaSet，由 ReplicaSet 實際建立 Pod。',
        yaml: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 3\n  selector:\n    matchLabels:\n      app: web\n  template:\n    metadata:\n      labels:\n        app: web\n    spec:\n      containers: [{name: web, image: nginx:1.27}]',
      },
      {
        text: 'selector.matchLabels 必須選得到 template.metadata.labels，否則 API Server 直接拒絕。',
      },
      {
        text: 'ReplicaSet 一直比對「想要幾個」和「實際幾個」：少了就補，多了就刪。這叫調和（reconcile）。',
      },
      {
        text: 'Pod 名稱像 web-7d4b9c8f6d-x2k9p，中間是 pod-template-hash。改 template 會產生新的 ReplicaSet。',
      },
    ],
    tasks: [
      {
        type: 'slider',
        prompt: '推進器要 3 隻紅皮克敏一起扛。把 replicas 拉到對的數字。',
        label: 'replicas',
        min: 0,
        max: 10,
        step: 1,
        answer: 3,
        scene: 'onion',
        explain: 'replicas 是期望數量，ReplicaSet 持續讓實際 Pod 數等於它。也可以用 kubectl scale deployment web --replicas=3 調整，但下次 apply YAML 會再蓋回去。',
      },
      {
        type: 'connect',
        prompt: '把管理鏈連起來：誰擁有誰？',
        nodes: ['deploy', 'rs', 'pod'],
        edges: [
          { from: 'deploy', to: 'rs', kind: 'own' },
          { from: 'rs', to: 'pod', kind: 'own' },
        ],
        explain: 'Deployment 擁有 ReplicaSet，ReplicaSet 擁有 Pod，這層關係記在 metadata.ownerReferences。刪掉 Deployment，底下的 ReplicaSet 與 Pod 會一起被回收。',
        hint: '誰下命令、誰真的生出皮克敏？順著管理的方向連。',
      },
      {
        type: 'fill',
        prompt: '補上空格，讓洋蔥認得自己生出來的皮克敏。',
        yaml: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 3\n  selector:\n    ___1___:\n      app: web\n  template:\n    metadata:\n      labels:\n        app: ___2___\n    spec:\n      containers: [{name: web, image: nginx:1.27}]',
        chips: ['matchLabels', 'labels', 'selector', 'web', 'nginx'],
        answer: ['matchLabels', 'web'],
        explain: 'apps/v1 的 Deployment 必須寫 selector，而且要選得到 template 的 labels。selector 建立後不能修改，一開始就要想好。',
        hint: 'selector 有一種最簡單的 key: value 寫法。template 的 label 要被 selector 選中。',
      },
    ],
    realWorld: 'kubectl get deploy,rs,pods -l app=web',
  },
  {
    id: 'service',
    order: 9,
    area: 2,
    title: 'Service：搭一座橋',
    color: 'yellow',
    partName: '導航儀',
    blueprintFocus: ['svc', 'pod', 'rs'],
    story: [
      '導航儀在河的對岸。黃皮克敏手牽手搭起一座橋，把訊號一路帶到紅皮克敏那裡。',
      '這座橋就是 Service：Pod 換了一批，橋還在，流量照樣送得到。',
    ],
    teach: [
      {
        text: 'Pod 重建後 IP 會變。Service 給一組 Pod 一個固定的名稱與 IP，用 selector 比對 Pod 的 labels。',
        yaml: 'apiVersion: v1\nkind: Service\nmetadata:\n  name: web\nspec:\n  type: ClusterIP\n  selector:\n    app: web\n  ports:\n  - port: 80\n    targetPort: 8080',
      },
      {
        text: 'port 是 Service 自己開的 port；targetPort 是流量轉到 Pod 容器上的 port。',
      },
      {
        text: 'type 有三種常見值：ClusterIP 只在叢集內可連；NodePort 在每個節點開 port；LoadBalancer 向雲端要外部 IP。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: 'Pod 的 labels 是 app: web。補上 selector，讓橋接到對的皮克敏。',
        yaml: '# Pod labels -> app: web\napiVersion: v1\nkind: Service\nmetadata:\n  name: web\nspec:\n  type: ClusterIP\n  selector:\n    app: ___1___\n  ports:\n  - port: 80\n    targetPort: 8080',
        chips: ['web', 'api', 'nginx'],
        answer: ['web'],
        explain: 'Service 用 selector 找 Pod：selector 的 app 要和 Pod labels 的 app 完全相同。對不上時 Service 不會報錯，只是沒有 endpoints，流量送不出去。',
      },
      {
        type: 'connect',
        prompt: '把流量與管理鏈連起來：Service 指向 Pod，Deployment 透過 ReplicaSet 管理 Pod。',
        nodes: ['svc', 'pod', 'deploy', 'rs'],
        edges: [
          { from: 'svc', to: 'pod', kind: 'ref' },
          { from: 'deploy', to: 'rs', kind: 'own' },
          { from: 'rs', to: 'pod', kind: 'own' },
        ],
        rules: [
          { kind: 'equal', a: 'svc.selector.app', b: 'pod.labels.app', message: 'Service 的 selector 要和 Pod 的 labels 一致。' },
        ],
        ctx: { 'svc.selector.app': 'web', 'pod.labels.app': 'web' },
        explain: 'Deployment 擁有 ReplicaSet，ReplicaSet 擁有 Pod；Service 只靠 selector 參照 Pod，不擁有它。Pod 換了一批，Service 照樣用 labels 找到新的 Pod。',
        hint: '分清兩種關係：誰負責建立並維持 Pod 數量（擁有）？誰只是把流量導過去（參照）？',
      },
      {
        type: 'fill',
        prompt: '容器聽 8080，其他 Pod 用 web:80 呼叫。補上兩個空格。',
        yaml: 'apiVersion: v1\nkind: Service\nmetadata:\n  name: web\nspec:\n  selector:\n    app: web\n  ports:\n  - port: ___1___\n    ___2___: 8080',
        chips: ['80', '8080', 'targetPort', 'containerPort', 'nodePort'],
        answer: ['80', 'targetPort'],
        explain: 'port 是其他 Pod 呼叫 Service 用的 port（web:80）；targetPort 是轉送到容器實際聽的 port（8080）。containerPort 寫在 Pod 裡，不寫在 Service。',
      },
    ],
    realWorld: 'kubectl get svc -o wide',
  },
  {
    id: 'gateway',
    order: 10,
    area: 2,
    title: 'Gateway API：森林的大門',
    color: 'yellow',
    partName: '訊號接收器',
    blueprintFocus: ['internet', 'gw', 'route', 'svc'],
    story: [
      '森林外傳來求救訊號，卻找不到入口。黃皮克敏在森林邊緣蓋起一座大門。',
      '大門負責接訊號，路標決定訊號走哪座橋（Service）。訊號接收器就在門後！',
    ],
    teach: [
      {
        text: 'Gateway API 把對外入口拆成三層：GatewayClass 由平台提供，Gateway 開 listener，HTTPRoute 寫路由規則。',
      },
      {
        text: 'Gateway 宣告要聽哪個 port 與協定，gatewayClassName 指定由哪個實作來處理。',
        yaml: 'apiVersion: gateway.networking.k8s.io/v1\nkind: Gateway\nmetadata:\n  name: web-gw\nspec:\n  gatewayClassName: example\n  listeners:\n  - name: http\n    protocol: HTTP\n    port: 80',
      },
      {
        text: 'HTTPRoute 用 parentRefs 掛到 Gateway，用 backendRefs 把流量送到 Service。',
        yaml: 'apiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata:\n  name: web\nspec:\n  parentRefs:\n  - name: web-gw\n  rules:\n  - matches:\n    - path: {type: PathPrefix, value: /}\n    backendRefs:\n    - name: web\n      port: 80',
      },
      {
        text: 'Ingress 是舊做法，API 已凍結、不再加新功能。新的專案改用 Gateway API。',
      },
    ],
    tasks: [
      {
        type: 'connect',
        prompt: '把求救訊號從森林外一路接到 Service。',
        nodes: ['internet', 'gw', 'route', 'svc'],
        edges: [
          { from: 'internet', to: 'gw', kind: 'ref' },
          { from: 'gw', to: 'route', kind: 'ref' },
          { from: 'route', to: 'svc', kind: 'ref' },
        ],
        explain: '流量從外部進 Gateway，依 HTTPRoute 規則轉到 Service。三段都是參照，沒有擁有關係：刪掉 HTTPRoute，Service 還在，只是流量進不來。',
        hint: '想像一個訊號從森林外走進來，依序會經過哪些關卡？',
      },
      {
        type: 'fill',
        prompt: '把路標掛到大門 web-gw，再指向 Service web。',
        yaml: '# Gateway: web-gw\n# Service: web (port: 80, targetPort: 8080)\napiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata:\n  name: web\nspec:\n  ___1___:\n  - name: web-gw\n  rules:\n  - backendRefs:\n    - name: ___2___\n      port: ___3___',
        chips: ['parentRefs', 'backendRefs', 'web', 'web-gw', '80', '8080'],
        answer: ['parentRefs', 'web', '80'],
        explain: 'parentRefs 指這條路由掛在哪個 Gateway；backendRefs 的 port 填 Service 的 port，不是容器的 targetPort。Service 再把流量轉到 Pod 的 8080。',
        hint: '一個欄位往上指大門，一個欄位往下指後端。後端是 Service，port 用誰的？',
      },
    ],
    realWorld: 'kubectl get gateway,httproute',
  },
  {
    id: 'namespace',
    order: 11,
    area: 2,
    title: 'Namespace 與 Label',
    color: 'yellow',
    partName: '儲物艙',
    blueprintFocus: ['ns'],
    story: [
      '皮克敏越來越多，全擠在一起。歐利馬連儲物艙被誰扛走都分不清。',
      '他把森林劃成幾個營地（Namespace），再幫每隻皮克敏掛上名牌（Label）。',
    ],
    teach: [
      {
        text: 'Namespace 把叢集切成幾個區塊。同一個 Namespace 內，同種資源不能同名；不同 Namespace 可以同名。',
        yaml: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: web',
      },
      {
        text: 'Pod、Service、Deployment 屬於 Namespace；Node、PersistentVolume、StorageClass 是叢集層級。',
      },
      {
        text: 'kubectl 預設看 context 設定的 Namespace，沒設就是 default。用 -n web 指定，用 -A 看全部。',
      },
      {
        text: 'Label 是 key=value 的名牌。-l app=web,tier=api 用逗號串條件，每個條件都要符合。',
      },
    ],
    tasks: [
      {
        type: 'match',
        prompt: '這些資源屬於 Namespace，還是叢集層級？',
        items: ['Pod', 'Service', 'Node', 'PersistentVolume', 'ConfigMap', 'StorageClass'],
        buckets: ['屬於 Namespace', '叢集層級'],
        answer: [0, 0, 1, 1, 0, 1],
        explain: 'kubectl api-resources --namespaced=false 列出所有叢集層級資源。PersistentVolume 是叢集層級，但綁定它的 PersistentVolumeClaim 屬於 Namespace。',
        hint: '想想看：這個東西是某個團隊自己的，還是整個叢集共用的？',
      },
      {
        type: 'fill',
        prompt: '只列出 web Namespace 裡，同時掛著 app=web 與 tier=api 的 Pod。',
        yaml: '$ kubectl get pods ___1___ web ___2___ app=web,tier=api',
        chips: ['-n', '-l', '-A', '-o', '-L'],
        answer: ['-n', '-l'],
        explain: '-n 指定 Namespace，-l 用 label selector 過濾，逗號代表兩個條件都要符合。-L 只是把 label 顯示成欄位，不會過濾。',
      },
      {
        type: 'diagnose',
        prompt: '同事說 Pod 已經建好，你卻什麼都看不到。最可能的原因是？',
        output: '$ kubectl get pods\nNo resources found in default namespace.',
        options: ['Pod 建在別的 Namespace', 'Pod 還在 Pending，所以列不出來', 'kubectl 版本太舊', '節點離線'],
        answer: 0,
        explain: 'kubectl 沒加 -n 只看目前 context 的 Namespace。用 -A 全部找、-n 指定，或用 kubectl config set-context --current --namespace=web 切換預設值。',
        hint: '輸出最後幾個字說明 kubectl 剛剛找的是哪裡。',
      },
    ],
    realWorld: 'kubectl get pods -n web -l app=web,tier=api',
  },
  {
    id: 'sidecar',
    order: 12,
    area: 2,
    title: 'initContainers 與 sidecar',
    color: 'red',
    partName: '輔助引擎',
    blueprintFocus: ['pod'],
    story: [
      '輔助引擎卡在倒下的樹後面。歐利馬先派一隻皮克敏開路，再派一隻一路陪著。',
      '開路的是 init container，一路陪伴的是 sidecar。主力皮克敏最後才出發。',
    ],
    teach: [
      {
        text: 'initContainers 依序執行，每個都要成功結束，主要容器才啟動。常用來等資料庫或準備設定檔。',
      },
      {
        text: '1.33 起 native sidecar 正式 GA：initContainers 裡加 restartPolicy: Always，它就會一直跑。',
        yaml: "spec:\n  initContainers:\n  - name: wait-db\n    image: busybox:1.36\n    command: ['sh', '-c', 'until nc -z db 5432; do sleep 2; done']\n  - name: log-agent\n    image: fluent/fluent-bit:3.2\n    restartPolicy: Always\n  containers:\n  - name: web\n    image: nginx:1.27",
      },
      {
        text: 'initContainers 照清單順序處理：一般 init 要跑完，sidecar 啟動後就換下一個。最後才啟動主要容器。',
      },
      {
        text: 'Pod 結束時，sidecar 在主要容器之後才停止。Job 的主程式跑完，sidecar 不會擋住 Job 完成。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '讓 log-agent 成為 native sidecar，整段時間陪著 web。',
        yaml: 'spec:\n  ___1___:\n  - name: log-agent\n    image: fluent/fluent-bit:3.2\n    restartPolicy: ___2___\n  containers:\n  - name: web\n    image: nginx:1.27',
        chips: ['initContainers', 'containers', 'sidecarContainers', 'Always', 'OnFailure'],
        answer: ['initContainers', 'Always'],
        explain: '容器層級的 restartPolicy: Always 寫在 initContainers 裡，就是 native sidecar。它比主要容器早啟動、晚停止。Kubernetes 沒有 sidecarContainers 欄位。',
        hint: 'sidecar 要比主要容器早啟動。哪個清單裡的容器會先處理？',
      },
      {
        type: 'order',
        prompt: 'initContainers 依序是 wait-db、log-agent（sidecar）。排出啟動順序。',
        items: ['web（主要容器）啟動', 'wait-db 成功結束', 'log-agent 啟動並持續執行', 'Pod 被排到節點'],
        answer: [3, 1, 2, 0],
        explain: 'Pod 先排到節點。wait-db 是一般 init，要成功結束；log-agent 是 sidecar，啟動後就換下一步。initContainers 都處理完，web 才啟動。',
        hint: '先想 Pod 在哪裡跑，再照 initContainers 清單的順序走。',
      },
      {
        type: 'diagnose',
        prompt: '舊做法把 log-agent 放在 containers。Job 主程式跑完了，Pod 卻一直不結束。為什麼？',
        output: '$ kubectl get pods -l job-name=report\nNAME           READY   STATUS     RESTARTS   AGE\nreport-8kx2m   1/2     NotReady   0          30m',
        options: ['log-agent 還在跑，Pod 不會結束', '主程式失敗，要看 logs', 'Job 的 backoffLimit 太小', '節點資源不足'],
        answer: 0,
        explain: 'containers 裡的容器全部結束，Pod 才會結束；log-agent 一直在跑，Job 就完成不了。改成 native sidecar，主程式結束後 kubelet 會停掉它。',
        hint: '主程式已經跑完。想想看：Pod 要等哪些容器結束，才算結束？',
      },
    ],
    realWorld: 'kubectl logs <pod> -c log-agent',
  },
  {
    id: 'strategies',
    order: 13,
    area: 3,
    title: '部署策略總覽',
    color: 'red',
    partName: '方向舵',
    blueprintFocus: ['deploy'],
    story: [
      '歐利馬走進森之臍，找到太空船的方向舵。這裡的皮克敏要換新裝備，工作卻不能停。',
      '一次全換、一批一批換、兩隊輪班、先派幾隻試水溫：換法有好幾種。',
    ],
    teach: [
      {
        text: 'Deployment 的 strategy.type 只有兩種值：RollingUpdate（預設）與 Recreate。',
        yaml: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 4\n  strategy:\n    type: Recreate',
      },
      {
        text: 'Recreate 先刪光舊 Pod 再建新 Pod，中間會停機，但新舊版絕不同時存在。',
      },
      {
        text: 'RollingUpdate 一批一批替換。過程中新舊版同時在線，服務不中斷。',
      },
      {
        text: 'Blue/Green 與 Canary 不是 strategy.type 的值，要用兩組 Deployment 加上切換流量來做。',
      },
    ],
    tasks: [
      {
        type: 'match',
        prompt: '把每個特性放到對的部署策略。',
        items: [
          '先停掉全部舊版，再啟動新版',
          '一批一批換，新舊版短暫同時在線',
          '兩套完整環境並存，一次切換流量',
          '先讓一小部分流量走新版，觀察後再放大',
          'Deployment 不寫 strategy 時的預設值',
          '需要約兩倍資源，回退只要切回去',
          '依權重分流，例如 90／10',
          '會短暫停機，適合新舊版不能並存的程式',
        ],
        buckets: ['Recreate', 'RollingUpdate', 'Blue/Green', 'Canary'],
        answer: [0, 1, 2, 3, 1, 2, 3, 0],
        explain: 'Recreate 與 RollingUpdate 是 Deployment 內建的；Blue/Green 與 Canary 靠「兩組 Pod + 切流量」組合出來。Argo Rollouts、Flagger 等工具能把後兩者自動化。',
        hint: '先分「有沒有停機」，再分「流量是一次切，還是按比例慢慢切」。',
      },
      {
        type: 'fill',
        prompt: '新版會改資料庫結構，新舊版絕對不能同時寫入。選對策略。',
        yaml: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 4\n  strategy:\n    type: ___1___',
        chips: ['Recreate', 'RollingUpdate', 'BlueGreen', 'Canary'],
        answer: ['Recreate'],
        explain: 'Recreate 保證舊 Pod 全部終止後才建立新 Pod，代價是中間有一段停機。strategy.type 只接受 Recreate 與 RollingUpdate，寫 BlueGreen 會被 API Server 拒絕。',
        hint: '哪一種換法保證新舊版不會同時在跑？',
      },
    ],
    realWorld: 'kubectl get deploy web -o jsonpath=\'{.spec.strategy.type}\'',
  },
  {
    id: 'rolling-update',
    order: 14,
    area: 3,
    title: 'RollingUpdate 與 rollout',
    color: 'red',
    partName: '冷卻系統',
    blueprintFocus: ['deploy', 'rs'],
    story: [
      '冷卻系統要換新零件。洋蔥一次放幾隻新皮克敏、收回幾隻舊的，要先講好。',
      '換到一半新皮克敏一直跌倒？歐利馬得知道怎麼喊停、怎麼退回去。',
    ],
    teach: [
      {
        text: 'maxSurge 是更新時最多能多出幾個 Pod；maxUnavailable 是最多能少幾個可用 Pod。預設都是 25%。',
        yaml: 'spec:\n  replicas: 4\n  strategy:\n    type: RollingUpdate\n    rollingUpdate:\n      maxSurge: 25%\n      maxUnavailable: 25%',
      },
      {
        text: '百分比換算成 Pod 數時，maxSurge 無條件進位，maxUnavailable 無條件捨去。兩者不能同時為 0。',
      },
      {
        text: '改 template 會建立新 ReplicaSet，新的慢慢加、舊的慢慢減。舊 ReplicaSet 保留下來當作回退的版本。',
      },
      {
        text: 'rollout status 看進度，rollout history 看版本，rollout undo 回到上一版。',
      },
    ],
    tasks: [
      {
        type: 'slider',
        prompt: '沒寫 rollingUpdate 時，maxSurge 的預設值是多少？',
        label: 'maxSurge',
        min: 0,
        max: 100,
        step: 5,
        unit: '%',
        answer: 25,
        scene: 'bar',
        explain: 'maxSurge 與 maxUnavailable 預設都是 25%。replicas 4 時，更新中最多 5 個 Pod、至少 3 個可用。也可以寫整數，例如 maxSurge: 1。',
        hint: 'maxSurge 與 maxUnavailable 的預設值相同，都寫成百分比。',
      },
      {
        type: 'slider',
        prompt: 'replicas 是 10，更新過程中至少要維持 8 個可用 Pod。maxUnavailable 設幾個？',
        label: 'maxUnavailable',
        min: 0,
        max: 10,
        step: 1,
        answer: 2,
        scene: 'onion',
        explain: 'maxUnavailable: 2 等於 20%。設成 0 代表一個都不能少，這時 maxSurge 必須大於 0，否則更新卡住無法前進，API Server 也會拒絕兩者都是 0。',
        hint: '總數減掉要保留的數量。',
      },
      {
        type: 'order',
        prompt: '新版映像檔有問題。排出從更新到回退的順序。',
        items: [
          'kubectl rollout undo deploy/web',
          'kubectl set image deploy/web web=nginx:1.28',
          '新 Pod 卡在 CrashLoopBackOff，進度停住',
          'kubectl rollout status deploy/web',
        ],
        answer: [1, 3, 2, 0],
        explain: 'Deployment 不會自動回退。超過 progressDeadlineSeconds（預設 600 秒）只會標記 ProgressDeadlineExceeded。要用 rollout undo 退回，或加 --to-revision。',
        hint: '先改版、再觀察、看到問題、最後處理。',
      },
    ],
    realWorld: 'kubectl rollout history deploy/web',
  },
  {
    id: 'blue-green',
    order: 15,
    area: 3,
    title: 'Blue/Green：兩隊輪班',
    color: 'yellow',
    partName: '備用電池',
    blueprintFocus: ['svc', 'deploy'],
    story: [
      '歐利馬養了兩隊皮克敏：藍隊在值班，綠隊在旁邊換好新裝備待命。',
      '黃皮克敏只要把橋（Service）從藍隊移到綠隊，訊號就一口氣換邊，備用電池也接上了。',
    ],
    teach: [
      {
        text: 'Blue/Green 用兩組 Deployment：web-blue 跑舊版、web-green 跑新版，Pod 用 version 標籤區分。',
        yaml: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web-green\nspec:\n  selector:\n    matchLabels: {app: web, version: green}\n  template:\n    metadata:\n      labels: {app: web, version: green}',
      },
      {
        text: '兩組 Deployment 的 selector 都要帶 version，不要互相重疊，否則兩個控制器會互相干擾。',
      },
      {
        text: 'Service 的 selector 寫 version: blue 時流量全到藍隊；改成 green 就一次切到綠隊。',
      },
      {
        text: '出事時把 selector 改回 blue 就能回退，代價是兩套環境同時佔資源。',
      },
    ],
    tasks: [
      {
        type: 'connect',
        prompt: '綠隊已經準備好。連好管理鏈，再把 Service 接到綠隊的 Pod。',
        nodes: ['svc', 'pod', 'deploy', 'rs'],
        edges: [
          { from: 'deploy', to: 'rs', kind: 'own' },
          { from: 'rs', to: 'pod', kind: 'own' },
          { from: 'svc', to: 'pod', kind: 'ref' },
        ],
        rules: [
          { kind: 'equal', a: 'svc.selector.version', b: 'pod.labels.version', message: 'Service 的 selector.version 要和綠隊 Pod 的 version 一致。' },
        ],
        ctx: { 'svc.selector.version': 'green', 'pod.labels.version': 'green' },
        explain: 'web-green 擁有自己的 ReplicaSet 與 Pod；Service 只是參照。切換時 Pod 一隻都不用動，只改 Service 的 selector，endpoints 會換成綠隊的 Pod。',
        hint: '擁有關係不變，切換靠的是哪一條參照線？',
      },
      {
        type: 'fill',
        prompt: '綠隊測試通過。修改 Service，讓流量全部切到綠隊。',
        yaml: '# web-blue  Pod labels: app=web, version=blue\n# web-green Pod labels: app=web, version=green\napiVersion: v1\nkind: Service\nmetadata:\n  name: web\nspec:\n  selector:\n    app: web\n    ___1___: ___2___\n  ports:\n  - port: 80\n    targetPort: 8080',
        chips: ['version', 'image', 'green', 'blue', 'web-green'],
        answer: ['version', 'green'],
        explain: 'selector 用 label 比對，填的是 label 的值 green，不是 Deployment 名稱 web-green。只寫 app: web 會同時選到兩隊，流量變成混著送。',
        hint: '要比對的是 Pod 身上的名牌，不是洋蔥的名字。',
      },
      {
        type: 'diagnose',
        prompt: '切到綠隊後錯誤率暴增。最快的回退方式是？',
        options: [
          '把 Service selector 的 version 改回 blue',
          '刪掉 web-green 再重新部署 web-blue',
          '對 web-green 執行 kubectl rollout undo',
          '把 web-green 的 replicas 調成 0',
        ],
        answer: 0,
        explain: '藍隊還在跑，改回 selector 幾秒內就切回去。確認穩定前不要刪 web-blue。只把 web-green 縮成 0 會讓 Service 沒有 endpoints，服務直接中斷。',
        hint: '藍隊還在旁邊待命，哪個動作最少？',
      },
    ],
    realWorld: 'kubectl patch svc web -p \'{"spec":{"selector":{"app":"web","version":"green"}}}\'',
  },
  {
    id: 'canary',
    order: 16,
    area: 3,
    title: 'Canary：先派幾隻試水溫',
    color: 'yellow',
    partName: '探測器',
    blueprintFocus: ['route', 'svc'],
    story: [
      '前面的路不知道安不安全。歐利馬帶著探測器，先派少數皮克敏走新路，大部分照舊。',
      '新路沒問題，就一點一點加人；有問題，馬上全部叫回來。',
    ],
    teach: [
      {
        text: 'Canary 讓新版先接一小部分流量。準備兩個 Service：web-stable 指舊版、web-canary 指新版。',
      },
      {
        text: 'HTTPRoute 的 backendRefs 可以寫 weight。流量依權重比例分配，不寫時預設是 1。',
        yaml: 'apiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata:\n  name: web\nspec:\n  parentRefs:\n  - name: web-gw\n  rules:\n  - backendRefs:\n    - {name: web-stable, port: 80, weight: 90}\n    - {name: web-canary, port: 80, weight: 10}',
      },
      {
        text: '只靠一個 Service 時，比例大致取決於 Pod 數，例如 9 舊 1 新。用 weight 就和 Pod 數脫鉤。',
      },
      {
        text: '觀察錯誤率與延遲，沒問題再調成 50／50、0／100。weight 設 0 的後端不會收到流量。',
      },
    ],
    tasks: [
      {
        type: 'slider',
        prompt: 'web-stable 的 weight 是 90。要讓新版拿到 10% 流量，web-canary 的 weight 拉到多少？',
        label: 'weight',
        min: 0,
        max: 100,
        step: 10,
        answer: 10,
        scene: 'bar',
        explain: '分到的比例是自己的 weight 除以所有 weight 的總和：10 ÷ (90 + 10) = 10%。weight 不是百分比，總和不必剛好 100，寫 9 與 1 效果一樣。',
        hint: '兩個 weight 加起來是多少？新版要占其中幾成？',
      },
      {
        type: 'fill',
        prompt: '補上空格，把 10% 流量分給新版 web-canary。',
        yaml: 'apiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata:\n  name: web\nspec:\n  parentRefs:\n  - name: web-gw\n  rules:\n  - backendRefs:\n    - name: web-stable\n      port: 80\n      ___1___: 90\n    - name: ___2___\n      port: 80\n      weight: 10',
        chips: ['weight', 'replicas', 'percent', 'web-canary', 'web-gw'],
        answer: ['weight', 'web-canary'],
        explain: 'backendRefs 的 name 是 Service 名稱，不是 Deployment 或 Gateway。分流發生在 Gateway 實作層，和兩邊各有幾個 Pod 無關。',
        hint: '分流比例寫在 backendRefs 底下；第二個後端要指向新版的 Service。',
      },
      {
        type: 'diagnose',
        prompt: 'web-stable 的 weight 是 3，web-canary 是 1。新版大約拿到多少流量？',
        options: ['25%', '33%', '1%', '75%'],
        answer: 0,
        explain: '1 ÷ (3 + 1) = 25%。weight 是相對比例。要停掉 canary，把 weight 設成 0 或移除那筆 backendRef，不用刪掉新版的 Deployment。',
        hint: '用自己的 weight 除以全部 weight 的總和。',
      },
    ],
    realWorld: 'kubectl describe httproute web',
  },
  {
    id: 'volumes',
    order: 17,
    area: 4,
    title: 'Volume 與 emptyDir',
    color: 'blue',
    partName: '水循環槽',
    blueprintFocus: ['pod'],
    story: [
      '泉水邊，藍皮克敏把撿來的東西放進口袋。一跌倒再爬起來，口袋就空了。',
      '歐利馬要幫牠們準備一個不會跟著跌倒消失的置物籃，順便修好太空船的水循環槽。',
    ],
    teach: [
      {
        text: '容器的檔案系統是暫時的。容器重啟後，寫進去的檔案會消失。要保留或共用資料，就要用 Volume。',
      },
      {
        text: 'Volume 分兩步：在 spec.volumes 宣告，再用容器的 volumeMounts 掛到某個路徑。兩邊的 name 要對得上。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27\n    volumeMounts:\n    - name: cache\n      mountPath: /cache\n  volumes:\n  - name: cache\n    emptyDir: {}',
      },
      {
        text: 'emptyDir 在 Pod 排到 Node 時建立，一開始是空的。同一個 Pod 裡的容器都能掛它，適合放暫存檔或互相交換檔案。',
      },
      {
        text: '容器重啟不會清掉 emptyDir；Pod 被刪除時才會一起刪除。要長期保存資料，請看後面的 PVC。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '補上空格，把一個空的暫存空間掛到 /cache。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27\n    volumeMounts:\n    - name: cache\n      ___1___: /cache\n  volumes:\n  - name: cache\n    ___2___: {}',
        chips: ['mountPath', 'path', 'emptyDir', 'hostPath', 'configMap'],
        answer: ['mountPath', 'emptyDir'],
        explain: 'volumeMounts 的 name 要對到 volumes 的 name。emptyDir 可以加 medium: Memory 改用記憶體（tmpfs），速度快，但寫入的檔案會算進容器的記憶體用量。',
        hint: '先找「掛在哪個路徑」的欄位，再想哪種 Volume 跟著 Pod 一起出生、一開始是空的。',
      },
      {
        type: 'diagnose',
        prompt: 'Pod 裡的容器崩潰，被 kubelet 重啟。掛在 emptyDir 裡的檔案會怎樣？',
        options: [
          '還在，emptyDir 的壽命跟 Pod 一樣長',
          '消失，容器一重啟就清空',
          '被搬到另一個 Node',
          '變成唯讀，不能再寫入',
        ],
        answer: 0,
        explain: 'emptyDir 綁在 Pod 上，不是綁在容器上。容器重啟不影響它；Pod 被刪除或驅逐才會清掉。Deployment 換版會建新 Pod，所以舊資料也會跟著不見。',
        hint: 'emptyDir 是宣告在容器底下，還是 Pod 的 spec 底下？',
      },
    ],
    realWorld: 'kubectl exec web -- ls /cache',
  },
  {
    id: 'configmap',
    order: 18,
    area: 4,
    title: 'ConfigMap：設定和映像檔分家',
    color: 'blue',
    partName: '航行日誌',
    blueprintFocus: ['cm', 'pod'],
    story: [
      '泉水邊立著一塊告示牌，寫著皮克敏的工作設定：日誌要記多細、用哪種模式。',
      '設定寫在牌子上，換設定就不用重新打包映像檔。牌子背面，竟然夾著太空船的航行日誌！',
    ],
    teach: [
      {
        text: 'ConfigMap 存放非機密的設定，例如 key-value 或整個設定檔。設定和映像檔分開，同一個映像檔可以用在不同環境。',
        yaml: 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: web-config\ndata:\n  LOG_LEVEL: info\n  APP_MODE: prod',
      },
      {
        text: 'envFrom 加 configMapRef 會把每個 key 變成環境變數。只取一個 key 時，用 valueFrom.configMapKeyRef。',
      },
      {
        text: 'ConfigMap 也能掛成 Volume，每個 key 變成一個檔案。掛成檔案的內容會自動更新；環境變數要重建 Pod 才會更新。',
      },
      {
        text: 'ConfigMap 不加密，大小上限 1 MiB。密碼與金鑰請放下一關的 Secret。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: 'web 容器要把 web-config 的每個 key 都變成環境變數。補上空格。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27\n    ___1___:\n    - ___2___:\n        name: web-config',
        chips: ['envFrom', 'env', 'configMapRef', 'configMapKeyRef', 'secretRef'],
        answer: ['envFrom', 'configMapRef'],
        explain: 'envFrom 一次匯入全部 key，key 名稱直接當環境變數名稱。只要單一 key 時，改用 env[].valueFrom.configMapKeyRef，指定 name 與 key。',
        hint: '一個欄位負責「整包匯入」，另一個說明來源是 ConfigMap。',
      },
      {
        type: 'fill',
        prompt: '把 web-config 掛成檔案，放在 /etc/web 底下。補上空格。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27\n    volumeMounts:\n    - name: config\n      mountPath: ___1___\n  volumes:\n  - name: config\n    ___2___:\n      name: web-config',
        chips: ['/etc/web', 'web-config', 'configMap', 'configMapRef', 'secret'],
        answer: ['/etc/web', 'configMap'],
        explain: 'Volume 型別叫 configMap，envFrom 才用 configMapRef。掛載後每個 key 是一個檔案，例如 /etc/web/LOG_LEVEL。用 subPath 掛的單一檔案不會自動更新。',
        hint: 'mountPath 寫的是容器裡的路徑。Volume 型別和 envFrom 的欄位名稱很像，但不一樣。',
      },
    ],
    realWorld: 'kubectl create configmap web-config --from-literal=LOG_LEVEL=info',
  },
  {
    id: 'secret',
    order: 19,
    area: 4,
    title: 'Secret：base64 不是鎖',
    color: 'blue',
    partName: '保險箱',
    blueprintFocus: ['secret', 'pod'],
    story: [
      '歐利馬撿回太空船的保險箱，裡面放著飛船的啟動密碼。',
      '箱子上貼著一串看不懂的字。他得想清楚：這箱子真的鎖住了嗎？',
    ],
    teach: [
      {
        text: 'Secret 存放密碼、token、金鑰。用法和 ConfigMap 很像：可以變成環境變數，也可以掛成檔案。',
      },
      {
        text: 'data 的值要先做 base64 編碼；stringData 可以直接寫明文，API Server 會編碼後放進 data。',
        yaml: 'apiVersion: v1\nkind: Secret\nmetadata:\n  name: web-secret\ntype: Opaque\nstringData:\n  DB_PASSWORD: change-me',
      },
      {
        text: 'base64 只是編碼，不是加密，任何人都能解回來。預設情況下，Secret 以未加密的形式存在 etcd。',
      },
      {
        text: '保護 Secret：用 RBAC 限制誰能讀、開啟 etcd 靜態加密。也可以用 External Secrets Operator 從外部金庫同步。',
      },
    ],
    tasks: [
      {
        type: 'diagnose',
        prompt: '同事說：「Secret 的 data 是 base64，已經加密了，可以放心推到 Git。」這句話哪裡錯？',
        options: [
          'base64 是編碼，不需要金鑰就能解回明文',
          '沒錯，base64 就是加密',
          'Secret 推到 Git 時會自動用叢集金鑰加密',
          '只要 type 設成 Opaque 就會加密',
        ],
        answer: 0,
        explain: '一行 base64 -d 就能還原。Secret manifest 不要直接進 Git；可以改用 Sealed Secrets、SOPS 或 External Secrets 這類工具，Git 裡只放加密後或參照用的資料。',
        hint: '解開 base64 需要任何金鑰嗎？',
      },
      {
        type: 'fill',
        prompt: '補上空格：建立一般用途的 Secret，密碼直接寫明文，交給 API Server 編碼。',
        yaml: 'apiVersion: v1\nkind: Secret\nmetadata:\n  name: web-secret\ntype: ___1___\n___2___:\n  DB_PASSWORD: change-me',
        chips: ['Opaque', 'Generic', 'stringData', 'data', 'plainData'],
        answer: ['Opaque', 'stringData'],
        explain: 'Opaque 是一般用途的 Secret 型別。stringData 是唯寫欄位，讀回來只會看到編碼後的 data。同一個 key 兩邊都寫時，以 stringData 為準。',
        hint: '一般用途的型別名稱是什麼？哪個欄位接受還沒編碼的字串？',
      },
    ],
    realWorld: "kubectl get secret web-secret -o jsonpath='{.data.DB_PASSWORD}' | base64 -d",
  },
  {
    id: 'storage',
    order: 20,
    area: 4,
    title: 'PV、PVC 與 StorageClass',
    color: 'blue',
    partName: '資料磁碟',
    blueprintFocus: ['pvc', 'pv', 'sc'],
    story: [
      '泉水底下有一座倉庫。皮克敏搬家時，倉庫裡的東西不能跟著消失。',
      '歐利馬填一張申請單，倉庫管理員就分一格空間給牠。太空船的資料磁碟也藏在倉庫裡。',
    ],
    teach: [
      {
        text: 'PersistentVolume（PV）是叢集裡的一塊儲存空間。PersistentVolumeClaim（PVC）是 Pod 對儲存空間的申請單。',
      },
      {
        text: 'Kubernetes 把 PVC 綁定到容量、存取模式與 storageClassName 都符合的 PV。綁定是一對一。',
        yaml: 'apiVersion: v1\nkind: PersistentVolumeClaim\nmetadata:\n  name: data\nspec:\n  accessModes: [ReadWriteOnce]\n  storageClassName: standard\n  resources:\n    requests:\n      storage: 1Gi',
      },
      {
        text: '有 StorageClass 就不必手動建 PV：provisioner 看到 PVC 會自動建出 PV，這叫動態佈建。',
      },
      {
        text: '存取模式：ReadWriteOnce 單節點讀寫、ReadOnlyMany 多節點唯讀、ReadWriteMany 多節點讀寫。',
      },
    ],
    tasks: [
      {
        type: 'connect',
        prompt: '把儲存鏈連起來：PVC 綁定 PV，StorageClass 生出 PV。',
        nodes: ['pvc', 'pv', 'sc'],
        edges: [
          { from: 'pvc', to: 'pv', kind: 'own' },
          { from: 'sc', to: 'pv', kind: 'own' },
        ],
        explain: 'StorageClass 依 PVC 的申請動態建出 PV，PVC 再和 PV 一對一綁定。Pod 只在 volumes 寫 persistentVolumeClaim.claimName，不直接碰 PV。',
        hint: '誰提出申請、誰負責生出空間？箭頭從主動的一方出發。',
      },
      {
        type: 'fill',
        prompt: '要一塊 5Gi、單一節點讀寫的空間，由名為 standard 的 StorageClass 自動建立。補上空格。',
        yaml: 'apiVersion: v1\nkind: PersistentVolumeClaim\nmetadata:\n  name: data\nspec:\n  accessModes: [___1___]\n  ___2___: standard\n  resources:\n    requests:\n      storage: 5Gi',
        chips: ['ReadWriteOnce', 'ReadWriteMany', 'ReadOnlyMany', 'storageClassName', 'storageClass'],
        answer: ['ReadWriteOnce', 'storageClassName'],
        explain: 'ReadWriteOnce 限制的是節點，同一節點上的多個 Pod 仍能同時寫入；要限定單一 Pod，用 ReadWriteOncePod。省略 storageClassName 時，會用叢集的預設 StorageClass。',
        hint: '存取模式看「幾個節點、能不能寫」；另一個欄位要指名 StorageClass。',
      },
    ],
    realWorld: 'kubectl get pvc,pv',
  },
  {
    id: 'statefulset',
    order: 21,
    area: 4,
    title: 'StatefulSet：有名字的皮克敏',
    color: 'blue',
    partName: '船員座椅',
    blueprintFocus: ['sts', 'pod', 'pvc'],
    story: [
      '有些藍皮克敏負責看守倉庫，每隻都有固定的名字和自己的背包。',
      '洋蔥生出來的皮克敏都一樣。這次歐利馬需要會記名字的隊伍，幫他搬回船員座椅。',
    ],
    teach: [
      {
        text: 'StatefulSet 給每個 Pod 固定的名字與順序：web-0、web-1、web-2。Pod 重建後名字不變。',
      },
      {
        text: 'volumeClaimTemplates 幫每個 Pod 各建一個 PVC，例如 data-web-0。Pod 重建後會掛回同一個 PVC。',
        yaml: 'apiVersion: apps/v1\nkind: StatefulSet\nmetadata:\n  name: web\nspec:\n  serviceName: web\n  replicas: 3\n  # selector、template 省略\n  volumeClaimTemplates:\n  - metadata:\n      name: data\n    spec:\n      accessModes: [ReadWriteOnce]\n      resources: {requests: {storage: 1Gi}}',
      },
      {
        text: 'serviceName 指向 headless Service（clusterIP: None），每個 Pod 有固定 DNS 名稱，例如 web-0.web。',
      },
      {
        text: '預設依序建立 web-0、web-1…，縮減時從最大編號開始刪。刪掉 StatefulSet 時，PVC 預設會保留。',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '補上空格：建立 headless Service，並讓每個 Pod 各有一個 PVC。',
        yaml: 'apiVersion: v1\nkind: Service\nmetadata: {name: web}\nspec:\n  clusterIP: ___1___\n  selector: {app: web}\n---\napiVersion: apps/v1\nkind: StatefulSet\nmetadata: {name: web}\nspec:\n  serviceName: web\n  ___2___:\n  - metadata: {name: data}\n    spec: {accessModes: [ReadWriteOnce], resources: {requests: {storage: 1Gi}}}',
        chips: ['None', '0.0.0.0', 'Headless', 'volumeClaimTemplates', 'volumes'],
        answer: ['None', 'volumeClaimTemplates'],
        explain: 'clusterIP: None 讓 Service 不分配虛擬 IP，DNS 直接回傳各 Pod 的 IP，web-0.web 才會指到固定那一隻。模板產生的 PVC 名稱是「模板名-Pod 名」，例如 data-web-0。',
        hint: '第一格要讓 Service 沒有虛擬 IP；第二格是「每個 Pod 各一份」的申請單模板。',
      },
      {
        type: 'connect',
        prompt: '把 StatefulSet 的管理鏈和儲存鏈連起來。',
        nodes: ['sts', 'pod', 'pvc', 'pv'],
        edges: [
          { from: 'sts', to: 'pod', kind: 'own' },
          { from: 'pvc', to: 'pv', kind: 'own' },
        ],
        explain: 'StatefulSet 直接擁有 Pod，中間沒有 ReplicaSet。volumeClaimTemplates 建出的 PVC 各自綁定一個 PV；Pod 重建時，依名字掛回原本的 PVC。',
        hint: '和 Deployment 不同，這裡少了中間那一層。儲存鏈的方向和上一關一樣。',
      },
    ],
    realWorld: 'kubectl get statefulset,pvc',
  },
  {
    id: 'resources',
    order: 22,
    area: 4,
    title: 'requests、limits 與 QoS',
    color: 'red',
    partName: '散熱片',
    blueprintFocus: ['pod'],
    story: [
      '一隻紅皮克敏吃太多花蜜，突然倒地不起。旁邊的紅章魚蟲在偷笑。',
      '歐利馬決定幫每隻皮克敏訂好「至少要吃」和「最多能吃」，再去扛回散熱片。',
    ],
    teach: [
      {
        text: 'requests 是保證量：scheduler 只把 Pod 排到剩餘可分配量夠的 Node。limits 是執行時的上限。',
        yaml: 'resources:\n  requests:\n    cpu: 250m\n    memory: 256Mi\n  limits:\n    cpu: 500m\n    memory: 512Mi',
      },
      {
        text: 'CPU 超過 limits 會被限流、變慢；記憶體超過 limits 會被終止，狀態顯示 OOMKilled，exit code 137。',
      },
      {
        text: 'QoS：每個容器 CPU、記憶體的 requests 都等於 limits 是 Guaranteed；全沒設是 BestEffort；其餘 Burstable。',
      },
      {
        text: 'Node 資源不足要驅逐 Pod 時，BestEffort 最先被趕走，Guaranteed 最後。',
      },
    ],
    tasks: [
      {
        type: 'slider',
        prompt: 'web 平常用約 300Mi，尖峰會到 450Mi。memory limit 拉到多少，才不會被 OOMKilled 又不浪費？',
        label: 'limits.memory',
        min: 0,
        max: 1024,
        step: 64,
        unit: 'Mi',
        answer: { min: 512, max: 768 },
        scene: 'bar',
        explain: 'limit 要蓋過尖峰再留一點餘裕，512Mi 到 768Mi 都合理；低於 450Mi 尖峰一到就被殺。設太高等於沒上限，一隻失控就可能拖垮同一台 Node 上的鄰居。',
        hint: '先找尖峰值，再往上留一點緩衝，但別多到離譜。',
      },
      {
        type: 'diagnose',
        prompt: 'web 一直重啟。看輸出，最可能的原因與處理是？',
        output: '$ kubectl describe pod web-6d8f9\n...\n    State:          Running\n    Last State:     Terminated\n      Reason:       OOMKilled\n      Exit Code:    137\n    Restart Count:  3\n    Limits:\n      memory:  128Mi\n    Requests:\n      memory:  128Mi',
        options: [
          '記憶體超過 limits 被終止：調高 memory limit，或修正記憶體洩漏',
          'CPU 超過 limits：調高 cpu limit',
          '映像檔拉不下來：檢查 image 名稱',
          'liveness probe 失敗：調整 probe 參數',
        ],
        answer: 0,
        explain: 'Exit Code 137 是 128 + 9，代表收到 SIGKILL。CPU 超過上限只會變慢，不會被殺。先用 kubectl top 看實際用量，再決定調高 limit 還是修程式。',
        hint: '看 Reason 與 Exit Code。哪一種資源超量會直接被殺掉？',
      },
    ],
    realWorld: 'kubectl set resources deployment web --requests=memory=256Mi --limits=memory=512Mi',
  },
  {
    id: 'limitrange',
    order: 23,
    area: 4,
    title: 'LimitRange 與 ResourceQuota',
    color: 'red',
    partName: '限流閥',
    blueprintFocus: ['lr', 'quota', 'ns'],
    story: [
      '泉水邊的部落定了規矩：每隻皮克敏有預設的飯量，整個部落也有總配額。',
      '有人忘了報飯量，部落長會自動幫牠補上。部落長還守著太空船的限流閥。',
    ],
    teach: [
      {
        text: 'LimitRange 管 namespace 裡的每一個容器或 Pod：可以設預設值，也可以設最小值、最大值。',
      },
      {
        text: '容器沒寫 resources 時，defaultRequest 補上 requests，default 補上 limits。只在建立 Pod 時套用。',
        yaml: 'apiVersion: v1\nkind: LimitRange\nmetadata:\n  name: defaults\nspec:\n  limits:\n  - type: Container\n    defaultRequest:\n      cpu: 100m\n      memory: 128Mi\n    default:\n      cpu: 500m\n      memory: 256Mi',
      },
      {
        text: 'ResourceQuota 管整個 namespace 的總量：requests 加總、limits 加總、Pod 數量，都用 hard 設上限。',
      },
      {
        text: '設了 cpu、memory 配額後，沒寫對應 requests 或 limits 的 Pod 會被拒絕。用 LimitRange 補預設值最省事。',
      },
    ],
    tasks: [
      {
        type: 'diagnose',
        prompt: 'dev namespace 裡，有人沒寫 resources，有人一開就是 20 個 Pod。哪個組合對？',
        options: [
          'LimitRange 補預設值，ResourceQuota 限制總量',
          'LimitRange 限制總量，ResourceQuota 補預設值',
          '兩者都只能限制 Pod 數量',
          '加一個 HPA 就能解決',
        ],
        answer: 0,
        explain: 'LimitRange 看單一容器或 Pod，ResourceQuota 看整個 namespace 的加總。兩者都在建立物件時檢查，已經在跑的 Pod 不受新規則影響。',
        hint: '一個管「每一隻」，一個管「全部加起來」。',
      },
      {
        type: 'fill',
        prompt: '補上空格：容器沒寫 resources 時，自動補上 requests 與 limits。',
        yaml: 'apiVersion: v1\nkind: LimitRange\nmetadata:\n  name: defaults\nspec:\n  limits:\n  - type: Container\n    ___1___:\n      cpu: 100m\n      memory: 128Mi\n    ___2___:\n      cpu: 500m\n      memory: 256Mi',
        chips: ['defaultRequest', 'default', 'hard', 'max', 'requests'],
        answer: ['defaultRequest', 'default'],
        explain: 'defaultRequest 補 requests，default 補 limits。容器只寫 limits 沒寫 requests 時，requests 直接等於 limits。hard 是 ResourceQuota 的欄位。',
        hint: '數字小的那組是排程用的保證量，數字大的是上限。',
      },
    ],
    realWorld: 'kubectl describe limitrange,resourcequota -n dev',
  },
  {
    id: 'metrics',
    order: 24,
    area: 4,
    title: 'Metrics Server 與 kubectl top',
    color: 'red',
    partName: '儀表板',
    blueprintFocus: ['metrics'],
    story: [
      '歐利馬想知道每隻皮克敏有多累，但遙控器上的體力表一片空白。',
      '原來要先在叢集裡裝一台測量儀，太空船的儀表板才會亮起來。',
    ],
    teach: [
      {
        text: 'kubectl top pod 顯示 Pod 目前的 CPU 與記憶體用量。資料來自 metrics-server，叢集不一定預設安裝。',
        yaml: '$ kubectl top pod\nNAME        CPU(cores)   MEMORY(bytes)\nweb-6d8f9   12m          85Mi',
      },
      {
        text: 'metrics-server 定期向各 Node 的 kubelet 收集用量，再透過 Metrics API 提供給 kubectl top 與 HPA。',
      },
      {
        text: 'metrics-server 只保留最新的數值，不存歷史。要看趨勢圖或設告警，請用 Prometheus 這類監控系統。',
      },
      {
        text: 'CPU 單位 m 是千分之一核：250m 等於 0.25 核。記憶體用 Mi、Gi。',
      },
    ],
    tasks: [
      {
        type: 'diagnose',
        prompt: '歐利馬想看皮克敏的用量，卻得到這個錯誤。原因是？',
        output: '$ kubectl top pod\nerror: Metrics API not available',
        options: [
          '叢集沒有裝 metrics-server，或它還沒準備好',
          'Pod 沒有設 resources',
          'kubectl 版本太新',
          'namespace 打錯了',
        ],
        answer: 0,
        explain: '用 kubectl get apiservice v1beta1.metrics.k8s.io 確認 Available，再看 metrics-server 的 log。kind 叢集常要加 --kubelet-insecure-tls。',
        hint: 'kubectl top 的數字不是 kubectl 自己算的。它從哪裡拿？',
      },
      {
        type: 'diagnose',
        prompt: 'HPA 要依 CPU 使用率擴縮。少了哪個元件，HPA 就拿不到指標？',
        options: ['metrics-server', 'kube-proxy', 'CoreDNS', 'kube-scheduler'],
        answer: 0,
        explain: 'HPA 控制器透過 Metrics API 讀 Pod 用量。使用率是「實際用量 ÷ requests」，所以 Pod 也要設 CPU requests，否則算不出百分比。',
        hint: '回想 kubectl top 的資料來源。',
      },
    ],
    realWorld: 'kubectl top pod --sort-by=memory',
  },
  {
    id: 'hpa',
    order: 25,
    area: 4,
    title: 'HPA：忙就多生幾隻',
    color: 'red',
    partName: '增壓器',
    blueprintFocus: ['hpa', 'deploy'],
    story: [
      '午後花蜜大豐收，搬運的皮克敏忙不過來。',
      '歐利馬設下規則：太忙就自動多生幾隻，閒下來再收回洋蔥。大家合力抬回增壓器！',
    ],
    teach: [
      {
        text: 'HPA（HorizontalPodAutoscaler）依指標自動調整 Deployment 的 replicas，API 用 autoscaling/v2。',
      },
      {
        text: 'scaleTargetRef 指向要擴縮的 Deployment；minReplicas、maxReplicas 是下界與上界。',
        yaml: 'apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: web\nspec:\n  scaleTargetRef: {apiVersion: apps/v1, kind: Deployment, name: web}\n  minReplicas: 2\n  maxReplicas: 10\n  metrics:\n  - type: Resource\n    resource:\n      name: cpu\n      target: {type: Utilization, averageUtilization: 50}',
      },
      {
        text: 'averageUtilization 是所有 Pod 平均使用率的目標，以 requests 為基準：requests 250m、用 125m 就是 50%。',
      },
      {
        text: '期望副本數 = ceil(目前副本數 × 目前值 ÷ 目標值)。縮減預設有 5 分鐘穩定期，避免來回抖動。',
      },
    ],
    tasks: [
      {
        type: 'slider',
        prompt: 'web 的 CPU requests 是 200m，希望每個 Pod 平均用量維持在約 100m。averageUtilization 拉到多少？',
        label: 'averageUtilization',
        min: 0,
        max: 100,
        step: 10,
        unit: '%',
        answer: 50,
        scene: 'bar',
        explain: '目前 4 個 Pod、平均 80%，目標 50%：ceil(4 × 80 ÷ 50) = 7 個。目標設太低會太早擴容、浪費資源；設太高會來不及應付尖峰。',
        hint: '使用率的分母是 requests，不是 Node 的整顆 CPU。',
      },
      {
        type: 'fill',
        prompt: '補上空格：HPA 指向 web Deployment，最少 2 個、最多 10 個。',
        yaml: 'apiVersion: ___1___\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: web\nspec:\n  ___2___:\n    apiVersion: apps/v1\n    kind: Deployment\n    name: web\n  minReplicas: 2\n  ___3___: 10\n  metrics:\n  - type: Resource\n    resource: {name: cpu, target: {type: Utilization, averageUtilization: 50}}',
        chips: ['autoscaling/v2', 'autoscaling/v1', 'apps/v1', 'scaleTargetRef', 'targetRef', 'maxReplicas'],
        answer: ['autoscaling/v2', 'scaleTargetRef', 'maxReplicas'],
        explain: 'autoscaling/v1 只支援 CPU，v2 才有 metrics 陣列，能組合記憶體與自訂指標。HPA 接手後，Deployment 的 replicas 由它決定，手動改會被蓋掉。',
        hint: '要寫 metrics 陣列，得選較新的 API 版本。',
      },
    ],
    realWorld: 'kubectl get hpa web --watch',
  },
  {
    id: 'vpa',
    order: 26,
    area: 4,
    title: 'VPA 與 in-place resize',
    color: 'red',
    partName: '調壓閥',
    blueprintFocus: ['pod'],
    story: [
      '有些皮克敏的背包總是太大或太小。歐利馬不想多生，只想幫每隻換合身的背包。',
      '這次調的是每一隻的飯量，不是隻數。合身的皮克敏才扛得動調壓閥。',
    ],
    teach: [
      {
        text: 'VPA 依歷史用量建議或調整 requests（limits 依比例跟著調）。HPA 增減 Pod 數量，VPA 調整每個 Pod 的大小。',
      },
      {
        text: 'VPA 不是內建資源，要另外安裝 Kubernetes autoscaler 專案的元件。updateMode 決定它做到哪一步。',
        yaml: 'apiVersion: autoscaling.k8s.io/v1\nkind: VerticalPodAutoscaler\nmetadata:\n  name: web\nspec:\n  targetRef:\n    apiVersion: apps/v1\n    kind: Deployment\n    name: web\n  updatePolicy:\n    updateMode: "Off"',
      },
      {
        text: 'Off 只給建議；Initial 只在建立 Pod 時套用；Recreate 驅逐重建。Auto 已棄用。InPlaceOrRecreate 會先試原地調整。',
      },
      {
        text: 'in-place Pod resize 在 1.33 進入 beta、1.35 正式 GA：透過 resize 子資源改 CPU、記憶體，不必重建 Pod。',
      },
    ],
    tasks: [
      {
        type: 'diagnose',
        prompt: '想先看 VPA 建議多少，完全不動正在跑的 Pod。updateMode 選哪個？',
        options: ['Off', 'Initial', 'Recreate', 'Auto'],
        answer: 0,
        explain: 'Off 只把建議寫進 VPA 的 status，用 kubectl describe vpa 查看。先跑一陣子 Off 確認建議合理，再改成 Initial、Recreate 或 InPlaceOrRecreate。',
        hint: '要的是「只看，不動手」。',
      },
      {
        type: 'diagnose',
        prompt: 'web 已經用 HPA 依 CPU 使用率擴縮。再讓 VPA 以 Recreate 自動調 CPU requests，會怎樣？',
        options: [
          '互相干擾：VPA 改了 requests，使用率跟著變，HPA 隨之亂擴縮',
          '完全沒問題，兩者會自動協調',
          'HPA 會被自動停用',
          'VPA 只調 limits，不影響 HPA',
        ],
        answer: 0,
        explain: 'HPA 的使用率以 requests 為分母，VPA 一改 requests，百分比就跳動。常見做法：HPA 改用自訂指標，或 VPA 只開 Off 當參考。',
        hint: '回想 HPA 的使用率是除以什麼算出來的。',
      },
    ],
    realWorld: 'kubectl describe vpa web',
  },
  {
    id: 'rbac',
    order: 27,
    area: 5,
    title: 'RBAC',
    color: 'yellow',
    partName: '門禁卡',
    blueprintFocus: ['sa', 'role', 'rb'],
    story: [
      '最終試煉的入口有一道閘門，只有拿到門禁卡的皮克敏才能通過。',
      '黃皮克敏負責通訊。歐利馬要決定誰能看、誰能改，誰什麼都不能碰。',
    ],
    teach: [
      {
        text: 'RBAC 決定「誰」能對「哪些資源」做「哪些動作」。權限只能加，不能扣；沒給的一律拒絕。',
      },
      {
        text: 'Role 是一張權限清單，只在自己的 Namespace 有效。要跨整座叢集，改用 ClusterRole。',
        yaml: 'apiVersion: rbac.authorization.k8s.io/v1\nkind: Role\nmetadata:\n  name: pod-reader\n  namespace: web\nrules:\n- apiGroups: [""]\n  resources: [pods]\n  verbs: [get, list, watch]',
      },
      {
        text: 'RoleBinding 用 roleRef 指向 Role，用 subjects 指定給誰。roleRef 建立後不能改，要換只能刪掉重建。',
      },
      {
        text: 'Pod 用 spec.serviceAccountName 指定身分，沒寫就用 default。用 kubectl auth can-i 驗證權限。',
      },
    ],
    tasks: [
      {
        type: 'connect',
        prompt: '把通行證接起來：RoleBinding 指向 Role 與 ServiceAccount，ServiceAccount 再把身分交給 Pod。',
        nodes: ['role', 'rb', 'sa', 'pod'],
        edges: [
          { from: 'rb', to: 'role', kind: 'ref' },
          { from: 'rb', to: 'sa', kind: 'ref' },
          { from: 'sa', to: 'pod', kind: 'ref' },
        ],
        explain: '三者都是參照，沒有擁有關係：刪掉 RoleBinding，Role 和 ServiceAccount 還在，只是權限斷了。Role 本身不指名任何人，要靠 RoleBinding 才生效。',
        hint: 'Role 只是清單，誰把清單和身分連在一起？',
      },
      {
        type: 'fill',
        prompt: '把 Role pod-reader 綁給 ServiceAccount web。',
        yaml: 'apiVersion: rbac.authorization.k8s.io/v1\nkind: RoleBinding\nmetadata:\n  name: web-read\n  namespace: web\nsubjects:\n- kind: ___1___\n  name: web\n  namespace: web\nroleRef:\n  apiGroup: rbac.authorization.k8s.io\n  kind: ___2___\n  name: pod-reader',
        chips: ['ServiceAccount', 'Role', 'Pod', 'RoleBinding', 'ClusterRoleBinding'],
        answer: ['ServiceAccount', 'Role'],
        explain: 'subjects 可以是 User、Group 或 ServiceAccount，ServiceAccount 要寫 namespace。roleRef 也能指向 ClusterRole，權限仍只在這個 Namespace 生效。',
        hint: '一格填「身分」的種類，一格填「權限清單」的種類。',
      },
      {
        type: 'diagnose',
        prompt: 'web 只綁了上一題的 pod-reader。這行輸出代表什麼？',
        output: '$ kubectl auth can-i delete pods --as=system:serviceaccount:web:web -n web\nno',
        options: [
          'ServiceAccount web 沒有刪除 Pod 的權限，因為 Role 的 verbs 沒有 delete',
          'ServiceAccount web 不存在',
          'Namespace web 裡沒有任何 Pod',
          'kubectl 的 context 設錯了',
        ],
        answer: 0,
        explain: 'can-i 只回 yes 或 no，不會真的執行動作，適合上線前檢查。pod-reader 只給 get、list、watch，要刪除就得在 verbs 加 delete。最小權限：只給剛好夠用的。',
        hint: '回頭看 pod-reader 的 verbs 列了哪些動作。',
      },
    ],
    realWorld: 'kubectl auth can-i list pods --as=system:serviceaccount:web:web -n web',
  },
  {
    id: 'pod-security',
    order: 28,
    area: 5,
    title: 'Pod Security Admission 與 securityContext',
    color: 'red',
    partName: '防護罩',
    blueprintFocus: ['ns', 'pod'],
    story: [
      '洞窟深處瀰漫毒氣。沒穿防護裝的皮克敏，一進去就會被擋下來。',
      '紅皮克敏排好隊。歐利馬要先替每隻罩上防護罩，扣好安全扣。',
    ],
    teach: [
      {
        text: 'PodSecurityPolicy 在 1.25 已移除。改用內建的 Pod Security Admission：在 Namespace 貼 label。',
      },
      {
        text: '三個等級：privileged 不限制；baseline 擋已知的提權做法；restricted 最嚴格，要求強化設定。',
        yaml: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: web\n  labels:\n    pod-security.kubernetes.io/enforce: restricted\n    pod-security.kubernetes.io/warn: restricted',
      },
      {
        text: '三種模式：enforce 違規就拒絕建立 Pod；warn 只回警告給使用者；audit 寫進稽核日誌。三者可設不同等級。',
      },
      {
        text: 'restricted 要求非 root、禁提權、丟掉所有 capabilities、seccomp 用 RuntimeDefault 或 Localhost。',
        yaml: 'securityContext:\n  runAsNonRoot: true\n  allowPrivilegeEscalation: false\n  capabilities:\n    drop: ["ALL"]\n  seccompProfile:\n    type: RuntimeDefault',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '讓 Namespace web 直接拒絕不符最嚴格等級的 Pod。',
        yaml: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: web\n  labels:\n    pod-security.kubernetes.io/___1___: ___2___',
        chips: ['enforce', 'warn', 'restricted', 'baseline', 'privileged'],
        answer: ['enforce', 'restricted'],
        explain: 'enforce 只檢查新建立的 Pod，已在跑的不會被趕走。可以再加 enforce-version 釘住版本，避免叢集升級後規則悄悄變嚴。',
        hint: '要「擋下來」，不是「提醒」；要最嚴格的那一級。',
      },
      {
        type: 'diagnose',
        prompt: '想先在 kubectl apply 時看到哪些 Pod 會違規，但暫時不擋部署。Namespace 該加哪個 label？',
        options: [
          'pod-security.kubernetes.io/enforce: restricted',
          'pod-security.kubernetes.io/warn: restricted',
          'pod-security.kubernetes.io/audit: restricted',
          'pod-security.kubernetes.io/enforce: privileged',
        ],
        answer: 1,
        explain: 'warn 把警告直接回給執行 kubectl 的人；audit 只寫進 API server 的稽核日誌，終端機看不到。常見做法：先開 warn 與 audit，清完違規再開 enforce。',
        hint: '三種模式裡，哪一種的訊息會出現在你的終端機？',
      },
      {
        type: 'fill',
        prompt: '補上 restricted 要求的兩個欄位，讓這個 Pod 能進入 web。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginxinc/nginx-unprivileged:1.27\n    securityContext:\n      ___1___: true\n      ___2___: false\n      capabilities:\n        drop: ["ALL"]\n      seccompProfile:\n        type: RuntimeDefault',
        chips: ['runAsNonRoot', 'allowPrivilegeEscalation', 'runAsUser', 'privileged', 'readOnlyRootFilesystem'],
        answer: ['runAsNonRoot', 'allowPrivilegeEscalation'],
        explain: 'runAsNonRoot 要求映像檔真的用非 root 使用者跑，否則 kubelet 拒絕啟動容器；所以這裡換成 nginx-unprivileged。privileged: false 只過得了 baseline。',
        hint: '一個管「用誰的身分跑」，一個管「能不能拿到更多權限」。',
      },
    ],
    realWorld: 'kubectl label --dry-run=server --overwrite ns web pod-security.kubernetes.io/enforce=restricted',
  },
  {
    id: 'helm',
    order: 29,
    area: 5,
    title: 'Helm 與 Kustomize',
    color: 'blue',
    partName: '機械臂',
    blueprintFocus: ['helm'],
    story: [
      '最後要裝上機械臂，零件一大批。歐利馬不想一個一個搬，想把整套打包好。',
      '藍皮克敏扛來一本組裝手冊：同一份藍圖，換幾個參數就能用在不同地方。',
    ],
    teach: [
      {
        text: 'Helm 是 Kubernetes 的套件管理工具。chart 是一包 YAML 樣板，values.yaml 放可調整的值，裝進叢集的實例叫 release。',
      },
      {
        text: '樣板用 {{ .Values.xxx }} 讀 values。換環境只要換一份 values 檔，樣板不用動。',
        yaml: '# values.yaml\nreplicaCount: 3\nimage:\n  tag: "1.27"\n\n# templates/deployment.yaml（節錄）\nspec:\n  replicas: {{ .Values.replicaCount }}',
      },
      {
        text: 'helm upgrade --install 沒裝過就安裝、裝過就升級。每次都記一個 revision，出錯用 helm rollback 退回。',
      },
      {
        text: 'Kustomize 不用樣板：base 放共用 YAML，overlays 依環境疊加修改。kubectl 內建，用 kubectl apply -k。',
        yaml: '# overlays/prod/kustomization.yaml\napiVersion: kustomize.config.k8s.io/v1beta1\nkind: Kustomization\nresources:\n- ../../base\nreplicas:\n- name: web\n  count: 5',
      },
    ],
    tasks: [
      {
        type: 'match',
        prompt: '這些東西各屬於哪個工具？',
        items: ['Chart.yaml', 'values.yaml', '{{ .Values.replicaCount }}', 'helm rollback', 'overlays/prod', 'kustomization.yaml', 'kubectl apply -k'],
        buckets: ['Helm', 'Kustomize'],
        answer: [0, 0, 0, 0, 1, 1, 1],
        explain: 'Helm 靠樣板加 values 產生 YAML，還會記錄 release 歷史；Kustomize 直接疊加修改原始 YAML，沒有樣板語法，也沒有 release 概念。兩者也能混用。',
        hint: '有大括號樣板、有版本紀錄的是一邊；靠目錄疊加的是另一邊。',
      },
      {
        type: 'fill',
        prompt: '第一次把 chart 裝成 release web，之後改了 values 再升級。',
        yaml: '# 第一次安裝\nhelm ___1___ web ./chart -f ___2___ -n web\n\n# 改了 values 之後\nhelm ___3___ web ./chart -f values.yaml -n web',
        chips: ['install', 'values.yaml', 'upgrade', 'Chart.yaml', 'create', 'apply'],
        answer: ['install', 'values.yaml', 'upgrade'],
        explain: 'Chart.yaml 描述 chart 本身的名稱與版本，不是給 -f 用的設定值。CI 裡常直接寫 helm upgrade --install，第一次和之後都用同一行。',
        hint: '兩份 YAML：一份描述 chart 自己，一份留給使用者覆寫。',
      },
      {
        type: 'diagnose',
        prompt: 'revision 2 上線後 Pod 一直 CrashLoopBackOff。要退回 revision 1，用哪個指令？',
        output: '$ helm history web -n web\nREVISION  UPDATED                   STATUS      CHART      APP VERSION  DESCRIPTION\n1         Sat Oct 24 10:02:11 2026  superseded  web-0.1.0  1.0          Install complete\n2         Sat Oct 24 11:15:40 2026  deployed    web-0.2.0  1.1          Upgrade complete',
        options: [
          'helm rollback web 1 -n web',
          'helm uninstall web -n web',
          'kubectl rollout undo deploy/web -n web',
          'helm install web ./chart -n web',
        ],
        answer: 0,
        explain: 'rollback 會產生新的 revision 3，內容等於 revision 1。用 kubectl rollout undo 只退 Deployment，Helm 的紀錄還停在 revision 2，下次升級又會蓋回去。',
        hint: '用同一個工具退版，紀錄才對得起來。',
      },
    ],
    realWorld: 'helm upgrade --install web ./chart -f values.yaml -n web',
  },
  {
    id: 'final-deploy',
    order: 30,
    area: 5,
    title: '總關：從零部署',
    color: 'red',
    partName: '艦橋核心',
    final: true,
    blueprintFocus: ['ns', 'deploy', 'svc', 'gw', 'route', 'cm', 'secret', 'sts', 'pvc', 'hpa', 'sa'],
    story: [
      '最後一個零件「艦橋核心」就在眼前……太空船幾乎完工，只差引擎點火。',
      '點火條件：把一整套服務從零部署上船。歐利馬，帶著皮克敏，一步一步來，然後回家！',
    ],
    teach: [
      {
        text: '目標架構三層：web 接 Gateway 進來的流量；api 讀 ConfigMap 與 Secret；db 用 StatefulSet 加 PVC 存資料。',
      },
      {
        text: '部署順序看相依：先 Namespace，再設定與身分（ConfigMap、Secret、ServiceAccount），然後工作負載，最後接上入口與 HPA。',
      },
      {
        text: '每答對一步，YAML 會累積成「已部署 manifest」。實務上把它們存成一個目錄，一次 kubectl apply -f 整個目錄。',
        yaml: '# manifests/\n#   00-namespace.yaml   Namespace shop\n#   10-config.yaml      ConfigMap、Secret\n#   20-rbac.yaml        ServiceAccount、Role、RoleBinding\n#   30-web.yaml         Deployment、Service\n#   40-api.yaml         Deployment\n#   50-db.yaml          headless Service、StatefulSet\n#   60-gateway.yaml     Gateway、HTTPRoute\n#   70-hpa.yaml         HPA',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '第一步：開一個房間。建立 Namespace shop，之後所有物件都放進去。',
        yaml: 'apiVersion: v1\nkind: ___1___\nmetadata:\n  name: ___2___',
        chips: ['Namespace', 'shop', 'Project', 'default', 'web'],
        answer: ['Namespace', 'shop'],
        explain: 'Namespace 是整套服務的外框，後面每個物件的 metadata.namespace 都寫 shop。它要最先存在，否則其他物件 apply 時會出現 namespaces "shop" not found。',
        hint: 'kind 寫物件種類；名稱照題目說的房間名。',
        yamlSnippet: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: shop',
      },
      {
        type: 'slider',
        prompt: '前台 web 跑 nginx:1.27。平常 2 隻就夠，但要「倒一隻也照常撐住」。把洋蔥拉到對的數量。',
        label: 'replicas',
        min: 0,
        max: 6,
        step: 1,
        answer: 3,
        scene: 'onion',
        explain: 'web Deployment 是架構最前面的工作負載，Gateway 進來的流量最後都落在這幾個 Pod。容器先寫好 requests.cpu，後面的 HPA 才算得出 CPU 使用率。',
        hint: '平常需要的數量，再多留一隻備援。',
        yamlSnippet: 'apiVersion: apps/v1\nkind: Deployment\nmetadata: {name: web, namespace: shop}\nspec:\n  replicas: 3\n  selector: {matchLabels: {app: web}}\n  template:\n    metadata: {labels: {app: web}}\n    spec:\n      containers:\n      - name: web\n        image: nginx:1.27\n        ports: [{containerPort: 80}]\n        resources: {requests: {cpu: 100m}}',
      },
      {
        type: 'fill',
        prompt: '幫 web 掛門牌。Service 用 selector 找到 web 的 Pod，再把流量轉到 nginx 監聽的埠。',
        yaml: '# web 容器：nginx:1.27，containerPort: 80\napiVersion: v1\nkind: Service\nmetadata: {name: web, namespace: shop}\nspec:\n  selector:\n    app: ___1___\n  ports:\n  - port: 80\n    targetPort: ___2___',
        chips: ['web', '80', '8080', 'shop', 'nginx'],
        answer: ['web', '80'],
        explain: 'Service 是 web 的固定入口，下一步的 HTTPRoute 會指向它。targetPort 要等於容器真的在聽的埠；寫成 8080 時 Endpoints 照樣有，連線卻會被拒絕。',
        hint: 'selector 對 Pod 的 labels；targetPort 對容器的 containerPort。',
        yamlSnippet: 'apiVersion: v1\nkind: Service\nmetadata: {name: web, namespace: shop}\nspec:\n  selector: {app: web}\n  ports: [{port: 80, targetPort: 80}]',
      },
      {
        type: 'connect',
        prompt: '架起大門 shop-gw。把流量從叢集外一路接到 web 的 Pod。',
        nodes: ['internet', 'gw', 'route', 'svc', 'pod'],
        edges: [
          { from: 'internet', to: 'gw', kind: 'ref' },
          { from: 'gw', to: 'route', kind: 'ref' },
          { from: 'route', to: 'svc', kind: 'ref' },
          { from: 'svc', to: 'pod', kind: 'ref' },
        ],
        explain: 'Gateway 是整套服務唯一的對外入口，流量依序經 HTTPRoute、Service 到 Pod，四段都是參照。Gateway 要有對應的 GatewayClass 與控制器，大門才會真的打開。',
        hint: '從叢集外出發，一關一關往裡走，最後落在皮克敏身上。',
        yamlSnippet: 'apiVersion: gateway.networking.k8s.io/v1\nkind: Gateway\nmetadata: {name: shop-gw, namespace: shop}\nspec:\n  gatewayClassName: example\n  listeners:\n  - {name: http, protocol: HTTP, port: 80}',
      },
      {
        type: 'fill',
        prompt: '寫路標 HTTPRoute：往上掛到大門 shop-gw，往下把流量交給 Service web。',
        yaml: '# Gateway: shop-gw\n# Service: web (port: 80)\napiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata: {name: web, namespace: shop}\nspec:\n  ___1___: [{name: shop-gw}]\n  rules:\n  - backendRefs: [{name: ___2___, port: 80}]',
        chips: ['parentRefs', 'gatewayRef', 'web', 'shop-gw', 'nginx'],
        answer: ['parentRefs', 'web'],
        explain: 'HTTPRoute 是大門和 web 之間的路標：parentRefs 掛到 Gateway，backendRefs 指向 Service 名稱與 port。舊作法是 Ingress，新專案改用 Gateway API。',
        hint: '一個欄位往上掛到大門，另一個往下指到門牌。',
        yamlSnippet: 'apiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata: {name: web, namespace: shop}\nspec:\n  parentRefs: [{name: shop-gw}]\n  rules:\n  - backendRefs: [{name: web, port: 80}]',
      },
      {
        type: 'match',
        prompt: '輪到後台 api。把它要讀的設定分到 ConfigMap 或 Secret。',
        items: ['LOG_LEVEL=info', 'DB_HOST=db-0.db.shop.svc.cluster.local', 'POSTGRES_PASSWORD', 'PAYMENT_TOKEN'],
        buckets: ['ConfigMap api-config', 'Secret shop-secret'],
        answer: [0, 0, 1, 1],
        explain: 'api 是中間層，設定從 Pod 外部注入：一般值放 ConfigMap，密碼與 token 放 Secret。DB_HOST 指向 db-0.db，正是後面 StatefulSet 加 headless Service 給的固定名字。',
        hint: '問自己：這個值被別人看到，會不會出事？',
        yamlSnippet: 'apiVersion: v1\nkind: ConfigMap\nmetadata: {name: api-config, namespace: shop}\ndata:\n  LOG_LEVEL: info\n  DB_HOST: db-0.db.shop.svc.cluster.local',
      },
      {
        type: 'fill',
        prompt: '把密碼裝進 Secret shop-secret。你想直接寫明文，讓 API server 幫你轉成 base64。',
        yaml: 'apiVersion: v1\nkind: ___1___\nmetadata: {name: shop-secret, namespace: shop}\ntype: Opaque\n___2___:\n  POSTGRES_PASSWORD: change-me\n  PAYMENT_TOKEN: tok-demo-123',
        chips: ['Secret', 'ConfigMap', 'stringData', 'data', 'secretData'],
        answer: ['Secret', 'stringData'],
        explain: 'shop-secret 給 api 和 db 共用。stringData 收明文，寫入時併進 data 並以 base64 存放。base64 不是加密：要開 etcd 靜態加密，也別把真密碼推進 Git。',
        hint: '兩個候選欄位，一個要你自己先編碼，另一個不用。',
        yamlSnippet: 'apiVersion: v1\nkind: Secret\nmetadata: {name: shop-secret, namespace: shop}\ntype: Opaque\nstringData:\n  POSTGRES_PASSWORD: change-me\n  PAYMENT_TOKEN: tok-demo-123',
      },
      {
        type: 'fill',
        prompt: '讓 api 一次把 api-config 與 shop-secret 的所有鍵都變成環境變數。',
        yaml: '# api Deployment（節錄）\napiVersion: apps/v1\nkind: Deployment\nmetadata: {name: api, namespace: shop}\nspec:\n  template:\n    spec:\n      serviceAccountName: api\n      containers:\n      - name: api\n        image: example/shop-api:1.0\n        envFrom:\n        - ___1___: {name: api-config}\n        - ___2___: {name: shop-secret}',
        chips: ['configMapRef', 'secretRef', 'configMapKeyRef', 'secretKeyRef', 'valueFrom'],
        answer: ['configMapRef', 'secretRef'],
        explain: 'api Deployment 用 envFrom 吃進整份設定，這就是 ConfigMap、Secret 與 Pod 的參照關係。環境變數只在容器啟動時讀一次，改了設定要重啟 Pod 才生效。',
        hint: '整份吃進來用 envFrom；名稱裡帶 Key 的只拿單一個鍵。',
        yamlSnippet: 'apiVersion: apps/v1\nkind: Deployment\nmetadata: {name: api, namespace: shop}\nspec:\n  selector: {matchLabels: {app: api}}\n  template:\n    metadata: {labels: {app: api}}\n    spec:\n      serviceAccountName: api\n      containers:\n      - name: api\n        image: example/shop-api:1.0\n        envFrom:\n        - configMapRef: {name: api-config}\n        - secretRef: {name: shop-secret}',
      },
      {
        type: 'connect',
        prompt: '輪到資料庫 db。它需要固定名字和自己的儲存空間。把管理鏈和儲存鏈連起來。',
        nodes: ['sts', 'pod', 'pvc', 'pv'],
        edges: [
          { from: 'sts', to: 'pod', kind: 'own' },
          { from: 'pvc', to: 'pv', kind: 'own' },
        ],
        explain: 'db 是架構最底層。StatefulSet 直接擁有 Pod，名稱固定為 db-0；PVC 綁定 PV 保存資料。再配上 clusterIP: None 的 headless Service db，api 就能用 db-0.db 找到它。',
        hint: '這裡少了 ReplicaSet 那一層。儲存鏈是「申請單」指向「實際空間」。',
        yamlSnippet: 'apiVersion: v1\nkind: Service\nmetadata: {name: db, namespace: shop}\nspec:\n  clusterIP: None\n  selector: {app: db}\n  ports: [{port: 5432}]',
      },
      {
        type: 'fill',
        prompt: '補上 db 的 StatefulSet：對上 headless Service，並讓每個 Pod 自動申請一張自己的 PVC。',
        yaml: 'apiVersion: apps/v1\nkind: StatefulSet\nmetadata: {name: db, namespace: shop}\nspec:\n  serviceName: ___1___\n  selector: {matchLabels: {app: db}}\n  template:\n    metadata: {labels: {app: db}}\n    spec:\n      containers:\n      - name: db\n        image: postgres:17\n        volumeMounts: [{name: data, mountPath: /var/lib/postgresql/data, subPath: pgdata}]\n  ___2___:\n  - metadata: {name: data}',
        chips: ['db', 'volumeClaimTemplates', 'volumes', 'web', 'persistentVolumeClaim'],
        answer: ['db', 'volumeClaimTemplates'],
        explain: 'volumeClaimTemplates 幫 db-0 建出 PVC data-db-0。Pod 重建時依名字掛回同一張 PVC，資料不會丟。刪除或縮容 StatefulSet 時，PVC 預設保留。',
        hint: 'serviceName 填上一步那個 headless Service；儲存要每個 Pod 各一張，選會自動複製的欄位。',
        yamlSnippet: 'apiVersion: apps/v1\nkind: StatefulSet\nmetadata: {name: db, namespace: shop}\nspec:\n  serviceName: db\n  selector: {matchLabels: {app: db}}\n  template:\n    metadata: {labels: {app: db}}\n    spec:\n      containers:\n      - name: db\n        image: postgres:17\n        env: [{name: POSTGRES_PASSWORD, valueFrom: {secretKeyRef: {name: shop-secret, key: POSTGRES_PASSWORD}}}]\n        volumeMounts: [{name: data, mountPath: /var/lib/postgresql/data, subPath: pgdata}]\n  volumeClaimTemplates: [{metadata: {name: data}, spec: {accessModes: [ReadWriteOnce], resources: {requests: {storage: 1Gi}}}}]',
      },
      {
        type: 'slider',
        prompt: 'web 交給 HPA 自動調整：minReplicas 3，目標 CPU 70%。壓測：每隻 web 在 CPU 70% 時約撐 200 rps，尖峰約 1800 rps。maxReplicas 至少要幾隻？',
        label: 'maxReplicas',
        min: 1,
        max: 15,
        step: 1,
        answer: 9,
        scene: 'onion',
        explain: 'HPA 掛在 web Deployment 上，依 CPU 使用率在 3～9 隻之間調整，指標來自 metrics-server。交給 HPA 後常把 Deployment 的 replicas 拿掉，免得每次 apply 都蓋回 3。',
        hint: '尖峰總量除以每隻能撐的量。',
        yamlSnippet: 'apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata: {name: web, namespace: shop}\nspec:\n  scaleTargetRef: {apiVersion: apps/v1, kind: Deployment, name: web}\n  minReplicas: 3\n  maxReplicas: 9\n  metrics:\n  - type: Resource\n    resource:\n      name: cpu\n      target: {type: Utilization, averageUtilization: 70}',
      },
      {
        type: 'connect',
        prompt: 'api 要用 API 讀 ConfigMap 做熱更新。給它身分 api，再用 RoleBinding 綁上只讀 configmaps 的 Role。',
        nodes: ['role', 'rb', 'sa', 'pod'],
        edges: [
          { from: 'rb', to: 'role', kind: 'ref' },
          { from: 'rb', to: 'sa', kind: 'ref' },
          { from: 'sa', to: 'pod', kind: 'ref' },
        ],
        explain: 'RBAC 是整套服務的權限層，api Pod 用 serviceAccountName 帶著 SA。SA 不存在時 Pod 建不起來，ReplicaSet 會一直重試，所以實務上 SA 比 Deployment 先部署。',
        hint: 'Role 只是清單。誰把清單和身分綁在一起？身分又跟著誰出門？',
        yamlSnippet: 'apiVersion: v1\nkind: ServiceAccount\nmetadata: {name: api, namespace: shop}\n---\napiVersion: rbac.authorization.k8s.io/v1\nkind: Role\nmetadata: {name: config-reader, namespace: shop}\nrules:\n- {apiGroups: [""], resources: [configmaps], verbs: [get, list, watch]}\n---\napiVersion: rbac.authorization.k8s.io/v1\nkind: RoleBinding\nmetadata: {name: api-config-reader, namespace: shop}\nsubjects: [{kind: ServiceAccount, name: api, namespace: shop}]\nroleRef: {kind: Role, name: config-reader, apiGroup: rbac.authorization.k8s.io}',
      },
      {
        type: 'diagnose',
        prompt: '十幾份 YAML 都存進 manifests/ 目錄了。哪個指令能一次把整個目錄部署上去？',
        options: [
          'kubectl apply -f ./manifests/',
          'kubectl apply ./manifests/',
          'kubectl run shop --image=./manifests/',
          'kubectl get -f ./manifests/',
        ],
        answer: 0,
        explain: 'apply -f 接目錄會依檔名順序套用，所以常用 00-namespace.yaml 這類前綴讓 Namespace 先建。加 -R 連子目錄；有 kustomization.yaml 時改用 kubectl apply -k。',
        hint: 'apply 要用旗標指定檔案從哪裡來。',
        yamlSnippet: '# $ kubectl apply -f ./manifests/\n# namespace/shop created\n# configmap/api-config created\n# secret/shop-secret created\n# serviceaccount/api created\n# role.rbac.authorization.k8s.io/config-reader created\n# rolebinding.rbac.authorization.k8s.io/api-config-reader created\n# deployment.apps/web created\n# service/web created\n# deployment.apps/api created\n# service/db created\n# statefulset.apps/db created\n# gateway.gateway.networking.k8s.io/shop-gw created\n# httproute.gateway.networking.k8s.io/web created\n# horizontalpodautoscaler.autoscaling/web created',
      },
    ],
    realWorld: 'kubectl apply -f ./manifests/',
  },
];

if (typeof module !== 'undefined') module.exports = { LEVELS };
