// 책장 넘기기: 산사의 108염주처럼, 펼친 책을 한 장씩 백여덟 장 넘기는 작은 의식.
// 누르거나 옆으로 쓸면 한 장. 오늘 넘긴 수는 이 브라우저에 남고,
// 모두가 함께 넘긴 수는 서버(안내 데스크)에 숫자만 보낸다.

import { Px } from "../art/hd/px";
import { drawBook, BOOK_W, BOOK_H } from "../art/hd/book";
import { paperFlip, chime, unlockAudio } from "../state/chime";
import { poemOfDay } from "../state/together";

export const GOAL = 108;
const KEY = "hyu.flip.v1";
const FLIP_MS = 260;

interface Saved {
  date: string;
  n: number; // 이번 바퀴에서 넘긴 수
  rounds: number; // 오늘 108장을 다 넘긴 횟수
  leaf: number;
}

const today = () => new Date().toLocaleDateString("sv"); // 2026-11-30 (기기 날짜)
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    if (s && s.date === today()) return s;
  } catch {
    /* 없음 */
  }
  return { date: today(), n: 0, rounds: 0, leaf: 0 };
}

export class Ritual {
  /** 닫힐 때 (포커스 돌려주기 등) */
  onClose: () => void = () => {};

  private root = $("#ritual");
  private canvas = $<HTMLCanvasElement>("#ritual-book");
  private p: Px;
  private s = load();
  private anim: number | null = null; // 넘기기 시작 시각
  private queued = 0;
  private pending = 0; // 아직 서버에 안 보낸 장 수
  private shared: number | null = null; // 오늘 모두 함께 넘긴 수 (서버에서 받은 값 + 그 뒤 내가 넘긴 수)
  private downX = 0;
  private reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor() {
    this.canvas.width = BOOK_W;
    this.canvas.height = BOOK_H;
    this.p = new Px(this.canvas.getContext("2d")!);
    const book = $("#ritual-book-btn");
    // 누르기·쓸기 (pointerup 하나로 처리), 키보드는 click(detail 0)
    book.addEventListener("pointerdown", (e) => (this.downX = e.clientX));
    book.addEventListener("pointerup", (e) => {
      if (e.button === 0 || e.pointerType !== "mouse") this.flip(Math.abs(e.clientX - this.downX) > 24);
    });
    book.addEventListener("click", (e) => {
      if (e.detail === 0) this.flip(false);
    });
    $("#ritual-close").addEventListener("click", () => this.close());
    $("#ritual-again").addEventListener("click", () => this.again());
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.close();
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") this.flip(true);
    });
    addEventListener("resize", () => this.fit());
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open() {
    if (this.s.date !== today()) this.s = load();
    this.root.hidden = false;
    this.fit();
    this.draw(null);
    this.sync();
    this.setInert(true);
    $("#ritual-done").hidden = this.s.n < GOAL;
    if (this.s.n >= GOAL) void this.showLine();
    $("#ritual-book-btn").focus();
  }

  close() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.setInert(false);
    this.onClose();
  }

  /** 열려 있는 동안 뒤의 열람실 화면은 누르거나 Tab 으로 갈 수 없게 */
  private setInert(on: boolean) {
    for (const id of ["hud", "stage-wrap", "dock"]) document.getElementById(id)?.toggleAttribute("inert", on);
  }

  /** 서버에 보낼 장 수를 꺼낸다 (보낸 것으로 침) */
  takePending(): number {
    const n = this.pending;
    this.pending = 0;
    return n;
  }

  /** 오늘 모두 함께 넘긴 수 (서버 값) */
  setShared(n: number) {
    this.shared = n + this.pending;
    this.sync();
  }

  private fit() {
    const box = this.root.getBoundingClientRect();
    const k = Math.max(2, Math.min(5, Math.floor(Math.min(box.width - 32, (box.height - 260) * (BOOK_W / BOOK_H)) / BOOK_W)));
    this.canvas.style.width = `${BOOK_W * k}px`;
    this.canvas.style.height = `${BOOK_H * k}px`;
  }

  private flip(swiped: boolean) {
    void swiped;
    if (this.s.n >= GOAL) return;
    unlockAudio();
    if (this.anim !== null) {
      this.queued = Math.min(2, this.queued + 1);
      return;
    }
    paperFlip();
    this.s.n++;
    this.pending++;
    if (this.shared !== null) this.shared++;
    this.save();
    this.sync();
    if (this.reduce) {
      this.s.leaf++;
      this.draw(null);
      this.afterFlip();
      return;
    }
    this.anim = performance.now();
    requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    if (this.anim === null) return;
    const t = (now - this.anim) / FLIP_MS;
    if (t < 1) {
      this.draw(t);
      requestAnimationFrame(this.tick);
      return;
    }
    this.anim = null;
    this.s.leaf++;
    this.save();
    this.draw(null);
    this.afterFlip();
  };

  private afterFlip() {
    if (this.s.n >= GOAL) {
      this.queued = 0;
      void this.finish();
    } else if (this.queued > 0) {
      this.queued--;
      this.flip(false);
    }
  }

  private async finish() {
    chime();
    this.s.rounds++;
    this.save();
    this.sync();
    $("#ritual-done").hidden = false;
    $("#ritual-again").focus();
    await this.showLine();
  }

  /** 다 넘긴 뒤 보여 줄 오늘의 시 한 줄 */
  private async showLine() {
    const b = poemOfDay();
    $("#ritual-from").textContent = `${b.author} 「${b.title}」에서`;
    $("#ritual-line").textContent = "";
    try {
      const r = await fetch(`/books/${b.id}.json`);
      const { text } = (await r.json()) as { text: string };
      const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length >= 5);
      $("#ritual-line").textContent = lines[Math.floor(Math.random() * lines.length)] ?? "";
    } catch {
      $("#ritual-from").textContent = "";
    }
  }

  private again() {
    this.s.n = 0;
    this.save();
    this.sync();
    $("#ritual-done").hidden = true;
    $("#ritual-book-btn").focus();
  }

  private draw(t: number | null) {
    drawBook(this.p, this.s.leaf, t);
  }

  private sync() {
    $("#ritual-count").textContent = `${this.s.n} / ${GOAL}`;
    $("#ritual-rounds").textContent = this.s.rounds > 0 ? `오늘 백팔 장을 ${this.s.rounds}번 넘겼어요` : "";
    $("#ritual-total").textContent =
      this.shared !== null ? `오늘 모두 함께 넘긴 책장 ${this.shared.toLocaleString("ko-KR")}장` : "";
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* 저장 불가 */
    }
  }
}
