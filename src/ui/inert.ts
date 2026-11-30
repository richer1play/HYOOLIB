// 대화창(시트·읽기 화면 등)이 열려 있는 동안 뒤 화면을 누르거나 Tab 으로 갈 수 없게 한다.
// 여러 대화창이 겹쳐도 마지막 것이 닫힐 때 풀리도록 열린 수를 센다.

const BACK = ["hud", "stage-wrap", "dock", "entry"];
const open = new Set<string>();

export function setModal(name: string, on: boolean) {
  if (on) open.add(name);
  else open.delete(name);
  for (const id of BACK) document.getElementById(id)?.toggleAttribute("inert", open.size > 0);
}
