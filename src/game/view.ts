// 화면 맞추기: HD 그림(480x288)을 정수배로 키워 화면에 그리고,
// 휴대폰처럼 좁은 화면에서는 크게 확대해서 내 캐릭터를 따라간다.
// 위치(카메라·터치)는 논리 좌표(320x192). 그림 1px = 논리 1/1.5px.

import { ROOM_W, ROOM_H } from "./world";
import { ART_W, ART_H, ART, READ_ART_W } from "../art/hd/px";
import type { Label } from "./scene";
import type { Point } from "./path";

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

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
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
    const fit = Math.floor(Math.min(W / READ_ART_W, H / ART_H));
    const minScale = Math.ceil((MIN_CHAR_CSS * this.dpr) / CHAR_ART_PX);
    // 세로로 긴 화면: 방 높이를 채우되, 가로로 방의 절반은 보이게
    const fillHeight = Math.min(Math.floor(H / ART_H), Math.floor(W / (READ_ART_W / 2)));
    this.artScale = Math.max(1, fit, minScale, fillHeight);
    this.scale = this.artScale * ART;
    this.ctx.imageSmoothingEnabled = false;
  }

  /** 카메라를 target(내 캐릭터) 쪽으로 부드럽게 */
  follow(target: Point, dt: number) {
    const viewW = this.canvas.width / this.scale;
    const viewH = this.canvas.height / this.scale;
    const goalX = viewW >= ROOM_W ? 0 : clamp(target.x - viewW / 2, 0, ROOM_W - viewW);
    const goalY = viewH >= ROOM_H ? 0 : clamp(target.y - 10 - viewH / 2, 0, ROOM_H - viewH);
    const k = Math.min(1, dt * 10); // 빨리 걸어도 카메라가 뒤처지지 않게
    this.camX += (goalX - this.camX) * k;
    this.camY += (goalY - this.camY) * k;
    this.offX = viewW >= ROOM_W ? Math.floor((this.canvas.width - ROOM_W * this.scale) / 2) : 0;
    this.offY = viewH >= ROOM_H ? Math.floor((this.canvas.height - ROOM_H * this.scale) / 2) : 0;
  }

  snap(target: Point) {
    this.follow(target, 1);
  }

  /** 화면 터치 위치(CSS px) → 방 좌표 */
  toWorld(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    const dx = (clientX - rect.left) * this.dpr - this.offX;
    const dy = (clientY - rect.top) * this.dpr - this.offY;
    return { x: this.camX + dx / this.scale, y: this.camY + dy / this.scale };
  }

  /** 방 좌표 → 화면 위치(CSS px). 자동 테스트에서 "여기를 누른다"를 계산할 때 쓴다 */
  toClient(x: number, y: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + ((x - this.camX) * this.scale + this.offX) / this.dpr,
      y: rect.top + ((y - this.camY) * this.scale + this.offY) / this.dpr,
    };
  }

  render(art: HTMLCanvasElement, labels: Label[]) {
    const { ctx, scale } = this;
    ctx.fillStyle = "#1f1619";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    // 픽셀이 흔들리지 않게 카메라를 방 1px 단위 대신 기기 1px 단위로 맞춤
    const sx = Math.round(this.camX * scale);
    const sy = Math.round(this.camY * scale);
    ctx.save();
    ctx.translate(this.offX - sx, this.offY - sy);
    ctx.drawImage(art, 0, 0, ART_W * this.artScale, ART_H * this.artScale);

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const fontPx = Math.round(12 * this.dpr);
    ctx.font = `${fontPx}px Galmuri11`;
    for (const l of labels) {
      const x = Math.round(l.x * scale);
      const y = Math.round(l.y * scale);
      const padX = 5 * this.dpr;
      const w = Math.ceil(ctx.measureText(l.text).width + padX * 2);
      const h = Math.round(fontPx * 1.45);
      ctx.fillStyle = l.me ? "rgba(255, 246, 220, 0.95)" : "rgba(26, 35, 66, 0.92)";
      ctx.fillRect(x - Math.round(w / 2), y - h + Math.round(fontPx * 0.3), w, h);
      ctx.fillStyle = l.me ? "#7a3b30" : "#f6ecd6";
      ctx.fillText(l.text, x, y);
    }
    ctx.restore();
  }
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
