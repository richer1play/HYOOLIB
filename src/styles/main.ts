// 그래픽 대안 시안 페이지 (개발 서버 전용): styles.html
import { present } from "./common";
import { renderHD } from "./hdpixel";
import { renderIso } from "./iso";
import { renderVector } from "./vector";

const renderers: [string, () => HTMLCanvasElement, number][] = [
  ["style-a", renderHD, 2],
  ["style-b", renderIso, 2],
  ["style-c", renderVector, 1],
];

async function main() {
  for (const [id, render, scale] of renderers) {
    const target = document.getElementById(id) as HTMLCanvasElement;
    present(target, render(), scale);
  }
  (window as unknown as { __ready: boolean }).__ready = true;
}
main();
