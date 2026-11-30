// 叢集元件藍圖：Control Plane 指揮中心＋Worker Node 作戰基地。格式同 BLUEPRINT（見 blueprint.js 開頭說明）。
// worker-2 以 mirrorOf 畫成 worker-1 的 ghost 複本（不可點）。節點 id 不可與 BLUEPRINT 重複。
// 座標系：viewBox 0 0 720 1000。
const COMPONENTS = {
  width: 720,
  height: 1000,
  initialWidth: 720, // 完整版一開啟就看整張（元件少，不必放大）
  groups: [
    { id: 'cp', label: 'Control Plane 指揮中心', x: 60, y: 130, w: 600, h: 270, style: 'solid' },
    { id: 'worker-1', label: 'Worker Node 1 作戰基地', x: 60, y: 450, w: 290, h: 380, style: 'soft', labelBottom: true },
    { id: 'worker-2', label: 'Worker Node 2 作戰基地', x: 370, y: 450, w: 290, h: 380, style: 'soft', mirrorOf: 'worker-1', labelBottom: true },
  ],
  podSlots: [],
  legend: {
    x: 70, y: 875, colWidth: 270,
    colors: [['blue', '藍：指揮中心元件'], ['yellow', '黃：資料庫（etcd）'], ['grey', '灰：Node 上的元件、玩家'], ['red', '紅：Pod（真正跑程式）']],
    lines: [['own', '實線：建立／控制'], ['ref', '虛線：呼叫或監看']],
    boxes: [['solid', 'Control Plane：做決定、記狀態'], ['soft', 'Worker Node：機器，實際跑 Pod']],
  },
  nodes: [
    {
      id: 'user', abbr: 'you', label: '玩家（kubectl）', x: 330, y: 60, color: 'grey',
      unlockLevel: 'kubectl-basics',
      blurb: '你下的每個 kubectl 指令，都是送一個 HTTP 請求給 API Server。',
      yaml: '# ~/.kube/config（節錄）\ncurrent-context: kind-dev\ncontexts:\n- name: kind-dev\n  context:\n    cluster: kind-dev\n    user: kind-dev',
      cmd: 'kubectl get pods -v=6',
    },
    {
      id: 'apiserver', abbr: 'api', label: 'API Server', x: 330, y: 200, group: 'cp', color: 'blue',
      unlockLevel: 'components',
      blurb: '命令接收中心：所有元件都只跟它說話，它負責驗證請求並把狀態寫進 etcd。',
      yaml: '# /etc/kubernetes/manifests/kube-apiserver.yaml（節錄）\nspec:\n  containers:\n  - name: kube-apiserver\n    command:\n    - kube-apiserver\n    - --etcd-servers=https://127.0.0.1:2379\n    - --secure-port=6443',
      cmd: 'kubectl get --raw /readyz?verbose',
    },
    {
      id: 'etcd', abbr: 'etcd', label: 'etcd', x: 530, y: 200, group: 'cp', color: 'yellow',
      unlockLevel: 'components',
      blurb: '戰況資料庫：整個叢集的狀態都存在這裡，只有 API Server 會直接讀寫它。',
      yaml: '# /etc/kubernetes/manifests/etcd.yaml（節錄）\nspec:\n  containers:\n  - name: etcd\n    command:\n    - etcd\n    - --data-dir=/var/lib/etcd\n    - --listen-client-urls=https://127.0.0.1:2379',
      cmd: 'kubectl -n kube-system get pod -l component=etcd',
    },
    {
      id: 'scheduler', abbr: 'sched', label: 'Scheduler', x: 170, y: 330, group: 'cp', color: 'blue',
      unlockLevel: 'components',
      blurb: '軍力調度官：看到還沒分配的 Pod，就挑一台合適的 Node 給它。',
      yaml: '# 排程結果寫在 Pod 上\nspec:\n  nodeName: worker-1\n# 影響排程的設定\n  nodeSelector:\n    disktype: ssd',
      cmd: 'kubectl get pod web -o wide',
    },
    {
      id: 'ctrl-mgr', abbr: 'ctrl', label: 'Controller Manager', x: 530, y: 330, group: 'cp', color: 'blue',
      unlockLevel: 'components',
      blurb: '軍團管理官：不停比對「想要的狀態」和「實際狀態」，少了就補、多了就刪。',
      yaml: '# Deployment 說要 3 個\nspec:\n  replicas: 3\n# 實際只剩 2 個時，controller 會再建一個\nstatus:\n  readyReplicas: 2',
      cmd: 'kubectl -n kube-system get pod -l component=kube-controller-manager',
    },
    {
      id: 'kubelet', abbr: 'kubelet', label: 'kubelet', x: 150, y: 530, group: 'worker-1', color: 'grey',
      unlockLevel: 'components',
      blurb: '基地管理員：每台 Node 上一個，向 API Server 領任務，叫 Container Runtime 把 Pod 跑起來。',
      yaml: '# /var/lib/kubelet/config.yaml（節錄）\napiVersion: kubelet.config.k8s.io/v1beta1\nkind: KubeletConfiguration\nstaticPodPath: /etc/kubernetes/manifests',
      cmd: 'systemctl status kubelet',
    },
    {
      id: 'runtime', abbr: 'cri', label: 'Container Runtime', x: 150, y: 650, group: 'worker-1', color: 'grey',
      unlockLevel: 'components',
      blurb: '真正拉映像檔、啟動容器的程式，例如 containerd；kubelet 透過 CRI 跟它溝通。',
      yaml: '# Node 回報的 runtime 版本\nstatus:\n  nodeInfo:\n    containerRuntimeVersion: containerd://2.0.0',
      cmd: 'crictl ps',
    },
    {
      id: 'c-pod', abbr: 'pod', label: 'Pod', x: 150, y: 770, group: 'worker-1', color: 'red',
      unlockLevel: 'what-is-k8s',
      blurb: 'Kubernetes 最小的部署單位，裡面裝一個或多個容器。',
      yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27',
      cmd: 'kubectl get pods -o wide',
    },
    {
      id: 'kube-proxy', abbr: 'proxy', label: 'kube-proxy', x: 270, y: 650, group: 'worker-1', color: 'grey',
      unlockLevel: 'components',
      blurb: '監看 Service 的變化，在 Node 上設定轉送規則，讓流量找得到 Pod（有些網路外掛會取代它）。',
      yaml: '# kube-system 裡的 DaemonSet，每台 Node 一個\nkind: DaemonSet\nmetadata:\n  name: kube-proxy\n  namespace: kube-system',
      cmd: 'kubectl -n kube-system get ds kube-proxy',
    },
  ],
  edges: [
    { from: 'user', to: 'apiserver', kind: 'ref' },
    { from: 'apiserver', to: 'etcd', kind: 'ref' },
    { from: 'apiserver', to: 'scheduler', kind: 'ref' },
    { from: 'scheduler', to: 'apiserver', kind: 'ref' },
    { from: 'apiserver', to: 'ctrl-mgr', kind: 'ref' },
    { from: 'ctrl-mgr', to: 'apiserver', kind: 'ref' },
    { from: 'apiserver', to: 'kubelet', kind: 'ref' },
    { from: 'kubelet', to: 'runtime', kind: 'own' },
    { from: 'runtime', to: 'c-pod', kind: 'own' },
    { from: 'kube-proxy', to: 'apiserver', kind: 'ref' },
  ],
};

if (typeof module !== 'undefined') module.exports = { COMPONENTS };
