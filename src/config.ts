// 운영하면서 직접 바꾸는 설정.

/**
 * 후원 링크. 토스 아이디 송금 링크(https://toss.me/아이디)나
 * 카카오페이 송금 코드 링크(https://qr.kakaopay.com/...)를 넣는다.
 * 비어 있으면 후원함에 "후원 창구는 곧 열려요" 라고만 나온다.
 * 휴대폰에서는 링크를 바로 열고(카카오페이 앱), 컴퓨터에서는 같은 링크를 QR 로 보여 준다.
 */
export const DONATE_URL = "https://qr.kakaopay.com/Ej7p1ZjML";

/**
 * 개인정보 보호책임자 연락처 (개인정보 처리방침에 나옴). 법에서 꼭 적게 되어 있다.
 * 운영자용 메일 주소 등을 넣는다. 비어 있으면 "의견 보내기로 연락" 이라고만 나온다.
 * 저장소가 공개라서 여기 적은 값은 누구나 볼 수 있다 (화면에도 나오는 값이라 괜찮은 것만).
 */
export const PRIVACY_CONTACT = "richer1play@gmail.com";

/**
 * 방문 통계 Cloudflare Web Analytics 의 사이트 열쇠(token). 비어 있으면 꺼짐.
 * Cloudflare 대시보드 → Web Analytics → 사이트 추가(hyoolib.richer1play.workers.dev) → 나오는 코드의 "token" 값.
 * 페이지에 그대로 실리는 공개값이라 여기 적어도 된다 (비밀값 아님). 쿠키를 쓰지 않는다.
 * 운영자 기기·자동 점검 브라우저에서는 불러오지 않는다. 켜면 개인정보 처리방침에 한 줄이 저절로 붙는다.
 */
export const CF_BEACON_TOKEN = "";
