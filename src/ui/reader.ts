// 읽기 화면: 서가 작품 본문을 종이 위에 보여 준다.
// 본문은 오래 읽어도 편하도록 기기에 있는 명조체(내려받는 글꼴 없음), 글자 크기 조절, 읽던 곳 기억.

import { setModal } from "./inert";
import { bookById, type Book } from "../shared/catalog";

const POS_KEY = "hyu.read.v1"; // { [id]: 0~1 }
const SIZE_KEY = "hyu.readsize.v1";
const SIZES = [15, 17, 19, 21, 24];

interface BookFile {
  id: string;
  text: string;
  source: { name: string; page: string; url: string; license: string };
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 불가 */
  }
}

const $ = (id: string) => document.getElementById(id)!;

export class Reader {
  current: Book | null = null;
  onOpen: (b: Book) => void = () => {};
  onClose: () => void = () => {};
  private el = $("reader");
  private scroller = $("reader-scroll");
  private sizeIdx = Math.min(SIZES.length - 1, Math.max(0, load(SIZE_KEY, 1)));
  private positions = load<Record<string, number>>(POS_KEY, {});
  private lastFocus: HTMLElement | null = null;
  private saveTimer = 0;

  constructor() {
    $("reader-close").addEventListener("click", () => this.close());
    $("font-down").addEventListener("click", () => this.resize(-1));
    $("font-up").addEventListener("click", () => this.resize(1));
    this.scroller.addEventListener("scroll", () => {
      clearTimeout(this.saveTimer);
      this.saveTimer = window.setTimeout(() => this.remember(), 400);
    });
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.el.hidden) this.close();
    });
    this.applySize();
  }

  /** 0~1, 읽은 적 없으면 0 */
  progress(id: string): number {
    return this.positions[id] ?? 0;
  }

  async open(id: string) {
    const book = bookById(id);
    if (!book) return;
    this.lastFocus = document.activeElement as HTMLElement | null;
    this.current = book;
    $("reader-title").textContent = book.title;
    $("reader-byline").textContent = `${book.author} (${book.life}) · ${book.from}, ${book.year}`;
    const body = $("reader-text");
    body.replaceChildren();
    body.className = book.kind === "poem" ? "poem" : "story";
    $("reader-source").replaceChildren();
    this.el.hidden = false;
    setModal("reader", true);
    this.onOpen(book);

    let data: BookFile;
    try {
      const res = await fetch(`/books/${book.id}.json`);
      if (!res.ok) throw new Error(String(res.status));
      data = (await res.json()) as BookFile;
    } catch {
      const p = document.createElement("p");
      p.textContent = "본문을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.";
      body.append(p);
      return;
    }
    if (this.current !== book) return; // 그사이 다른 책을 열었음

    // 빈 줄로 나뉜 덩어리 = 연(시) 또는 문단(소설). 줄바꿈은 시에서만 살린다.
    for (const chunk of data.text.split(/\n{2,}/)) {
      const p = document.createElement("p");
      const lines = chunk.split("\n");
      if (book.kind === "poem") {
        lines.forEach((line, i) => {
          if (i) p.append(document.createElement("br"));
          p.append(line);
        });
      } else {
        p.textContent = lines.join(" ");
      }
      body.append(p);
    }

    const src = $("reader-source");
    const a = document.createElement("a");
    a.href = data.source.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = `위키문헌 「${data.source.page}」`;
    const line1 = document.createElement("p");
    line1.append("본문 출처: ", a, ` (${data.source.license})`);
    const line2 = document.createElement("p");
    line2.textContent = "작가가 세상을 떠난 지 오래되어 저작권 보호기간이 끝난 작품입니다.";
    src.append(line1, line2);

    // 읽던 곳으로
    const pos = this.progress(book.id);
    requestAnimationFrame(() => {
      const max = this.scroller.scrollHeight - this.scroller.clientHeight;
      this.scroller.scrollTop = pos > 0.02 && pos < 0.98 ? pos * max : 0;
      $("reader-close").focus();
    });
  }

  close() {
    if (this.el.hidden) return;
    this.remember();
    this.el.hidden = true;
    setModal("reader", false);
    this.current = null;
    this.onClose();
    this.lastFocus?.focus();
  }

  private remember() {
    if (!this.current) return;
    const max = this.scroller.scrollHeight - this.scroller.clientHeight;
    this.positions[this.current.id] = max > 0 ? Math.min(1, this.scroller.scrollTop / max) : 1;
    save(POS_KEY, this.positions);
  }

  private resize(d: number) {
    this.sizeIdx = Math.min(SIZES.length - 1, Math.max(0, this.sizeIdx + d));
    save(SIZE_KEY, this.sizeIdx);
    this.applySize();
  }

  private applySize() {
    this.el.style.setProperty("--read-size", `${SIZES[this.sizeIdx]}px`);
    ($("font-down") as HTMLButtonElement).disabled = this.sizeIdx === 0;
    ($("font-up") as HTMLButtonElement).disabled = this.sizeIdx === SIZES.length - 1;
  }
}
