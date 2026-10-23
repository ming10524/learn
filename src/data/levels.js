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
const LEVELS = [
  {
    id: '_sample',
    order: 1,
    area: 1,
    title: '範例關卡：第一個 Pod',
    color: 'red',
    partName: '紅皮克敏',
    blueprintFocus: ['pod'],
    story: ['歐尼昂船長的飛船墜落了，我們需要紅皮克敏幫忙，先建立第一個 Pod。'],
    teach: [
      {
        text: 'Pod 是 Kubernetes 最小的部署單位，裡面可以放一個或多個容器。',
        yaml: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: hello\nspec:\n  containers:\n  - name: web\n    image: nginx:1.27',
      },
    ],
    tasks: [
      {
        type: 'fill',
        prompt: '補上缺少的欄位，讓這個 Pod 可以建立。',
        yaml: 'apiVersion: ___1___\nkind: ___2___\nmetadata:\n  name: hello',
        chips: ['v1', 'Pod', 'Deployment', 'apps/v1'],
        answer: ['v1', 'Pod'],
      },
      {
        type: 'order',
        prompt: '依序排出建立 Pod 的步驟。',
        items: ['撰寫 pod.yaml', 'kubectl apply -f pod.yaml', 'kubectl get pods'],
        answer: [0, 1, 2],
      },
    ],
    realWorld: 'kubectl apply -f pod.yaml',
  },
];

if (typeof module !== 'undefined') module.exports = { LEVELS };
