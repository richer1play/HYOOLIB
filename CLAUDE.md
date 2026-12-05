# 휴앤서관 (hyoolib)

미니미 캐릭터로 접속해 다른 사람들과 같은 공간에서 조용히 책을 읽고, 공부하고, 음악을 듣는 웹 가상 도서관.
참고 모델: 온라인 절 "산사" — 링크 하나로 입장, 로그인·설치·채팅 없음.

## 원칙 (모든 결정의 기준)

1. **단순함** — 개발 도구는 Claude Code 하나. 게임 엔진·프레임워크 없이 TypeScript + Canvas.
2. **무료** — 개발·운영·이용 모두 무료. 예외는 출시 직전 Suno Pro 1개월(음악 상업 이용권)뿐.
3. **조용함** — 채팅 없음. 소통은 손 흔들기·차 건네기 같은 무언의 표현만.
4. **가벼움** — 위치를 실시간 스트리밍하지 않는다. "어디로 간다 / 앉았다 / 상태 바뀜" 이벤트만 주고받는다.
5. **저작권** — 저작권이 살아있는 책 본문은 출판사 허락 없이 절대 싣지 않는다. 자세한 기준은 docs/PLAN.md.

## 구조

```
index.html              앱 (열면 바로 열람실, 입장 화면 없음)
preview.html            픽셀 시안 보드 (개발 서버 전용, 배포 안 함)
src/main.ts             앱 시작점: 바로 입장(처음 한 번 이용 안내 네 장, 첫 장에 개인정보 처리방침 동의 안내), 내 열람증(메뉴: 이름·모습 바꾸기 → 다시 인사해 다른 사람 화면에도), 화면 누르기, 다른 사람 표시, 하단 독, 시트, 타이머, 개인정보 처리방침(핵심만)
src/shared/             화면과 서버가 함께 쓰는 코드 (그림·DOM 금지)
  layout.ts             한 관 배치: 열람실(0~320) | 칸막이·문 | 라운지(328~648). 화면엔 방 하나씩(ZONES), 문을 지나면 전환
  names.ts              자동 별명 목록 (서버는 이 목록의 이름만 받음)
  protocol.ts           메시지 형식, 정원(16), 입력 검사, 의견 보내기 검사
  catalog.json / .ts    서가 작품 목록 (지금은 저작권이 가장 확실한 김소월 「진달래꽃」 한 편만, 서버는 이 id 만 "읽는 중"으로 전달)
  stand.ts              신간 매대 목록 형식 (신간·베스트·스테디 = 도서관 대출 순위, 제목·저자·출판사·연도만)
src/net/client.ts       서버 연결: 재접속, 꽉 차면 다음 열람실, 끊기면 혼자 모드, 깨어나면 확인 신호(10초 답 없으면 다시 붙기, 연결 열쇠로 예전 연결 정리 → 내 자리 그대로)
src/config.ts           운영 설정 (후원 링크 DONATE_URL = 카카오페이. 휴대폰은 바로 열기, 컴퓨터는 QR. 개인정보 보호책임자 연락처 PRIVACY_CONTACT, 방문 통계 CF_BEACON_TOKEN)
src/ads.ts              광고 자리 (신간 매대·라운지 바·독서 소품). 계약한 광고를 ADS 에 기간과 함께 한 줄씩 → 푸시
src/art/hd/             지금 쓰는 HD 그림 972x288 (px 붓, chars 미니미 머리 6종, room 열람실·조명 지도(크리스마스 트리는 책상 끝과 문 사이 지름길을 비워 둠), lounge 라운지·칸막이·문, overscan 화면 위아래 빈 자리 그림 시안)
src/art/                예전 16px 그림·아이콘 (pixel, palette, minimi, icons, room) — 입장 초상·아이콘에 사용
  stamps.ts             열람 도장 (고양이 발바닥·꽃·하트, 날마다 돌아가며)
  sky.ts                창밖 하늘: 시간대(기기 시각) × 날씨(20분마다, 모두 같은 날씨)
  xmas.ts               크리스마스 장식 (가랜드 전구, 트리, 선물, 산타 모자 고양이)
src/game/               열람실 동작 (world 충돌·문·누른 곳 고르기 tapTarget(겹치면 앞에 있는 것), path 길찾기, avatar 한 사람, scene 그리기, view 카메라·방 전환·가장자리 어둡게)
src/state/              브라우저 저장(날마다 머문 시간·도장), 집중 타이머, 효과음(chime.ts), 계절(season.ts), 함께 읽는 시간(together.ts, 매일 밤 9시)
src/audio/lofi.ts       휴앤서관 라디오: 브라우저에서 작곡·연주하는 chill lofi 8곡(SONGS, 약 3분씩 무작위·다른 곡 버튼, 음원 파일 없음) + 빗소리
src/ui/                 market.ts(광고 칸·신간 매대 목록), minimap.ts(왼쪽 위 미니맵 → 큰 지도: 이름표를 누르면 그곳으로 걸어감), 화면 UI 스타일, 글꼴(갈무리11 하나만, 쓰는 글자만 남긴 fonts/Galmuri11.woff2), 읽기 화면(reader.ts), 필사(copy.ts), 사진·필사 노트·기록 카드(photo.ts, 링크 없이 날짜·시각), 대화창 뒤 막기(inert.ts), 화면 꺼짐 방지(awake.ts), 홈 화면에 추가(install.ts: 설치 창 또는 기기별 순서)
public/_headers         정적 파일 보안 헤더 (CSP·nosniff·frame 막기) + /assets 오래 저장
public/licenses.txt     오픈소스 라이선스 안내 (갈무리 글꼴 OFL·uqr MIT), 개인정보 처리방침 아래 링크
public/manifest.webmanifest  홈 화면에 추가 (아이콘: python3 scripts/icons.py)
public/books/<id>.json  서가 작품 본문 (scripts/fetch-books.py 로 위키문헌에서 받음, 출처·라이선스 포함)
worker/index.ts         Cloudflare Worker: /ws, /api/rooms, /api/stand, /api/feedback(의견·광고 문의), /feedback(운영자 의견함), /feedback/stats(통계) 만 처리, 나머지는 정적 파일
worker/room.ts          열람실 Durable Object (방 하나 = 객체 하나, 절전 WebSocket, 5분 신호 없는 연결 정리)
worker/lobby.ts         안내 데스크 Durable Object 하나: 관별 인원·오늘 발걸음·함께 옮겨 적은 줄(GET /api/rooms), 의견함(180일 뒤 삭제), 신간 매대 목록
worker/stand.ts         도서관 정보나루 인기대출도서 받아 오기 (하루 한 번, 비밀값 LIBRARY_KEY)
worker/stats.ts         운영자 통계 /feedback/stats (의견함 쿠키로): 날짜별 숫자(이름 없이)를 지우지 않고 계속 쌓음.
                        화면: 오늘 · 핵심 가설 카드(목표 막대·통과/미달/보류) · 날마다 발걸음 · 얼마나 머무나(1분·앉음·5분·도장·15·30·60분) ·
                        유입·기기·스레드 글별(?p=N) · 들어온 시각 · 누른 것 · 시작일부터 누적·월별·날짜별, 후원 기록, 통계 시작일(그 전은 '시험'),
                        CSV(처음부터 전부)·백업 내려받기. 스크립트 없이 HTML·CSS (위 '운영자 기기' 상자만 nonce 스크립트)
                        (자동 예약 실행 없음: 운영자가 통계를 보고 Claude 에게 분석을 부탁한다)
scripts/                점검 스크립트 (아래 명령 참고)
docs/                   기획·결정 기록 (PLAN.md), 그림 규칙 (STYLE.md), 비상 대응 안내서 (OPERATIONS.md: 코드 되돌리기·데이터 시점 복구·비밀값 교체), 스레드 계획 (MARKETING.md: 개발 일지·같이 만들기 연재 목록, posts/NN.md: 글마다 본문·사실 확인. 공개 저장소라 누구나 봄)
```

## 명령

- `npm run dev` — 화면 개발 서버 (서버 없음 → 혼자 모드. 앱: `/`, 시안 보드: `/preview.html`)
- `npm run dev:full` — 빌드 후 실제와 같은 로컬 서버 (http://localhost:8787, 실시간 포함)
- `npm run check` — 타입 검사 (화면 + 서버)
- `npm run build` — 배포용 빌드 (`dist/`)
- `npm run shot` — 시안 스크린샷
- `npm run shot:app` — 혼자 모드 (컴퓨터는 `?ads=sample` 예시 광고, 신간 매대는 시험 목록): 바로 입장(입장 화면 없음) → 이용 안내(네 장, 첫 장에 동의 안내, 장마다 스크롤 없음) → 걷기 → 앉기 → 상태 → 타이머 → 신간 매대(신간·베스트·스테디)·서가·음악(지금 곡·다른 곡) → 필사(한 편 끝까지 + 필사 노트) → 사진 → 후원함(QR 읽어 주소 확인) → 문 지나 라운지 소파 → 라운지 바(카운터 누르기·바 의자 앉기, 차 한 잔) → 독서 소품 진열대 → 광고 문의(동의 체크) → 개인정보 처리방침 → 미니맵 → 큰 지도(이름표가 지도 안에) → '신간 매대' 눌러 라운지에서 매대까지 걸어가 열림 → 나의 기록(위쪽 기록 칩에 오늘 N분) → 내 열람증(이름·머리 바꾸기) → 홈 화면에 추가 → 의견 보내기 → 관 목록 → 함께 읽는 시간.
  휴대폰은 노치 47px·홈 바 34px 를 켜고(크롬 CDP) 이용 안내·시트·위쪽 줄·독·읽기·필사가 그 안에 있는지
- `npm run shot:multi` — 실시간: 브라우저 2개 + 안내 데스크(목록·발걸음·필사 줄 수, 필사 말풍선) + 신간 매대(가짜 정보나루) + 의견함(빈도 제한·비밀값) + 광고 문의(연락처) + 통계(유입 ?from=threads&p=1·머문 시간·누른 것·후원 기록·CSV·시작일·운영자 기기 빼기·메뉴 제목 5번) + 라운지 이동 + 끊긴 연결 되살리기(유령 없음·앉은 자리 그대로) + 내 열람증 이름 바꾸기(다른 사람 화면에도·자리 그대로) + 책탑(앉은 시간) + 정원 초과(17번째 → 다음 관) + 관 옮기기
- `node scripts/scene-shot.mjs "season=christmas&weather=snow&hour=21" ...` — 계절·날씨·시각별 열람실 장면
- `node scripts/lofi-preview.mjs 60 [곡 번호 0~7]` — lofi 60초 미리듣기 파일(shots/lofi-preview[-번호].wav) + 소리 크기 점검 (곡을 고치면 8곡 모두 잘림 없는지)
- `node scripts/og-image.mjs` — 링크 공유 이미지 public/og.png 다시 만들기
- `npm run build && node scripts/promo-video.mjs` — 스레드용 세로 영상 shots/hyoolib-threads.mp4 (실제 화면을 1/30초씩 찍고 lofi 를 입힘)
- `npm run build && node scripts/post-media.mjs N` — 스레드 연재 N편의 카드 4장(1080x1350)·세로 영상 → shots/posts/NN/ (`--cards` 카드만). 글은 docs/posts/NN.md
- `python3 scripts/fetch-books.py` — 서가 작품 원문 받기 (catalog.json 에 추가한 것만)
- `python3 scripts/font-subset.py` — 갈무리11 에서 쓰는 글자만 남긴 src/ui/fonts/Galmuri11.woff2 다시 만들기 (`pip install fonttools brotli`). 화면에 새 기호를 넣었는데 기기 글꼴로 보이면 다시 돌린다
- `node scripts/server-test.mjs` — `dev:full` 켠 상태에서 서버 규칙 시험 (이름 검사, 좌석, 빈도 제한 등)
- `npm run shot:live` / `SITE_URL=https://hyoolib.richer1play.workers.dev node scripts/multi-shot.mjs` — 실제 사이트 점검

## 배포

- **점검을 통과해야만 배포된다 (2026-12-02).** `main` 에 푸시 → GitHub Actions(`.github/workflows/test-then-deploy.yml`)가
  `check` · `shot` · `shot:app` · `shot:multi` 를 돌리고 → 모두 통과하면 그 커밋을 `deploy` 브랜치로 옮긴다 →
  Cloudflare Workers Builds 는 **`deploy` 브랜치만** 배포한다 (`npm run build` → `npx wrangler deploy`, Worker 이름 `hyoolib`).
  하나라도 실패하면 실제 서비스는 그대로다. 결과는 커밋 체크로 본다: `gh api repos/richer1play/hyoolib/commits/<커밋>/check-runs`
  (이 작업 환경에서는 Actions API 가 막혀 있어 체크·브랜치로 확인).
- **`deploy` 브랜치에는 직접 푸시하지 않는다** (GitHub Actions 만). 푸시 전에도 로컬에서 같은 점검을 돌려 빨리 확인한다.
- `wrangler.jsonc` 를 바꾸면 `npm run check` 가 `worker-configuration.d.ts`(타입, git 에 안 올림)를 다시 만든다.
- Durable Object 클래스를 추가·이름 변경할 때는 `migrations` 에 새 tag 를 덧붙인다 (기존 tag 는 고치지 않는다).
- 이 작업 환경에는 Cloudflare API 토큰을 두지 않는다. 빌드 로그는 Cloudflare 대시보드에서 사용자가 확인한다.
  (빌드 결과는 GitHub 커밋 체크로도 보인다: `gh api repos/richer1play/hyoolib/commits/<커밋>/check-runs`)
- 비밀값은 대시보드(Worker → 설정 → 변수 및 비밀, 유형 "비밀")에만 둔다. 저장소·대화에 적지 않는다.
  - `FEEDBACK_KEY` (설정됨): 의견함 `https://<주소>/feedback` 양식에 한 번 입력 → 30일 쿠키 (주소 `?key=` 로는 받지 않음). 5번 틀리면 10분 막힘. 16자 이상 권장. 나가기 `/feedback/logout`
  - `LIBRARY_KEY` (설정됨, 정보나루 승인 대기 2026-12-02): 도서관 정보나루 인증키. 넣으면 신간 매대에 신간·베스트·스테디(도서관 대출 순위)가 하루 한 번 채워짐
  - `RESEND_API_KEY`, `FEEDBACK_TO` (선택, 지금은 안 씀): 넣으면 의견이 오면 바로 메일로
  - 로컬 시험은 `--var` 로: shot:multi 가 가짜 메일 서버로 메일 내용까지 확인한다.
- 보안: 같은 곳(공인 주소)에서 한 열람실에 4명까지(`PER_WHO`, 시험할 땐 `--var PER_WHO:100`).
  의견함: 한 곳 30초에 한 번·하루 5건, 같은 글 거절, 의견 300·광고 문의 100 따로 (시험: `--var FEEDBACK_GAP_SEC:2 --var FEEDBACK_PER_WHO:3`). 정적 파일 헤더는 public/_headers,
  Worker 가 만드는 응답 헤더는 worker/index.ts. 실제 사이트 점검(SITE_URL)은 의견을 보내지 않는다.
- **비상 대응은 docs/OPERATIONS.md**: 코드 되돌리기(대시보드 롤백, 최근 100개 버전), 데이터 시점 복구(`/feedback/restore`, 30일),
  백업 내려받기(`/feedback/backup` JSON·CSV, 개인정보 없음). 큰 변경 전 지금 코드를 `backup/날짜-이름` 브랜치로 푸시 (이 환경은 태그 푸시가 막힘).
- 실제 주소: https://hyoolib.richer1play.workers.dev — 푸시하고 1~2분 뒤 `npm run shot:live` 로 반영됐는지 확인한다 (화면의 `/assets/index-*.js` 이름이 로컬 `npm run build` 결과와 같으면 최신).

## 작업 규칙

- 그림은 외부 이미지 파일 대신 코드(글자 격자)로 그린다. docs/STYLE.md 를 따른다.
- 그림을 고친 뒤에는 `npm run shot` 으로, 앱을 고친 뒤에는 `npm run shot:app` 으로 직접 확인하고 나서 완료라고 말한다.
- 측정은 이름 없는 숫자만: 처음 들어올 때 유입 종류·글 번호·기기·이 기기로 전에 온 날 수·시각, 누른 것(tally), 머문 시간. 나갈 때 열람실이 한 번에 안내 데스크로 넘긴다 (요청 수 안 늘림). 스레드 등에 올리는 링크는 `?from=threads&p=편 번호` 처럼.
- 운영자 기기·자동 점검 브라우저(navigator.webdriver)는 통계에서 뺀다: hello 에 op → 열람실은 보이게 두고 발걸음·머문 시간·누른 것·필사 줄·동시 인원에 안 셈.
  기기 표시(브라우저 저장소 `hyu.op.v1`)는 의견함·통계 화면을 열면 저절로, 홈 화면 앱은 ≡ 메뉴 제목 '휴앤서관' 5번 → 의견함 (docs/OPERATIONS.md 2).
  로컬 shot:multi 는 세는 쪽을 시험하려고 webdriver 를 끄고 들어간다.
- 방문 통계 Cloudflare Web Analytics: src/config.ts 의 `CF_BEACON_TOKEN`(공개값)을 넣으면 켜짐 (운영자·자동 점검 기기는 안 불러옴, 처리방침에 한 줄 저절로). 비어 있으면 꺼짐.
- 서버로 보내는 것은 이벤트뿐이다. 자유 입력 글자(이름·책 제목 등)는 다른 사람에게 보내지 않는다. (의견 보내기만 운영자에게)
- 휴대폰: #app 은 안전 영역(노치·홈 바) 안쪽에 고정 → 겹쳐 뜨는 화면은 #app 안에 두면 저절로 안쪽. 상태 막대 black-translucent 는 쓰지 않는다 (iOS 26.1+ 가 위쪽에 흐림을 덮음, docs/PLAN.md 20단계). 확대 막기(viewport·touch-action), 길게 누르기 메뉴 막기, 아무도 안 움직이면 30fps, 화면 꺼짐 방지(메뉴에서 끄기)
- 화면(UI·UX)은 컴퓨터와 휴대폰이 똑같다: 좁다고 숨기지 않고 같은 것을 같은 자리에 둔다. 위쪽 줄은 360px 한 줄에 맞춘다 (docs/PLAN.md).
- 앱 글꼴은 갈무리11 하나만, 쓰는 글자만 남긴 판(약 73KB)으로 내려받는다. 큰 글자는 12px 의 정수배(24, 36, 48px). 예외: 읽기 화면 본문은 기기에 있는 명조체(내려받지 않음).
- 주소 뒤 시험용 옵션: `?season=christmas|none`, `?weather=clear|cloudy|rain|snow`, `?hour=0~23`, `?together=1`(함께 읽는 시간), `?ads=sample`(예시 광고), `?notch=1`(아이폰 노치·홈 바 흉내: PC 크롬 기기 모드와 함께), `?fill=0|wide`(세로 화면 위아래 빈 자리: 기본은 캐릭터를 크게(최소 48px) 보여 방이 높이를 거의 채우고 남는 얇은 위아래는 이어지는 그림. wide 는 예전 B안(멀리서, 캐릭터 30px), 0 은 처음 검은 띠. docs/PLAN.md 21·23단계).
- 신간 매대에는 허락 없이 쓸 수 있는 사실 정보(제목·저자·출판사·연도)만. 표지·소개글·서점 판매 순위는 싣지 않는다 (docs/PLAN.md).
- 광고: 맨 앞 '광고' 표시, 글자만, 그 자리를 누른 사람에게만. 광고주 글은 게시 허락을 받고 src/ads.ts 에 기간과 함께. 점검은 `?ads=sample`.
  광고가 없는 자리에는 '광고 예시' 한 칸(AD_EXAMPLES, 링크 없음)이 보이고, 광고를 넣으면 저절로 사라진다.
- 서가에 작품을 넣을 때: 작가 사망 연도로 저작권 만료를 확인하고 catalog.json 에 추가 → fetch-books.py → 읽기 화면에서 본문 확인.
- 화면에 들어가는 외부 라이브러리·글꼴을 추가하면 public/licenses.txt 에 저작권 표시와 라이선스를 덧붙인다 (법률 검토: docs/PLAN.md 17단계).
- 사용자와는 한국어로 소통한다.
