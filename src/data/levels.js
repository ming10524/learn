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
