// 크리스마스 장식: 천장 가랜드(전구 반짝임), 트리(별·장식·전구), 선물 상자, 산타 모자 고양이.

import { Painter, sprite, bake } from "./pixel";
import { C } from "./palette";

const GREEN = "#2f6a3e";
const GREEN_LIGHT = "#4f8a5b";
const RED = "#c03a3a";
const GOLD = "#e8c050";
const BULBS = ["#ff6a6a", "#ffd75a", "#7ee08a", "#7ac0ff"];

/** 가랜드가 늘어지는 높이 (x 마다) */
const swagY = (x: number) => 6 + Math.round(3 * Math.sin((Math.PI * (x % 40)) / 40));

/** 정적인 부분 (배경에 한 번 그림): 가랜드 + 리본 */
export function drawGarland(p: Painter, width: number) {
  for (let x = 0; x < width; x++) {
    const y = swagY(x);
    p.px(x, y, GREEN);
    p.px(x, y + 1, x % 3 === 0 ? GREEN_LIGHT : GREEN);
    if (x % 5 === 0) p.px(x, y - 1, GREEN_LIGHT);
  }
  for (let x = 0; x <= width; x += 40) {
    p.rect(x - 2, 5, 2, 2, RED);
    p.rect(x + 1, 5, 2, 2, RED);
    p.px(x, 6, "#8e2a2a");
    p.px(x - 1, 7, RED);
    p.px(x + 1, 7, RED);
  }
}

/** 반짝이는 전구 (매 프레임) */
export function drawGarlandLights(p: Painter, width: number, tMs: number) {
  const step = Math.floor(tMs / 700);
  for (let i = 0, x = 4; x < width; i++, x += 8) {
    if ((i + step) % 4 === 0) continue; // 하나씩 꺼졌다 켜짐
    const y = swagY(x) + 2;
    p.px(x, y, BULBS[i % BULBS.length]);
  }
}

/** 트리: (x, y) 는 화분 아래 가운데 */
export function drawTree(p: Painter, cx: number, baseY: number, tMs: number) {
  // 그림자 + 받침
  p.rect(cx - 9, baseY - 1, 18, 2, "rgba(40,20,10,0.2)");
  p.rect(cx - 4, baseY - 7, 8, 6, "#a8423a");
  p.hline(cx - 4, baseY - 7, 8, "#c96a5e");
  p.hline(cx - 4, baseY - 4, 8, GOLD);
  p.rect(cx - 1, baseY - 10, 2, 3, C.woodDark);
  // 잎 3단
  const tiers = [
    { top: baseY - 46, h: 12, w: 11 },
    { top: baseY - 37, h: 14, w: 17 },
    { top: baseY - 26, h: 16, w: 25 },
  ];
  for (const tier of tiers) {
    for (let i = 0; i < tier.h; i++) {
      const half = Math.max(1, Math.round(((i + 1) / tier.h) * (tier.w / 2)));
      p.hline(cx - half, tier.top + i, half * 2, GREEN);
      p.px(cx - half, tier.top + i, "#24543a");
      if (i % 3 === 1) p.px(cx + half - 2, tier.top + i, GREEN_LIGHT);
    }
    p.hline(cx - Math.floor(tier.w / 2), tier.top + tier.h - 1, tier.w, "#24543a");
  }
  // 장식 공 (고정)
  const balls: [number, number, string][] = [
    [-2, -40, RED], [3, -33, GOLD], [-5, -29, "#7ac0ff"], [5, -24, RED], [-8, -18, GOLD], [1, -19, RED], [8, -14, "#7ac0ff"], [-3, -13, GOLD],
  ];
  for (const [dx, dy, c] of balls) {
    p.px(cx + dx, baseY + dy, c);
    p.px(cx + dx, baseY + dy + 1, c);
  }
  // 전구 (반짝)
  const step = Math.floor(tMs / 500);
  const lights: [number, number][] = [
    [1, -43], [-3, -36], [5, -37], [-6, -31], [2, -28], [7, -30], [-9, -22], [-1, -24], [9, -20], [-5, -16], [4, -16], [11, -14],
  ];
  lights.forEach(([dx, dy], i) => {
    if ((i + step) % 3 !== 0) p.px(cx + dx, baseY + dy, BULBS[(i + step) % BULBS.length]);
  });
  // 별 (반짝임)
  const sy = baseY - 49;
  const bright = Math.floor(tMs / 400) % 2 === 0 ? "#fff2a0" : GOLD;
  p.px(cx, sy - 1, bright);
  p.hline(cx - 1, sy, 3, bright);
  p.hline(cx - 2, sy + 1, 5, GOLD);
  p.px(cx - 1, sy + 2, GOLD);
  p.px(cx + 1, sy + 2, GOLD);
  // 선물 상자 (트리 왼쪽 아래)
  gift(p, cx - 16, baseY - 7, 7, 6, "#4a6a9c", GOLD);
  gift(p, cx - 10, baseY - 5, 6, 4, RED, "#fff4dc");
  gift(p, cx + 6, baseY - 5, 6, 4, "#5e8c6a", RED);
}

function gift(p: Painter, x: number, y: number, w: number, h: number, box: string, ribbon: string) {
  p.rect(x, y, w, h, box);
  p.hline(x, y, w, "rgba(255,255,255,0.25)");
  p.vline(x + Math.floor(w / 2), y, h, ribbon);
  p.hline(x, y + 1, w, ribbon);
  p.px(x + Math.floor(w / 2) - 1, y - 1, ribbon);
  p.px(x + Math.floor(w / 2) + 1, y - 1, ribbon);
}

// 산타 모자 쓴 고양이 (room.ts 의 고양이 위에 모자 3줄)
const CAT_XMAS = sprite("cat-xmas", [
  "....rw........",
  "...rrr........",
  "..rrrr........",
  ".wwwww........",
  ".oxoxo........",
  ".oxxxxooooo...",
  "ozxxzxxxxxxoo.",
  "oxxxxxxxxXxxxo",
  "oxwwxxxxXxxXxo",
  ".oXXXXXXXXXXo.",
  "..oooooooooo..",
]);
let catXmasC: HTMLCanvasElement | undefined;
/** 원래 고양이보다 3줄 위에서 그린다 */
export const catXmas = () =>
  (catXmasC ??= bake(CAT_XMAS, { o: C.outline, x: "#e8a25a", X: "#c47f3e", z: C.outline, w: "#fff4dc", r: RED }));
