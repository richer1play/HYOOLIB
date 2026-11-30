// 열람실 한 장면 그리기: 배경 → (깊이 정렬) 책상·소품·사람 → 불빛 → 말풍선.

import { Painter } from "../art/pixel";
import { minimi, openBook } from "../art/minimi";
import { drawBubble } from "../art/icons";
import {
  drawBackground, tableTop, bankerLamp, lampGlow, chairBack, chairFront, cat,
  newReleaseStand, musicCorner, tallPlant, PROPS, WINDOW, windowMask, windowOverlay,
} from "../art/room";
import { drawSky, skyState, windowLight, SKY_W, SKY_H, type SkyState } from "../art/sky";
import { drawGarlandLights, drawTree, catXmas } from "../art/xmas";
import { SEASON } from "../state/season";
import { ROOM_W, ROOM_H, TABLES, SEATS, seatSpritePos } from "./world";
import type { Avatar } from "./avatar";

export interface Label {
  text: string;
  x: number; // 방 좌표 (글자 가운데)
  y: number; // 방 좌표 (글자 아랫줄)
  me: boolean;
}

/** 턴테이블 판 위 반짝이가 돈다 (33rpm 느낌) */
function turntableSpin(p: Painter, x: number, y: number, now: number) {
  const a = (now / 1000) * Math.PI * 2 * 0.55;
  p.px(Math.round(x + 15.5 + Math.cos(a) * 5), Math.round(y + 3.5 + Math.sin(a) * 2), "#c0c0c8");
}

const NOTE = ["..oo", "..o.", "..o.", "ooo.", "oo.."];
/** 음표 세 개가 번갈아 흔들리며 떠오름 */
function floatingNotes(p: Painter, x: number, y: number, now: number) {
  for (let i = 0; i < 3; i++) {
    const t = ((now / 2600 + i / 3) % 1 + 1) % 1;
    const nx = Math.round(x - 6 + i * 5 + Math.sin(t * 6 + i) * 2);
    const ny = Math.round(y - t * 26);
    const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    const c = `rgba(255, 217, 140, ${alpha.toFixed(2)})`;
    NOTE.forEach((row, ry) => [...row].forEach((ch, rx) => ch === "o" && p.px(nx + rx, ny + ry, c)));
  }
}

export class Scene {
  readonly canvas = document.createElement("canvas");
  private p: Painter;
  private bg = document.createElement("canvas");
  catEmoteUntil = 0;
  /** 음악이 흐르는 중 (턴테이블 움직임) */
  musicOn = false;
  /** 바닥을 눌렀을 때 잠깐 보이는 표시 */
  marker: { x: number; y: number; at: number } | null = null;

  readonly xmas = SEASON === "christmas";
  /** 마지막으로 그린 창밖 상태 (창문을 눌렀을 때 문구용) */
  sky: SkyState = skyState();
  private skyCanvas = document.createElement("canvas");
  private skyP: Painter;
  private mask = windowMask();
  private overlay = windowOverlay();

  constructor() {
    this.canvas.width = this.bg.width = ROOM_W;
    this.canvas.height = this.bg.height = ROOM_H;
    this.p = new Painter(this.canvas.getContext("2d")!);
    drawBackground(new Painter(this.bg.getContext("2d")!), { xmas: this.xmas });
    this.skyCanvas.width = SKY_W;
    this.skyCanvas.height = SKY_H;
    this.skyP = new Painter(this.skyCanvas.getContext("2d")!);
  }

  /** 창밖 하늘 + 창으로 들어오는 빛 */
  private drawWindow(now: number) {
    this.sky = skyState();
    const sp = this.skyP;
    sp.ctx.globalCompositeOperation = "source-over";
    sp.ctx.clearRect(0, 0, SKY_W, SKY_H);
    drawSky(sp, this.sky, now);
    sp.ctx.globalCompositeOperation = "destination-in";
    sp.ctx.drawImage(this.mask, 0, 0);
    sp.ctx.globalCompositeOperation = "source-over";
    this.p.blit(this.skyCanvas, WINDOW.x, WINDOW.y);
    this.p.blit(this.overlay, 0, 0);

    const light = windowLight(this.sky);
    if (light) {
      const ctx = this.p.ctx;
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(140, 74);
      ctx.lineTo(180, 74);
      ctx.lineTo(196, 104);
      ctx.lineTo(124, 104);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** avatars: 나를 포함한 모든 사람. named: 이름표를 보여줄 다른 사람 */
  draw(avatars: Avatar[], me: Avatar, named: Avatar[] = []): Label[] {
    const p = this.p;
    const now = performance.now();
    p.ctx.clearRect(0, 0, ROOM_W, ROOM_H);
    p.blit(this.bg, 0, 0);
    this.drawWindow(now);

    if (this.marker) {
      const age = (performance.now() - this.marker.at) / 1000;
      if (age > 0.6) this.marker = null;
      else {
        const r = 2 + Math.floor(age * 6);
        const { x, y } = this.marker;
        const c = "rgba(255, 217, 140, 0.8)";
        p.px(Math.round(x), Math.round(y - r), c);
        p.px(Math.round(x), Math.round(y + r), c);
        p.px(Math.round(x - r * 1.5), Math.round(y), c);
        p.px(Math.round(x + r * 1.5), Math.round(y), c);
      }
    }

    const bySeat = new Map(avatars.filter((a) => a.seat).map((a) => [a.seat!.id, a]));
    type Item = { y: number; draw: () => void };
    const items: Item[] = [];

    TABLES.forEach((t, ti) => {
      items.push({
        y: t.y + 13,
        draw: () => {
          const seats = SEATS.filter((s) => s.table === ti);
          for (const s of seats.filter((s) => s.side === "north")) {
            const who = bySeat.get(s.id);
            const pos = seatSpritePos(s);
            if (who) p.blit(minimi(who.variant, "sit"), pos.x, pos.y);
            else p.blit(chairBack(), s.x - 6, t.y - 8);
          }
          tableTop(p, t);
          for (const s of seats.filter((s) => s.side === "north")) {
            const who = bySeat.get(s.id);
            if (who) p.blit(openBook(who.variant), s.x - 6, t.y + 1);
          }
          bankerLamp(p, t.x + t.w / 2, t.y + 5);
          for (const s of seats.filter((s) => s.side === "south")) {
            const who = bySeat.get(s.id);
            if (!who) {
              p.blit(chairFront(), s.x - 6, t.y + 14);
              continue;
            }
            const pos = seatSpritePos(s);
            p.blit(minimi(who.variant, "sitBack"), pos.x, pos.y);
            p.blit(chairBack(), s.x - 6, t.y + 11);
          }
        },
      });
    });

    items.push({ y: PROPS.stand.y + 42, draw: () => newReleaseStand(p, PROPS.stand.x, PROPS.stand.y) });
    items.push({
      y: PROPS.music.y + 28,
      draw: () => {
        musicCorner(p, PROPS.music.x, PROPS.music.y);
        if (this.musicOn) turntableSpin(p, PROPS.music.x, PROPS.music.y, now);
      },
    });
    items.push({ y: PROPS.plantL.y + 27, draw: () => tallPlant(p, PROPS.plantL.x, PROPS.plantL.y) });
    if (this.xmas) {
      items.push({ y: PROPS.plantR.y + 28, draw: () => drawTree(p, 302, PROPS.plantR.y + 28, now) });
      items.push({ y: PROPS.cat.y + 8, draw: () => p.blit(catXmas(), PROPS.cat.x, PROPS.cat.y - 3) });
    } else {
      items.push({ y: PROPS.plantR.y + 27, draw: () => tallPlant(p, PROPS.plantR.x, PROPS.plantR.y) });
      items.push({ y: PROPS.cat.y + 8, draw: () => p.blit(cat(), PROPS.cat.x, PROPS.cat.y) });
    }

    for (const a of avatars) {
      if (a.seat) continue;
      items.push({
        y: a.y,
        draw: () => {
          const s = a.standingSprite();
          p.rect(s.x + 3, s.y + 19, 10, 2, "rgba(40,20,10,0.18)"); // 발밑 그림자
          p.blit(s.img, s.x, s.y);
        },
      });
    }

    items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

    for (const t of TABLES) lampGlow(p, t.x + t.w / 2, t.y - 4);
    if (this.xmas) drawGarlandLights(p, ROOM_W, now);
    if (this.musicOn) floatingNotes(p, PROPS.music.x + 38, PROPS.music.y - 4, now);

    // 말풍선: 잠깐 뜨는 표현이 상태보다 우선
    for (const a of avatars) {
      const head = a.headTop();
      const kind = a.emote?.kind ?? (a.seat ? a.status : null);
      if (!kind) continue;
      // 맞은편(남쪽) 자리는 말풍선이 정면 자리 사람을 가리지 않게 머리 옆으로
      if (a.seat?.side === "south") drawBubble(p, kind, head.x + 11, head.y + 6);
      else drawBubble(p, kind, head.x, head.y + 1);
    }
    if (now < this.catEmoteUntil) drawBubble(p, "heart", PROPS.cat.x + 4, PROPS.cat.y - (this.xmas ? 3 : 0));

    const label = (a: Avatar, isMe: boolean): Label => {
      const head = a.headTop();
      const bubble = a.emote || (a.seat && a.status);
      return { text: a.name, x: head.x, y: head.y - (bubble ? 13 : 2), me: isMe };
    };
    return [...named.filter((a) => a !== me).map((a) => label(a, false)), label(me, true)];
  }
}
