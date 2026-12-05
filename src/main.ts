// 휴앤서관 앱 시작점: 열면 바로 열람실 (입장 화면 없음. 이름·모습은 메뉴 '내 열람증').

import "./ui/fonts.css";
import "./ui/style.css";
import {
  lookToVariant, STYLES, HAIR_COLORS, CLOTH_COLORS, type Look,
} from "./art/minimi";
import { icon, uiIcon } from "./art/icons";
import { hdMinimi } from "./art/hd/chars";
import { setModal } from "./ui/inert";
import { ScreenAwake } from "./ui/awake";
import { Avatar } from "./game/avatar";
import { Scene } from "./game/scene";
import { View, FILL } from "./game/view";
import { overscanHD } from "./art/hd/overscan";
import { MiniMap, buildMap } from "./ui/minimap";
import { tapTarget, SEATS, SPAWN, ZONES, zoneAt, ZONE_NAME, type Spot, type Zone } from "./game/world";
import { Net } from "./net/client";
import { describeSky, timeOfDay } from "./art/sky";
import { Reader } from "./ui/reader";
import { LofiPlayer, SONGS } from "./audio/lofi";
import { CATALOG, bookById, type Book } from "./shared/catalog";
import { encode as qrEncode } from "uqr";
import {
  AD_INQUIRY, BOOK_STATUSES, CONTACT_MAX, FEEDBACK_KEEP_DAYS, FEEDBACK_KINDS, FEEDBACK_MAX, MAX_ROOMS, OP_KEY, POST_MAX, SOURCES, STATUSES,
  type EmoteId, type LobbySnapshot, type PeerState, type ServerMsg, type Source, type StatusId, type TallyKey, type VisitInfo,
} from "./shared/protocol";
import { AD_SLOTS, type AdSlot } from "./ads";
import { STAND_TABS, type StandData, type StandTab } from "./shared/stand";
import { adCard, adExample, adInvite, adsFor, loadStand, standList, standSource } from "./ui/market";
import { randomNickname } from "./state/names";
import {
  loadProfile, saveProfile, loadTodaySeconds, saveTodaySeconds, readingRecord, dayKey, loadDays, STAMP_SECONDS, type Profile,
} from "./state/store";
import { FocusTimer, mmss, DURATION, type TimerMode } from "./state/timer";
import { chime, shutter, unlockAudio } from "./state/chime";
import { togetherActive, poemOfDay, togetherHoursText } from "./state/together";
import { Copybook } from "./ui/copy";
import { makePhoto, makeCopyNote, makeRecordCard, photoCaption, photoFileName } from "./ui/photo";
import { stampSprite, dayNumber } from "./art/stamps";
import { CF_BEACON_TOKEN, DONATE_URL, PRIVACY_CONTACT } from "./config";
import { canPrompt, inAppBrowser, installSteps, isStandalone, platform, PLATFORMS, promptInstall, whenInstalled, type Platform } from "./ui/install";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

// 시험용 ?notch=1: 컴퓨터에서 아이폰 홈 화면 앱처럼 노치(위 47px)·홈 바(아래 34px) 자리를 검게 덮는다
if (new URLSearchParams(location.search).get("notch") === "1") {
  const root = document.documentElement;
  root.classList.add("notch-test");
  root.style.setProperty("--safe-t", "47px");
  root.style.setProperty("--safe-b", "34px");
}

// ── 내 열람증 (이름·모습) ──────────────────────────────
// 입장 화면 없이 바로 열람실로 (2026-12-05 운영자: 들어오는 허들을 최소로). 처음 오면 이름·모습을 무작위로 정해 이 기기에 저장하고,
// 바꾸고 싶으면 ≡ 메뉴 '내 열람증'에서. 닫으면 열람실에 바로 반영된다.

const profile: Profile = loadProfile() ?? {
  look: { style: Math.floor(Math.random() * 3), hair: Math.floor(Math.random() * 5), cloth: Math.floor(Math.random() * 6) },
  nickname: randomNickname(),
};
saveProfile(profile); // 다음에 와도 같은 모습

const OPTIONS: Record<keyof Look, { label: string }[]> = {
  style: STYLES,
  hair: HAIR_COLORS,
  cloth: CLOTH_COLORS,
};

/** 도장을 모아야 열리는 옷은 아직 고를 수 없음 */
const unlocked = (key: keyof Look, i: number) => key !== "cloth" || (CLOTH_COLORS[i].need ?? 0) <= readingRecord(loadTodaySeconds()).stamps;

/** 이름·모습이 바뀌었을 때 열람실의 내 미니미·다른 사람 화면에 반영 (startRoom 에서 채움) */
let onProfileChange: () => void = () => {};

function openCard() {
  const before = JSON.stringify(profile);
  const picker = (key: keyof Look, label: string, what: string) =>
    `<div class="field picker" data-key="${key}">
       <span class="field-label">${label}</span>
       <button type="button" class="arrow" data-dir="-1" aria-label="이전 ${what}">◀</button>
       <span class="field-value"></span>
       <button type="button" class="arrow" data-dir="1" aria-label="다음 ${what}">▶</button>
     </div>`;
  openSheet(
    "card",
    "내 열람증",
    `<div class="card">
       <div class="card-head">열람증</div>
       <div class="card-body">
         <div class="portrait"><canvas id="portrait" width="26" height="32" aria-label="내 미니미"></canvas></div>
         <div class="fields">
           <div class="field name-field">
             <span class="field-label">이름</span>
             <span id="nickname" class="field-value"></span>
             <button type="button" id="reroll" class="tiny" aria-label="다른 이름 받기">다른 이름</button>
           </div>
           ${picker("style", "머리", "머리 모양")}
           ${picker("hair", "머리색", "머리색")}
           ${picker("cloth", "옷", "옷 색")}
         </div>
       </div>
       <p id="card-record" class="card-record"></p>
     </div>
     <p class="soon">이름과 모습은 이 기기에만 저장돼요. 닫으면 열람실에 바로 보여요.</p>`,
  );
  const render = () => {
    $("#nickname").textContent = profile.nickname;
    const rec = readingRecord(loadTodaySeconds());
    const next = CLOTH_COLORS.filter((c) => (c.need ?? 0) > rec.stamps).sort((a, b) => a.need! - b.need!)[0];
    $("#card-record").textContent = rec.stamps
      ? `열람 도장 ${rec.stamps}개${rec.streak > 1 ? ` · ${rec.streak}일 연속` : ""}${next ? ` · ${next.need! - rec.stamps}개 더 모으면 '${next.label}' 옷` : ""}`
      : "하루 10분 머물면 열람 도장이 찍혀요. 도장을 모으면 새 옷이 열려요.";
    document.querySelectorAll<HTMLElement>("#sheet-body .picker").forEach((el) => {
      const key = el.dataset.key as keyof Look;
      const opts = OPTIONS[key];
      el.querySelector(".field-value")!.textContent = opts[profile.look[key] % opts.length].label;
    });
    const c = $<HTMLCanvasElement>("#portrait");
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(hdMinimi(lookToVariant(profile.look, profile.nickname), "front"), 0, 0);
  };
  document.querySelectorAll<HTMLElement>("#sheet-body .picker").forEach((el) => {
    const key = el.dataset.key as keyof Look;
    el.querySelectorAll<HTMLButtonElement>(".arrow").forEach((btn) =>
      btn.addEventListener("click", () => {
        const n = OPTIONS[key].length;
        let i = profile.look[key];
        do i = (i + Number(btn.dataset.dir) + n) % n;
        while (!unlocked(key, i));
        profile.look[key] = i;
        render();
      }),
    );
  });
  $("#reroll").addEventListener("click", () => {
    profile.nickname = randomNickname();
    render();
  });
  render();
  onSheetClose = () => {
    if (JSON.stringify(profile) === before) return;
    saveProfile(profile);
    onProfileChange();
  };
}

// 캔버스에 쓰는 글꼴은 미리 불러 둔다
void document.fonts.load("12px Galmuri11", "가");

/** 안내 데스크: 사람이 있는 열람실과 오늘의 숫자. 서버가 없으면(개발 서버) null */
async function fetchLobby(): Promise<LobbySnapshot | null> {
  try {
    const r = await fetch("/api/rooms", { cache: "no-store" });
    if (!r.ok || !r.headers.get("content-type")?.includes("json")) return null;
    return (await r.json()) as LobbySnapshot;
  } catch {
    return null;
  }
}

// ── 열람실 ──────────────────────────────────────────

let started = false;
const awake = new ScreenAwake();
const timer = new FocusTimer();
let todaySeconds = loadTodaySeconds();

// ── 측정 (운영자 통계용, 이름 없이 숫자만. 처리방침에 적어 둠) ──
/**
 * 운영자·자동 점검 기기: 통계에 안 셈 (hello 에 op). 의견함·통계 화면을 열면 그 기기에 저절로 표시되고,
 * 자동 점검 브라우저(navigator.webdriver)도 뺀다. 열람실에는 다른 사람과 똑같이 보인다.
 */
const OP_MARK = (() => {
  try {
    return localStorage.getItem(OP_KEY) === "1";
  } catch {
    return false;
  }
})();
const OP = OP_MARK || navigator.webdriver === true;

/** 어느 글에서 왔나 (주소의 ?p=3 → 스레드 연재 3편). visitSource 가 주소에서 지우기 전에 읽어 둔다 */
const VISIT_POST = (() => {
  const p = Number(new URLSearchParams(location.search).get("p"));
  return Number.isInteger(p) && p >= 1 && p <= POST_MAX ? p : 0;
})();

/** 어디서 왔나: 주소의 ?from= → 앱 안 브라우저 → 이전 페이지 사이트 종류. 주소 자체는 보내지 않는다 */
function visitSource(): Source {
  const params = new URLSearchParams(location.search);
  const from = params.get("from")?.toLowerCase();
  if (params.has("from") || params.has("p")) {
    // 공유할 때 따라가지 않게 주소에서 지움
    params.delete("from");
    params.delete("p");
    const q = params.toString();
    history.replaceState(null, "", location.pathname + (q ? `?${q}` : "") + location.hash);
  }
  if (from && (SOURCES as readonly string[]).includes(from)) return from as Source;
  const ua = navigator.userAgent;
  if (/Barcelona/i.test(ua)) return "threads"; // 스레드 앱 안 브라우저
  if (/Instagram/i.test(ua)) return "instagram";
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/NAVER\(inapp/i.test(ua)) return "naver";
  let host = "";
  try {
    host = document.referrer ? new URL(document.referrer).hostname : "";
  } catch {
    /* 없음 */
  }
  if (!host || host === location.hostname) return "direct";
  if (/(^|\.)threads\.(net|com)$/.test(host)) return "threads";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (/kakao/.test(host)) return "kakao";
  if (/(^|\.)naver\.(com|me)$/.test(host)) return "naver";
  if (/(^|\.)google\./.test(host)) return "google";
  if (/(^|\.)(x|twitter)\.com$|^t\.co$/.test(host)) return "x";
  return "other";
}
/** 이 기기로 전에 온 날 수, 마지막으로 온 지 며칠 (이 브라우저 기록으로만 판단) */
function visitInfo(): VisitInfo {
  const today = dayKey();
  const prev = Object.entries(loadDays())
    .filter(([k, sec]) => k < today && sec > 0)
    .map(([k]) => k)
    .sort();
  const last = prev.at(-1);
  const g = last ? Math.max(1, Math.round((new Date(today).getTime() - new Date(last).getTime()) / 86_400_000)) : 0;
  const phone = matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return { s: VISIT_SOURCE, d: phone ? "p" : "d", n: Math.min(999, prev.length), g: Math.min(999, g), ...(VISIT_POST ? { p: VISIT_POST } : {}) };
}
const VISIT_SOURCE = visitSource();
/** 누른 것 세기 (연결돼 있을 때만, startRoom 에서 채움) */
let tally: (k: TallyKey) => void = () => {};
// 화면 오류: 이 사이트 스크립트에서 난 것만, 페이지마다 한 번 센다 (오류 내용은 보내지 않음). 연결 전이면 연결된 뒤에
let errSeen = false;
let errSent = false;
let errOnline = false;
let appCounted = false;
const flushErr = () => {
  if (errSeen && !errSent && errOnline) {
    errSent = true;
    tally("err");
  }
};
addEventListener("error", (e) => {
  if (e.filename && !e.filename.startsWith(location.origin)) return; // 브라우저 확장 등 남의 스크립트
  errSeen = true;
  flushErr();
});
addEventListener("unhandledrejection", () => {
  errSeen = true;
  flushErr();
});
let bookTitle = ""; // 가져온 책 제목 (내 화면에만)
const reader = new Reader();
const music = new LofiPlayer();
const MUSIC_KEY = "hyu.music.v1";
const musicPrefs = (() => {
  try {
    return { volume: 0.6, rain: true, ...JSON.parse(localStorage.getItem(MUSIC_KEY) ?? "{}") } as { volume: number; rain: boolean };
  } catch {
    return { volume: 0.6, rain: true };
  }
})();
music.setVolume(musicPrefs.volume);
const saveMusicPrefs = () => {
  try {
    localStorage.setItem(MUSIC_KEY, JSON.stringify(musicPrefs));
  } catch {
    /* 저장 불가 */
  }
};
function syncMusicChip() {
  const chip = $("#music-chip");
  chip.textContent = "♫"; // 컴퓨터·휴대폰 모두 ♫ 하나 (켜지면 등불색)
  chip.setAttribute("aria-label", music.playing ? "음악 멈추기" : "음악 틀기");
  chip.title = music.playing ? `음악 멈추기 · ${music.title}` : "음악 틀기";
  chip.classList.toggle("running", music.playing);
  chip.setAttribute("aria-pressed", String(music.playing));
  const btn = document.getElementById("m-toggle");
  if (btn) btn.textContent = music.playing ? "음악 멈추기" : "음악 틀기";
  const now = document.getElementById("m-song");
  if (now) now.textContent = music.playing ? `지금 흐르는 곡 · 「${music.title}」` : music.title ? `멈춤 · 「${music.title}」` : `${SONGS.length}곡 가운데 무작위로 틀어요.`;
}
music.onSong = () => syncMusicChip();
/** 서가 작품 읽기 (열람실에 들어가면 앉은 상태와 연결됨) */
let readBook: (id: string) => void = (id) => void reader.open(id);
/** 이름표와 행동 시트를 띄운 다른 사람 */
let selectedPeer: Avatar | null = null;

const STATUS_LABEL: Record<StatusId, string> = {
  reading: "읽기",
  studying: "공부",
  music: "음악",
  tea: "차 한 잔",
  writing: "필사",
};
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const IS_ANDROID = /Android/.test(navigator.userAgent);

/** 모르는 상태(새 버전에서 생긴 것 등)는 없는 것으로 */
const knownStatus = (s: unknown): StatusId | null => (STATUSES.includes(s as StatusId) ? (s as StatusId) : null);

const STATUS_TEXT: Record<StatusId, string> = {
  reading: "책 읽는 중",
  studying: "공부하는 중",
  music: "음악 듣는 중",
  tea: "차 마시는 중",
  writing: "필사하는 중",
};

function startRoom() {
  if (started) return;
  started = true;
  $("#hud").removeAttribute("hidden");
  $("#dock").removeAttribute("hidden");

  const me = new Avatar("me", profile.nickname, lookToVariant(profile.look, profile.nickname));
  const peers = new Map<string, Avatar>();
  const scene = new Scene();
  const view = new View($<HTMLCanvasElement>("#stage"));
  view.snap({ x: me.x, y: me.y });
  let lastEmoteAt = 0;
  let satCounted = false; // 이 페이지에서 앉음을 셌나 (통계: 페이지마다 한 번)
  let welcomed = false; // 한 번이라도 들어왔으면 다음 인사는 "다시 연결" (오늘 발걸음에 안 셈)
  let greet = true; // 다음에 들어오면 "N관에 들어왔어요" 알림
  let zone: Zone = zoneAt(me.x); // 지금 있는 공간 (열람실 / 라운지)
  const mini = new MiniMap($<HTMLButtonElement>("#minimap"));
  mini.el.hidden = false;

  // ── 서버 연결 ──
  const net = new Net(() => ({
    t: "hello",
    name: profile.nickname,
    look: [profile.look.style, profile.look.hair, profile.look.cloth],
    ...(welcomed ? { re: true as const } : { v: visitInfo() }),
    ...(OP ? { op: true as const } : {}),
  }));
  tally = (k) => net.send({ t: "tally", k });
  // 메뉴 '내 열람증'에서 이름·모습을 바꾸면: 내 미니미를 바로 바꾸고, 다시 인사해 다른 사람 화면에도 (앉은 자리·위치는 그대로)
  onProfileChange = () => {
    me.name = profile.nickname;
    me.variant = lookToVariant(profile.look, profile.nickname);
    if (net.state === "online") net.connect(net.room);
    toast(`${profile.nickname}(으)로 바꿨어요.`);
  };

  // ── 미니맵: 누르면 큰 지도, 이름표를 누르면 그곳으로 걸어가 열린다 (방을 누른 것과 같음) ──
  mini.el.addEventListener("click", () => {
    tally("map");
    openSheet("map", `${net.room}관 지도`, "");
    const refresh = buildMap($("#sheet-body"), scene.canvas, me, () => peers.values(), (s) => {
      closeSheet();
      tally("mapgo");
      me.goTo(s.approach, { kind: "spot", spot: s.id });
      net.send({ t: "move", ...me.destination });
      syncDock(me);
    });
    const iv = window.setInterval(() => (sheetKind === "map" ? refresh() : clearInterval(iv)), 1000);
  });

  const addPeer = (p: PeerState) => {
    const a = new Avatar(p.id, p.name, lookToVariant({ style: p.look[0], hair: p.look[1], cloth: p.look[2] }, p.name));
    a.placeAt(p.x, p.y);
    const seat = SEATS.find((s) => s.id === p.seat);
    if (seat) {
      a.sit(seat);
      if (p.sat) a.satAt = performance.now() - p.sat * 1000; // 먼저 앉아 있던 시간만큼 책탑이 쌓여 보이게
      a.status = knownStatus(p.status);
      a.book = p.book ?? null;
    }
    peers.set(p.id, a);
  };

  const dropPeer = (id: string) => {
    const a = peers.get(id);
    peers.delete(id);
    if (a && a === selectedPeer && sheetKind === "person") closeSheet();
  };

  const updatePresence = () => {
    $("#room-name").textContent = `${net.room}관 ${ZONE_NAME[zone]}`;
    const chip = $("#people");
    // 위쪽 줄이 가장 좁은 휴대폰에도 한 줄로 들어가게 짧게 ("16명"), 읽어 주기·마우스 올리면 긴 말
    const long = net.state === "online" ? `지금 이 관에 ${peers.size + 1}명` : net.state === "connecting" ? "연결 중" : "혼자 보는 중";
    chip.textContent = net.state === "online" ? `${peers.size + 1}명` : net.state === "connecting" ? "…" : "혼자";
    chip.title = long;
    chip.setAttribute("aria-label", long);
    chip.classList.toggle("quiet", net.state !== "online");
  };

  net.onState = (s) => {
    if (s !== "online") errOnline = false;
    if (s !== "online") [...peers.keys()].forEach(dropPeer);
    if (s === "offline" && greet) {
      greet = false;
      toast("혼자 보는 열람실이에요. 연결되면 다른 분들이 보여요.");
    }
    updatePresence();
  };

  net.onMessage = (m: ServerMsg) => {
    switch (m.t) {
      case "welcome":
        welcomed = true;
        errOnline = true;
        flushErr();
        if (!appCounted && isStandalone()) {
          appCounted = true;
          tally("app"); // 홈 화면 앱으로 들어옴 (이름 없는 숫자)
        }
        [...peers.keys()].forEach(dropPeer);
        m.peers.forEach(addPeer);
        if (greet) {
          greet = false;
          toast(m.peers.length ? `${m.room}관 · 지금 ${m.peers.length + 1}명이 함께 있어요` : `${m.room}관에 들어왔어요`);
        }
        // 다시 연결됐을 때: 내 자리·상태·위치를 다시 알린다
        if (me.seatClaim) net.send({ t: "sit", seat: me.seatClaim });
        if (me.seat && me.status) sendStatus();
        if (!me.seatClaim && (me.x !== SPAWN.x || me.y !== SPAWN.y)) net.send({ t: "move", ...me.destination });
        break;
      case "join":
        addPeer(m.peer);
        break;
      case "leave":
        dropPeer(m.id);
        break;
      case "move":
        peers.get(m.id)?.goTo({ x: m.x, y: m.y });
        break;
      case "sit": {
        const seat = SEATS.find((s) => s.id === m.seat);
        if (seat) peers.get(m.id)?.goSit(seat);
        break;
      }
      case "stand":
        peers.get(m.id)?.stand();
        break;
      case "status": {
        const a = peers.get(m.id);
        if (a) {
          a.status = knownStatus(m.s);
          a.book = m.book ?? null;
        }
        break;
      }
      case "emote": {
        const from = peers.get(m.id);
        if (!from) break;
        if (m.k === "wave") {
          from.showEmote("wave");
          if (m.to === net.myId) toast(`${from.name}님이 손을 흔들어요.`);
          else if (!m.to) toast(`${from.name}님이 모두에게 손을 흔들어요.`);
        } else {
          const target = m.to === net.myId ? me : m.to ? peers.get(m.to) : undefined;
          target?.showEmote("tea", 3500);
          if (target === me) toast(`${from.name}님이 차 한 잔을 건넸어요.`);
        }
        break;
      }
      case "seatTaken":
        if (me.seatClaim === m.seat) {
          if (me.seat) me.stand();
          else me.cancelSit();
          syncDock(me);
          toast("다른 분이 먼저 앉았어요.");
        }
        break;
    }
    updatePresence();
  };
  net.connect(1);
  updatePresence();

  // ── 손 흔들기 · 차 건네기 ──
  const emote = (k: EmoteId, to: Avatar | null) => {
    const now = performance.now();
    if (now - lastEmoteAt < 1600) {
      toast("조금 있다가 다시 해 보세요.");
      return false;
    }
    lastEmoteAt = now;
    if (k === "wave") me.showEmote("wave");
    else to?.showEmote("tea", 3500);
    net.send({ t: "emote", k, ...(to ? { to: to.id } : {}) });
    return true;
  };

  const openPerson = (a: Avatar) => {
    selectedPeer = a;
    openSheet(
      "person",
      a.name,
      `<p class="person-status"></p>
       <div class="row">
         <button type="button" class="primary" id="p-wave">손 흔들기</button>
         <button type="button" class="primary" id="p-tea">차 한 잔 건네기</button>
       </div>`,
    );
    const b = bookById(a.book);
    const mins = a.satAt === null ? 0 : Math.floor((performance.now() - a.satAt) / 60_000);
    $(".person-status").textContent = !a.seat
      ? `${ZONE_NAME[zoneAt(a.x)]}${zoneAt(a.x) === "lounge" ? "를" : "을"} 둘러보는 중`
      : b && a.status && BOOK_STATUSES.includes(a.status)
        ? `${b.author} 「${b.title}」 ${a.status === "writing" ? "필사하는" : "읽는"} 중`
        : a.status
          ? STATUS_TEXT[a.status]
          : "자리에 앉아 쉬는 중";
    if (a.seat && mins >= 1) $(".person-status").textContent += ` · ${mins}분째`;
    $("#p-wave").addEventListener("click", () => {
      if (emote("wave", a)) closeSheet();
    });
    $("#p-tea").addEventListener("click", () => {
      if (!emote("tea", a)) return;
      toast(`${a.name}님에게 차를 건넸어요.`);
      closeSheet();
    });
  };

  // ── 열람실 고르기 (산사의 법당 목록처럼, 실제 인원과 함께) ──
  const moveRoom = (n: number) => {
    closeSheet();
    if (me.seat) me.stand();
    else if (me.seatClaim) me.cancelSit();
    me.placeAt(SPAWN.x, SPAWN.y);
    view.bounds = ZONES[zoneAt(SPAWN.x)];
    view.snap({ x: me.x, y: me.y });
    syncDock(me);
    greet = true;
    toast(`${n}관으로 가는 중…`, 0);
    net.connect(n);
  };
  const openRooms = async () => {
    openSheet(
      "rooms",
      "휴앤서관",
      `<p class="soon">한 관에는 열람실과 라운지가 있어요. 사람이 많으면 다른 관으로 옮겨 보세요.</p>
       <p class="soon" id="rooms-today">관을 둘러보는 중…</p><ul class="shelf-list" id="room-list"></ul>`,
    );
    const snap = await fetchLobby();
    if (sheetKind !== "rooms") return;
    if (!snap) {
      $("#rooms-today").textContent =
        net.state === "online" ? "목록을 불러오지 못했어요. 잠시 뒤 다시 눌러 보세요." : "지금은 혼자 보는 중이라 다른 열람실을 볼 수 없어요.";
      return;
    }
    const f = (n: number) => n.toLocaleString("ko-KR");
    $("#rooms-today").textContent = `오늘 발걸음 ${f(snap.today.visits)} · 함께 옮겨 적은 줄 ${f(snap.today.lines)}줄`;
    const counts = new Map(snap.rooms.map((r) => [r.n, r.count]));
    if (net.state === "online") counts.set(net.room, peers.size + 1);
    let empty = 1;
    while (counts.has(empty)) empty++;
    if (empty <= MAX_ROOMS) counts.set(empty, 0);
    const list = $("#room-list");
    for (const [n, count] of [...counts].sort((a, b) => a[0] - b[0])) {
      const here = n === net.room && net.state === "online";
      const full = count >= snap.capacity;
      const btn = el("button");
      btn.type = "button";
      btn.disabled = here || full;
      btn.append(
        el("span", "", `${n}관`),
        el("span", "meta", here ? `지금 여기 · ${count}명` : full ? "자리 없음" : count ? `${count}/${snap.capacity}명` : "비어 있어요"),
      );
      btn.addEventListener("click", () => moveRoom(n));
      const li = el("li");
      li.append(btn);
      list.append(li);
    }
    (list.querySelector("button:not(:disabled)") as HTMLElement | null)?.focus();
  };
  $("#room-name").addEventListener("click", () => void openRooms());

  // ── 사진 남기기 ──
  let photoUrl = "";
  const takePhoto = async () => {
    unlockAudio();
    shutter();
    const flash = $("#flash");
    flash.classList.remove("on");
    void flash.offsetWidth;
    flash.classList.add("on");
    let blob: Blob;
    try {
      blob = await makePhoto(scene.canvas, photoCaption(net.room, ZONE_NAME[zone]), zone);
    } catch {
      toast("사진을 만들지 못했어요.");
      return;
    }
    showImage("photo", "사진 남기기", blob, photoFileName(), `방금 찍은 ${ZONE_NAME[zone]} 사진`, "지금 있는 공간이 이름표 없이 찍혀요.");
  };
  /** 만든 그림(사진·필사 노트)을 보여 주고 공유·저장 */
  const showImage = (kind: string, title: string, blob: Blob, fileName: string, alt: string, note: string) => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(blob);
    const file = new File([blob], fileName, { type: "image/png" });
    const canShareFile = !!navigator.canShare?.({ files: [file] });
    openSheet(
      kind,
      title,
      `<img class="photo-preview" id="ph-img" />
       <div class="row">
         <button type="button" class="primary" id="ph-save"></button>
         <button type="button" class="ghost" id="ph-share" hidden>공유하기</button>
       </div>
       <p class="soon" id="ph-how"></p>
       <p class="soon" id="ph-note"></p>`,
    );
    const img = $<HTMLImageElement>("#ph-img");
    img.alt = alt;
    // 아이폰에서 사진을 길게 눌러 "사진 앱에 추가" 할 수 있게 data 주소로 보여 준다
    const reader = new FileReader();
    reader.onload = () => (img.src = String(reader.result));
    reader.readAsDataURL(blob);
    $("#ph-note").textContent = note;
    const save = $<HTMLButtonElement>("#ph-save");
    const how = $("#ph-how");
    const download = () => {
      const a = document.createElement("a");
      a.href = photoUrl;
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
    };
    if (IS_IOS) {
      // 아이폰: 웹은 사진첩에 바로 쓸 수 없어서, 공유 창의 "이미지 저장"으로 사진첩에 넣는다
      save.textContent = "사진첩에 저장";
      how.textContent = canShareFile
        ? "공유 창이 뜨면 '이미지 저장'을 눌러 주세요. 사진을 길게 눌러 '사진 앱에 추가'해도 돼요."
        : "사진을 길게 누르고 '사진 앱에 추가'를 골라 주세요.";
      save.addEventListener("click", () => {
        if (canShareFile) navigator.share({ files: [file] }).catch(() => {});
        else toast("사진을 길게 누르고 '사진 앱에 추가'를 골라 주세요.");
      });
    } else if (IS_ANDROID) {
      save.textContent = "갤러리에 저장";
      how.textContent = "갤러리의 '다운로드(Download)' 앨범에 들어가요.";
      save.addEventListener("click", () => {
        download();
        toast("갤러리의 '다운로드' 앨범에 저장했어요.");
      });
    } else {
      save.textContent = "저장하기";
      save.addEventListener("click", download);
    }
    if (canShareFile) {
      const share = $("#ph-share");
      share.hidden = false;
      share.addEventListener("click", () => {
        navigator.share({ files: [file], title: "휴앤서관", text: `휴앤서관에서 함께 읽어요 ${location.origin}` }).catch(() => {});
      });
    }
    save.focus();
  };
  $("#photo-btn").addEventListener("click", () => void takePhoto());
  showImageSheet = showImage;
  $("#record-btn").addEventListener("click", () => openRecord());

  // ── 필사 (산사의 108염주처럼 짧은 의식이지만, 시를 한 줄씩 옮겨 적으며 천천히 읽는다) ──
  const copy = new Copybook();
  let beforeCopy: { s: StatusId | null; book: string | null } | null = null;
  copy.onBook = (book) => {
    if (!me.seat) return;
    // 앉아 있으면 머리 위에 '필사' 말풍선 (다른 분들께는 어떤 시인지까지)
    beforeCopy ??= { s: me.status, book: me.book };
    me.status = "writing";
    me.book = book.id;
    sendStatus();
    syncDock(me);
  };
  // 필사 줄 수는 모아 두었다가 필사를 닫을 때·1분마다·창을 닫을 때 한 번에 보낸다 (서버 요청 아끼기)
  let linesPending = 0;
  const flushLines = () => {
    if (!linesPending || net.state !== "online") return;
    net.send({ t: "line", n: Math.min(30, linesPending) });
    linesPending = Math.max(0, linesPending - 30);
  };
  copy.onLine = () => linesPending++;
  setInterval(flushLines, 60_000);
  addEventListener("pagehide", flushLines);
  copy.onClose = () => {
    flushLines();
    if (beforeCopy && me.seat && me.status === "writing") {
      me.status = beforeCopy.s && beforeCopy.s !== "writing" ? beforeCopy.s : "reading";
      me.book = beforeCopy.s === "reading" ? beforeCopy.book : null;
      sendStatus();
      syncDock(me);
    }
    beforeCopy = null;
    $("#copy-btn").focus();
  };
  const openCopy = () => {
    void copy.open();
    void fetchLobby().then((snap) => snap && copy.setShared(snap.today.lines));
  };
  $("#copy-btn").addEventListener("click", openCopy);
  $("#copy-note").addEventListener("click", async () => {
    const done = copy.finished();
    if (!done) return;
    copy.close();
    try {
      const blob = await makeCopyNote(done.book.title, done.book.author, done.lines);
      showImage("note", "필사 노트", blob, photoFileName(new Date(), "note"), `${done.book.title} 필사 노트`, "옮겨 적은 시와 오늘 날짜가 들어가요.");
    } catch {
      toast("노트를 만들지 못했어요.");
    }
  });

  onTea = (msg) => {
    me.showEmote("tea", 3000);
    toast(msg, 3600);
  };

  // ── 인사 (모두에게 손 흔들기) ──
  $("#wave-btn").addEventListener("click", () => {
    if (emote("wave", null)) toast("모두에게 손을 흔들었어요.");
  });

  // ── 함께 읽는 시간 (산사의 공동 예불처럼 하루 두 번) ──
  let togetherOn = false;
  const syncTogether = () => {
    const on = togetherActive();
    if (on !== togetherOn) {
      togetherOn = on;
      $("#together").hidden = !on;
      if (on) {
        chime();
        toast("함께 읽는 시간이에요. 오늘의 시를 같이 읽어요.");
      }
    }
    if (!on) return;
    const poem = poemOfDay();
    const n = [me, ...peers.values()].filter((a) => a.seat && a.status === "reading" && a.book === poem.id).length;
    $("#together-text").textContent = `함께 읽는 시간 · ${poem.author} 「${poem.title}」${n ? ` · ${n}명 읽는 중` : ""}`;
  };
  $("#together-read").addEventListener("click", () => {
    readBook(poemOfDay().id);
    if (!me.seat) toast("자리에 앉아서 읽으면 다른 분들께도 함께 읽는 게 보여요.");
  });
  setInterval(syncTogether, 1000);
  syncTogether();

  me.onArrive = (a) => {
    if (a.kind === "sit") {
      const atBar = a.seat.kind === "stool"; // 라운지 바 의자: 앉으면 차 마시는 중 + 바가 열린다
      if (!me.status) me.status = atBar ? "tea" : "reading";
      sendStatus();
      syncDock(me);
      if (atBar) openSpot("bar", scene);
      else toast("자리에 앉았어요. 지금 하는 일을 골라 보세요.");
    } else {
      openSpot(a.spot, scene);
    }
  };

  // 길게 누를 때 "이미지 저장" 메뉴가 뜨지 않게, 아이폰 손가락 벌리기 확대 막기 (읽기 화면은 글자 크기 버튼이 있음)
  view.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  for (const ev of ["gesturestart", "gesturechange"]) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

  // ── 화면 누르기 ──
  let downAt: { x: number; y: number } | null = null;
  view.canvas.addEventListener("pointerdown", (e) => (downAt = { x: e.clientX, y: e.clientY }));
  view.canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 10) return;
    downAt = null;
    // 이 누르기로 시트가 바로 열리면, 같은 누르기의 click 이 새 시트 버튼을 누르지 않게 (openSheet 의 유령 클릭 막기)
    tapping = true;
    queueMicrotask(() => (tapping = false));
    const w = view.toWorld(e.clientX, e.clientY);
    if (!view.inView(w.x)) return; // 다른 방(화면 밖)이나 전환 중

    // 1) 다른 사람 → 이름과 행동 / 2) 나 → 모두에게 손 흔들기
    const person = [...peers.values()].filter((a) => a.contains(w.x, w.y)).sort((a, b) => b.y - a.y)[0];
    if (person) return openPerson(person);
    if (me.contains(w.x, w.y)) {
      emote("wave", null);
      return;
    }

    const { seat, spot } = tapTarget(w.x, w.y);
    if (seat) {
      if (me.seat?.id === seat.id) return;
      const owner = [...peers.values()].find((a) => a.seatClaim === seat.id);
      if (owner) {
        if (owner.seat) openPerson(owner);
        else toast("다른 분이 앉으러 가는 자리예요.");
        return;
      }
      me.goSit(seat);
      net.send({ t: "sit", seat: seat.id });
      if (!satCounted) {
        satCounted = true;
        tally("sat"); // 이 페이지에서 처음 자리에 앉음 (한 번만)
      }
    } else if (spot) {
      me.goTo(spot.approach, { kind: "spot", spot: spot.id });
      net.send({ t: "move", ...me.destination });
    } else {
      me.goTo(w);
      net.send({ t: "move", ...me.destination });
      scene.marker = { x: w.x, y: w.y, at: performance.now() };
    }
    syncDock(me);
  });

  // ── 상태 보내기 · 서가 작품 읽기 ──
  const sendStatus = () => {
    if (!me.seat || !me.status) return;
    net.send({ t: "status", s: me.status, ...(BOOK_STATUSES.includes(me.status) && me.book ? { book: me.book } : {}) });
  };
  readBook = (id: string) => {
    closeSheet();
    if (me.seat) {
      me.status = "reading";
      me.book = id;
      bookTitle = "";
      sendStatus();
      syncDock(me);
    }
    void reader.open(id);
  };

  // ── 지금 하는 일 고르기 ──
  const openStatus = () => {
    openSheet(
      "status",
      "지금 하는 일",
      `<div class="statuses" role="group" aria-label="지금 하는 일">${STATUSES.map(
        (s) => `<button type="button" data-status="${s}" aria-pressed="${me.status === s}"><img alt="" />${STATUS_LABEL[s]}</button>`,
      ).join("")}</div>
       <p class="soon">고른 것은 머리 위 말풍선으로 다른 분들께 보여요.</p>`,
    );
    $("#sheet-body").querySelectorAll<HTMLButtonElement>("[data-status]").forEach((btn) => {
      const s = btn.dataset.status as StatusId;
      btn.querySelector("img")!.src = icon(s).toDataURL();
      btn.addEventListener("click", () => {
        if (s === "writing") {
          closeSheet();
          openCopy();
          return;
        }
        me.status = s;
        if (s !== "reading") me.book = null;
        sendStatus();
        syncDock(me);
        if (s === "reading") openShelf(true);
        else closeSheet();
      });
    });
    ($("#sheet-body").querySelector('[aria-pressed="true"]') as HTMLElement | null)?.focus();
  };
  $("#status-chip").addEventListener("click", openStatus);
  $<HTMLImageElement>("#wave-btn img").src = icon("wave").toDataURL();
  $<HTMLImageElement>("#copy-btn img").src = icon("writing").toDataURL();
  $<HTMLImageElement>("#photo-btn img").src = uiIcon("photo").toDataURL();
  syncRecordButton(Math.floor(todaySeconds / 60));
  $("#stand-up").addEventListener("click", () => {
    me.stand();
    net.send({ t: "stand" });
    syncDock(me);
  });

  // ── 타이머 ──
  timer.onFinish = (finished) => {
    chime();
    toast(finished === "focus" ? "집중 시간이 끝났어요. 5분 쉬어 가세요." : "휴식이 끝났어요. 다시 집중해 볼까요?");
    if (sheetKind === "timer") updateTimerSheet();
  };
  $("#timer-chip").addEventListener("click", () => openTimer());
  $("#menu-chip").addEventListener("click", () => openMenu());
  $("#music-chip").addEventListener("click", async () => {
    await music.toggle();
    syncMusicChip();
  });
  syncMusicChip();
  window.setTimeout(() => {
    if (!music.playing && !sheetKind) toast("위쪽 ♫ 를 누르면 lofi 음악이 흘러요.");
  }, 3500);

  // 오늘 머문 시간 (화면을 보고 있을 때만)
  let pageSeconds = 0;
  let day = new Date().toDateString();
  let stampedToday = todaySeconds >= STAMP_SECONDS;
  setInterval(() => {
    timer.tick(); // 다른 탭을 보고 있어도 집중 시간이 끝나면 종이 울리게 (화면 그리기는 멈춰 있음)
    const d = new Date().toDateString();
    if (d !== day) {
      // 자정을 넘기면 "오늘" 을 새로 센다
      day = d;
      todaySeconds = 0;
      stampedToday = false;
    }
    if (document.visibilityState !== "visible") return;
    todaySeconds += 1;
    // 이 페이지에서 1·5·15·30·60분을 넘기면 한 번씩 (H2 체류 가설, 1분 = 빨리 나가지 않음)
    pageSeconds += 1;
    const stay = ({ 60: "stay1", 300: "stay5", 900: "stay15", 1800: "stay30", 3600: "stay60" } as Record<number, TallyKey>)[pageSeconds];
    if (stay) tally(stay);
    if (!stampedToday && todaySeconds >= STAMP_SECONDS) {
      // 하루 10분: 오늘의 열람 도장
      stampedToday = true;
      saveTodaySeconds(todaySeconds);
      tally("stamp");
      chime();
      toast("오늘의 열람 도장을 받았어요. 아래 '기록'에서 볼 수 있어요.", 4000);
    }
    if (Math.floor(todaySeconds) % 15 === 0) saveTodaySeconds(todaySeconds);
  }, 1000);
  addEventListener("pagehide", () => saveTodaySeconds(todaySeconds));

  let last = performance.now();
  let wasMoving = false;
  let lastDraw = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    me.update(dt);
    peers.forEach((a) => a.update(dt));
    if (me.moving !== wasMoving) {
      wasMoving = me.moving;
      syncDock(me);
    }
    timer.tick();
    const z = zoneAt(me.x);
    if (z !== zone) {
      zone = z;
      view.goToRoom(ZONES[z]);
      updatePresence();
      toast(z === "lounge" ? "라운지예요. 벽난로 앞에서 차 한 잔 하며 쉬어 가세요." : "열람실이에요. 조용히 읽고 공부하는 곳이에요.");
    }
    scene.musicOn = music.playing;
    music.setRain(musicPrefs.rain && scene.sky.weather === "rain" && scene.sky.mix > 0.5);
    view.follow({ x: me.x, y: me.y }, dt);
    // 배터리 아끼기: 아무도 움직이지 않으면 1초에 30번만 그린다 (벽난로·전구 반짝임엔 충분)
    const busy = me.moving || [...peers.values()].some((a) => a.moving) || view.transitioning;
    if (!busy && now - lastDraw < 30) {
      updateHud();
      requestAnimationFrame(frame);
      return;
    }
    lastDraw = now;
    const named = selectedPeer && peers.has(selectedPeer.id) ? [selectedPeer] : [];
    const labels = scene.draw([me, ...peers.values()], me, named);
    const mine = labels[labels.length - 1];
    if (me.seat && me.status && BOOK_STATUSES.includes(me.status)) {
      const b = bookById(me.book);
      if (b) mine.text += ` 「${b.title}」`;
      else if (bookTitle) mine.text += ` 『${bookTitle}』`;
    }
    view.render(scene.canvas, labels, FILL === "off" ? null : overscanHD(timeOfDay(scene.sky.hour)));
    mini.draw(me, peers.values(), view, now);
    updateHud();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // 테스트·디버깅용 손잡이
  (window as unknown as { __hyu: unknown }).__hyu = { me, peers, net, view, scene, timer, music, copy, awake };
}

function syncDock(me: Avatar) {
  const seated = !!me.seat;
  $("#hint").hidden = seated;
  $("#status-chip").hidden = !seated;
  $("#stand-up").hidden = !seated;
  $("#hint").textContent = me.moving ? "걸어가는 중…" : "빈 자리를 누르면 앉아요";
  if (seated) {
    const s = me.status ?? "reading";
    const chip = $("#status-chip");
    chip.querySelector("img")!.src = icon(s).toDataURL();
    chip.querySelector("span")!.textContent = `${STATUS_LABEL[s]} ▾`;
    chip.setAttribute("aria-label", `지금 하는 일: ${STATUS_LABEL[s]}. 바꾸기`);
  }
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
  syncRecordButton(minutes);
  if (sheetKind === "timer") updateTimerSheet();
}

/** 위쪽 '기록' 칩 (컴퓨터·휴대폰 같음): 도장 전엔 "3/10분", 받은 뒤엔 "42분" + 오늘의 도장. 누르면 나의 열람 기록 */
let recordStamped: boolean | null = null;
function syncRecordButton(minutes: number) {
  const btn = document.getElementById("record-btn");
  if (!btn) return;
  const stamped = todaySeconds >= STAMP_SECONDS;
  const goal = STAMP_SECONDS / 60;
  btn.querySelector("span")!.textContent = stamped ? `${minutes}분` : `${minutes}/${goal}분`;
  btn.setAttribute("aria-label", `나의 열람 기록: 오늘 ${minutes}분${stamped ? ", 오늘의 도장 받음" : `, ${goal}분이면 도장`}`);
  btn.classList.toggle("stamped", stamped);
  if (stamped !== recordStamped) {
    recordStamped = stamped;
    btn.querySelector("img")!.src = (stamped ? stampSprite(dayNumber(new Date())) : uiIcon("stamp")).toDataURL();
  }
}

function todayText() {
  const minutes = Math.floor(todaySeconds / 60);
  return minutes < 60 ? `오늘 ${minutes}분` : `오늘 ${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}

// ── 토스트 ──────────────────────────────────────────

let toastTimer = 0;
/** ms = 0 이면 다음 알림이 올 때까지 남겨 둔다 */
function toast(msg: string, ms = 2600) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  if (ms > 0) toastTimer = window.setTimeout(() => el.classList.remove("show"), ms);
}

// ── 시트 ────────────────────────────────────────────

let sheetKind: string | null = null;
/** 시트를 닫을 때 할 일 (내 열람증: 바뀐 이름·모습을 열람실에 반영). 다른 시트로 바뀌어도 한다 */
let onSheetClose: (() => void) | null = null;
let lastFocus: HTMLElement | null = null;
/** 화면(방)을 누른 그 순간 (pointerup 처리 중) */
let tapping = false;
/** 유령 클릭 막기: 방을 눌러 시트가 바로 열리면, 그 누르기에서 뒤따라 오는 click 한 번이
 *  손가락 아래 새로 뜬 시트의 버튼(차 받기·후원 링크 등)이나 배경(닫기)을 누르지 않게 한다.
 *  (B안 화면에서 라운지 바 카운터를 누르자 '차 한 잔 받기'가 저절로 눌리던 것, 2026-12-04) */
let ghostArmedAt = 0;
addEventListener(
  "click",
  (e) => {
    if (!ghostArmedAt) return;
    const fresh = performance.now() - ghostArmedAt < 600;
    ghostArmedAt = 0; // 열린 뒤 첫 click 만 본다 (어디에 떨어졌든)
    const t = e.target as Node | null;
    if (fresh && e.detail > 0 && t && ($("#sheet").contains(t) || $("#sheet-backdrop").contains(t))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);

function openSheet(kind: string, title: string, body: string) {
  // 앞 시트를 닫지 않고 바로 다른 시트로 바뀔 때도, 앞 시트의 '닫을 때 할 일'은 한다
  const done = onSheetClose;
  onSheetClose = null;
  done?.();
  lastFocus = document.activeElement as HTMLElement | null;
  sheetKind = kind;
  if (tapping) ghostArmedAt = performance.now();
  $("#sheet").dataset.kind = kind;
  $("#sheet-title").textContent = title;
  $("#sheet-body").innerHTML = body;
  $("#sheet").hidden = false;
  $("#sheet-backdrop").hidden = false;
  setModal("sheet", true);
  // 첫 버튼에 초점을 주되 그 버튼이 있는 곳까지 스크롤하지 않는다 → 시트는 늘 맨 위(제목)부터 보인다
  ($("#sheet").querySelector("button, input") as HTMLElement | null)?.focus({ preventScroll: true });
  $("#sheet").scrollTop = 0;
}

function closeSheet() {
  const done = onSheetClose;
  onSheetClose = null;
  sheetKind = null;
  selectedPeer = null;
  $("#sheet").hidden = true;
  $("#sheet-backdrop").hidden = true;
  setModal("sheet", false);
  lastFocus?.focus();
  done?.();
}

$("#sheet-close").addEventListener("click", closeSheet);
$("#sheet-backdrop").addEventListener("click", closeSheet);
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && sheetKind) closeSheet();
});

/** 만든 그림을 보여 주고 저장·공유 (startRoom 에서 채움) */
let showImageSheet: (kind: string, title: string, blob: Blob, fileName: string, alt: string, note: string) => void = () => {};

/** 라운지 바: 차 한 잔 (내 캐릭터 손잡이는 startRoom 에서 채움) */
let onTea: (msg: string) => void = () => {};

function openSpot(spot: Spot, scene: Scene) {
  switch (spot) {
    case "stand":
      openStand();
      break;
    case "shelf":
      openShelf();
      break;
    case "music":
      openMusic();
      break;
    case "cat":
      scene.catEmoteUntil = performance.now() + 2500;
      toast("고양이가 골골거려요.");
      break;
    case "window":
      toast(describeSky(scene.sky));
      break;
    case "donate":
      openDonate();
      break;
    case "fire":
      toast("장작이 타닥타닥 타고 있어요. 불 앞에 앉아 쉬어 가세요.");
      break;
    case "bar":
      openBar();
      break;
    case "goods":
      openGoods();
      break;
    case "door":
      break; // 문을 지나면 화면이 바뀐다 (zone 바뀔 때)
  }
}

// ── 후원 (산사의 쌀 공양처럼, 서버비를 보태는 자발적 응원) ──

function openDonate() {
  tally("donate");
  openSheet("donate", "휴앤서관 후원", "");
  const body = $("#sheet-body");
  body.append(el("p", "", "휴앤서관은 가입 없이 누구나 쓰는 곳이에요. 한 사람이 만들고, 조용한 광고 몇 자리와 후원으로 꾸려 가요."));
  body.append(el("p", "", "여기서 보낸 시간이 좋았다면 커피 한 잔 값으로 응원해 주세요. 후원금은 서버비와 서가에 새 작품을 들이는 데 써요."));
  if (DONATE_URL) {
    const mobile = matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const a = el("a", mobile ? "primary" : "link", mobile ? "카카오페이로 후원하기" : "이 컴퓨터에서 링크 열기");
    a.href = DONATE_URL;
    a.target = "_blank";
    a.rel = "noopener";
    a.id = "donate-link";
    a.addEventListener("click", () => tally("donatego"));
    if (!mobile) {
      // 컴퓨터: 카카오페이는 휴대폰 앱에서 열리므로 QR 로 보여 준다
      const qr = qrCanvas(DONATE_URL);
      qr.className = "qr";
      qr.id = "donate-qr";
      qr.setAttribute("role", "img");
      qr.setAttribute("aria-label", "카카오페이 후원 QR 코드");
      body.append(qr, el("p", "soon", "휴대폰 카메라나 카카오톡으로 QR을 찍으면 카카오페이 송금 화면이 열려요."));
    }
    body.append(a);
    a.focus();
  } else {
    body.append(el("p", "soon", "후원 창구는 곧 열려요."));
  }
  body.append(el("p", "soon", "후원하지 않아도 모든 기능을 똑같이 쓸 수 있어요."));
}

// ── 라운지 바 · 독서 소품 진열대 · 광고 문의 (광고 자리는 src/ads.ts) ──

/** 라운지 바: 차 한 잔. 광고가 있으면 그 브랜드의 차가 '이달의 차' (광고 표시) */
function openBar() {
  const ad = adsFor("bar")[0];
  tally("bar");
  openSheet("bar", "라운지 바", "");
  const body = $("#sheet-body");
  const tea = ad ? ad.name : "따뜻한 보리차";
  if (ad) {
    body.append(el("p", "soon", "이달의 차"), adCard(ad, adGo));
  } else {
    body.append(el("p", "", `오늘의 차는 ${tea}예요.`));
  }
  const give = el("button", "primary", `${tea} 한 잔 받기`);
  give.type = "button";
  give.id = "bar-tea";
  give.addEventListener("click", () => {
    tally("tea");
    closeSheet();
    onTea(ad ? `광고 · ${ad.brand}의 ${tea} 한 잔을 받았어요. 빈 자리에 앉아 천천히 마셔요.` : "따뜻한 차 한 잔을 받았어요. 빈 자리에 앉아 천천히 마셔요.");
  });
  body.append(give);
  if (!ad) body.append(adExample("bar", () => openAdInquiry("bar")));
  body.append(adInvite(ad ? "이 자리에 광고하고 싶다면" : "차·커피 브랜드라면 이 바의 '이달의 차'로 소개할 수 있어요.", () => openAdInquiry("bar")));
  give.focus();
}

/** 독서 소품 진열대: 책갈피·키링·북커버 같은 소품 광고 */
function openGoods() {
  const ads = adsFor("goods");
  tally("goods");
  openSheet("goods", "독서 소품 진열대", "");
  const body = $("#sheet-body");
  body.append(el("p", "soon", "책갈피·키링·북커버처럼 책 곁에 두는 소품을 소개하는 진열대예요."));
  if (ads.length) ads.forEach((a) => body.append(adCard(a, adGo)));
  else body.append(adExample("goods", () => openAdInquiry("goods")));
  body.append(adInvite("소품을 만드는 곳이라면 이 진열대에 소개할 수 있어요.", () => openAdInquiry("goods")));
}

/** 의견함으로 보내기 (의견 보내기·광고 문의 같이 씀) → "ok" | "slow" | "full" | "net" | ... */
async function postFeedback(payload: { kind: string | null; text: string; contact?: string }): Promise<string> {
  try {
    const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const j = r.headers.get("content-type")?.includes("json") ? ((await r.json()) as { ok: boolean; reason: string }) : null;
    return j ? (j.ok ? "ok" : j.reason) : "net";
  } catch {
    return "net";
  }
}

const sendFailText = (reason: string) =>
  reason === "slow"
    ? "조금 전에 보내 주셨어요. 30초 뒤에 다시 보내 주세요."
    : reason === "dup"
      ? "같은 내용을 이미 받았어요. 고마워요."
      : reason === "mine"
        ? "오늘은 여기서 더 보낼 수 없어요. 내일 다시 보내 주세요."
        : reason === "full"
          ? "오늘은 의견함이 가득 찼어요. 내일 다시 보내 주세요."
          : "지금은 보낼 수 없어요. 잠시 뒤 다시 해 주세요.";

/** 광고 문의: 자리 고르기 + 업체 이름·연락처·내용 → 운영자 의견함 (180일 뒤 지움) */
/** 광고 '보러 가기' 누름 (자리별) */
const adGo = (ad: { slot: AdSlot }) => tally(`adgo_${ad.slot}`);

function openAdInquiry(slot: AdSlot = "stand") {
  const slots = Object.keys(AD_SLOTS) as AdSlot[];
  tally("adask");
  openSheet(
    "adask",
    "광고 문의",
    `<p>휴앤서관의 광고는 조용해요. 글자로만, 맨 앞에 ‘광고’ 표시를 하고, 그 자리를 누른 사람에게만 보여요. 그림·소리·움직이는 광고는 받지 않아요.</p>
     <div class="seg" role="group" aria-label="광고 자리">${slots
       .map((k) => `<button type="button" data-slot="${k}" aria-pressed="false">${AD_SLOTS[k].name}</button>`)
       .join("")}</div>
     <p class="soon" id="ai-where"></p>
     <input class="book-input" id="ai-brand" maxlength="40" placeholder="업체·브랜드 이름" aria-label="업체·브랜드 이름" />
     <input class="book-input" id="ai-contact" maxlength="${CONTACT_MAX}" placeholder="답장받을 연락처 (이메일 또는 전화)" aria-label="답장받을 연락처" autocomplete="email" />
     <textarea class="fb-text" id="ai-text" maxlength="400" placeholder="소개하고 싶은 책·상품과 원하는 기간을 적어 주세요" aria-label="문의 내용"></textarea>
     <label class="check agree"><input type="checkbox" id="ai-agree" /> <span>업체 이름·연락처·내용을 광고 상담 답장에만 쓰고 ${FEEDBACK_KEEP_DAYS}일 뒤 지우는 데 동의해요 (동의하지 않으면 문의를 보낼 수 없어요)</span></label>
     <p class="soon"><button type="button" class="link inline" id="ai-privacy">개인정보 처리방침</button></p>
     <div class="row"><button type="button" class="primary" id="ai-send">문의 보내기</button></div>`,
  );
  const segs = document.querySelectorAll<HTMLButtonElement>("#sheet [data-slot]");
  const pick = (k: AdSlot) => {
    slot = k;
    segs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.slot === k)));
    $("#ai-where").textContent = `${AD_SLOTS[k].where}. 어울리는 광고: ${AD_SLOTS[k].what}.`;
  };
  segs.forEach((b) => b.addEventListener("click", () => pick(b.dataset.slot as AdSlot)));
  pick(slot);
  $("#ai-privacy").addEventListener("click", () => openPrivacy());
  const brand = $<HTMLInputElement>("#ai-brand");
  const contact = $<HTMLInputElement>("#ai-contact");
  const text = $<HTMLTextAreaElement>("#ai-text");
  brand.focus();
  const send = $<HTMLButtonElement>("#ai-send");
  send.addEventListener("click", async () => {
    const agree = $<HTMLInputElement>("#ai-agree");
    const missing = !brand.value.trim() ? brand : contact.value.trim().length < 3 ? contact : !text.value.trim() ? text : !agree.checked ? agree : null;
    if (missing) {
      toast(
        missing === brand ? "업체·브랜드 이름을 적어 주세요." : missing === contact ? "답장받을 연락처를 적어 주세요." : missing === text ? "문의 내용을 적어 주세요." : "연락처를 답장에 쓰는 데 동의해 주세요.",
      );
      missing.focus();
      return;
    }
    send.disabled = true;
    send.textContent = "보내는 중…";
    const reason = await postFeedback({
      kind: AD_INQUIRY,
      text: `[${AD_SLOTS[slot].name}] ${brand.value.trim()}\n\n${text.value.trim()}`,
      contact: contact.value.trim(),
    });
    if (reason === "ok") {
      closeSheet();
      toast("광고 문의를 받았어요. 적어 주신 연락처로 답장할게요.", 3600);
      return;
    }
    send.disabled = false;
    send.textContent = "문의 보내기";
    toast(sendFailText(reason));
  });
}

// ── 이용 안내: 처음 들어온 사람에게 한 번, 메뉴에서 언제든 다시 ──

const GUIDE_KEY = "hyu.guide.v1";
function guideSeen(): boolean {
  try {
    return localStorage.getItem(GUIDE_KEY) === "1";
  } catch {
    return false;
  }
}

function openGuide() {
  try {
    localStorage.setItem(GUIDE_KEY, "1");
  } catch {
    /* 저장이 막힌 브라우저: 다음에 또 보여도 괜찮다 */
  }
  // 한눈에 읽히게: 긴 문장 대신 짧은 제목 + 한 줄 설명, 카드·번호·실제 버튼 모양.
  // 스크롤 대신 네 장을 넘기며 본다 (이전·다음, 휴대폰은 옆으로 밀어서도). 네 장은 같은 자리에 겹쳐 두어 시트 높이가 흔들리지 않는다.
  // 한 장은 작은 휴대폰(320px 폭, 높이 548px)에서도 스크롤 없이 들어가게 짧게 (scripts/app-shot.mjs 가 확인)
  const img = (c: HTMLCanvasElement) => `<img src="${c.toDataURL()}" alt="" />`;
  const pages = [
    `<p class="guide-hero">혼자 읽지만<br />혼자가 아닌 도서관</p>
     <p class="guide-lead">다른 사람들과 같은 열람실에서 조용히 읽고, 공부하고, 음악을 들어요.</p>
     <p class="soon">화면 속 미니미가 나예요. 빈 자리에 앉아 각자 할 일을 하면 돼요. 이름·모습은 ≡ 메뉴 '내 열람증'에서 바꿔요.</p>
     <p class="soon guide-consent">가입 없이 바로 써요. 이용하면 <button type="button" class="link inline" id="guide-privacy">개인정보 처리방침</button>에 동의한 것으로 봐요.</p>`,
    `<h3 class="guide-h">왜 휴앤서관인가요?</h3>
     <div class="guide-why">
       <div class="guide-card">${img(icon("studying"))}<b>함께라서 집중돼요</b><span>누군가 읽는 모습이 보이면 딴짓이 줄어요</span></div>
       <div class="guide-card">${img(icon("wave"))}<b>조용해요</b><span>채팅도 알림도 없어요. 손 인사만 해요</span></div>
       <div class="guide-card">${img(icon("heart"))}<b>가입 없이 무료</b><span>링크 하나로 들어와요. 설치도 결제도 없어요</span></div>
       <div class="guide-card">${img(uiIcon("stamp"))}<b>꾸준함이 쌓여요</b><span>하루 10분이면 도장 하나, 모으면 새 옷</span></div>
     </div>`,
    `<h3 class="guide-h">이렇게 써요</h3>
     <ol class="guide-steps">
       <li><span class="guide-n">1</span><div><b>바닥을 누르면 걸어요</b><span>빈 의자를 누르면 앉아요</span></div></li>
       <li><span class="guide-n">2</span><div><b>지금 하는 일을 골라요</b><span>앉으면 아래에 '책 읽는 중'·'공부 중' 같은 버튼이 나와요</span></div></li>
       <li><span class="guide-n">3</span><div><b>눌러서 둘러봐요</b><span>신간 매대·서가·라운지. 왼쪽 위 지도를 누르면 바로 가요</span></div></li>
     </ol>
     <h3 class="guide-h">위쪽 줄</h3>
     <div class="guide-top">
       <div><span class="guide-key">${img(uiIcon("stamp"))}0/10분</span>오늘 기록</div>
       <div><span class="guide-key">♫</span>라디오</div>
       <div><span class="guide-key">집중</span>타이머</div>
       <div><span class="guide-key">≡</span>메뉴</div>
     </div>`,
    `<h3 class="guide-h">알아두면 좋아요</h3>
     <ul class="guide-tips">
       <li><span class="guide-key">인사</span><div><b>손 흔들기</b><span>모두에게 인사해요. 사람을 누르면 차도 건네요</span></div></li>
       <li><span class="guide-key">${togetherHoursText().replace(/ · /g, "·")}</span><div><b>함께 읽는 시간</b><span>매일 이 시각, 모두 같은 시 한 편을 읽어요</span></div></li>
       <li><span class="guide-key">≡</span><div><b>홈 화면에 추가</b><span>메뉴에서. 앱처럼 아이콘 하나로 바로 열려요</span></div></li>
     </ul>
     <p class="soon">이 안내는 ≡ 메뉴 '이용 안내'에서 언제든 다시 볼 수 있어요.</p>`,
  ];
  openSheet(
    "guide",
    "휴앤서관 이용 안내",
    `<div class="guide-pages" id="guide-pages">${pages
      .map((h, i) => `<section class="guide-page" aria-label="${i + 1} / ${pages.length}">${h}</section>`)
      .join("")}</div>
     <div class="guide-nav">
       <button type="button" class="ghost" id="guide-prev">건너뛰기</button>
       <span class="guide-dots" aria-hidden="true">${pages.map(() => "<i></i>").join("")}</span>
       <button type="button" class="primary" id="guide-next">다음</button>
       <button type="button" class="primary" id="guide-go">열람실 둘러보기</button>
     </div>`,
  );
  const secs = [...document.querySelectorAll<HTMLElement>("#guide-pages .guide-page")];
  const dots = [...document.querySelectorAll<HTMLElement>(".guide-dots i")];
  let at = 0;
  const show = (i: number) => {
    at = Math.max(0, Math.min(secs.length - 1, i));
    secs.forEach((s, k) => s.classList.toggle("on", k === at));
    dots.forEach((d, k) => d.classList.toggle("on", k === at));
    const last = at === secs.length - 1;
    $("#guide-prev").textContent = at === 0 ? "건너뛰기" : "이전";
    $("#guide-next").hidden = last;
    $("#guide-go").hidden = !last;
    $("#sheet").scrollTop = 0;
  };
  show(0);
  $("#guide-next").focus({ preventScroll: true });
  $("#guide-prev").addEventListener("click", () => (at === 0 ? closeSheet() : show(at - 1)));
  $("#guide-next").addEventListener("click", () => {
    show(at + 1);
    $((at === secs.length - 1 ? "#guide-go" : "#guide-next")).focus({ preventScroll: true });
  });
  $("#guide-go").addEventListener("click", () => closeSheet());
  $("#guide-privacy").addEventListener("click", () => openPrivacy());
  // 휴대폰: 옆으로 밀어서 넘기기
  const box = $("#guide-pages");
  let downX: number | null = null;
  box.addEventListener("pointerdown", (e) => (downX = e.clientX));
  box.addEventListener("pointerup", (e) => {
    if (downX === null) return;
    const dx = e.clientX - downX;
    downX = null;
    if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1));
  });
  box.addEventListener("pointercancel", () => (downX = null));
  // 키보드: ← → (다시 열면 예전 것은 떼고 하나만)
  removeEventListener("keydown", guideKeys);
  guideKeys = (e: KeyboardEvent) => {
    if (sheetKind !== "guide") return;
    if (e.key === "ArrowRight") show(at + 1);
    else if (e.key === "ArrowLeft") show(at - 1);
  };
  addEventListener("keydown", guideKeys);
}
let guideKeys: (e: KeyboardEvent) => void = () => {};

// ── 홈 화면에 추가 (src/ui/install.ts) ──

whenInstalled(() => tally("homeok"));

function openInstall() {
  tally("home");
  openSheet("home", "홈 화면에 추가", "");
  const body = $("#sheet-body");
  if (isStandalone()) {
    body.append(el("p", "", "지금 홈 화면 앱으로 열려 있어요. 다음에도 홈 화면의 휴앤서관 아이콘을 누르면 바로 열람실이에요."));
    return;
  }
  body.append(el("p", "", "홈 화면에 두면 앱처럼 아이콘 하나로 바로 열려요. 주소창 없이 화면을 넓게 쓰고, 설치 파일·가입·결제는 없어요."));
  if (inAppBrowser()) {
    // 스레드·카카오톡 등 앱 안 브라우저는 홈 화면에 추가가 없다 → 사파리·크롬으로 옮겨 가게
    body.append(el("p", "now-song", "지금은 스레드·카카오톡 같은 앱 안의 브라우저라 여기서는 추가할 수 없어요. 오른쪽 위(또는 아래) 메뉴(︙ 또는 …)에서 '다른 브라우저로 열기'를 누르고, 사파리·크롬에서 다시 해 주세요."));
    const copyBtn = el("button", "ghost", "주소 복사하기");
    copyBtn.type = "button";
    copyBtn.id = "home-copy";
    const url = `${location.origin}/`;
    copyBtn.addEventListener("click", () => {
      const shown = () => toast(`주소: ${url}`); // 복사가 막힌 브라우저: 주소를 보여 줌
      if (!navigator.clipboard) return shown();
      navigator.clipboard.writeText(url).then(() => toast("주소를 복사했어요. 사파리·크롬 주소창에 붙여 넣어 열어요."), shown);
    });
    body.append(copyBtn);
  }
  if (canPrompt()) {
    const add = el("button", "primary", "홈 화면에 추가하기");
    add.type = "button";
    add.id = "home-add";
    add.addEventListener("click", async () => {
      const r = await promptInstall();
      add.remove(); // 브라우저 설치 창은 한 번만 쓸 수 있다
      if (r === "accepted") {
        closeSheet();
        toast("홈 화면에 휴앤서관을 놓았어요.");
      } else toast("괜찮아요. 아래 순서대로 언제든 추가할 수 있어요.");
    });
    body.append(add);
  }
  // 기기별 순서: 지금 기기를 먼저 보여 주고, 다른 기기도 골라 볼 수 있게
  let shown: Platform = platform();
  const seg = el("div", "seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "기기 고르기");
  const steps = el("ol", "guide-steps steps");
  const sync = () => {
    seg.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === shown)));
    steps.replaceChildren(
      ...installSteps(shown).map((t, i) => {
        const li = el("li");
        li.append(el("span", "guide-n", String(i + 1)), el("span", "guide-do", t));
        return li;
      }),
    );
  };
  for (const p of PLATFORMS) {
    const b = el("button", "", p.label);
    b.type = "button";
    b.dataset.p = p.id;
    b.addEventListener("click", () => {
      shown = p.id;
      sync();
    });
    seg.append(b);
  }
  sync();
  body.append(el("h3", "guide-h", "이렇게 추가해요"), seg, steps, el("p", "soon", "홈 화면에서 열어도 기록·도장은 그대로 이어져요."));
}

/** 개인정보 처리방침: 핵심만 짧게 (개인정보 보호법 30조의 항목은 한 줄씩 남김). 이용하면 동의한 것으로 봄 (처음 오면 뜨는 이용 안내 첫 장에 안내) */
// 운영자 숨은 길: 메뉴 맨 위 '휴앤서관' 제목을 3초 안에 5번 누르면 의견함·통계로 (주소창이 없는 홈 화면 앱에서도 이 기기를 통계에서 뺄 수 있게)
let titleTaps: number[] = [];
$("#sheet-title").addEventListener("click", () => {
  if (sheetKind !== "menu") return;
  const now = performance.now();
  titleTaps = [...titleTaps.filter((t) => now - t < 3000), now];
  if (titleTaps.length >= 5) location.href = "/feedback";
});

/** 방문 통계(Cloudflare Web Analytics): 열쇠(공개값)를 config 에 넣었을 때만, 운영자·자동 점검 기기는 빼고 */
if (CF_BEACON_TOKEN && !OP) {
  const s = document.createElement("script");
  s.defer = true;
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.dataset.cfBeacon = JSON.stringify({ token: CF_BEACON_TOKEN, spa: false });
  document.head.append(s);
}

function openPrivacy() {
  const officer = PRIVACY_CONTACT ? `운영자 · ${PRIVACY_CONTACT}` : "운영자 · 메뉴의 '의견 보내기'";
  openSheet(
    "privacy",
    "개인정보 처리방침",
    `<ul class="policy">
       <li><b>가입이 없어요.</b> 이름·전화번호·메일을 묻지 않아요. 별명·꾸미기·열람 기록은 이 기기 브라우저에만 저장돼요.</li>
       <li><b>받는 것</b>: 의견(적은 글만), 광고 문의(업체 이름·연락처·내용 → 답장에만), 이름 없는 이용 숫자(들어온 수·시각·어디서 왔는지·머문 시간·기기 종류·누른 수). 접속 주소는 저장하지 않아요.${
         CF_BEACON_TOKEN ? ` 방문 통계 도구 Cloudflare Web Analytics 가 쿠키 없이 페이지 방문 수·이전 사이트·브라우저 종류·불러오는 속도를 개인을 알아볼 수 없는 숫자로만 모아요.` : ""
       }</li>
       <li><b>보관 기간</b>: 의견·광고 문의는 ${FEEDBACK_KEEP_DAYS}일 뒤 저절로 지워져요. 열람실에서 주고받은 것은 나가면 사라져요.</li>
       <li><b>맡기는 곳·국외 이전</b>: Cloudflare, Inc.(미국) 서버에 저장해요. 다른 곳에 주거나 팔지 않아요.</li>
       <li><b>이용자의 권리</b>: 보낸 글을 보거나 지워 달라고 언제든 요청할 수 있어요.</li>
       <li><b>안전 조치</b>: 모든 연결은 암호화(HTTPS)하고, 의견함은 운영자만 열 수 있어요. 방문자에게는 쿠키를 쓰지 않아요.</li>
       <li><b>개인정보 보호책임자</b>: ${officer}</li>
       <li><b>도움받을 곳</b>: 개인정보침해신고센터 118 · 개인정보분쟁조정위원회 1833-6972</li>
     </ul>
     <p class="soon">휴앤서관을 이용하면 이 방침에 동의한 것으로 봐요. 만 14세 미만의 정보는 따로 받지 않아요. 바뀌면 이 화면에서 알려요. 2026년 12월 5일부터 적용 · <a href="/licenses.txt" target="_blank" rel="noopener">오픈소스 라이선스</a></p>`,
  );
}

function qrCanvas(text: string, cell = 5): HTMLCanvasElement {
  const { data } = qrEncode(text, { ecc: "M", border: 0 });
  const n = data.length;
  const c = document.createElement("canvas");
  c.width = c.height = n * cell;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f6ecd6";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#2a1a14";
  data.forEach((row, y) => row.forEach((on, x) => on && ctx.fillRect(x * cell, y * cell, cell, cell)));
  return c;
}

// ── 메뉴 · 나의 열람 기록 · 의견 보내기 ──

function openMenu() {
  const rec = readingRecord(todaySeconds);
  openSheet(
    "menu",
    "휴앤서관",
    `<div class="menu-list">
       <button type="button" id="mn-card">내 열람증 <span class="meta">${profile.nickname} · 이름·모습 바꾸기</span></button>
       <button type="button" id="mn-guide">이용 안내 <span class="meta">휴앤서관 쓰는 법</span></button>
       <button type="button" id="mn-home">홈 화면에 추가 <span class="meta">${isStandalone() ? "앱으로 열려 있음" : "앱처럼 바로 열기"}</span></button>
       <button type="button" id="mn-rec">나의 열람 기록 <span class="meta">도장 ${rec.stamps}개</span></button>
       <button type="button" id="mn-fb">의견 보내기 <span class="meta">운영자에게</span></button>
       <button type="button" id="mn-donate">휴앤서관 후원 <span class="meta">카카오페이</span></button>
       <button type="button" id="mn-ad">광고 문의 <span class="meta">출판사·소품·차 브랜드</span></button>
       <button type="button" id="mn-awake" aria-pressed="${awake.on}">화면 켜 두기 <span class="meta"></span></button>
       <button type="button" id="mn-privacy">개인정보 처리방침 <span class="meta">가입 없음</span></button>
     </div>${OP_MARK ? `<p class="soon op-note">운영자 기기 · 이 기기 방문은 통계에서 빠져요</p>` : ""}`,
  );
  const syncAwake = () => {
    const b = $("#mn-awake");
    b.setAttribute("aria-pressed", String(awake.on));
    b.querySelector(".meta")!.textContent = !awake.supported ? "이 브라우저는 지원 안 함" : awake.on ? "켜짐 · 화면이 꺼지지 않아요" : "꺼짐";
  };
  syncAwake();
  $("#mn-awake").addEventListener("click", async () => {
    if (!awake.supported) return;
    await awake.set(!awake.on);
    syncAwake();
  });
  $("#mn-card").addEventListener("click", () => openCard());
  $("#mn-guide").addEventListener("click", () => openGuide());
  $("#mn-home").addEventListener("click", () => openInstall());
  $("#mn-rec").addEventListener("click", () => openRecord());
  $("#mn-fb").addEventListener("click", () => openFeedback());
  $("#mn-donate").addEventListener("click", () => openDonate());
  $("#mn-ad").addEventListener("click", () => openAdInquiry());
  $("#mn-privacy").addEventListener("click", () => openPrivacy());
  $("#mn-rec").focus();
}

const dur = (sec: number) => {
  const m = Math.floor(sec / 60);
  return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간 ${m % 60}분`;
};

function openRecord() {
  const rec = readingRecord(todaySeconds);
  const now = new Date();
  openSheet("record", "나의 열람 기록", "");
  const body = $("#sheet-body");
  const nums = el("div", "rec-nums");
  const num = (big: string, small: string) => {
    const d = el("div");
    d.append(el("b", "", big), small);
    return d;
  };
  nums.append(num(`${Math.floor(todaySeconds / 60)}분`, "오늘"), num(`${rec.stamps}개`, "도장"), num(`${rec.streak}일`, "연속"));
  const save = el("button", "primary", "기록 카드 이미지로 저장");
  save.type = "button";
  save.id = "rec-save";
  body.append(nums, el("p", "soon", `이번 주 ${dur(rec.week)} · 지금까지 ${dur(rec.total)}`), save);
  // 이번 달 도장판 (일요일부터)
  body.append(el("h3", "shelf-group", `${now.getMonth() + 1}월 도장판`));
  const grid = el("div", "stamps");
  grid.setAttribute("role", "img");
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  for (const w of ["일", "월", "화", "수", "목", "금", "토"]) grid.append(el("span", "blank", w));
  for (let i = 0; i < first.getDay(); i++) grid.append(el("span", "blank"));
  let got = 0;
  for (let d = 1; d <= last; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), d);
    const on = (rec.days[dayKey(day)] ?? 0) >= STAMP_SECONDS;
    if (on) got++;
    const cls = [on ? "on" : "", d === now.getDate() ? "today" : "", d > now.getDate() ? "later" : ""].filter(Boolean).join(" ");
    const cell = el("span", cls, String(d));
    if (on) {
      // 귀여운 도장 (날마다 발바닥·꽃·하트)
      const img = el("img", "stamp-mark");
      img.src = stampSprite(dayNumber(day)).toDataURL();
      img.alt = "";
      cell.append(img);
    }
    grid.append(cell);
  }
  grid.setAttribute("aria-label", `이번 달 도장 ${got}개`);
  body.append(grid, el("p", "soon", "하루에 10분 넘게 머물면 그날 칸에 도장이 찍혀요."));
  const ul = el("ul", "unlocks");
  for (const c of CLOTH_COLORS.filter((c) => c.need)) {
    const li = el("li", c.need! <= rec.stamps ? "got" : "");
    li.append(el("span", "", `'${c.label}' 옷`), el("span", "", c.need! <= rec.stamps ? "열림 · 메뉴 '내 열람증'에서 골라요" : `도장 ${c.need}개`));
    ul.append(li);
  }
  save.addEventListener("click", async () => {
    try {
      const blob = await makeRecordCard({
        nickname: profile.nickname,
        today: todaySeconds,
        week: rec.week,
        total: rec.total,
        stamps: rec.stamps,
        streak: rec.streak,
        days: rec.days,
        stampSeconds: STAMP_SECONDS,
        dayKey,
      });
      showImageSheet("record-card", "나의 열람 기록", blob, photoFileName(new Date(), "record"), "나의 열람 기록 카드", "이번 달 도장판과 오늘까지의 기록이 들어가요.");
    } catch {
      toast("기록 카드를 만들지 못했어요.");
    }
  });
  body.append(ul, el("p", "soon", "기록은 이 브라우저에만 남아요."));
}

function openFeedback() {
  openSheet(
    "feedback",
    "의견 보내기",
    `<p>좋았던 점, 불편한 점, 바라는 점을 들려주세요. 이름 없이 운영자에게만 전해져요.</p>
     <div class="seg" role="group" aria-label="어떤 의견인가요">${FEEDBACK_KINDS.map(
       (k) => `<button type="button" data-kind="${k}" aria-pressed="false">${k}</button>`,
     ).join("")}</div>
     <textarea class="fb-text" id="fb-text" maxlength="${FEEDBACK_MAX}" placeholder="여기에 적어 주세요" aria-label="의견"></textarea>
     <p class="fb-count" id="fb-count">0 / ${FEEDBACK_MAX}</p>
     <div class="row"><button type="button" class="primary" id="fb-send">보내기</button></div>
     <p class="soon">이름 없이 받아요. 연락처는 적지 말아 주세요 (광고 문의는 메뉴의 ‘광고 문의’로).</p>`,
  );
  let kind: string | null = null;
  const kinds = document.querySelectorAll<HTMLButtonElement>("#sheet [data-kind]");
  kinds.forEach((b) =>
    b.addEventListener("click", () => {
      kind = kind === b.dataset.kind ? null : b.dataset.kind!;
      kinds.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.kind === kind)));
    }),
  );
  const text = $<HTMLTextAreaElement>("#fb-text");
  text.addEventListener("input", () => ($("#fb-count").textContent = `${text.value.length} / ${FEEDBACK_MAX}`));
  text.focus();
  const send = $<HTMLButtonElement>("#fb-send");
  send.addEventListener("click", async () => {
    if (!text.value.trim()) {
      toast("의견을 적어 주세요.");
      text.focus();
      return;
    }
    send.disabled = true;
    send.textContent = "보내는 중…";
    const reason = await postFeedback({ kind, text: text.value });
    if (reason === "ok") {
      closeSheet();
      toast("고마워요. 잘 읽어 볼게요.");
      return;
    }
    send.disabled = false;
    send.textContent = "보내기";
    toast(sendFailText(reason));
  });
}

// ── 서가 ────────────────────────────────────────────

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 이달의 추천: 겨울(12~2월)엔 눈·겨울 작품, 그 밖엔 날마다 바뀌는 세 편 (서가가 작으면 있는 만큼, 겹치지 않게) */
function monthlyPicks(now = new Date()): Book[] {
  const m = now.getMonth();
  const winter = m === 11 || m <= 1 ? CATALOG.filter((b) => b.winter) : [];
  if (winter.length) return winter;
  const day = Math.floor(now.getTime() / 86_400_000);
  return [...new Set([0, 1, 2].map((i) => CATALOG[(day * 3 + i * 7) % CATALOG.length]))];
}

function bookGroup(title: string, books: Book[]): HTMLElement[] {
  const h = el("h3", "shelf-group", title);
  const ul = el("ul", "shelf-list");
  for (const b of books) {
    const btn = el("button");
    btn.type = "button";
    const name = el("span", "", b.title);
    const p = reader.progress(b.id);
    if (p > 0.02 && p < 0.98) name.append(el("span", "resume", "이어 읽기"));
    btn.append(name, el("span", "meta", `${b.author}, ${b.year}`));
    btn.addEventListener("click", () => readBook(b.id));
    const li = el("li");
    li.append(btn);
    ul.append(li);
  }
  return [h, ul];
}

function openShelf(ownBookOption = false) {
  openSheet("shelf", "서가", "");
  const body = $("#sheet-body");
  body.append(el("p", "soon", "저작권이 끝난 우리 문학을 여기서 바로 읽을 수 있어요."));
  if (CATALOG.length > 3) body.append(...bookGroup(`${new Date().getMonth() + 1}월의 추천`, monthlyPicks())); // 서가가 작으면 같은 책이 두 번 보이지 않게
  for (const [name, kind] of [["시", "poem"], ["소설", "story"]] as const) {
    const books = CATALOG.filter((b) => b.kind === kind);
    if (books.length) body.append(...bookGroup(name, books));
  }
  if (ownBookOption) {
    const own = el("button", "ghost", "가져온 책을 읽을게요");
    own.type = "button";
    own.addEventListener("click", () => askBookTitle());
    body.append(own);
  }
  ($("#sheet-body").querySelector(".shelf-list button") as HTMLElement | null)?.focus();
}

/** 신간 매대: 광고(있으면) → 신간·베스트·스테디 (도서관 대출 순위, 제목·저자·출판사·연도만) → 광고 문의 */
let standTab: StandTab = "new";
function openStand() {
  tally("stand");
  openSheet("stand", "신간 매대", "");
  const body = $("#sheet-body");
  const ads = adsFor("stand");
  ads.forEach((a) => body.append(adCard(a, adGo)));
  if (!ads.length) body.append(adExample("stand", () => openAdInquiry("stand")));
  const seg = el("div", "seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "목록 고르기");
  const panel = el("div", "stand-wrap");
  let data: StandData | null | undefined; // undefined = 받는 중
  const sync = () => {
    seg.hidden = !data; // 대출 순위를 받기 전·못 받았을 때는 신간·베스트·스테디 탭이 할 일이 없으니 숨김
    seg.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === standTab)));
    if (data === undefined) panel.replaceChildren(el("p", "soon", "목록을 불러오는 중…"));
    else if (data === null)
      panel.replaceChildren(
        el("p", "soon", "전국 공공도서관 대출 순위를 아직 받아 오지 못했어요. 그동안 서가의 추천을 놓아 둘게요."),
        ...bookGroup(`${new Date().getMonth() + 1}월의 추천`, monthlyPicks()),
      );
    else panel.replaceChildren(standList(data, standTab), standSource(data));
  };
  for (const t of STAND_TABS) {
    const b = el("button", "", t.label);
    b.type = "button";
    b.dataset.tab = t.id;
    b.addEventListener("click", () => {
      standTab = t.id;
      sync();
    });
    seg.append(b);
  }
  body.append(seg, panel);
  body.append(adInvite(ads.length ? "이 매대에 새 책을 알리고 싶다면" : "출판사라면 새 책을 이 매대 맨 위에 ‘광고’ 표시와 함께 소개할 수 있어요.", () => openAdInquiry("stand")));
  sync();
  (seg.querySelector('[aria-pressed="true"]') as HTMLElement | null)?.focus();
  void loadStand().then((d) => {
    if (sheetKind !== "stand" || !panel.isConnected) return;
    data = d;
    sync();
  });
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

function openMusic() {
  openSheet(
    "music",
    "음악 코너",
    `<p>휴앤서관 라디오: 지금 이 자리에서 만들어지는 chill lofi예요. ${SONGS.length}곡을 무작위로 틀고, 같은 곡도 연주할 때마다 조금씩 달라요.</p>
     <p class="now-song" id="m-song" aria-live="polite"></p>
     <div class="row"><button type="button" class="primary" id="m-toggle"></button><button type="button" class="ghost" id="m-next">다른 곡</button></div>
     <label class="volume">음량 <input type="range" id="m-volume" min="0" max="100" step="5" /></label>
     <label class="check"><input type="checkbox" id="m-rain" /> 창밖에 비가 오면 빗소리도 함께</label>
     <p class="soon">코드로 작곡·연주하는 음악이라 저작권 걱정이 없어요.</p>`,
  );
  syncMusicChip();
  const vol = $<HTMLInputElement>("#m-volume");
  vol.value = String(Math.round(musicPrefs.volume * 100));
  vol.addEventListener("input", () => {
    musicPrefs.volume = Number(vol.value) / 100;
    music.setVolume(musicPrefs.volume);
    saveMusicPrefs();
  });
  const rain = $<HTMLInputElement>("#m-rain");
  rain.checked = musicPrefs.rain;
  rain.addEventListener("change", () => {
    musicPrefs.rain = rain.checked;
    saveMusicPrefs();
  });
  $("#m-toggle").addEventListener("click", async () => {
    await music.toggle();
    syncMusicChip();
  });
  $("#m-next").addEventListener("click", async () => {
    await music.nextSong();
    syncMusicChip();
  });
  $("#m-toggle").focus();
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
    <p class="soon">집중이 끝나면 작은 종이 울리고, 5분 휴식이 이어져요.</p>
    <p class="soon" id="t-today"></p>`;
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
  $("#t-today").textContent = `${todayText()} 휴앤서관에 머물렀어요.`;
  $("#t-toggle").textContent = timer.running ? "잠깐 멈추기" : "시작하기";
  document.querySelectorAll<HTMLButtonElement>("#sheet [data-mode]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.mode === timer.mode)),
  );
}

// ── 바로 입장 ──────────────────────────────────────
// 열면 곧장 열람실 (입장 화면 없음). 처음 온 사람에게만 이용 안내 (메뉴에서 언제든 다시).
// 효과음은 브라우저가 첫 누르기 뒤에만 허락하므로 그때 연다. 화면 꺼짐 방지는 지금 시도하고, 거절되면 첫 터치 때 다시 (awake.ts).
const firstTouch = () => {
  unlockAudio();
  removeEventListener("pointerdown", firstTouch);
  removeEventListener("keydown", firstTouch);
};
addEventListener("pointerdown", firstTouch, { passive: true });
addEventListener("keydown", firstTouch);
toast("열람실 불을 켜는 중…", 0);
awake.start();
startRoom();
if (!guideSeen()) openGuide();
