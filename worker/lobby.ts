// 안내 데스크 (Durable Object 하나): 열람실별 인원과 오늘의 숫자(다녀간 발걸음, 함께 옮겨 적은 줄)를 모은다.
// 열람실(Room)이 사람이 들고 날 때와 10분마다 한 번 알려 주므로 드나드는 일이 적다.
// 25분 넘게 소식이 없는 열람실은 비었다고 본다 (배포 등으로 나간 소식을 못 받았을 때). 날짜는 한국 시각 기준.

import { DurableObject } from "cloudflare:workers";
import { ROOM_CAPACITY, type LobbySnapshot } from "../src/shared/protocol";

type Day = LobbySnapshot["today"];

/** 이 시간 넘게 소식이 없으면 빈 열람실로 본다 (열람실은 10분마다 알려 옴) */
const STALE_MS = 25 * 60_000;

const kstDate = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

export class Lobby extends DurableObject<Env> {
  private rooms: Record<string, { count: number; at: number }> = {};
  private day: Day = { date: kstDate(), visits: 0, lines: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.rooms = (await ctx.storage.get<typeof this.rooms>("rooms")) ?? {};
      this.day = (await ctx.storage.get<Day>("day")) ?? this.day;
    });
  }

  private today(): Day {
    const d = kstDate();
    if (this.day.date !== d) this.day = { date: d, visits: 0, lines: 0 };
    this.day.lines ??= 0; // 예전 기록(책장 수)에는 없음
    return this.day;
  }

  /** 열람실 인원 알림 (0 이면 목록에서 뺌) */
  async report(room: number, count: number) {
    if (count > 0) this.rooms[room] = { count, at: Date.now() };
    else delete this.rooms[room];
    await this.ctx.storage.put("rooms", this.rooms);
  }

  /** 누군가 열람실에 들어옴 */
  async visit() {
    this.today().visits++;
    await this.ctx.storage.put("day", this.day);
  }

  /** 필사 한 줄 */
  async addLine() {
    this.today().lines++;
    await this.ctx.storage.put("day", this.day);
  }

  async snapshot(): Promise<LobbySnapshot> {
    const fresh = Date.now() - STALE_MS;
    return {
      capacity: ROOM_CAPACITY,
      rooms: Object.entries(this.rooms)
        .filter(([, r]) => r.at > fresh)
        .map(([n, r]) => ({ n: Number(n), count: r.count }))
        .sort((a, b) => a.n - b.n),
      today: { date: this.today().date, visits: this.day.visits, lines: this.day.lines },
    };
  }
}
