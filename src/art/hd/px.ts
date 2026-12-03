// HD 픽셀 붓 (480x288 그림용). 모든 도형을 안티앨리어싱 없이 칸 단위로 칠한다.
// (예전 시안 페이지 src/styles 는 2026-12-04 정리하며 지움)

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** 논리 좌표(320x192) → HD 그림 좌표(480x288) */
export const ART = 1.5;
export const ART_W = 972; // 한 관 전체 (열람실 + 칸막이 + 라운지, 논리 648)
export const READ_ART_W = 480; // 열람실 그림 부분
export const SCREEN_ART_W = 501; // 화면에 한 번에 보이는 방 하나 (논리 334)
export const ART_H = 288;
export const A = (v: number) => Math.round(v * ART);

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((r) => r.map((v) => (v + 0.5) / 16));

/** 픽셀 붓: 모든 도형을 안티앨리어싱 없이 칸 단위로 칠한다 */
export class Px {
  blit(img: CanvasImageSource, x: number, y: number) {
    this.ctx.drawImage(img, Math.round(x), Math.round(y));
  }
  constructor(public ctx: CanvasRenderingContext2D) {
    ctx.imageSmoothingEnabled = false;
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  px(x: number, y: number, c: string) {
    this.rect(x, y, 1, 1, c);
  }
  hline(x: number, y: number, w: number, c: string) {
    this.rect(x, y, w, 1, c);
  }
  vline(x: number, y: number, h: number, c: string) {
    this.rect(x, y, 1, h, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let dy = -ry; dy <= ry; dy++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      this.hline(cx - half, cy + dy, half * 2 + 1, c);
    }
  }
  /** 부드러운 바닥 그림자 (입체감 3단계): 겹친 타원 3단, 가운데일수록 진함 */
  softShadow(cx: number, cy: number, rx: number, ry: number, a = 0.2) {
    const c = `rgba(30,15,8,${(a / 3).toFixed(3)})`;
    for (const k of [1, 0.78, 0.56]) this.ellipse(Math.round(cx), Math.round(cy), Math.round(rx * k), Math.max(1, Math.round(ry * k)), c);
  }
  /** 벽이 바닥과 만나는 곳의 그늘 (벽에서 멀어질수록 옅게) */
  wallBaseShade(x: number, w: number) {
    this.rect(x, 111, w, 4, "rgba(20,10,5,0.12)");
    this.rect(x, 115, w, 5, "rgba(20,10,5,0.06)");
  }
  /** 다각형 채우기 (칸 가운데가 안에 있으면 칠함) */
  poly(pts: [number, number][], c: string) {
    const ys = pts.map((p) => p[1]);
    const y0 = Math.floor(Math.min(...ys));
    const y1 = Math.ceil(Math.max(...ys));
    this.ctx.fillStyle = c;
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xa = Math.round(xs[i]);
        const xb = Math.round(xs[i + 1]);
        if (xb > xa) this.ctx.fillRect(xa, y, xb - xa, 1);
      }
    }
  }
  /** 두 색을 바이어 패턴으로 섞어 칠하기 (t = c2 비율 0~1) */
  dither(x: number, y: number, w: number, h: number, c1: string, c2: string, t: number) {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.px(xx, yy, BAYER[yy & 3][xx & 3] < t ? c2 : c1);
  }
  /** 픽셀 느낌의 빛: 계단 + 바이어 경계 (더하기 합성) */
  light(cx: number, cy: number, r: number, rgb: [number, number, number], strength: number, squash = 1) {
    const ctx = this.ctx;
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    for (let y = Math.floor(cy - r * squash); y <= cy + r * squash; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, (y - cy) / squash) / r;
        if (d >= 1) continue;
        const v = Math.ceil((1 - d) ** 1.4 * 5); // 깔끔한 계단 5단
        if (v <= 0) continue;
        const a = (v / 5) * strength;
        ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a.toFixed(3)})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.globalCompositeOperation = prev;
  }
  /** 전체를 어둡게 (밤) */
  night(color: string, w: number, h: number) {
    const ctx = this.ctx;
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = prev;
  }
}

