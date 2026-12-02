// 안내 데스크 (Durable Object 하나): 열람실별 인원과 오늘의 숫자(다녀간 발걸음, 함께 옮겨 적은 줄)를 모은다.
// 열람실(Room)이 사람이 들고 날 때와 10분마다 한 번 알려 주므로 드나드는 일이 적다.
// 25분 넘게 소식이 없는 열람실은 비었다고 본다 (배포 등으로 나간 소식을 못 받았을 때). 날짜는 한국 시각 기준.
// 신간 매대 목록(정보나루)도 여기서 하루 한 번 받아 둔다 (누가 매대를 열었을 때 낡았으면 알람으로 새로 받음).
// 의견·광고 문의는 FEEDBACK_KEEP_DAYS(180일)가 지나면 지운다.

import { DurableObject } from "cloudflare:workers";
import { ROOM_CAPACITY, FEEDBACK_KEEP_DAYS, type LobbySnapshot, type FeedbackKind, type FeedbackIn } from "../src/shared/protocol";
import type { StandData } from "../src/shared/stand";
import { fetchStand, type StandEnv } from "./stand";

export interface Feedback {
  at: number;
  kind: FeedbackKind | null;
  text: string;
  contact?: string; // 광고 문의만
}

const STAND_FRESH_MS = 20 * 3600_000; // 이보다 오래되면 새로 받음
const STAND_RETRY_MS = 30 * 60_000; // 실패하면 이만큼 뒤에 다시
const fbKey = (t: number) => `fb:${String(t).padStart(15, "0")}`;
const FEEDBACK_KEEP = 1000; // 가장 최근 의견만 남김
const FEEDBACK_PER_DAY = 100; // 하루에 받는 의견 수 (메일 무료 한도와 같게, 넘치면 장난으로 봄)
const FEEDBACK_GAP_MS = 30_000; // 한 사람이 다시 보내려면

type Day = LobbySnapshot["today"];

/** 이 시간 넘게 소식이 없으면 빈 열람실로 본다 (열람실은 10분마다 알려 옴) */
const STALE_MS = 25 * 60_000;

const kstDate = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

export class Lobby extends DurableObject<Env> {
  private rooms: Record<string, { count: number; at: number }> = {};
  private day: Day = { date: kstDate(), visits: 0, lines: 0 };
  private recent = new Map<string, number>(); // 보낸 사람(주소 요약) → 마지막으로 보낸 시각 (메모리만)
  private fbDay = { date: "", n: 0 };
  private stand: StandData | null = null;
  private standTried = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.rooms = (await ctx.storage.get<typeof this.rooms>("rooms")) ?? {};
      this.day = (await ctx.storage.get<Day>("day")) ?? this.day;
      this.stand = (await ctx.storage.get<StandData>("stand")) ?? null;
    });
  }

  /** 신간 매대 목록. 낡았으면 알람으로 새로 받아 둔다 (이번 응답은 가진 것으로) */
  async getStand(): Promise<StandData | null> {
    const now = Date.now();
    const stale = !this.stand || now - this.stand.at > STAND_FRESH_MS;
    if (stale && (this.env as StandEnv).LIBRARY_KEY && now - this.standTried > STAND_RETRY_MS) {
      this.standTried = now;
      if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + 50);
    }
    return this.stand;
  }

  async alarm() {
    try {
      const s = await fetchStand(this.env as StandEnv);
      if (s) {
        this.stand = s;
        await this.ctx.storage.put("stand", s);
      }
    } catch {
      /* 정보나루가 안 되면 가진 목록을 그대로 둔다 (30분 뒤 누가 열면 다시) */
    }
    await this.purgeOld();
  }

  /** 보관 기간이 지난 의견·광고 문의 지우기 */
  private async purgeOld() {
    const old = await this.ctx.storage.list({ prefix: "fb:", end: fbKey(Date.now() - FEEDBACK_KEEP_DAYS * 86_400_000), limit: 512 });
    const keys = [...old.keys()];
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
  }

  private today(): Day {
    const d = kstDate();
    if (this.day.date !== d) this.day = { date: d, visits: 0, lines: 0 };
    this.day.lines ??= 0; // 예전 기록(책장 수)에는 없음
    return this.day;
  }

  /** 열람실 인원 알림 (0 이면 목록에서 뺌) */
  async report(room: number, count: number, visited = false) {
    if (count > 0) this.rooms[room] = { count, at: Date.now() };
    else delete this.rooms[room];
    if (visited) this.today().visits++;
    await this.ctx.storage.put(visited ? { rooms: this.rooms, day: this.day } : { rooms: this.rooms });
  }

  /** 필사 n 줄 */
  async addLines(n: number) {
    this.today().lines += n;
    await this.ctx.storage.put("day", this.day);
  }

  /** 의견 저장. who: 보낸 곳을 알아볼 수 없게 줄인 값 (빈도 제한에만 쓰고 저장하지 않음) */
  async addFeedback(f: FeedbackIn, who: string): Promise<"ok" | "slow" | "full"> {
    const now = Date.now();
    if (now - (this.recent.get(who) ?? 0) < FEEDBACK_GAP_MS) return "slow";
    const d = kstDate();
    if (this.fbDay.date !== d) this.fbDay = { date: d, n: 0 };
    if (this.fbDay.n >= FEEDBACK_PER_DAY) return "full";
    this.fbDay.n++;
    this.recent.set(who, now);
    if (this.recent.size > 2000) this.recent.clear();
    const item: Feedback = { at: now, kind: f.kind, text: f.text, ...(f.contact ? { contact: f.contact } : {}) };
    await this.ctx.storage.put(`${fbKey(now)}:${crypto.randomUUID().slice(0, 6)}`, item);
    if (this.fbDay.n % 20 === 1) {
      // 가끔 정리: 가장 최근 FEEDBACK_KEEP 개만, 보관 기간 지난 것은 지움
      const old = await this.ctx.storage.list({ prefix: "fb:", reverse: true });
      const keys = [...old.keys()].slice(FEEDBACK_KEEP);
      for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
      await this.purgeOld();
    }
    return "ok";
  }

  /** 최근 의견 (새것부터) */
  async listFeedback(limit = 300): Promise<Feedback[]> {
    await this.purgeOld();
    const m = await this.ctx.storage.list<Feedback>({ prefix: "fb:", reverse: true, limit });
    return [...m.values()];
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
