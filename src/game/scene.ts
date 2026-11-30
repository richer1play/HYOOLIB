// 열람실 한 장면 그리기: 배경 → (깊이 정렬) 책상·소품·사람 → 불빛 → 말풍선.

import { Painter } from "../art/pixel";
import { minimi, openBook } from "../art/minimi";
import { drawBubble } from "../art/icons";
import {
  drawBackground, tableTop, bankerLamp, lampGlow, chairBack, chairFront, cat,
  newReleaseStand, musicCorner, tallPlant, PROPS,
} from "../art/room";
import { ROOM_W, ROOM_H, TABLES, SEATS, seatSpritePos } from "./world";
import type { Avatar } from "./avatar";

export interface Label {
  text: string;
  x: number; // 방 좌표 (글자 가운데)
  y: number; // 방 좌표 (글자 아랫줄)
  me: boolean;
}

export class Scene {
  readonly canvas = document.createElement("canvas");
  private p: Painter;
  private bg = document.createElement("canvas");
  catEmoteUntil = 0;
  /** 바닥을 눌렀을 때 잠깐 보이는 표시 */
  marker: { x: number; y: number; at: number } | null = null;

  constructor() {
    this.canvas.width = this.bg.width = ROOM_W;
    this.canvas.height = this.bg.height = ROOM_H;
    this.p = new Painter(this.canvas.getContext("2d")!);
    drawBackground(new Painter(this.bg.getContext("2d")!));
  }

  /** avatars: 나를 포함한 모든 사람. named: 이름표를 보여줄 다른 사람 */
  draw(avatars: Avatar[], me: Avatar, named: Avatar[] = []): Label[] {
    const p = this.p;
    p.ctx.clearRect(0, 0, ROOM_W, ROOM_H);
    p.blit(this.bg, 0, 0);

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
    items.push({ y: PROPS.music.y + 28, draw: () => musicCorner(p, PROPS.music.x, PROPS.music.y) });
    items.push({ y: PROPS.plantL.y + 27, draw: () => tallPlant(p, PROPS.plantL.x, PROPS.plantL.y) });
    items.push({ y: PROPS.plantR.y + 27, draw: () => tallPlant(p, PROPS.plantR.x, PROPS.plantR.y) });
    items.push({ y: PROPS.cat.y + 8, draw: () => p.blit(cat(), PROPS.cat.x, PROPS.cat.y) });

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

    // 말풍선: 잠깐 뜨는 표현이 상태보다 우선
    for (const a of avatars) {
      const head = a.headTop();
      const kind = a.emote?.kind ?? (a.seat ? a.status : null);
      if (!kind) continue;
      // 맞은편(남쪽) 자리는 말풍선이 정면 자리 사람을 가리지 않게 머리 옆으로
      if (a.seat?.side === "south") drawBubble(p, kind, head.x + 11, head.y + 6);
      else drawBubble(p, kind, head.x, head.y + 1);
    }
    if (performance.now() < this.catEmoteUntil) drawBubble(p, "heart", PROPS.cat.x + 4, PROPS.cat.y);

    const label = (a: Avatar, isMe: boolean): Label => {
      const head = a.headTop();
      const bubble = a.emote || (a.seat && a.status);
      return { text: a.name, x: head.x, y: head.y - (bubble ? 13 : 2), me: isMe };
    };
    return [...named.filter((a) => a !== me).map((a) => label(a, false)), label(me, true)];
  }
}
