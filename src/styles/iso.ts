// 시안 B: 아이소메트릭 디오라마. 어둠 속에 떠 있는 입체 방, 640x360.

import { Px, rng, canvas } from "./common";
import { VARIANTS, minimi, openBook } from "../art/minimi";

const W = 640;
const H = 360;
const TW = 56; // 타일 너비
const TH = 28; // 타일 높이
const O = { x: 318, y: 118 }; // 뒤쪽 꼭짓점 (x=0, y=0)
const NX = 7;
const NY = 6;
const WALL = 108;

type V = [number, number];
const iso = (x: number, y: number, z = 0): V => [O.x + ((x - y) * TW) / 2, O.y + ((x + y) * TH) / 2 - z];

/** 상자 한 개: 윗면·왼쪽 앞면(+y)·오른쪽 앞면(+x) */
function box(p: Px, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top: string, left: string, right: string) {
  p.poly([iso(x0, y1, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x0, y1, z1)], left);
  p.poly([iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, y0, z1)], right);
  p.poly([iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)], top);
}

const BOOKS = ["#9c3c34", "#3f6e52", "#36557f", "#c99a3c", "#d9ccb0", "#6e4a76", "#b0643c", "#2f4f4a", "#5d7ea0", "#c07a80"];

export function renderIso(): HTMLCanvasElement {
  const c = canvas(W, H);
  const p = new Px(c.getContext("2d")!);
  const r = rng(21);

  // 바깥: 밤 그라데이션 + 눈
  ["#0e1020", "#11142a", "#141a34", "#18203e", "#1c2546", "#202a4e"].forEach((col, i) => p.rect(0, i * 60, W, 60, col));
  for (let i = 0; i < 140; i++) p.rect(Math.floor(r() * W), Math.floor(r() * H), r() < 0.15 ? 2 : 1, r() < 0.15 ? 2 : 1, r() < 0.5 ? "#cfd8f0" : "#8a96b8");
  // 디오라마 그림자
  p.ellipse(O.x + 20, O.y + 200, 230, 26, "rgba(0,0,0,0.35)");

  // 바닥 판 (두께)
  box(p, 0, 0, -14, NX, NY, 0, "#a5774d", "#6a4029", "#5a3624");
  // 바닥 나무결 (x 방향 판)
  for (let y = 0.5; y < NY; y += 0.5) {
    const [ax, ay] = iso(0, y);
    const [bx, by] = iso(NX, y);
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let i = 0; i <= steps; i++) p.px(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps, "#8a5e3a");
  }
  // 러그
  p.poly([iso(2.2, 3.9, 0), iso(5.6, 3.9, 0), iso(5.6, 5.5, 0), iso(2.2, 5.5, 0)], "#2c4e38");
  p.poly([iso(2.35, 4.05, 0), iso(5.45, 4.05, 0), iso(5.45, 5.35, 0), iso(2.35, 5.35, 0)], "#3e6a4c");
  for (let x = 2.8; x < 5.4; x += 0.5) {
    const [dx, dy] = iso(x, 4.7, 0);
    p.poly([[dx, dy - 3], [dx + 5, dy], [dx, dy + 3], [dx - 5, dy]], "#d8c59a");
  }

  // 벽 두 장
  p.poly([iso(0, 0, 0), iso(0, NY, 0), iso(0, NY, WALL), iso(0, 0, WALL)], "#cdb48c"); // 왼쪽 벽 (x=0)
  p.poly([iso(0, 0, 0), iso(NX, 0, 0), iso(NX, 0, WALL), iso(0, 0, WALL)], "#dcc6a0"); // 오른쪽 벽 (y=0)
  // 징두리
  p.poly([iso(0, 0, 0), iso(0, NY, 0), iso(0, NY, 26), iso(0, 0, 26)], "#7a4a30");
  p.poly([iso(0, 0, 0), iso(NX, 0, 0), iso(NX, 0, 26), iso(0, 0, 26)], "#8a5636");
  // 벽 윗변 두께
  p.poly([iso(0, 0, WALL), iso(0, NY, WALL), iso(-0.18, NY, WALL), iso(-0.18, -0.18, WALL), iso(NX, -0.18, WALL), iso(NX, 0, WALL)], "#4a2e1e");
  // 벽 끝 단면
  p.poly([iso(0, NY, 0), iso(-0.18, NY, 0), iso(-0.18, NY, WALL), iso(0, NY, WALL)], "#3a2418");
  p.poly([iso(NX, 0, 0), iso(NX, -0.18, 0), iso(NX, -0.18, WALL), iso(NX, 0, WALL)], "#4a2e1e");

  // 왼쪽 벽 서가 (보이는 면: +x)
  const sx1 = 0.55;
  box(p, 0, 0.5, 0, sx1, 5.2, 92, "#6a4029", "#4e2f1f", "#3a2216");
  for (let z = 8; z < 90; z += 22) {
    p.poly([iso(sx1, 0.6, z), iso(sx1, 5.1, z), iso(sx1, 5.1, z + 2), iso(sx1, 0.6, z + 2)], "#8a5636");
    let yy = 0.66;
    while (yy < 5.05) {
      const bw = 0.08 + r() * 0.07;
      const bh = 12 + r() * 6;
      if (yy + bw > 5.05) break;
      p.poly([iso(sx1, yy, z + 2), iso(sx1, yy + bw, z + 2), iso(sx1, yy + bw, z + 2 + bh), iso(sx1, yy, z + 2 + bh)], BOOKS[Math.floor(r() * BOOKS.length)]);
      yy += bw + (r() < 0.06 ? 0.1 : 0);
    }
  }
  // 오른쪽 벽 서가 (보이는 면: +y) — 창문 오른쪽
  const sy1 = 0.55;
  box(p, 4.9, 0, 0, NX - 0.2, sy1, 92, "#6a4029", "#3a2216", "#4e2f1f");
  for (let z = 8; z < 90; z += 22) {
    p.poly([iso(5.0, sy1, z), iso(NX - 0.3, sy1, z), iso(NX - 0.3, sy1, z + 2), iso(5.0, sy1, z + 2)], "#8a5636");
    let xx = 5.05;
    while (xx < NX - 0.35) {
      const bw = 0.08 + r() * 0.07;
      const bh = 12 + r() * 6;
      if (xx + bw > NX - 0.35) break;
      p.poly([iso(xx, sy1, z + 2), iso(xx + bw, sy1, z + 2), iso(xx + bw, sy1, z + 2 + bh), iso(xx, sy1, z + 2 + bh)], BOOKS[Math.floor(r() * BOOKS.length)]);
      xx += bw;
    }
  }

  // 오른쪽 벽 창문 (아치, 눈 오는 밤)
  const winPts = (inset: number): V[] => {
    const pts: V[] = [];
    const x0 = 1.6 + inset * 0.03;
    const x1 = 4.2 - inset * 0.03;
    const zb = 34 + inset;
    const zt = 78 - inset;
    pts.push(iso(x0, 0, zb), iso(x1, 0, zb), iso(x1, 0, zt));
    for (let i = 1; i < 12; i++) {
      const a = (i / 12) * Math.PI;
      pts.push(iso((x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, 0, zt + Math.sin(a) * 22));
    }
    pts.push(iso(x0, 0, zt));
    return pts;
  };
  p.poly(winPts(0), "#4e2f1f");
  p.poly(winPts(3), "#1a2448");
  const inWin: V[] = [];
  for (let i = 0; i < 40; i++) inWin.push(iso(1.75 + r() * 2.3, 0, 40 + r() * 52));
  // 창살
  p.poly([iso(2.88, 0, 37), iso(2.94, 0, 37), iso(2.94, 0, 97), iso(2.88, 0, 97)], "#4e2f1f");
  p.poly([iso(1.66, 0, 64), iso(4.14, 0, 64), iso(4.14, 0, 66), iso(1.66, 0, 66)], "#4e2f1f");
  // 창턱
  box(p, 1.5, 0, 31, 4.3, 0.25, 34, "#a86c44", "#6a4029", "#8a5636");

  // ── 바닥 위 물건 (뒤에서 앞으로) ──
  const items: { d: number; draw: () => void }[] = [];
  const person = (pose: "sit" | "front" | "back" | "sitBack", vi: number, x: number, y: number, z = 0, book = false) =>
    items.push({
      d: x + y + 0.01,
      draw: () => {
        const [sxp, syp] = iso(x, y, z);
        const img = minimi(VARIANTS[vi], pose);
        p.ctx.drawImage(img, Math.round(sxp - 8), Math.round(syp - img.height));
        if (book) p.ctx.drawImage(openBook(VARIANTS[vi]), Math.round(sxp - 6), Math.round(syp - 2));
      },
    });

  // 책상 + 의자 + 사람
  items.push({
    d: 4.0, // 사람보다 먼저 (사람이 의자 앞에 앉음)
    draw: () => {
      // 뒤쪽 의자
      for (const x of [2.9, 3.9, 4.7]) box(p, x - 0.2, 2.0, 0, x + 0.2, 2.25, 26, "#5a3624", "#3a2216", "#4e2f1f");
    },
  });
  person("sit", 0, 2.9, 2.45, 17, true);
  person("sit", 1, 3.9, 2.45, 17, true);
  person("sit", 2, 4.7, 2.45, 17, true);
  items.push({
    d: 3.0 + 3.0 + 0.5,
    draw: () => {
      box(p, 2.4, 2.5, 0, 2.55, 3.3, 18, "#3a2216", "#3a2216", "#2e1a12");
      box(p, 5.1, 2.5, 0, 5.25, 3.3, 18, "#3a2216", "#3a2216", "#2e1a12");
      box(p, 2.3, 2.5, 18, 5.3, 3.3, 22, "#a86c44", "#6a4029", "#5a3624");
      // 스탠드
      for (const lx of [3.4, 4.35]) {
        const [bx, by] = iso(lx, 2.75, 22);
        p.rect(bx - 4, by - 2, 9, 2, "#9a7430");
        p.vline(bx, by - 11, 9, "#d4a84c");
        p.rect(bx - 7, by - 16, 15, 5, "#2e6a46");
        p.hline(bx - 6, by - 12, 13, "#fff0b0");
      }
    },
  });
  person("sitBack", 3, 3.9, 3.75, 4);
  // 서 있는 사람, 고양이, 트리
  person("front", 1, 1.6, 4.6);
  items.push({
    d: 4.3 + 4.9,
    draw: () => {
      const [cx, cy] = iso(4.6, 4.8, 0);
      p.ellipse(cx, cy - 3, 8, 3, "#4a2e2e");
      p.ellipse(cx, cy - 4, 7, 3, "#e8a25a");
      p.ellipse(cx - 6, cy - 6, 3, 3, "#e8a25a");
      p.poly([[cx - 9, cy - 8], [cx - 3, cy - 8], [cx - 5, cy - 14]], "#c03a3a");
    },
  });
  items.push({
    d: 6.5 + 1.0,
    draw: () => {
      const [tx, tyb] = iso(6.3, 1.3, 0);
      p.rect(tx - 4, tyb - 8, 8, 8, "#9a3a32");
      for (const [off, hgt, wid] of [
        [62, 18, 14],
        [48, 20, 24],
        [32, 24, 34],
      ] as const) {
        for (let i = 0; i < hgt; i++) {
          const half = Math.max(1, Math.round(((i + 1) / hgt) * (wid / 2)));
          p.hline(tx - half, tyb - off + i, half * 2, "#2a5e3c");
          p.px(tx - half, tyb - off + i, "#1c4229");
        }
      }
      for (let i = 0; i < 16; i++) {
        const ly = tyb - 60 + Math.floor(r() * 50);
        const span = ((ly - (tyb - 62)) / 55) * 16;
        p.rect(tx + Math.round((r() * 2 - 1) * span), ly, 1, 1, ["#ff6a6a", "#ffd75a", "#7ee08a", "#7ac0ff"][i % 4]);
      }
      p.poly([[tx, tyb - 70], [tx + 3, tyb - 64], [tx - 3, tyb - 64]], "#ffe07a");
    },
  });
  items.sort((a, b) => a.d - b.d).forEach((i) => i.draw());

  // 밤 조명
  const [l1x, l1y] = iso(3.4, 2.75, 30);
  const [l2x, l2y] = iso(4.35, 2.75, 30);
  p.night("#a8a2d0", W, H);
  p.light(l1x, l1y, 70, [255, 190, 110], 0.28, 0.75);
  p.light(l2x, l2y, 70, [255, 190, 110], 0.28, 0.75);
  const [wx, wy] = iso(2.9, 0, 60);
  p.light(wx, wy + 40, 70, [120, 150, 255], 0.12, 0.6);
  // 창 안 눈·달 (빛나게 다시)
  for (const [sx, sy] of inWin) p.px(sx, sy, "#ffffff");
  const [mx, my] = iso(3.7, 0, 86);
  p.ellipse(mx, my, 4, 4, "#fff2b0");
  p.ellipse(mx + 2, my - 2, 3, 3, "#1a2448");
  return c;
}
