// 안내 데스크 (Durable Object 하나): 열람실별 인원과 오늘의 숫자(다녀간 발걸음, 함께 옮겨 적은 줄)를 모은다.
// 열람실(Room)이 사람이 들고 날 때와 10분마다 한 번 알려 주므로 드나드는 일이 적다.
// 25분 넘게 소식이 없는 열람실은 비었다고 본다 (배포 등으로 나간 소식을 못 받았을 때). 날짜는 한국 시각 기준.
// 신간 매대 목록(정보나루)도 여기서 하루 한 번 받아 둔다 (누가 매대를 열었을 때 낡았으면 알람으로 새로 받음).
// 의견·광고 문의는 FEEDBACK_KEEP_DAYS(180일)가 지나면 지운다.
// 운영자 통계: 날짜마다 d:YYYY-MM-DD 한 칸(이름 없는 숫자)을 계속 쌓는다 (worker/stats.ts).

import { DurableObject } from "cloudflare:workers";
import { ROOM_CAPACITY, FEEDBACK_KEEP_DAYS, AD_INQUIRY, type LobbySnapshot, type FeedbackKind, type FeedbackIn, type VisitInfo } from "../src/shared/protocol";
import type { StandData } from "../src/shared/stand";
import { fetchStand, type StandEnv } from "./stand";
import { addSession, addVisit, emptyDay, fillDay, kstDay, makeWeekReport, type DayStats, type StandStatus, type WeekReport } from "./stats";
import type { SessionInfo } from "./room";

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
// 장난으로 의견함을 채우지 못하게 (docs/OPERATIONS.md 6)
const FEEDBACK_PER_DAY = 300; // 의견: 하루 전체
const ADASK_PER_DAY = 100; // 광고 문의: 하루 전체 (의견과 따로 → 장난 의견에 광고 문의가 막히지 않게)
const PER_WHO_DAY = 5; // 한 곳(주소 요약)에서 하루에 (의견 + 광고 문의). 시험할 땐 변수 FEEDBACK_PER_WHO
const FEEDBACK_GAP_MS = 30_000; // 한 곳에서 다시 보내려면 (시험할 땐 변수 FEEDBACK_GAP_SEC)
const MAIL_PER_DAY = 100; // 운영자 메일 (Resend 무료 한도, 메일을 켰을 때만)

/** 같은 글인지 볼 때: 공백·대소문자 무시 */
const sameText = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

export type FeedbackResult = "ok" | "slow" | "full" | "mine" | "dup";

/** 이 시간 넘게 소식이 없으면 빈 열람실로 본다 (열람실은 10분마다 알려 옴) */
const STALE_MS = 25 * 60_000;

const kstDate = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

export class Lobby extends DurableObject<Env> {
  private rooms: Record<string, { count: number; at: number }> = {};
  private day: DayStats = emptyDay(kstDate());
  private recent = new Map<string, number>(); // 보낸 곳(주소 요약) → 마지막으로 보낸 시각 (메모리만)
  private whoDay = new Map<string, number>(); // 보낸 곳 → 오늘 보낸 수 (메모리만, 날짜가 바뀌면 비움)
  private seen = new Set<string>(); // 오늘 받은 글 (같은 글 반복 거절, 메모리만)
  private fbDay = { date: "", fb: 0, ad: 0, mail: 0 }; // 오늘 받은 수 (저장해 둠: 배포로 다시 시작해도 한도 유지)
  private stand: StandData | null = null;
  private standTried = 0;
  private standStatus: StandStatus | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.rooms = (await ctx.storage.get<typeof this.rooms>("rooms")) ?? {};
      const today = kstDate();
      const old = await ctx.storage.get<DayStats>("day"); // 예전 형식 (오늘 것만 있던 때)
      const saved = (await ctx.storage.get<DayStats>(`d:${today}`)) ?? (old?.date === today ? old : null);
      this.day = saved ? fillDay(saved) : emptyDay(today);
      if (old && old.date !== today && !(await ctx.storage.get(`d:${old.date}`))) await ctx.storage.put(`d:${old.date}`, fillDay(old));
      this.stand = (await ctx.storage.get<StandData>("stand")) ?? null;
      this.standStatus = (await ctx.storage.get<StandStatus>("standStatus")) ?? null;
      const fbDay = await ctx.storage.get<typeof this.fbDay>("fbDay");
      if (fbDay?.date === today && typeof fbDay.fb === "number") this.fbDay = fbDay;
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
        this.standStatus = { at: Date.now(), ok: true, note: s.lists.map((l) => `${l.tab} ${l.books.length}권`).join(", ") };
        await this.ctx.storage.put("stand", s);
      } else {
        this.standStatus = { at: Date.now(), ok: false, note: "받은 책이 없어요 (인증키 승인 전이거나 빈 응답)" };
      }
    } catch (e) {
      // 정보나루가 안 되면 가진 목록을 그대로 둔다 (30분 뒤 누가 열면 다시). 오류 글에 인증키가 섞여 나오지 않게 가림
      const key = (this.env as StandEnv).LIBRARY_KEY;
      let note = String((e as Error)?.message ?? e);
      if (key) note = note.split(key).join("(인증키)");
      this.standStatus = { at: Date.now(), ok: false, note: note.slice(0, 160) };
    }
    await this.ctx.storage.put("standStatus", this.standStatus);
    await this.purgeOld();
  }

  /** 보관 기간이 지난 의견·광고 문의 지우기 */
  private async purgeOld() {
    const old = await this.ctx.storage.list({ prefix: "fb:", end: fbKey(Date.now() - FEEDBACK_KEEP_DAYS * 86_400_000), limit: 512 });
    const keys = [...old.keys()];
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
  }

  private today(): DayStats {
    const d = kstDate();
    if (this.day.date !== d) this.day = emptyDay(d); // 어제 것은 이미 d:어제 에 저장돼 있음
    return this.day;
  }

  private saveDay(extra: Record<string, unknown> = {}) {
    return this.ctx.storage.put({ ...extra, [`d:${this.day.date}`]: this.day });
  }

  /** 지금 모든 관에 있는 사람 수 (동시 최고 인원용) */
  private online(): number {
    const fresh = Date.now() - STALE_MS;
    return Object.values(this.rooms).reduce((a, r) => a + (r.at > fresh ? r.count : 0), 0);
  }

  /** 열람실 인원 알림 (0 이면 목록에서 뺌) + 들어온 사람(발걸음·유입·기기·재방문)·나간 사람(머문 시간·누른 것) */
  async report(room: number, count: number, visited = false, visit?: VisitInfo, session?: SessionInfo) {
    if (count > 0) this.rooms[room] = { count, at: Date.now() };
    else delete this.rooms[room];
    const d = this.today();
    if (visited) addVisit(d, visit);
    if (session) addSession(d, session);
    d.peak = Math.max(d.peak, this.online());
    await this.saveDay({ rooms: this.rooms });
  }

  /** 필사 n 줄 */
  async addLines(n: number) {
    this.today().lines += n;
    await this.saveDay();
  }

  /** 운영자 통계: 날짜별 숫자 (최근 것부터) */
  async statsDays(limit = 400): Promise<{ days: DayStats[]; today: string; stand: StandStatus | null }> {
    const m = await this.ctx.storage.list<DayStats>({ prefix: "d:", reverse: true, limit });
    const days = [...m.values()].map(fillDay);
    const t = this.today();
    if (!days.length || days[0].date !== t.date) days.unshift(t);
    else days[0] = t;
    return { days, today: t.date, stand: this.standStatus };
  }

  // ── 백업·복구 (운영자 전용, worker/index.ts 의 /feedback/backup · /feedback/restore) ──

  /** 내려받는 백업: 날짜별 통계·후원 기록·신간 목록 상태. 의견 글·연락처(개인정보)는 넣지 않는다 */
  async exportBackup() {
    const m = await this.ctx.storage.list<DayStats>({ prefix: "d:" });
    const days = new Map([...m.values()].map((d) => [d.date, fillDay(d)]));
    days.set(this.today().date, this.day);
    return { kind: "hyoolib-backup", version: 1, at: Date.now(), days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), standStatus: this.standStatus };
  }

  /**
   * 시점 복구 준비 (Cloudflare 가 30일 동안 보관하는 기록으로). 시각(ms) 또는 표(bookmark)를 받아
   * 다음 재시작 때 그 시점으로 돌아가게 하고, 되돌리기를 취소할 표를 돌려준다. 바로 restart() 를 불러야 한다.
   * 로컬 개발 서버에서는 지원되지 않아 오류가 난다.
   */
  async restorePrepare(at: number | null, bookmark: string | null): Promise<{ target: string; undo: string }> {
    const target = bookmark ?? (await this.ctx.storage.getBookmarkForTime(at!));
    const undo = await this.ctx.storage.onNextSessionRestoreBookmark(target);
    return { target, undo };
  }

  // ── 주간 보고·백업 (매주 월요일 오전 9시 예약 실행, worker/index.ts scheduled) ──

  /**
   * 지난 7일(어제까지)을 정리해 wk:끝날짜 로, 그 시점 백업을 bk:끝날짜 로 저장 (백업은 최근 12주만).
   * 같은 주를 두 번 부르면 처음 것을 그대로 돌려준다 (fresh=false).
   */
  async weekly(now = Date.now()): Promise<{ report: WeekReport; fresh: boolean }> {
    const end = kstDay(now - 86_400_000);
    const old = await this.ctx.storage.get<WeekReport>(`wk:${end}`);
    if (old) return { report: old, fresh: false };
    const from = kstDay(now - 15 * 86_400_000);
    const m = await this.ctx.storage.list<DayStats>({ prefix: "d:", start: `d:${from}` });
    const byDate = new Map([...m.values()].map((d) => [d.date, fillDay(d)]));
    byDate.set(this.today().date, this.day);
    const report = makeWeekReport(byDate, end, now);
    const index = [end, ...((await this.ctx.storage.get<string[]>("bk:index")) ?? []).filter((d) => d !== end)];
    const keep = index.slice(0, 12);
    await this.ctx.storage.put({ [`wk:${end}`]: report, [`bk:${end}`]: await this.exportBackup(), "bk:index": keep });
    const drop = index.slice(12).map((d) => `bk:${d}`);
    if (drop.length) await this.ctx.storage.delete(drop);
    return { report, fresh: true };
  }

  /** 주간 보고 (최근 것부터) + 내려받을 수 있는 주별 백업 날짜 */
  async weeklyList(limit = 12): Promise<{ reports: WeekReport[]; backups: string[] }> {
    const m = await this.ctx.storage.list<WeekReport>({ prefix: "wk:", reverse: true, limit });
    return { reports: [...m.values()], backups: (await this.ctx.storage.get<string[]>("bk:index")) ?? [] };
  }

  async weekBackup(end: string): Promise<unknown | null> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
    return (await this.ctx.storage.get(`bk:${end}`)) ?? null;
  }

  /** 안내 데스크를 다시 시작 (복구 적용). 이 호출은 일부러 실패한다 */
  async restart() {
    this.ctx.abort("운영자 시점 복구");
  }

  /** 후원 기록 (운영자가 카카오페이를 보고 적음). 날짜: 지난 400일 안 */
  async setDonation(date: string, n: number, won: number): Promise<boolean> {
    const t = new Date(date + "T00:00:00Z").getTime();
    const now = new Date(kstDate() + "T00:00:00Z").getTime();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(t <= now && now - t <= 400 * 86_400_000)) return false;
    if (date === this.today().date) {
      this.day.don = { n, won };
      await this.saveDay();
    } else {
      const d = fillDay((await this.ctx.storage.get<DayStats>(`d:${date}`)) ?? { date });
      d.don = { n, won };
      await this.ctx.storage.put(`d:${date}`, d);
    }
    return true;
  }

  /**
   * 의견·광고 문의 저장. who: 보낸 곳을 알아볼 수 없게 줄인 값 (빈도 제한에만 쓰고 저장하지 않음).
   * 거절 이유: dup 같은 글 반복 · slow 30초 안에 또 · mine 한 곳에서 하루 5건 넘게 · full 하루 전체 한도 (의견·광고 문의 따로)
   * mail: 운영자 메일을 보내도 되는지 (하루 100통까지)
   */
  async addFeedback(f: FeedbackIn, who: string): Promise<{ r: FeedbackResult; mail: boolean }> {
    const now = Date.now();
    const env = this.env as { FEEDBACK_GAP_SEC?: string; FEEDBACK_PER_WHO?: string };
    const gap = Number(env.FEEDBACK_GAP_SEC) * 1000 || FEEDBACK_GAP_MS;
    const perWho = Number(env.FEEDBACK_PER_WHO) || PER_WHO_DAY;
    const d = kstDate();
    if (this.fbDay.date !== d) {
      this.fbDay = { date: d, fb: 0, ad: 0, mail: 0 };
      this.whoDay.clear();
      this.seen.clear();
    }
    const sig = `${f.kind ?? ""}|${sameText(f.text)}`;
    if (this.seen.has(sig)) return { r: "dup", mail: false };
    if (now - (this.recent.get(who) ?? 0) < gap) return { r: "slow", mail: false };
    if ((this.whoDay.get(who) ?? 0) >= perWho) return { r: "mine", mail: false };
    const ad = f.kind === AD_INQUIRY;
    if (ad ? this.fbDay.ad >= ADASK_PER_DAY : this.fbDay.fb >= FEEDBACK_PER_DAY) return { r: "full", mail: false };
    if (ad) this.fbDay.ad++;
    else this.fbDay.fb++;
    const mail = this.fbDay.mail < MAIL_PER_DAY;
    if (mail) this.fbDay.mail++;
    this.recent.set(who, now);
    this.whoDay.set(who, (this.whoDay.get(who) ?? 0) + 1);
    this.seen.add(sig);
    if (this.recent.size > 5000) this.recent.clear();
    if (this.whoDay.size > 5000) this.whoDay.clear();
    if (this.seen.size > 2000) this.seen.clear();
    const item: Feedback = { at: now, kind: f.kind, text: f.text, ...(f.contact ? { contact: f.contact } : {}) };
    await this.ctx.storage.put(`${fbKey(now)}:${crypto.randomUUID().slice(0, 6)}`, item);
    if (ad) this.today().adask++;
    else this.today().fb++;
    await this.saveDay({ fbDay: this.fbDay });
    if ((this.fbDay.fb + this.fbDay.ad) % 20 === 1) {
      // 가끔 정리: 가장 최근 FEEDBACK_KEEP 개만, 보관 기간 지난 것은 지움
      const old = await this.ctx.storage.list({ prefix: "fb:", reverse: true });
      const keys = [...old.keys()].slice(FEEDBACK_KEEP);
      for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
      await this.purgeOld();
    }
    return { r: "ok", mail };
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
