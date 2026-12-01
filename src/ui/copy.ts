// 필사: 시 한 편을 한 줄씩 옮겨 적는다. 산사의 108염주처럼 짧게 끝나는 의식이지만,
// 손으로(키보드로) 따라 쓰는 동안 시를 천천히 한 번 더 읽게 된다.
// 띄어쓰기·문장부호·한자는 저절로 채워지고, 한글·영문·숫자만 따라 쓴다.
// 적은 글자는 어디에도 보내지 않는다. 서버에는 "한 줄 옮겨 적음" 이벤트만 간다.

import { CATALOG, bookById, type Book } from "../shared/catalog";
import { poemOfDay } from "../state/together";
import { chime, pencil, unlockAudio } from "../state/chime";
import { setModal } from "./inert";

const KEY = "hyu.copy.v1"; // { 작품 id: 다 쓴 줄 수 }
const MAX = 26; // 한 줄이 이보다 길면 나눠서 쓴다 (산문시)

export interface CopyLine {
  text: string;
  gap: boolean; // 앞에 연 바꿈이 있음
}

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

/** 원문 → 따라 쓸 줄들 (괄호 속 한자 빼고, 긴 줄은 나눔) */
export function copyLines(text: string): CopyLine[] {
  const out: CopyLine[] = [];
  let gap = false;
  for (const raw of text.split("\n")) {
    const line = raw
      .replace(/\s*\([^)]*[㐀-鿿][^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!line) {
      gap = out.length > 0;
      continue;
    }
    for (const part of chunk(line)) {
      out.push({ text: part, gap });
      gap = false;
    }
  }
  return out;
}

function chunk(line: string): string[] {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > MAX) {
    let cut = rest.lastIndexOf(", ", MAX);
    if (cut > MAX / 2) cut += 1;
    else {
      cut = rest.lastIndexOf(" ", MAX);
      if (cut < MAX / 2) cut = MAX;
    }
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** 따라 쓸 글자 (한글·영문·숫자). 나머지는 저절로 채움 */
const isTyped = (ch: string) => /[가-힣ㄱ-ㆎa-zA-Z0-9]/.test(ch);
const typedOnly = (s: string) => [...s].filter(isTyped).join("");

const LEADING_SKIP = /^[^\uac00-\ud7a3\u3131-\u318ea-zA-Z0-9]+/;

/** 따라 쓸 글자를 need 개 지난 뒤의 나머지 */
function afterTyped(s: string, need: number): string {
  const chars = [...s];
  let k = 0;
  for (let i = 0; i < chars.length; i++) {
    if (isTyped(chars[i]) && ++k === need) return chars.slice(i + 1).join("");
  }
  return "";
}

/** 입력이 줄 앞에서부터 따라 쓸 글자 기준으로 몇 자 맞는지 */
export function matchCount(target: string, input: string): number {
  const t = typedOnly(target);
  const u = typedOnly(input);
  let i = 0;
  while (i < t.length && i < u.length && t[i] === u[i]) i++;
  return i;
}

function loadProgress(): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>) ?? {};
  } catch {
    return {};
  }
}

export class Copybook {
  /** 한 줄을 다 옮겨 적었을 때 (서버에 알림) */
  onLine: (book: Book) => void = () => {};
  /** 열려 있는 동안 옮겨 적을 시가 정해지거나 바뀔 때 */
  onBook: (book: Book) => void = () => {};
  onClose: () => void = () => {};

  private root = $("#copy");
  private input = $<HTMLInputElement>("#copy-input");
  private select = $<HTMLSelectElement>("#copy-poem");
  private progress = loadProgress();
  private book: Book = poemOfDay();
  private lines: CopyLine[] = [];
  private at = 0; // 지금 쓰는 줄
  private shared: number | null = null;
  private loadToken = 0;

  constructor() {
    const poems = CATALOG.filter((b) => b.kind === "poem");
    for (const b of poems) {
      const o = document.createElement("option");
      o.value = b.id;
      o.textContent = `${b.author} 「${b.title}」${b.id === poemOfDay().id ? " · 오늘의 시" : ""}`;
      this.select.append(o);
    }
    this.select.addEventListener("change", () => void this.load(this.select.value));
    this.input.addEventListener("input", (e) => this.typed((e as InputEvent).isComposing));
    this.input.addEventListener("compositionend", () => setTimeout(() => this.typed(false), 0));
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) this.typed(false);
    });
    $("#copy-close").addEventListener("click", () => this.close());
    $("#copy-again").addEventListener("click", () => {
      this.at = 0;
      this.save();
      this.render();
      this.input.focus();
    });
    this.root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.close();
    });
  }

  get isOpen() {
    return !this.root.hidden;
  }

  /** 지금 따라 쓸 줄 (시험용) */
  currentText(): string | null {
    return this.lines[this.at]?.text ?? null;
  }

  async open(id?: string) {
    this.root.hidden = false;
    setModal("copy", true);
    unlockAudio();
    await this.load(id ?? this.book.id);
  }

  /** 한 편을 다 옮겨 적었으면 필사 노트에 쓸 내용 */
  finished(): { book: Book; lines: CopyLine[] } | null {
    return this.lines.length && this.at >= this.lines.length ? { book: this.book, lines: this.lines } : null;
  }

  close() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    setModal("copy", false);
    this.onClose();
  }

  /** 오늘 모두 함께 옮겨 적은 줄 수 (서버 값) */
  setShared(n: number) {
    this.shared = n;
    this.syncCount();
  }

  private async load(id: string) {
    const book = bookById(id) ?? poemOfDay();
    const token = ++this.loadToken;
    this.book = book;
    this.select.value = book.id;
    $("#copy-paper").replaceChildren(Object.assign(document.createElement("p"), { className: "soon", textContent: "시를 펼치는 중…" }));
    try {
      const r = await fetch(`/books/${book.id}.json`);
      const { text } = (await r.json()) as { text: string };
      if (token !== this.loadToken) return;
      this.lines = copyLines(text);
    } catch {
      if (token !== this.loadToken) return;
      this.lines = [];
      $("#copy-paper").replaceChildren(Object.assign(document.createElement("p"), { className: "soon", textContent: "시를 불러오지 못했어요." }));
      return;
    }
    this.at = Math.min(this.progress[book.id] ?? 0, this.lines.length);
    this.input.value = "";
    this.render();
    if (!this.root.hidden) this.onBook(book);
    if (this.at < this.lines.length) this.input.focus();
  }

  private typed(composing: boolean) {
    const line = this.lines[this.at];
    if (!line) return;
    // 줄 끝 문장부호·띄어쓰기를 더 친 것은 다음 줄로 넘기지 않고 지운다
    if (!composing && this.input.value && !typedOnly(this.input.value)) this.input.value = "";
    const n = matchCount(line.text, this.input.value);
    const need = typedOnly(line.text).length;
    // 조합 중인 마지막 글자 하나는 틀린 것으로 보지 않는다
    const off = typedOnly(this.input.value).length > n + (composing ? 1 : 0);
    this.input.classList.toggle("off", off);
    this.input.setAttribute("aria-invalid", String(off));
    if (n >= need && !composing) {
      // 줄을 다 쓴 뒤에 이어서 친 글자는 다음 줄로 넘긴다 (앞의 문장부호·띄어쓰기는 버림)
      this.next(afterTyped(this.input.value, need).replace(LEADING_SKIP, ""));
      return;
    }
    this.paintCurrent(n);
  }

  /** 다음 줄로. rest: 다음 줄 칸에 미리 들어갈 글자 */
  private next(rest: string) {
    pencil();
    this.at++;
    this.onLine(this.book);
    if (this.shared !== null) this.shared++;
    this.save();
    // 조합이 끝난 뒤(compositionend 다음)에만 여기 오므로 바로 바꿔도 휴대폰 키보드가 꼬이지 않는다
    this.input.value = rest;
    this.input.classList.remove("off");
    this.render();
    if (rest && this.at < this.lines.length) this.typed(false);
    if (this.at >= this.lines.length) {
      chime();
      $("#copy-note").focus();
    }
  }

  private render() {
    const paper = $("#copy-paper");
    const head = document.createElement("div");
    head.className = "copy-title";
    head.textContent = `${this.book.title}`;
    const by = document.createElement("div");
    by.className = "copy-by";
    by.textContent = this.book.author;
    const list = document.createElement("ol");
    list.className = "copy-lines";
    this.lines.forEach((l, i) => {
      const li = document.createElement("li");
      li.className = i < this.at ? "done" : i === this.at ? "now" : "later";
      if (l.gap) li.classList.add("gap");
      if (i === this.at) li.id = "copy-now";
      li.textContent = l.text;
      list.append(li);
    });
    paper.replaceChildren(head, by, list);
    const done = this.at >= this.lines.length && this.lines.length > 0;
    $("#copy-done").hidden = !done;
    $("#copy-write").hidden = done;
    this.paintCurrent(0);
    this.syncCount();
    document.getElementById("copy-now")?.scrollIntoView({ block: "center" });
  }

  /** 지금 줄에서 맞게 쓴 부분은 진하게 */
  private paintCurrent(matched: number) {
    const li = document.getElementById("copy-now");
    const line = this.lines[this.at];
    if (!li || !line) return;
    li.replaceChildren();
    let k = 0; // 지금까지 지나온 따라 쓸 글자 수
    let ink = "";
    let rest = "";
    for (const ch of line.text) {
      const typed = isTyped(ch);
      const isInk = typed ? k < matched : k > 0 && k <= matched;
      if (typed) k++;
      if (isInk && !rest) ink += ch;
      else rest += ch;
    }
    const a = document.createElement("span");
    a.className = "ink";
    a.textContent = ink;
    li.append(a, rest);
  }

  private syncCount() {
    const total = this.lines.length;
    $("#copy-count").textContent = total ? `${Math.min(this.at, total)} / ${total}줄` : "";
    $("#copy-total").textContent = this.shared !== null ? `오늘 모두 함께 옮겨 적은 줄 ${this.shared.toLocaleString("ko-KR")}줄` : "";
  }

  private save() {
    this.progress[this.book.id] = this.at;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.progress));
    } catch {
      /* 저장 불가 */
    }
  }
}
