// 열람실 안의 한 사람 (나 또는, 3단계부터는 다른 사람).

import type { Variant } from "../art/minimi";
import { hdMinimi, FOOT_X, FOOT_Y, type HdFrame as Frame } from "../art/hd/chars";
import { A } from "../art/hd/px";
import type { Emote, Status } from "../art/icons";
import { findPath, type Point } from "./path";
import { seatApproach, seatSpritePos, SPAWN, type Seat, type Spot } from "./world";

const SPEED = 100; // px/초 — 방 끝에서 끝까지 약 3초 (답답하지 않게)
const WALK_CYCLE: Frame[] = [1, 0, 2, 0];

type Facing = "front" | "back" | "left" | "right";

/** 도착하면 할 일 */
export type Arrival = { kind: "sit"; seat: Seat } | { kind: "spot"; spot: Spot } | null;

export class Avatar {
  x = SPAWN.x;
  y = SPAWN.y;
  facing: Facing = "back";
  path: Point[] = [];
  seat: Seat | null = null;
  /** 앉은 시각 (performance.now 기준). 책탑 높이와 "N분째" 에 쓴다 */
  satAt: number | null = null;
  status: Status | null = null;
  /** 서가에서 읽는 작품 id (읽기 상태일 때만) */
  book: string | null = null;
  emote: { kind: Emote; until: number } | null = null;
  private walkT = 0;
  private arrival: Arrival = null;
  /** 도착했을 때 알려줄 곳 (UI 가 연결) */
  onArrive: (a: NonNullable<Arrival>) => void = () => {};

  constructor(
    public id: string,
    public name: string,
    public variant: Variant,
  ) {}

  get moving() {
    return this.path.length > 0;
  }

  /** 앉아 있거나 앉으러 가는 중인 좌석 */
  get seatClaim(): string | null {
    return this.seat?.id ?? (this.arrival?.kind === "sit" ? this.arrival.seat.id : null);
  }

  /** 걸어갈 마지막 지점 (서 있으면 지금 위치) */
  get destination(): Point {
    return this.path.at(-1) ?? { x: Math.round(this.x), y: Math.round(this.y) };
  }

  /** 순간이동 (나중에 들어온 사람의 위치를 처음 놓을 때) */
  placeAt(x: number, y: number) {
    this.seat = null;
    this.satAt = null;
    this.path = [];
    this.arrival = null;
    this.x = x;
    this.y = y;
  }

  /** 앉으러 가던 것을 멈춤 (누가 먼저 앉았을 때) */
  cancelSit() {
    if (this.arrival?.kind !== "sit") return;
    this.arrival = null;
    this.path = [];
  }

  /** 화면에서 이 사람을 눌렀는지 (방 좌표) */
  contains(x: number, y: number): boolean {
    const head = this.headTop();
    const h = this.seat ? 15 : 21;
    return x >= head.x - 7 && x <= head.x + 7 && y >= head.y && y <= head.y + h;
  }

  goTo(target: Point, arrival: Arrival = null) {
    if (this.seat) this.stand();
    this.path = findPath({ x: this.x, y: this.y }, target);
    this.arrival = arrival;
    if (!this.path.length && arrival) this.arrive();
  }

  goSit(seat: Seat) {
    if (this.seat?.id === seat.id) return;
    this.goTo(seatApproach(seat), { kind: "sit", seat });
  }

  sit(seat: Seat) {
    if (this.seat?.id !== seat.id) this.satAt = performance.now();
    this.seat = seat;
    this.path = [];
    this.arrival = null;
    const a = seatApproach(seat);
    this.x = a.x;
    this.y = a.y;
    this.facing = seat.side === "north" ? "front" : "back";
  }

  stand() {
    if (!this.seat) return;
    const a = seatApproach(this.seat);
    this.x = a.x;
    this.y = a.y;
    this.seat = null;
    this.satAt = null;
    this.status = null;
    this.book = null;
  }

  showEmote(kind: Emote, ms = 2500) {
    this.emote = { kind, until: performance.now() + ms };
  }

  private arrive() {
    const a = this.arrival;
    this.arrival = null;
    if (!a) return;
    if (a.kind === "sit") this.sit(a.seat);
    this.onArrive(a);
  }

  update(dt: number) {
    if (this.emote && performance.now() > this.emote.until) this.emote = null;
    if (!this.path.length) {
      this.walkT = 0;
      return;
    }
    this.walkT += dt;
    let budget = SPEED * dt;
    while (budget > 0 && this.path.length) {
      const next = this.path[0];
      const dx = next.x - this.x;
      const dy = next.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01) {
        this.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "front" : "back";
      }
      if (dist <= budget) {
        this.x = next.x;
        this.y = next.y;
        budget -= dist;
        this.path.shift();
      } else {
        this.x += (dx / dist) * budget;
        this.y += (dy / dist) * budget;
        budget = 0;
      }
    }
    if (!this.path.length) this.arrive();
  }

  /** 지금 그릴 그림과 왼쪽 위 좌표 (서 있을 때. 앉은 모습은 scene 이 책상과 함께 그림) */
  /** 서 있을 때 그릴 HD 그림과 왼쪽 위 좌표 (HD 그림 좌표) */
  standingSprite(): { img: HTMLCanvasElement; x: number; y: number } {
    const frame: Frame = this.moving ? WALK_CYCLE[Math.floor(this.walkT * 13) % 4] : 0;
    const pose = this.facing === "left" || this.facing === "right" ? "side" : this.facing;
    const img = hdMinimi(this.variant, pose, this.facing === "left", frame);
    return { img, x: A(this.x) - FOOT_X, y: A(this.y) - FOOT_Y };
  }

  /** 머리 꼭대기 (말풍선 위치 계산용) */
  headTop(): Point {
    if (this.seat) {
      const p = seatSpritePos(this.seat);
      return { x: p.x + 8, y: p.y };
    }
    return { x: Math.round(this.x), y: Math.round(this.y - 21) };
  }
}
