// 휴도서관 앱 시작점: 열람증(입장) → 열람실.

import "./ui/fonts.css";
import "./ui/style.css";
import {
  lookToVariant, minimi, STYLES, HAIR_COLORS, CLOTH_COLORS, type Look,
} from "./art/minimi";
import { icon, type Status } from "./art/icons";
import { Avatar } from "./game/avatar";
import { Scene } from "./game/scene";
import { View } from "./game/view";
import { seatAt, spotAt, type Spot } from "./game/world";
import { randomNickname } from "./state/names";
import { loadProfile, saveProfile, loadTodaySeconds, saveTodaySeconds, type Profile } from "./state/store";
import { FocusTimer, mmss, DURATION, type TimerMode } from "./state/timer";
import { chime, unlockAudio } from "./state/chime";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ── 열람증 ──────────────────────────────────────────

const profile: Profile = loadProfile() ?? {
  look: { style: Math.floor(Math.random() * 3), hair: Math.floor(Math.random() * 5), cloth: Math.floor(Math.random() * 6) },
  nickname: randomNickname(),
};

const OPTIONS: Record<keyof Look, { label: string }[]> = {
  style: STYLES,
  hair: HAIR_COLORS,
  cloth: CLOTH_COLORS,
};

function renderCard() {
  $("#nickname").textContent = profile.nickname;
  document.querySelectorAll<HTMLElement>(".picker").forEach((el) => {
    const key = el.dataset.key as keyof Look;
    const opts = OPTIONS[key];
    el.querySelector(".field-value")!.textContent = opts[profile.look[key] % opts.length].label;
  });
  const c = $<HTMLCanvasElement>("#portrait");
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(minimi(lookToVariant(profile.look), "front"), 0, 0);
}

document.querySelectorAll<HTMLElement>(".picker").forEach((el) => {
  const key = el.dataset.key as keyof Look;
  el.querySelectorAll<HTMLButtonElement>(".arrow").forEach((btn) =>
    btn.addEventListener("click", () => {
      const n = OPTIONS[key].length;
      profile.look[key] = (profile.look[key] + Number(btn.dataset.dir) + n) % n;
      renderCard();
    }),
  );
});
$("#reroll").addEventListener("click", () => {
  profile.nickname = randomNickname();
  renderCard();
});
renderCard();

// 캔버스에 쓰는 글꼴은 미리 불러 둔다
void document.fonts.load("12px Galmuri11", "가");

$("#enter").addEventListener("click", () => {
  unlockAudio();
  saveProfile(profile);
  const entry = $("#entry");
  entry.classList.add("stamped");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(() => {
    entry.classList.add("leaving");
    startRoom();
    setTimeout(() => entry.setAttribute("hidden", ""), reduce ? 0 : 500);
  }, reduce ? 0 : 450);
});

// ── 열람실 ──────────────────────────────────────────

let started = false;
const timer = new FocusTimer();
let todaySeconds = loadTodaySeconds();
let bookTitle = "";

function startRoom() {
  if (started) return;
  started = true;
  $("#hud").removeAttribute("hidden");
  $("#dock").removeAttribute("hidden");

  const me = new Avatar("me", profile.nickname, lookToVariant(profile.look, profile.nickname));
  const scene = new Scene();
  const view = new View($<HTMLCanvasElement>("#stage"));
  view.snap({ x: me.x, y: me.y });

  me.onArrive = (a) => {
    if (a.kind === "sit") {
      if (!me.status) me.status = "reading";
      syncDock(me);
      toast("자리에 앉았어요. 지금 하는 일을 골라 보세요.");
    } else {
      openSpot(a.spot, scene);
    }
  };

  // 화면 누르기
  let downAt: { x: number; y: number } | null = null;
  view.canvas.addEventListener("pointerdown", (e) => (downAt = { x: e.clientX, y: e.clientY }));
  view.canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 10) return;
    downAt = null;
    const w = view.toWorld(e.clientX, e.clientY);
    const seat = seatAt(w.x, w.y);
    const spot = spotAt(w.x, w.y);
    if (seat) {
      if (me.seat?.id === seat.id) return;
      me.goSit(seat);
    } else if (spot) {
      me.goTo(spot.approach, { kind: "spot", spot: spot.id });
    } else {
      me.goTo(w);
      scene.marker = { x: w.x, y: w.y, at: performance.now() };
    }
    syncDock(me);
  });

  // 상태 버튼
  document.querySelectorAll<HTMLButtonElement>("[data-status]").forEach((btn) => {
    const s = btn.dataset.status as Status;
    btn.querySelector("img")!.src = icon(s).toDataURL();
    btn.addEventListener("click", () => {
      me.status = s;
      syncDock(me);
      if (s === "reading") askBookTitle();
    });
  });
  $("#stand-up").addEventListener("click", () => {
    me.stand();
    syncDock(me);
  });

  // 타이머
  timer.onFinish = (finished) => {
    chime();
    toast(finished === "focus" ? "집중 시간이 끝났어요. 5분 쉬어 가세요." : "휴식이 끝났어요. 다시 집중해 볼까요?");
    if (sheetKind === "timer") updateTimerSheet();
  };
  $("#timer-chip").addEventListener("click", () => openTimer());

  // 오늘 머문 시간 (화면을 보고 있을 때만)
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    todaySeconds += 1;
    if (Math.floor(todaySeconds) % 15 === 0) saveTodaySeconds(todaySeconds);
  }, 1000);
  addEventListener("pagehide", () => saveTodaySeconds(todaySeconds));

  let last = performance.now();
  let wasMoving = false;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    me.update(dt);
    if (me.moving !== wasMoving) {
      wasMoving = me.moving;
      syncDock(me);
    }
    timer.tick();
    view.follow({ x: me.x, y: me.y }, dt);
    const labels = scene.draw([me], me);
    if (me.seat && me.status === "reading" && bookTitle) labels[0].text += ` 『${bookTitle}』`;
    view.render(scene.canvas, labels);
    updateHud();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // 테스트·디버깅용 손잡이
  (window as unknown as { __hyu: unknown }).__hyu = { me, view, scene, timer };
}

function syncDock(me: Avatar) {
  const seated = !!me.seat;
  $("#hint").hidden = seated;
  $("#status-bar").hidden = !seated;
  $("#hint").textContent = me.moving ? "걸어가는 중…" : "빈 의자를 누르면 앉아요";
  document.querySelectorAll<HTMLButtonElement>("[data-status]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.status === me.status)),
  );
}

let lastHud = "";
function updateHud() {
  const label = `${timer.mode === "focus" ? "집중" : "휴식"} ${mmss(timer.remaining())}`;
  const minutes = Math.floor(todaySeconds / 60);
  const key = `${label}|${timer.running}|${minutes}`;
  if (key === lastHud) return;
  lastHud = key;
  const chip = $("#timer-chip");
  chip.textContent = label;
  chip.classList.toggle("running", timer.running);
  $("#today").textContent = minutes < 60 ? `오늘 ${minutes}분` : `오늘 ${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
  if (sheetKind === "timer") updateTimerSheet();
}

// ── 토스트 ──────────────────────────────────────────

let toastTimer = 0;
function toast(msg: string) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), 2600);
}

// ── 시트 ────────────────────────────────────────────

let sheetKind: string | null = null;
let lastFocus: HTMLElement | null = null;

function openSheet(kind: string, title: string, body: string) {
  lastFocus = document.activeElement as HTMLElement | null;
  sheetKind = kind;
  $("#sheet-title").textContent = title;
  $("#sheet-body").innerHTML = body;
  $("#sheet").hidden = false;
  $("#sheet-backdrop").hidden = false;
  ($("#sheet").querySelector("button, input") as HTMLElement | null)?.focus();
}

function closeSheet() {
  sheetKind = null;
  $("#sheet").hidden = true;
  $("#sheet-backdrop").hidden = true;
  lastFocus?.focus();
}

$("#sheet-close").addEventListener("click", closeSheet);
$("#sheet-backdrop").addEventListener("click", closeSheet);
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && sheetKind) closeSheet();
});

function openSpot(spot: Spot, scene: Scene) {
  switch (spot) {
    case "stand":
      openSheet(
        "stand",
        "이달의 신간",
        `<p>출판사의 새 책이 이 진열대에 놓일 예정이에요. 책 소개를 읽고, 서점의 공식 미리보기로 바로 넘어갈 수 있어요.</p>
         <p class="soon">준비하고 있어요.</p>`,
      );
      break;
    case "shelf":
      openSheet(
        "shelf",
        "서가",
        `<p>저작권이 끝난 한국 문학을 이 서가에서 바로 읽을 수 있게 준비하고 있어요.</p>
         <ul class="titles">
           <li>김소월, 진달래꽃</li>
           <li>윤동주, 하늘과 바람과 별과 시</li>
           <li>이상, 날개</li>
           <li>김유정, 봄봄</li>
           <li>현진건, 운수 좋은 날</li>
         </ul>`,
      );
      break;
    case "music":
      openSheet("music", "음악 코너", `<p>휴도서관에 흐를 음악을 만들고 있어요. 다음에 오면 들을 수 있을 거예요.</p>`);
      break;
    case "cat":
      scene.catEmoteUntil = performance.now() + 2500;
      toast("고양이가 골골거려요.");
      break;
    case "window":
      toast("창밖에 초승달이 떴어요.");
      break;
  }
}

function askBookTitle() {
  openSheet(
    "book",
    "무슨 책을 읽고 있나요?",
    `<input class="book-input" id="book-input" maxlength="30" placeholder="책 제목 (적지 않아도 돼요)" />
     <p class="soon">제목은 내 화면에만 보여요.</p>
     <div class="row"><button type="button" class="primary" id="book-save">적어 두기</button></div>`,
  );
  const input = $<HTMLInputElement>("#book-input");
  input.value = bookTitle;
  input.focus();
  const save = () => {
    bookTitle = input.value.trim();
    closeSheet();
  };
  $("#book-save").addEventListener("click", save);
  input.addEventListener("keydown", (e) => e.key === "Enter" && save());
}

function openTimer() {
  openSheet("timer", "집중 타이머", "");
  renderTimerSheet();
}

function renderTimerSheet() {
  const body = $("#sheet-body");
  body.innerHTML = `
    <div class="seg" role="group" aria-label="타이머 종류">
      <button type="button" data-mode="focus">집중 ${DURATION.focus / 60}분</button>
      <button type="button" data-mode="break">휴식 ${DURATION.break / 60}분</button>
    </div>
    <div class="timer-face" id="t-face"></div>
    <div class="row">
      <button type="button" class="primary" id="t-toggle"></button>
      <button type="button" class="ghost" id="t-reset">처음으로</button>
    </div>
    <p class="soon">집중이 끝나면 작은 종이 울리고, 5분 휴식이 이어져요.</p>`;
  body.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      timer.setMode(b.dataset.mode as TimerMode);
      updateTimerSheet();
    }),
  );
  $("#t-toggle").addEventListener("click", () => {
    unlockAudio();
    timer.toggle();
    updateTimerSheet();
  });
  $("#t-reset").addEventListener("click", () => {
    timer.reset();
    updateTimerSheet();
  });
  updateTimerSheet();
}

/** 시트를 다시 만들지 않고 숫자·글자만 바꾼다 (포커스 유지) */
function updateTimerSheet() {
  const face = document.getElementById("t-face");
  if (!face) return;
  face.textContent = mmss(timer.remaining());
  face.classList.toggle("running", timer.running);
  $("#t-toggle").textContent = timer.running ? "잠깐 멈추기" : "시작하기";
  document.querySelectorAll<HTMLButtonElement>("#sheet [data-mode]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.mode === timer.mode)),
  );
}
