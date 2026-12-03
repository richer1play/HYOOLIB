// HD 북카페 라운지 (열람실 오른쪽, 칸막이 벽의 문으로 이어짐).
// 배치는 shared/layout.ts 의 LOUNGE(논리 좌표)를 1.5배 해서 쓴다.
// 벽난로·스탠드·바 조명은 밤에 방을 밝히는 빛 지도(room.ts lightMaps)에도 들어간다.

import { Px, A, ART_W } from "./px";
import { LOUNGE, LOUNGE_X, WALL_X, WALL_W, DOOR, ROOM_H } from "../../shared/layout";
import { K, bookshelfHD } from "./room";

const OUT = "#2a1a14";
const FAB_A = ["#b4544a", "#8e3a36", "#d27466"]; // 붉은 안락의자 (기본·그림자·밝은)
const FAB_B = ["#4f7a6a", "#3a5e50", "#6e9a88"]; // 초록 안락의자
const SOFA = ["#7a5a8a", "#5e4470", "#9a7aac"]; // 자주 소파

/** 라운지 빛 (HD 좌표): 벽난로, 스탠드, 바 펜던트 */
export const FIRE = { x: A(LOUNGE.fire.x), w: A(LOUNGE.fire.w), y: 30 };
export const LOUNGE_LIGHTS = {
  fire: { x: FIRE.x + FIRE.w / 2, y: 104 },
  lamp: { x: A(LOUNGE.lamp.x), y: A(LOUNGE.lamp.y) - 40 },
  pendants: [A(LOUNGE.bar.x) + 18, A(LOUNGE.bar.x) + 50].map((x) => ({ x, y: 64 })),
};

/** 칸막이 벽 (열람실과 라운지 사이, 문 하나) */
export function partitionHD(p: Px) {
  const x = A(WALL_X);
  const w = A(WALL_X + WALL_W) - x;
  const d0 = A(DOOR.y0);
  const d1 = A(DOOR.y1);
  const H = 30; // 벽 높이 (끝면)
  // 벽 쪽: 기둥
  p.rect(x, 0, w, 108, K.beam2);
  p.vline(x, 0, 108, K.woodD);
  p.vline(x + w - 1, 0, 108, K.woodD);
  p.vline(x + 2, 9, 96, K.woodM);
  // 바닥 쪽: 벽 윗면(띠) + 남쪽 끝면
  const segment = (top: number, bottom: number) => {
    const faceTop = Math.max(top, bottom - H);
    p.rect(x, top, w, faceTop - top, K.beam2);
    p.vline(x, top, faceTop - top, K.woodD);
    p.vline(x + w - 1, top, faceTop - top, K.woodD);
    p.vline(x + 3, top, faceTop - top, K.woodM);
    // 끝면: 벽 + 징두리
    p.rect(x, faceTop, w, bottom - faceTop, K.wall);
    p.rect(x, bottom - 12, w, 12, K.woodL);
    p.hline(x, bottom - 12, w, K.woodH);
    p.hline(x, bottom - 1, w, K.beam);
    p.hline(x, faceTop, w, K.woodD);
  };
  segment(108, d0);
  segment(d1, A(ROOM_H));
  // 문지방
  p.rect(x - 2, d0, w + 4, d1 - d0, K.woodM);
  for (let y = d0 + 3; y < d1; y += 6) p.hline(x - 1, y, w + 2, K.wood);
  // 문 앞 발판 (양쪽) + 표지판: 열람실 쪽엔 찻잔과 →, 라운지 쪽엔 책과 ←
  const my = d0 + 6;
  const mh = d1 - d0 - 12;
  p.rect(x - 16, my, 14, mh, "#7a2e3a");
  p.rect(x - 15, my + 1, 12, mh - 2, "#9a4048");
  p.rect(x + w + 2, my, 14, mh, "#3a5e50");
  p.rect(x + w + 3, my + 1, 12, mh - 2, "#4f7a6a");
  // 문 위에 매단 표지판: 왼쪽 책(열람실) · 오른쪽 찻잔(라운지)
  const sy = d0 - 28;
  const sx = x + w / 2 - 13;
  p.vline(sx + 5, sy - 6, 6, OUT);
  p.vline(sx + 20, sy - 6, 6, OUT);
  p.rect(sx, sy, 26, 14, K.woodD);
  p.rect(sx + 1, sy + 1, 24, 12, "#f6ecd6");
  p.rect(sx + 3, sy + 4, 8, 6, "#3f6e52");
  p.vline(sx + 7, sy + 4, 6, "#f6ecd6");
  p.px(sx + 13, sy + 7, OUT);
  p.rect(sx + 15, sy + 5, 6, 5, "#b4544a");
  p.vline(sx + 21, sy + 6, 2, "#b4544a");
  p.px(sx + 22, sy + 6, "#b4544a");
  p.px(sx + 17, sy + 3, "#c8c0b0");
}

function bricks(p: Px, x: number, y: number, w: number, h: number) {
  p.rect(x, y, w, h, "#6e3a2e");
  for (let row = 0, yy = y; yy < y + h; row++, yy += 6) {
    p.hline(x, yy, w, "#4e2820");
    for (let bx = x + (row % 2 ? 6 : 0); bx < x + w; bx += 12) p.vline(bx, yy, 6, "#4e2820");
    for (let bx = x + (row % 2 ? 7 : 1); bx < x + w - 2; bx += 12) p.hline(bx, yy + 1, 8, "#8a4e3e");
  }
}

/** 라운지 배경: 벽지, 책장, 벽난로, 그림, 바 뒤 선반·칠판, 바닥, 러그 */
export function loungeBackgroundHD(p: Px, xmas: boolean) {
  const x0 = A(LOUNGE_X);
  const w = ART_W - x0;
  // 벽지: 짙은 초록 + 줄무늬
  p.rect(x0, 0, w, 108, "#3e5648");
  for (let x = x0 + 4; x < ART_W; x += 12) p.rect(x, 10, 2, 74, "#46604f");
  for (let x = x0 + 10; x < ART_W; x += 12) for (let y = 16; y < 84; y += 12) p.px(x, y, "#5c7862");
  p.rect(x0, 0, w, 9, K.beam);
  p.hline(x0, 9, w, K.beam2);
  // 징두리
  p.rect(x0, 84, w, 24, K.woodM);
  p.hline(x0, 84, w, K.woodH);
  for (let x = x0 + 6; x < ART_W - 22; x += 30) {
    p.rect(x, 89, 22, 14, K.wood);
    p.rect(x + 1, 90, 20, 12, K.woodM);
  }
  p.rect(x0, 105, w, 3, K.beam);
  // 책장
  bookshelfHD(p, A(LOUNGE.shelf.x), 12, A(LOUNGE.shelf.w), 96, 21);
  bookshelfHD(p, A(LOUNGE.shelf2.x), 12, A(LOUNGE.shelf2.w), 96, 33);

  // 벽난로 위 그림 (밤바다와 달)
  const fx = FIRE.x;
  const fw = FIRE.w;
  p.rect(fx + 14, 10, fw - 28, 20, K.brassD);
  p.rect(fx + 16, 12, fw - 32, 16, "#2a3a62");
  p.rect(fx + 16, 22, fw - 32, 6, "#3a5a80");
  p.hline(fx + 18, 23, 10, "#6a8ab0");
  p.hline(fx + 30, 25, 8, "#6a8ab0");
  p.rect(fx + fw - 28, 14, 4, 4, "#f0e0a0");
  p.px(fx + 24, 15, "#f0e0a0");
  p.px(fx + 34, 18, "#f0e0a0");

  // 벽난로: 벽돌, 선반, 불 넣는 곳, 장작
  bricks(p, fx, 36, fw, 72);
  p.rect(fx - 6, 34, fw + 12, 6, K.woodM);
  p.hline(fx - 6, 34, fw + 12, K.woodH);
  p.rect(fx - 4, 40, fw + 8, 2, K.woodD);
  const ox = fx + 14;
  const ow = fw - 28;
  p.rect(ox - 2, 60, ow + 4, 48, "#3a1e18");
  p.rect(ox, 62, ow, 46, "#140a08");
  p.ellipse(ox + ow / 2, 62, ow / 2, 6, "#140a08");
  // 장작
  p.rect(ox + 6, 100, ow - 12, 5, "#5a3420");
  p.rect(ox + 10, 96, ow - 20, 4, "#6e4028");
  p.px(ox + 8, 102, "#8a5a38");
  // 난로 앞 돌판
  p.rect(fx - 10, 106, fw + 20, 8, "#8a8078");
  p.hline(fx - 10, 106, fw + 20, "#a8a096");
  // 선반 위: 촛대 둘, 작은 시계
  p.rect(fx - 2, 26, 3, 8, "#f6ecd6");
  p.rect(fx + fw - 1, 26, 3, 8, "#f6ecd6");
  p.rect(fx + fw / 2 - 5, 24, 10, 10, K.brassD);
  p.rect(fx + fw / 2 - 4, 25, 8, 8, "#f6ecd6");
  p.vline(fx + fw / 2, 26, 3, OUT);
  p.hline(fx + fw / 2, 29, 2, OUT);
  if (xmas) {
    // 양말 셋
    for (const [i, c] of [["0", "#c03a3a"], ["1", "#3f7a4e"], ["2", "#c03a3a"]] as const) {
      const sx = fx + 6 + Number(i) * 22;
      p.rect(sx, 42, 7, 12, c);
      p.rect(sx - 3, 50, 10, 5, c);
      p.rect(sx, 41, 7, 3, "#f6ecd6");
    }
  }

  // 바 뒤 벽: 칠판 메뉴 + 찻잔·병 선반
  const bx = A(LOUNGE.bar.x);
  const bw = A(LOUNGE.bar.w);
  p.rect(bx + 4, 12, bw - 8, 22, K.woodM);
  p.rect(bx + 6, 14, bw - 12, 18, "#26332c");
  for (const [lx, ly, lw] of [
    [10, 17, 22], [10, 21, 30], [10, 25, 16], [36, 25, 14],
  ]) p.hline(bx + lx, ly, lw, "#cfd6cc");
  p.rect(bx + bw - 22, 17, 6, 5, "#cfd6cc"); // 분필 찻잔
  p.px(bx + bw - 16, 18, "#cfd6cc");
  for (const sy of [52, 76]) {
    p.rect(bx + 2, sy, bw - 4, 3, K.woodL);
    p.hline(bx + 2, sy, bw - 4, K.woodH);
  }
  const jars = ["#d9c08a", "#b46a4a", "#8aa66a", "#e0d6c0", "#c0905a"];
  for (let i = 0; i < 5; i++) {
    const jx = bx + 6 + i * 12;
    p.rect(jx, 42, 8, 10, "rgba(220,235,240,0.55)");
    p.rect(jx + 1, 46, 6, 6, jars[i]);
    p.rect(jx + 1, 40, 6, 2, K.woodD);
  }
  for (let i = 0; i < 6; i++) {
    const cx = bx + 6 + i * 10;
    p.rect(cx, 70, 6, 6, i % 2 ? "#f6ecd6" : "#e8b4a8");
    p.px(cx + 6, 72, i % 2 ? "#f6ecd6" : "#e8b4a8");
  }
  // 펜던트 줄
  for (const l of LOUNGE_LIGHTS.pendants) {
    p.vline(l.x, 9, l.y - 14, OUT);
    p.rect(l.x - 6, l.y - 6, 13, 5, "#3a5e50");
    p.hline(l.x - 4, l.y - 7, 9, "#3a5e50");
  }

  // 바닥: 조금 더 짙은 나무
  let y = 108;
  for (let row = 0; y < A(ROOM_H); row++) {
    const hgt = 7 + Math.floor(row * 0.5);
    p.rect(x0, y, w, hgt, row % 2 ? "#8e5f3c" : "#835735");
    p.hline(x0, y, w, "#61401f");
    p.hline(x0, y + 1, w, "#9a6c47");
    const off = (row * 23) % 40;
    for (let x = x0 + off; x < ART_W; x += 40) p.vline(x, y, hgt, "#61401f");
    y += hgt;
  }
  p.rect(x0, 108, w, 3, "rgba(20,10,5,0.3)");
  // 러그 (벽난로 앞, 타원)
  const rcx = FIRE.x + FIRE.w / 2;
  p.ellipse(rcx, A(132), 86, 30, "#5a2430");
  p.ellipse(rcx, A(132), 82, 27, "#7a2e3a");
  p.ellipse(rcx, A(132), 70, 21, "#5a2430");
  p.ellipse(rcx, A(132), 67, 19, "#8e3a46");
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    p.rect(Math.round(rcx + Math.cos(a) * 52) - 1, Math.round(A(132) + Math.sin(a) * 14) - 1, 3, 3, "#d8b890");
  }
  // 바닥 그림자 (입체감 3단계): 벽 밑 그늘 + 가구 밑 부드러운 그림자
  p.wallBaseShade(x0, w);
  for (const a of LOUNGE.armchairs) p.softShadow(A(a.x), A(a.y) + 9, 21, 6);
  p.softShadow(A(LOUNGE.sofa.x) + A(LOUNGE.sofa.w) / 2, A(LOUNGE.sofa.y) + 20, A(LOUNGE.sofa.w) / 2 + 8, 6);
  p.softShadow(A(LOUNGE.coffee.x) + A(LOUNGE.coffee.w) / 2, A(LOUNGE.coffee.y) + 16, A(LOUNGE.coffee.w) / 2 + 6, 5);
  p.softShadow(A(LOUNGE.bar.x) + A(LOUNGE.bar.w) / 2, A(LOUNGE.bar.y) + 35, A(LOUNGE.bar.w) / 2 + 7, 6);
  p.softShadow(A(LOUNGE.lamp.x), A(LOUNGE.lamp.y) + 1, 11, 3);
  p.softShadow(A(LOUNGE.goods.x) + 25, A(LOUNGE.goods.y) + 45, 31, 5);
  p.softShadow(A(LOUNGE.plant.x) + 10, A(LOUNGE.plant.y) + 40, 15, 4);
}

/** 벽난로 불꽃 (빛을 덮은 뒤에 그림, 매 장면) */
export function fireHD(p: Px, tMs: number) {
  const ox = FIRE.x + 14;
  const ow = FIRE.w - 28;
  const t = tMs / 140;
  for (let i = 0; i < ow - 6; i++) {
    const x = ox + 3 + i;
    const mid = 1 - Math.abs(i / (ow - 6) - 0.5) * 2;
    const h = Math.max(2, Math.round(6 + mid * 14 + Math.sin(t + i * 0.9) * 3 + Math.sin(t * 1.7 + i * 0.4) * 2));
    for (let k = 0; k < h; k++) {
      const f = k / h;
      p.px(x, 99 - k, f < 0.35 ? "#ffe9a0" : f < 0.7 ? "#ffb04a" : "#e0602a");
    }
  }
  if (Math.floor(tMs / 300) % 3 === 0) p.px(ox + 8 + (Math.floor(tMs / 90) % (ow - 16)), 70, "#ffb04a"); // 불티
}

/** 촛불·스탠드·펜던트 불빛 (빛을 덮은 뒤에) */
export function loungeBulbsHD(p: Px, tMs: number) {
  const flick = Math.floor(tMs / 180) % 2;
  p.px(FIRE.x - 1, 24 + flick, "#ffe08a");
  p.px(FIRE.x + FIRE.w, 24 + (1 - flick), "#ffe08a");
  const l = LOUNGE_LIGHTS.lamp;
  p.hline(l.x - 7, l.y + 9, 15, "#fff4c8");
  for (const pd of LOUNGE_LIGHTS.pendants) p.hline(pd.x - 4, pd.y - 1, 9, "#fff4c8");
}

// ── 가구 (깊이 정렬해서 그림, 좌표는 HD) ──

/** 안락의자 뒤쪽 (등받이·팔걸이·방석). 사람이 앉으면 이것 → 사람 → armchairFrontHD */
export function armchairBackHD(p: Px, cx: number, sy: number, i: number) {
  const [c, d, l] = i % 2 ? FAB_B : FAB_A;
  p.ellipse(cx, sy + 9, 15, 3, "rgba(30,15,8,0.28)");
  p.rect(cx - 13, sy - 31, 26, 4, OUT);
  p.rect(cx - 14, sy - 28, 28, 24, OUT);
  p.rect(cx - 12, sy - 30, 24, 26, c);
  p.hline(cx - 11, sy - 29, 22, l);
  p.vline(cx - 1, sy - 24, 14, d);
  p.rect(cx - 12, sy - 6, 24, 9, d);
  p.rect(cx - 11, sy - 6, 22, 3, c);
}
export function armchairFrontHD(p: Px, cx: number, sy: number, i: number) {
  const [c, d, l] = i % 2 ? FAB_B : FAB_A;
  // 팔걸이
  for (const ax of [cx - 16, cx + 9]) {
    p.rect(ax, sy - 14, 7, 20, OUT);
    p.rect(ax + 1, sy - 13, 5, 18, c);
    p.hline(ax + 1, sy - 13, 5, l);
    p.vline(ax + 5, sy - 12, 17, d);
  }
  // 앞쪽 방석 모서리 + 다리
  p.rect(cx - 10, sy + 1, 20, 5, OUT);
  p.rect(cx - 9, sy + 1, 18, 4, c);
  p.hline(cx - 9, sy + 1, 18, l);
  p.rect(cx - 14, sy + 6, 3, 3, K.woodD);
  p.rect(cx + 11, sy + 6, 3, 3, K.woodD);
}

/** 소파 (뒷모습, 벽난로를 봄). 앉은 사람 위에 덮어 그린다 */
export function sofaHD(p: Px) {
  const x = A(LOUNGE.sofa.x);
  const w = A(LOUNGE.sofa.w);
  const sy = A(LOUNGE.sofa.y);
  const [c, d, l] = SOFA;
  p.ellipse(x + w / 2, sy + 20, w / 2 + 2, 3, "rgba(30,15,8,0.28)");
  // 팔걸이 (양 끝, 조금 높게)
  for (const ax of [x - 4, x + w - 6]) {
    p.rect(ax, sy - 12, 10, 28, OUT);
    p.rect(ax + 1, sy - 11, 8, 26, d);
    p.hline(ax + 1, sy - 11, 8, l);
  }
  // 등받이 (뒤에서 본 모습)
  p.rect(x + 4, sy - 7, w - 8, 22, OUT);
  p.rect(x + 5, sy - 6, w - 10, 20, c);
  p.hline(x + 5, sy - 6, w - 10, l);
  p.hline(x + 5, sy - 5, w - 10, l);
  for (const k of [1, 2]) p.vline(x + Math.round((w * k) / 3), sy - 4, 17, d);
  p.rect(x + 5, sy + 12, w - 10, 2, d);
  for (const lx of [x + 2, x + w - 5]) p.rect(lx, sy + 16, 3, 4, K.woodD);
}

/** 낮은 탁자 + 찻잔·책 */
export function coffeeTableHD(p: Px) {
  const x = A(LOUNGE.coffee.x);
  const y = A(LOUNGE.coffee.y);
  const w = A(LOUNGE.coffee.w);
  p.ellipse(x + w / 2, y + 16, w / 2, 3, "rgba(30,15,8,0.25)");
  p.rect(x + 3, y + 8, 4, 8, K.woodD);
  p.rect(x + w - 7, y + 8, 4, 8, K.woodD);
  p.rect(x, y, w, 8, K.woodL);
  p.hline(x, y, w, K.woodH);
  p.rect(x, y + 8, w, 3, K.wood);
  // 찻잔 둘, 찻주전자, 펼친 책
  p.rect(x + 8, y - 4, 6, 5, "#f6ecd6");
  p.px(x + 14, y - 3, "#f6ecd6");
  p.rect(x + 40, y - 4, 6, 5, "#e8b4a8");
  p.px(x + 46, y - 3, "#e8b4a8");
  p.rect(x + 24, y - 7, 10, 8, "#5e8c6a");
  p.rect(x + 26, y - 9, 6, 2, "#5e8c6a");
  p.px(x + 34, y - 5, "#5e8c6a");
  p.rect(x + 50, y + 1, 6, 4, "#f6ecd6");
}

/** 바 테이블 (차 바). 의자(스툴)는 stoolHD */
export function barHD(p: Px) {
  const x = A(LOUNGE.bar.x);
  const y = A(LOUNGE.bar.y);
  const w = A(LOUNGE.bar.w);
  p.rect(x, y + 10, w, 24, K.wood);
  for (let px = x + 4; px < x + w - 10; px += 16) {
    p.rect(px, y + 14, 12, 16, K.woodM);
    p.rect(px + 1, y + 15, 10, 14, K.wood);
  }
  p.rect(x, y + 34, w, 2, K.woodD);
  p.rect(x - 2, y, w + 4, 10, K.woodL);
  p.hline(x - 2, y, w + 4, K.woodH);
  p.hline(x - 2, y + 9, w + 4, K.woodD);
  // 상판 위: 찻주전자, 유리병(쿠키), 작은 화분
  p.rect(x + 6, y - 8, 10, 8, "#b4544a");
  p.rect(x + 8, y - 10, 6, 2, "#b4544a");
  p.px(x + 16, y - 6, "#b4544a");
  p.rect(x + 28, y - 12, 10, 12, "rgba(220,235,240,0.6)");
  p.rect(x + 29, y - 6, 8, 6, "#c0905a");
  p.rect(x + 28, y - 14, 10, 2, K.woodD);
  p.rect(x + w - 12, y - 6, 8, 6, K.pot);
  p.ellipse(x + w - 8, y - 9, 5, 4, K.leaf);
}

/** 바 의자 하나 (앉은 사람의 허리를 덮는 둥근 방석 + 다리) */
export function stoolHD(p: Px, cx: number, topY: number) {
  p.ellipse(cx, topY + 34, 7, 2, "rgba(30,15,8,0.25)");
  p.vline(cx - 4, topY + 22, 12, K.woodD);
  p.vline(cx + 4, topY + 22, 12, K.woodD);
  p.hline(cx - 4, topY + 29, 9, K.woodD);
  p.ellipse(cx, topY + 21, 8, 3, OUT);
  p.ellipse(cx, topY + 20, 7, 2, "#3a5e50");
  p.hline(cx - 5, topY + 19, 10, "#4f7a6a");
}

/** 스탠드 조명 (바닥에 서 있는 갓 조명) */
export function floorLampHD(p: Px) {
  const x = A(LOUNGE.lamp.x);
  const y = A(LOUNGE.lamp.y);
  p.ellipse(x, y + 1, 7, 2, "rgba(30,15,8,0.3)");
  p.rect(x - 5, y - 2, 11, 3, K.brassD);
  p.vline(x, y - 40, 38, K.brass);
  p.rect(x - 9, y - 50, 19, 10, "#e8d6b0");
  p.hline(x - 7, y - 51, 15, "#e8d6b0");
  p.hline(x - 9, y - 41, 19, "#c8b08a");
}

// "소품" 간판 글자 (9줄 픽셀 글씨)
const SO = ["...o...", "..o.o..", ".o...o.", "o.....o", ".......", "...o...", "...o...", "ooooooo", "......."];
const PUM = ["ooooooo", ".o...o.", "ooooooo", ".......", "ooooooo", "...o...", "ooooooo", "o.....o", "ooooooo"];

/** 독서 소품 진열대 (광고 자리): 낮은 유리장 + 코르크 판에 걸린 책갈피·키링 + "소품" 간판 */
export function goodsHD(p: Px) {
  const x = A(LOUNGE.goods.x);
  const y = A(LOUNGE.goods.y);
  const w = 51;
  p.ellipse(x + w / 2, y + 45, w / 2, 3, "rgba(30,15,8,0.25)");
  // 간판
  p.rect(x + 13, y - 15, 25, 14, K.woodD);
  p.rect(x + 14, y - 14, 23, 12, "#f6ecd6");
  [SO, PUM].forEach((g, gi) =>
    g.forEach((row, r) => [...row].forEach((c, i) => c === "o" && p.px(x + 17 + gi * 9 + i, y - 13 + r, "#7a3b30"))),
  );
  // 기둥 + 코르크 판
  p.vline(x + 5, y, 30, K.woodD);
  p.vline(x + w - 6, y, 30, K.woodD);
  p.rect(x + 2, y + 1, w - 4, 23, K.woodD);
  p.rect(x + 3, y + 2, w - 6, 21, "#c9a46e");
  for (let yy = y + 4; yy < y + 22; yy += 4) for (let xx = x + 6; xx < x + w - 5; xx += 5) p.px(xx, yy, "#a8834e");
  // 책갈피 셋 (술 달린 끈)
  ["#b4544a", "#4f7a6a", "#4a6a9c"].forEach((c, i) => {
    const bx = x + 7 + i * 6;
    p.px(bx + 1, y + 3, K.brassD);
    p.rect(bx, y + 4, 4, 13, c);
    p.vline(bx + 1, y + 5, 10, "rgba(255,255,255,0.35)");
    p.rect(bx + 1, y + 17, 2, 3, K.brass);
  });
  // 키링 둘 (고리 + 작은 장식: 하트, 책)
  [
    { cx: x + 32, c: "#e7a6a6" },
    { cx: x + 42, c: "#d9a94a" },
  ].forEach(({ cx, c }, i) => {
    p.px(cx, y + 3, K.brassD);
    p.rect(cx - 2, y + 4, 5, 1, K.brass);
    p.px(cx - 2, y + 5, K.brass);
    p.px(cx + 2, y + 5, K.brass);
    p.rect(cx - 2, y + 6, 5, 1, K.brass);
    p.vline(cx, y + 7, 3, K.brassD);
    if (i === 0) {
      p.rect(cx - 3, y + 10, 3, 3, c);
      p.rect(cx + 1, y + 10, 3, 3, c);
      p.rect(cx - 2, y + 13, 5, 2, c);
      p.px(cx, y + 15, c);
    } else {
      p.rect(cx - 3, y + 10, 7, 8, K.outline);
      p.rect(cx - 2, y + 11, 5, 6, c);
      p.vline(cx, y + 11, 6, "rgba(0,0,0,0.25)");
    }
  });
  // 낮은 유리장 (안에 북커버·책갈피 묶음)
  p.rect(x, y + 28, w, 16, K.wood);
  p.hline(x, y + 28, w, K.woodH);
  p.rect(x + 3, y + 31, w - 6, 10, "#2a3a44");
  ["#e7a6a6", "#8a5a8c", "#d9a94a", "#5e8c6a", "#c97a4a"].forEach((c, i) => p.rect(x + 6 + i * 8, y + 34, 6, 7, c));
  p.hline(x + 4, y + 32, w - 8, "rgba(220,235,240,0.45)");
  p.rect(x + 2, y + 44, 3, 2, K.woodD);
  p.rect(x + w - 5, y + 44, 3, 2, K.woodD);
}
