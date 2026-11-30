// 열람실 안의 한 사람 (나 또는, 3단계부터는 다른 사람).

import { minimi, type Variant, type Frame } from "../art/minimi";
import type { Emote, Status } from "../art/icons";
import { findPath, type Point } from "./path";
import { seatApproach, seatSpritePos, SPAWN, type Seat, type Spot } from "./world";

const SPEED = 44; // px/초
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
  status: Status | null = null;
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
    this.seat = seat;
    this.path = [];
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
    this.status = null;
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
  standingSprite(): { img: HTMLCanvasElement; x: number; y: number } {
    const frame: Frame = this.moving ? WALK_CYCLE[Math.floor(this.walkT * 7) % 4] : 0;
    const pose = this.facing === "left" || this.facing === "right" ? "side" : this.facing;
    const img = minimi(this.variant, pose, this.facing === "left", frame);
    return { img, x: Math.round(this.x - 8), y: Math.round(this.y - 20) };
  }

  /** 머리 꼭대기 (말풍선 위치 계산용) */
  headTop(): Point {
    if (this.seat) {
      const p = seatSpritePos(this.seat);
      return { x: p.x + 8, y: p.y };
    }
    return { x: Math.round(this.x), y: Math.round(this.y - 20) };
  }
}
