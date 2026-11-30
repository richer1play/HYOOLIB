// 픽셀 아트 기본 도구.
// 스프라이트는 글자 격자(한 글자 = 한 픽셀)로 적고, 글자마다 팔레트 색을 입힌다.
// '.' 은 투명.

export type Palette = Record<string, string>;

export interface Sprite {
  w: number;
  h: number;
  rows: string[];
}

/** 왼쪽 절반(8칸)을 적으면 좌우 대칭으로 16칸 한 줄을 만든다. */
export function sym(left: string): string {
  return left + [...left].reverse().join("");
}

/** 격자를 스프라이트로 만든다. 줄 길이가 다르면 바로 알려준다. */
export function sprite(name: string, rows: string[]): Sprite {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) {
      throw new Error(`[${name}] ${i}번째 줄이 ${r.length}칸입니다 (기대: ${w}칸): "${r}"`);
    }
  });
  return { w, h: rows.length, rows };
}

/** 스프라이트를 작은 캔버스로 굽는다. flip=true 면 좌우 반전. */
export function bake(s: Sprite, pal: Palette, flip = false): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  const ctx = c.getContext("2d")!;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const ch = s.rows[y][flip ? s.w - 1 - x : x];
      if (ch === ".") continue;
      const color = pal[ch];
      if (!color) throw new Error(`팔레트에 '${ch}' 색이 없습니다`);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/** 방처럼 큰 그림은 사각형·선을 조합해 그린다. */
export class Painter {
  constructor(public ctx: CanvasRenderingContext2D) {
    ctx.imageSmoothingEnabled = false;
  }
  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }
  px(x: number, y: number, color: string) {
    this.rect(x, y, 1, 1, color);
  }
  hline(x: number, y: number, w: number, color: string) {
    this.rect(x, y, w, 1, color);
  }
  vline(x: number, y: number, h: number, color: string) {
    this.rect(x, y, 1, h, color);
  }
  /** 테두리만 있는 사각형 */
  box(x: number, y: number, w: number, h: number, color: string) {
    this.hline(x, y, w, color);
    this.hline(x, y + h - 1, w, color);
    this.vline(x, y, h, color);
    this.vline(x + w - 1, y, h, color);
  }
  blit(img: CanvasImageSource, x: number, y: number) {
    this.ctx.drawImage(img, Math.round(x), Math.round(y));
  }
  /** 픽셀 느낌의 계단형 원 (반지름 r) */
  disc(cx: number, cy: number, r: number, color: string) {
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5);
      this.hline(cx - half, cy + dy, half * 2 + 1, color);
    }
  }
}

/** 시드가 같으면 항상 같은 결과를 주는 난수 (책 배치가 매번 바뀌지 않게) */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
