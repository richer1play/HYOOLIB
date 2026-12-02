// 한 관 장면 그리기 (HD 840x288, 왼쪽 열람실 + 오른쪽 라운지):
// 배경 → 창밖 하늘·창틀 → (깊이 정렬) 책상·사람·소품 → 밤 조명(곱하기·더하기) → 빛나는 것들 → 말풍선.
// 위치 계산은 논리 좌표(320x192), 그림은 A()로 1.5배.

import { Px, A, ART_W, ART_H, canvas } from "../art/hd/px";
import { hdMinimi, hdOpenBook } from "../art/hd/chars";
import {
  drawBackgroundHD, windowMaskHD, windowOverlayHD, WIN, tableHD, lampHD, lampBulbHD,
  chairBackHD, chairFrontHD, chairOverHD, standHD, musicHD, turntableSpinHD, plantHD,
  treeHD, treeLightsHD, catHD, donationBoxHD, garlandLightsHD, lightMaps, LAMPS, BLOOM,
} from "../art/hd/room";
import {
  armchairBackHD, armchairFrontHD, sofaHD, coffeeTableHD, barHD, stoolHD, floorLampHD, fireHD, loungeBulbsHD, goodsHD,
} from "../art/hd/lounge";
import { Painter } from "../art/pixel";
import { drawBubble } from "../art/icons";
import { drawSky, skyState, timeOfDay, type SkyState } from "../art/sky";
import { SEASON } from "../state/season";
import { TABLES, SEATS, PROPS, LOUNGE } from "./world";
import type { Avatar } from "./avatar";

export interface Label {
  text: string;
  x: number; // 논리 좌표 (글자 가운데)
  y: number; // 논리 좌표 (글자 아랫줄)
  me: boolean;
}

const NOTE = ["..oo", "..o.", "..o.", "ooo.", "oo.."];
/** 음표 세 개가 번갈아 흔들리며 떠오름 */
function floatingNotes(p: Px, x: number, y: number, now: number) {
  for (let i = 0; i < 3; i++) {
    const t = ((now / 2600 + i / 3) % 1 + 1) % 1;
    const nx = Math.round(x - 9 + i * 7 + Math.sin(t * 6 + i) * 3);
    const ny = Math.round(y - t * 36);
    const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    const c = `rgba(255, 217, 140, ${alpha.toFixed(2)})`;
    NOTE.forEach((row, ry) => [...row].forEach((ch, rx) => ch === "o" && p.px(nx + rx, ny + ry, c)));
  }
}

const STACK = ["#9c3c34", "#3f6e52", "#36557f", "#c99a3c", "#6e4a76", "#b0643c"];

export class Scene {
  readonly canvas = canvas(ART_W, ART_H);
  private p: Px;
  private bp: Painter; // 말풍선용 (예전 붓)
  private bg = canvas(ART_W, ART_H);
  catEmoteUntil = 0;
  /** 음악이 흐르는 중 (턴테이블 움직임) */
  musicOn = false;
  /** 책탑: 앉아 있는 동안 이 시간마다 책상 위에 책이 한 권씩 (최대 6권) */
  stackUnitMs = 10 * 60_000;
  /** 바닥을 눌렀을 때 잠깐 보이는 표시 (논리 좌표) */
  marker: { x: number; y: number; at: number } | null = null;

  readonly xmas = SEASON === "christmas";
  /** 마지막으로 그린 창밖 상태 (창문을 눌렀을 때 문구용) */
  sky: SkyState = skyState();
  private skyCanvas = canvas(WIN.w, WIN.h);
  private skyP: Painter;
  private mask = windowMaskHD();
  private overlay = windowOverlayHD();

  constructor() {
    const ctx = this.canvas.getContext("2d")!;
    this.p = new Px(ctx);
    this.bp = new Painter(ctx);
    drawBackgroundHD(new Px(this.bg.getContext("2d")!), { xmas: this.xmas });
    this.skyP = new Painter(this.skyCanvas.getContext("2d")!);
  }

  private drawWindow(now: number) {
    this.sky = skyState();
    const sp = this.skyP;
    sp.ctx.globalCompositeOperation = "source-over";
    sp.ctx.clearRect(0, 0, WIN.w, WIN.h);
    drawSky(sp, this.sky, now, WIN.w, WIN.h);
    sp.ctx.globalCompositeOperation = "destination-in";
    sp.ctx.drawImage(this.mask, 0, 0);
    sp.ctx.globalCompositeOperation = "source-over";
    this.p.blit(this.skyCanvas, WIN.x, WIN.y);
    this.p.blit(this.overlay, 0, 0);
  }

  /** avatars: 나를 포함한 모든 사람. named: 이름표를 보여줄 다른 사람 */
  draw(avatars: Avatar[], me: Avatar, named: Avatar[] = []): Label[] {
    const p = this.p;
    const ctx = p.ctx;
    const now = performance.now();
    ctx.clearRect(0, 0, ART_W, ART_H);
    p.blit(this.bg, 0, 0);
    this.drawWindow(now);

    if (this.marker) {
      const age = (now - this.marker.at) / 1000;
      if (age > 0.6) this.marker = null;
      else {
        const r = 3 + Math.floor(age * 9);
        const x = A(this.marker.x);
        const y = A(this.marker.y);
        const c = "rgba(255, 217, 140, 0.85)";
        p.rect(x, y - r, 1, 1, c);
        p.rect(x, y + r, 1, 1, c);
        p.rect(x - Math.round(r * 1.6), y, 1, 1, c);
        p.rect(x + Math.round(r * 1.6), y, 1, 1, c);
      }
    }

    const bySeat = new Map(avatars.filter((a) => a.seat).map((a) => [a.seat!.id, a]));
    type Item = { y: number; draw: () => void };
    const items: Item[] = [];

    TABLES.forEach((t, ti) => {
      items.push({
        y: t.y + 13,
        draw: () => {
          const ty = A(t.y);
          const seats = SEATS.filter((s) => s.table === ti);
          for (const s of seats.filter((s) => s.side === "north")) {
            const who = bySeat.get(s.id);
            if (who) p.blit(hdMinimi(who.variant, "sit"), A(s.x) - 13, ty - 25);
            else p.blit(chairBackHD(), A(s.x) - 10, ty - 12);
          }
          tableHD(p, t);
          for (const s of seats.filter((s) => s.side === "north")) {
            const who = bySeat.get(s.id);
            if (!who) continue;
            p.blit(hdOpenBook(who.variant), A(s.x) - 12, ty + 3);
            this.bookStack(p, who, A(s.x) + 11, ty + 9, s.id);
          }
          const lamp = LAMPS[ti];
          lampHD(p, lamp.x, lamp.y);
          for (const s of seats.filter((s) => s.side === "south")) {
            const who = bySeat.get(s.id);
            if (who) this.bookStack(p, who, A(s.x) + 9, ty + 7, s.id);
          }
          for (const s of seats.filter((s) => s.side === "south")) {
            const who = bySeat.get(s.id);
            if (!who) {
              p.blit(chairFrontHD(), A(s.x) - 10, ty + 20);
              continue;
            }
            p.blit(hdMinimi(who.variant, "sitBack"), A(s.x) - 13, ty - 1);
            p.blit(chairOverHD(), A(s.x) - 10, ty + 17);
          }
        },
      });
    });

    items.push({ y: PROPS.stand.y + 42, draw: () => standHD(p) });
    items.push({ y: PROPS.music.y + 28, draw: () => musicHD(p) });
    items.push({ y: PROPS.plantL.y + 27, draw: () => plantHD(p, A(PROPS.plantL.x), A(PROPS.plantL.y)) });
    if (this.xmas) items.push({ y: PROPS.plantR.y + 28, draw: () => treeHD(p) });
    else items.push({ y: PROPS.plantR.y + 27, draw: () => plantHD(p, A(PROPS.plantR.x), A(PROPS.plantR.y)) });
    items.push({ y: PROPS.cat.y + 8, draw: () => catHD(p, this.xmas) });
    items.push({ y: PROPS.donate.y + 14, draw: () => donationBoxHD(p) });

    // ── 라운지 ──
    const seatOf = (id: string) => SEATS.find((s) => s.id === id)!;
    items.push({ y: LOUNGE.coffee.y + 10, draw: () => coffeeTableHD(p) });
    LOUNGE.armchairs.forEach((a, i) => {
      items.push({
        y: a.y + 6,
        draw: () => {
          const cx = A(a.x);
          const sy = A(a.y);
          armchairBackHD(p, cx, sy, i);
          const who = bySeat.get(seatOf(`la${i + 1}`).id);
          if (who) p.blit(hdMinimi(who.variant, "sit"), cx - 13, sy - 27);
          armchairFrontHD(p, cx, sy, i);
        },
      });
    });
    items.push({
      y: LOUNGE.sofa.y + 10,
      draw: () => {
        for (const s of SEATS.filter((s) => s.kind === "sofa")) {
          const who = bySeat.get(s.id);
          if (who) p.blit(hdMinimi(who.variant, "sitBack"), A(s.x) - 13, A(s.y) - 30);
        }
        sofaHD(p);
      },
    });
    items.push({
      y: LOUNGE.bar.y + 22,
      draw: () => {
        barHD(p);
        const ty = A(LOUNGE.bar.y);
        for (const s of SEATS.filter((s) => s.kind === "stool")) {
          const who = bySeat.get(s.id);
          if (who) p.blit(hdMinimi(who.variant, "sitBack"), A(s.x) - 13, ty - 1);
          stoolHD(p, A(s.x), ty);
        }
      },
    });
    items.push({ y: LOUNGE.lamp.y, draw: () => floorLampHD(p) });
    items.push({ y: LOUNGE.plant.y + 27, draw: () => plantHD(p, A(LOUNGE.plant.x), A(LOUNGE.plant.y)) });
    items.push({ y: LOUNGE.goods.y + 29, draw: () => goodsHD(p) });

    for (const a of avatars) {
      if (a.seat) continue;
      items.push({
        y: a.y,
        draw: () => {
          const s = a.standingSprite();
          p.ellipse(A(a.x), A(a.y) - 1, 8, 2, "rgba(30,15,8,0.28)"); // 발밑 그림자
          p.blit(s.img, s.x, s.y);
        },
      });
    }

    items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());

    // ── 조명: 시간대 어둠(곱하기) + 램프·창 빛(더하기) ──
    const w = this.sky.weather;
    const tod = timeOfDay(this.sky.hour);
    const maps = lightMaps(tod, this.xmas, this.mask, w === "rain" ? 0.4 : w === "cloudy" ? 0.6 : 1);
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(maps.dark, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(maps.glow, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    // ── 빛나는 것들 ──
    for (const l of LAMPS) lampBulbHD(p, l.x, l.y);
    fireHD(p, now);
    loungeBulbsHD(p, now);
    if (this.xmas) {
      treeLightsHD(p, now, BLOOM[tod]);
      garlandLightsHD(p, now, BLOOM[tod]);
    }
    if (this.musicOn) {
      turntableSpinHD(p, now);
      floatingNotes(p, A(PROPS.music.x) + 60, A(PROPS.music.y) - 4, now);
    }

    // 말풍선: 잠깐 뜨는 표현이 상태보다 우선
    for (const a of avatars) {
      const head = a.headTop();
      const kind = a.emote?.kind ?? (a.seat ? a.status : null);
      if (!kind) continue;
      // 맞은편(남쪽) 자리는 말풍선이 정면 자리 사람을 가리지 않게 머리 옆으로
      if (a.seat?.side === "south") drawBubble(this.bp, kind, A(head.x) + 16, A(head.y) + 9);
      else drawBubble(this.bp, kind, A(head.x), A(head.y) + 1);
    }
    if (now < this.catEmoteUntil) drawBubble(this.bp, "heart", A(PROPS.cat.x) + 2, A(PROPS.cat.y) - (this.xmas ? 8 : 2));

    const label = (a: Avatar, isMe: boolean): Label => {
      const head = a.headTop();
      const bubble = a.emote || (a.seat && a.status);
      return { text: a.name, x: head.x, y: head.y - (bubble ? 10 : 2), me: isMe };
    };
    return [...named.filter((a) => a !== me).map((a) => label(a, false)), label(me, true)];
  }

  /** 책탑: 앉은 지 오래될수록 책상 위에 책이 쌓인다 (모두에게 보임) */
  private bookStack(p: Px, who: Avatar, x: number, baseY: number, seed: string) {
    if (who.satAt === null) return;
    const n = Math.min(6, Math.floor((performance.now() - who.satAt) / this.stackUnitMs));
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    for (let i = 0; i < n; i++) {
      const w = 9 + ((h >> i) & 3);
      const dx = ((h >> (i + 3)) & 3) - 1;
      const c = STACK[(h + i * 7) % STACK.length];
      const y = baseY - i * 3;
      p.rect(x + dx - 1, y - 1, w + 2, 4, "#3a2420");
      p.rect(x + dx, y, w, 2, c);
      p.hline(x + dx, y + 2, w, "#f3e7cf");
    }
  }
}
