// 홈 화면에 추가: 브라우저가 설치 창을 줄 수 있으면(크롬·엣지 등 beforeinstallprompt) 그 창을 띄우고,
// 아니면 기기별로 어디를 누르면 되는지 알려 준다. 서비스 워커 없이 (캐시를 단순하게: docs/PLAN.md 18단계).

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
let onInstalled: () => void = () => {};

// 브라우저가 스스로 띄우는 설치 안내 띠는 막고(조용함), 메뉴의 '홈 화면에 추가'에서 쓴다
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as InstallPromptEvent;
});
addEventListener("appinstalled", () => {
  deferred = null;
  onInstalled();
});

/** 설치가 끝나면 (어느 경로로든) 한 번 불림 */
export function whenInstalled(fn: () => void) {
  onInstalled = fn;
}

/** 지금 홈 화면 앱(주소창 없는 창)으로 열려 있는지 */
export function isStandalone(): boolean {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export const canPrompt = () => !!deferred;

/** 브라우저 설치 창 → "accepted" | "dismissed" | "none"(창을 줄 수 없음) */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "none"> {
  const e = deferred;
  if (!e) return "none";
  deferred = null; // 한 번만 쓸 수 있다
  try {
    await e.prompt();
    return (await e.userChoice).outcome;
  } catch {
    return "none";
  }
}

export type Platform = "ios" | "android" | "samsung" | "desktop";
export const PLATFORMS: { id: Platform; label: string }[] = [
  { id: "ios", label: "아이폰" },
  { id: "android", label: "안드로이드" },
  { id: "samsung", label: "삼성 인터넷" },
  { id: "desktop", label: "컴퓨터" },
];

/** 스레드·인스타그램·카카오톡 같은 앱 안의 브라우저 (여기서는 홈 화면에 추가할 수 없다) */
export function inAppBrowser(ua = navigator.userAgent): boolean {
  return /Barcelona|Instagram|FBAN|FBAV|KAKAOTALK|NAVER\(inapp|DaumApps|Line\/|everytimeApp|; wv\)/i.test(ua);
}

export function platform(ua = navigator.userAgent): Platform {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

/** 기기별 순서 (글자만: 아이콘 그림은 브라우저마다 달라서 모양을 말로) */
export function installSteps(p: Platform): string[] {
  switch (p) {
    case "ios":
      return [
        "사파리: 화면 아래(또는 위)의 공유 버튼(□↑ 모양)을 눌러요.",
        "목록을 올려 '홈 화면에 추가'를 누르고, 오른쪽 위 '추가'를 눌러요.",
        "크롬에서는 주소창 오른쪽 공유 버튼 → '홈 화면에 추가'.",
      ];
    case "android":
      return ["크롬: 오른쪽 위 점 세 개(︙) 메뉴를 눌러요.", "'홈 화면에 추가' 또는 '앱 설치'를 누르고, '설치'(추가)를 눌러요."];
    case "samsung":
      return ["삼성 인터넷: 화면 아래 메뉴(≡)를 눌러요.", "'현재 페이지 추가' → '홈 화면'을 눌러요.", "주소창에 설치 아이콘이 보이면 그것을 눌러도 돼요."];
    case "desktop":
      return [
        "크롬·엣지: 주소창 오른쪽의 설치 아이콘을 눌러요.",
        "아이콘이 없으면 브라우저 메뉴(︙ 또는 …)에서 '앱 설치' 또는 '페이지를 앱으로 설치'를 찾아요.",
        "설치하면 바탕화면·시작 메뉴에서 휴앤서관을 창 하나로 열 수 있어요.",
      ];
  }
}
