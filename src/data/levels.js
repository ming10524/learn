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
    blueprintFocus: ['pod'],
    story: [
      '歐利馬的太空船撞上一顆陌生星球，零件散落一地。',
      '他遇見一群會聽指揮的小生物：皮克敏。在這顆星球上，指揮牠們的規則叫做 Kubernetes。',
    ],
    teach: [
      {
        text: '容器把程式和它需要的檔案打包成映像檔，搬到哪台機器跑都一樣。',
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
    blueprintFocus: ['pod'],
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
    blueprintFocus: ['pod'],
    story: [
      '歐利馬撿到一支遙控器，一按下去皮克敏就有回應。這支遙控器就是 kubectl。',
      '遙控器能切換頻道，對不同的叢集下指令。按錯頻道可就糟了！',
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
        chips: ['use-context', 'set-context', 'get-contexts', 'shop', 'default', 'kube-system'],
        answer: ['use-context', 'shop'],
        explain: 'use-context 改的是 kubeconfig 的 current-context，之後每個指令都打到 prod-tw。set-context 只修改 context 內容，不會切換。下指令前先確認 context，避免誤動正式環境。',
        hint: '一個指令是「切換」，一個是「修改」，一個是「列出」。',
      },
      {
        type: 'fill',
        prompt: '皮克敏剛重啟過。看它「上一次」當掉前的 log。',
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
    blueprintFocus: ['pod'],
    story: [
      '想練習指揮皮克敏，又不想碰正式環境？歐利馬決定先在自己的電腦上蓋一座迷你叢集。',
      '三位工匠前來推薦：kind、minikube、k3d。挑一個順手的吧！',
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
        hint: '名字本身就是縮寫，拆開唸看看。',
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
      '洋蔥會再生出新的皮克敏。不過歐利馬得先查清楚：牠是怎麼被吃掉的？',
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
        prompt: '把流量與管理鏈接起來：Service 指向 Pod，Deployment 透過 ReplicaSet 管理 Pod。',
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
];

if (typeof module !== 'undefined') module.exports = { LEVELS };
