// 화면 맞추기: HD 그림을 정수배로 키워 화면에 그리고,
// 휴대폰처럼 좁은 화면에서는 크게 확대해서 내 캐릭터를 따라간다.
// 한 번에 방 하나(bounds)만 보이고, 다른 방으로 넘어가면 어두워졌다 밝아지며 바뀐다(게임처럼).
// 위치(카메라·터치)는 논리 좌표. 그림 1px = 논리 1/1.5px.

import { ROOM_H, ZONES } from "./world";
import { ART_W, ART_H, ART, SCREEN_ART_W } from "../art/hd/px";
import type { Label } from "./scene";
import type { Point } from "./path";

/**
 * 살짝 기울인 원근 (입체감 5단계): 방 맨 위 줄이 맨 아래 줄보다 이만큼 좁다 (0.035 = 3.5%).
 * 그림 한 줄(가로 띠)씩 가운데를 기준으로 줄여 그린다 → 책장·기둥의 세로선이 위로 갈수록 안쪽으로 기울어,
 * 책상 위를 조금 내려다보는 느낌. 누른 위치(toWorld)·이름표·자동 시험(toClient)도 같은 식으로 맞춘다.
 */
export const TILT = 0.035;

/** 캐릭터(HD 32px)가 화면에서 최소 이 정도(CSS px)는 보이게 */
const MIN_CHAR_CSS = 40;
const CHAR_ART_PX = 32;

export class View {
  scale = 1; // 논리 1px = 기기 픽셀 몇 개 (= artScale × 1.5)
  artScale = 1; // HD 그림 1px = 기기 픽셀 몇 개 (정수: 픽셀이 고르게 보이도록)
  camX = 0; // 화면 왼쪽 위에 오는 방 좌표
  camY = 0;
  private offX = 0; // 방이 화면보다 작을 때 가운데 정렬 여백 (기기 픽셀)
  private offY = 0;
  private dpr = 1;
  private ctx: CanvasRenderingContext2D;
  /** 지금 보이는 방 (논리 x 범위) */
  bounds = ZONES.reading;
  private next: { x0: number; x1: number } | null = null;
  private fadeAt = 0;
  private snapNext = false;
  private reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** 원근 기준 (기기 px): 가운데 x, 방 위·아래 y. render 할 때 정함 */
  private tilt = { cx: 0, top: 0, h: 1 };
  static readonly FADE_MS = 420;

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!; // 불투명: 휴대폰에서 합성이 가벼워짐
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    this.dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    const W = this.canvas.width;
    const H = this.canvas.height;
    // 한 관 전체(열람실+라운지)는 넓으니 열람실 너비를 기준으로 맞추고, 나머지는 카메라가 따라간다
    const fit = Math.floor(Math.min(W / SCREEN_ART_W, H / ART_H));
    const minScale = Math.ceil((MIN_CHAR_CSS * this.dpr) / CHAR_ART_PX);
    // 세로로 긴 화면: 방 높이를 채우되, 가로로 방의 절반은 보이게
    const fillHeight = Math.min(Math.floor(H / ART_H), Math.floor(W / (SCREEN_ART_W / 2)));
    this.artScale = Math.max(1, fit, minScale, fillHeight);
    this.scale = this.artScale * ART;
    this.ctx.imageSmoothingEnabled = false;
  }

  /** 다른 방으로: 화면이 어두워졌다가, 가장 어두울 때 방이 바뀌고 다시 밝아진다 */
  goToRoom(b: { x0: number; x1: number }) {
    if (b === this.bounds && !this.next) return;
    if (this.reduce) {
      this.bounds = b;
      this.snapNext = true;
      return;
    }
    this.next = b;
    this.fadeAt = performance.now();
  }

  /** 방을 바꾸는 중 (화면이 어두워졌다 밝아지는 동안) */
  get transitioning() {
    return this.fadeAt !== 0 || this.next !== null;
  }

  /** 지금 전환 중인 어둠 정도 (0~1) */
  private fade(): number {
    if (!this.next && this.fadeAt === 0) return 0;
    const t = (performance.now() - this.fadeAt) / View.FADE_MS;
    if (t >= 0.5 && this.next) {
      this.bounds = this.next;
      this.next = null;
      this.snapNext = true;
    }
    if (t >= 1) {
      this.fadeAt = 0;
      return 0;
    }
    return t < 0.5 ? t * 2 : (1 - t) * 2;
  }

  /** 카메라를 target(내 캐릭터) 쪽으로 부드럽게 (지금 방 안에서만) */
  follow(target: Point, dt: number) {
    const viewW = this.canvas.width / this.scale;
    const viewH = this.canvas.height / this.scale;
    const { x0, x1 } = this.bounds;
    const w = x1 - x0;
    const goalX = viewW >= w ? x0 - (viewW - w) / 2 : clamp(target.x - viewW / 2, x0, x1 - viewW);
    const goalY = viewH >= ROOM_H ? 0 : clamp(target.y - 10 - viewH / 2, 0, ROOM_H - viewH);
    const k = this.snapNext ? 1 : Math.min(1, dt * 10); // 빨리 걸어도 카메라가 뒤처지지 않게
    this.snapNext = false;
    this.camX += (goalX - this.camX) * k;
    this.camY += (goalY - this.camY) * k;
    this.offX = 0;
    this.offY = viewH >= ROOM_H ? Math.floor((this.canvas.height - ROOM_H * this.scale) / 2) : 0;
  }

  snap(target: Point) {
    this.snapNext = true;
    this.follow(target, 1);
  }

  /** 지금 보이는 방 안인지 (다른 방은 눌러도 반응하지 않게) */
  inView(x: number): boolean {
    return x >= this.bounds.x0 && x < this.bounds.x1 && !this.next;
  }

  /** 위아래 흐림 띠(#dof-top, #dof-bottom)를 지금 보이는 방 부분의 위·아래 끝에 맞춤 (기기 px → CSS px, 바뀔 때만) */
  private dof: (HTMLElement | null)[] | null = null;
  private dofKey = "";
  private placeDof(l: number, r: number, t: number, b: number) {
    this.dof ??= [document.getElementById("dof-top"), document.getElementById("dof-bottom")];
    const [topEl, botEl] = this.dof;
    if (!topEl || !botEl) return;
    const key = `${l}|${r}|${t}|${b}`;
    if (key === this.dofKey) return;
    this.dofKey = key;
    const k = 1 / this.dpr;
    const w = Math.max(0, r - l) * k;
    const h = Math.max(0, b - t) * k;
    const top = Math.round(h * 0.13);
    const bot = Math.round(h * 0.1);
    Object.assign(topEl.style, { left: `${l * k}px`, width: `${w}px`, top: `${t * k}px`, height: `${top}px` });
    Object.assign(botEl.style, { left: `${l * k}px`, width: `${w}px`, top: `${b * k - bot}px`, height: `${bot}px` });
  }

  /** 원근 가로 배율: 화면 y(기기 px)에서 방 맨 위 1-TILT … 맨 아래 1 */
  private tiltAt(y: number): number {
    const t = Math.max(0, Math.min(1, (y - this.tilt.top) / this.tilt.h));
    return 1 - TILT * (1 - t);
  }

  /** 화면 터치 위치(CSS px) → 방 좌표 (원근을 되돌려서) */
  toWorld(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * this.dpr;
    const py = (clientY - rect.top) * this.dpr;
    const ux = this.tilt.cx + (px - this.tilt.cx) / this.tiltAt(py);
    return { x: this.camX + (ux - this.offX) / this.scale, y: this.camY + (py - this.offY) / this.scale };
  }

  /** 방 좌표 → 화면 위치(CSS px, 원근 적용). 자동 테스트에서 "여기를 누른다"를 계산할 때 쓴다 */
  toClient(x: number, y: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    const px = (x - this.camX) * this.scale + this.offX;
    const py = (y - this.camY) * this.scale + this.offY;
    return { x: rect.left + (this.tilt.cx + (px - this.tilt.cx) * this.tiltAt(py)) / this.dpr, y: rect.top + py / this.dpr };
  }

  render(art: HTMLCanvasElement, labels: Label[]) {
    const { ctx, scale } = this;
    ctx.fillStyle = "#1f1619";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    // 픽셀이 흔들리지 않게 카메라를 방 1px 단위 대신 기기 1px 단위로 맞춤
    const sx = Math.round(this.camX * scale);
    const sy = Math.round(this.camY * scale);
    const fade = this.fade();
    const bx0 = Math.round(this.bounds.x0 * scale);
    const bw = Math.round((this.bounds.x1 - this.bounds.x0) * scale);
    const ox = this.offX - sx;
    const oy = this.offY - sy;
    // 지금 보이는 방 부분 (기기 px)
    const left = Math.max(0, ox + bx0);
    const right = Math.min(this.canvas.width, ox + bx0 + bw);
    const top = Math.max(0, oy);
    const bottom = Math.min(this.canvas.height, oy + Math.round(ROOM_H * scale));
    // 원근 기준: 보이는 방 부분의 가운데(카메라가 움직여도 화면에 고정된 렌즈처럼), 방 전체 높이
    this.tilt = { cx: (left + right) / 2, top: oy, h: Math.max(1, Math.round(ROOM_H * scale)) };

    // 지금 방만, 그림 한 줄씩 원근으로 줄여서 그림 (화면 밖 줄은 건너뜀)
    const a = this.artScale;
    const ax0 = Math.round(this.bounds.x0 * ART);
    const ax1 = Math.min(ART_W, Math.round(this.bounds.x1 * ART));
    const r0 = Math.max(0, Math.floor(-oy / a));
    const r1 = Math.min(ART_H, Math.ceil((this.canvas.height - oy) / a));
    const { cx } = this.tilt;
    for (let r = r0; r < r1; r++) {
      const y = oy + r * a;
      const f = this.tiltAt(y + a / 2);
      // 반올림하지 않음: 줄마다 반올림하면 세로선이 1px 씩 들쭉날쭉해진다 (소수 위치면 계단처럼 고르게 기운다)
      const x0 = cx + (ox + ax0 * a - cx) * f;
      const x1 = cx + (ox + ax1 * a - cx) * f;
      if (x1 > 0 && x0 < this.canvas.width) ctx.drawImage(art, ax0, r, ax1 - ax0, 1, x0, y, x1 - x0, a);
    }

    // 가장자리 살짝 어둡게 (입체감 3단계): 지금 보이는 방 부분의 네 귀퉁이로 갈수록, 이름표는 그 위에
    this.placeDof(left, right, top, bottom);
    if (right > left && bottom > top) {
      ctx.save();
      ctx.translate((left + right) / 2, (top + bottom) / 2);
      ctx.scale((right - left) / 2, (bottom - top) / 2);
      ctx.fillStyle = VIGNETTE(ctx);
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(this.offX - sx, this.offY - sy);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const fontPx = Math.round(12 * this.dpr);
    ctx.font = `${fontPx}px Galmuri11`;
    for (const l of labels) {
      if (l.x < this.bounds.x0 || l.x >= this.bounds.x1) continue;
      // 이름표도 원근 자리로 (화면 좌표로 바꿔 줄인 뒤 다시 이 좌표계로)
      const y = Math.round(l.y * scale);
      const sxl = this.offX - sx + l.x * scale;
      const x = Math.round(this.tilt.cx + (sxl - this.tilt.cx) * this.tiltAt(this.offY - sy + y) - (this.offX - sx));
      const padX = 5 * this.dpr;
      const w = Math.ceil(ctx.measureText(l.text).width + padX * 2);
      const h = Math.round(fontPx * 1.45);
      ctx.fillStyle = l.me ? "rgba(255, 246, 220, 0.95)" : "rgba(26, 35, 66, 0.92)";
      ctx.fillRect(x - Math.round(w / 2), y - h + Math.round(fontPx * 0.3), w, h);
      ctx.fillStyle = l.me ? "#7a3b30" : "#f6ecd6";
      ctx.fillText(l.text, x, y);
    }
    ctx.restore();
    if (fade > 0) {
      ctx.fillStyle = `rgba(20, 14, 16, ${fade.toFixed(3)})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

/** 가장자리 어둡게: 가운데 반지름 1 기준 타원 (한 번만 만듦) */
let vignette: CanvasGradient | null = null;
function VIGNETTE(ctx: CanvasRenderingContext2D): CanvasGradient {
  if (!vignette) {
    vignette = ctx.createRadialGradient(0, 0, 0.62, 0, 0, Math.SQRT2);
    vignette.addColorStop(0, "rgba(14,8,18,0)");
    vignette.addColorStop(1, "rgba(14,8,18,0.32)");
  }
  return vignette;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
