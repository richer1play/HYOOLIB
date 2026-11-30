// 그래픽 대안 시안(styles.html) 공통 도구. 시안 전용이라 앱에는 들어가지 않는다.

export { rng, canvas, Px } from "../art/hd/px";

/** 작은 캔버스를 정수배로 키워 보여 주기 */
export function present(target: HTMLCanvasElement, art: HTMLCanvasElement, scale: number) {
  target.width = art.width * scale;
  target.height = art.height * scale;
  const ctx = target.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, target.width, target.height);
}

