// 휴앤서관 라디오: 브라우저에서 바로 작곡·연주하는 chill lofi.
// 음원 파일이 없어 저작권 걱정이 없고, 내려받을 것도 없다. 같은 곡도 연주할 때마다 조금씩 다르다.
//
// 곡(SONGS) 8개: 곡마다 빠르기·스윙·조·화음 진행·건반 악기·멜로디 악기·드럼이 다르다.
// 한 곡은 약 3분, 끝나면 무작위로 다음 곡 (방금 들은 두 곡은 피함). '다른 곡'으로 바로 넘길 수도 있다.
// 모든 곡 공통: 재즈 7·9화음, 베이스, LP 지지직, 테이프 늘어짐(음정 흔들림), 먹먹한 고음, 킥에 맞춰 숨 쉬는 건반.
// LofiEngine 은 시각만 받아 한 마디씩 예약하므로, 실시간(AudioContext)과 미리듣기 파일(OfflineAudioContext) 둘 다 된다.

type Quality = "maj9" | "m9" | "dom9" | "m7";
const SHAPES: Record<Quality, number[]> = {
  maj9: [4, 7, 11, 14], // 루트 없는 보이싱 (베이스가 루트)
  m9: [3, 7, 10, 14],
  dom9: [4, 10, 14, 21],
  m7: [3, 7, 10, 15],
};
/** [키 기준 반음, 화음 성질] × 4마디 */
const PROGRESSIONS: [number, Quality][][] = [
  [[2, "m9"], [7, "dom9"], [0, "maj9"], [9, "m9"]], // 0 ii V I vi
  [[5, "maj9"], [4, "m7"], [2, "m9"], [0, "maj9"]], // 1 IV iii ii I
  [[9, "m9"], [5, "maj9"], [0, "maj9"], [7, "dom9"]], // 2 vi IV I V
  [[0, "maj9"], [9, "m9"], [2, "m9"], [7, "dom9"]], // 3 I vi ii V
  [[5, "maj9"], [7, "dom9"], [4, "m7"], [9, "m9"]], // 4 IV V iii vi
  [[0, "m9"], [5, "m9"], [10, "dom9"], [3, "maj9"]], // 5 i iv VII III (단조)
  [[0, "maj9"], [4, "m7"], [9, "m9"], [5, "maj9"]], // 6 I iii vi IV
  [[2, "m9"], [7, "dom9"], [4, "m7"], [9, "m9"]], // 7 ii V iii vi
  [[0, "m9"], [8, "maj9"], [3, "maj9"], [10, "dom9"]], // 8 i VI III VII (단조)
  [[5, "maj9"], [5, "m9"], [0, "maj9"], [0, "maj9"]], // 9 IV iv I (아련하게)
];
const PENTA = [0, 2, 4, 7, 9];

type KeysKind = "ep" | "piano" | "vibes" | "pad" | "pluck";
type LeadKind = "tri" | "bell" | "flute";
type DrumKind = "swing" | "boom" | "brush" | "half" | "none";

export interface Song {
  title: string;
  bpm: number;
  swing: number; // 8분음표 뒤쪽을 얼마나 늦게 (0.5 = 곧게)
  keys: number[]; // 조 (MIDI)
  progs: number[]; // PROGRESSIONS 번호
  inst: KeysKind;
  lead: LeadKind;
  leadChance: number; // 반 마디마다 멜로디가 나올 확률
  drums: DrumKind;
  tone: number; // 먹먹함 (저역 통과 Hz)
  longBass?: boolean; // 베이스를 길게 한 번만
}

export const SONGS: Song[] = [
  { title: "창가의 오후", bpm: 74, swing: 0.6, keys: [53, 55, 51, 50, 56], progs: [0, 1, 2, 3, 4], inst: "ep", lead: "tri", leadChance: 0.35, drums: "swing", tone: 2600 },
  { title: "빗방울 편지", bpm: 68, swing: 0.62, keys: [50, 52, 57], progs: [5, 8, 9], inst: "piano", lead: "bell", leadChance: 0.25, drums: "brush", tone: 2200 },
  { title: "새벽 서가", bpm: 60, swing: 0.5, keys: [52, 53, 55], progs: [1, 6, 9], inst: "pad", lead: "bell", leadChance: 0.3, drums: "none", tone: 1900, longBass: true },
  { title: "따뜻한 보리차", bpm: 84, swing: 0.56, keys: [55, 57, 53], progs: [0, 3, 6], inst: "pluck", lead: "flute", leadChance: 0.3, drums: "boom", tone: 2800 },
  { title: "책장 넘기는 밤", bpm: 70, swing: 0.64, keys: [51, 56, 49], progs: [0, 2, 7], inst: "vibes", lead: "tri", leadChance: 0.3, drums: "swing", tone: 2400 },
  { title: "고양이 낮잠", bpm: 78, swing: 0.58, keys: [55, 60, 53], progs: [1, 3, 9], inst: "ep", lead: "bell", leadChance: 0.45, drums: "half", tone: 3000 },
  { title: "첫눈 오는 창", bpm: 64, swing: 0.6, keys: [50, 57, 52], progs: [5, 8, 9], inst: "piano", lead: "flute", leadChance: 0.25, drums: "half", tone: 2000 },
  { title: "필사하는 손", bpm: 76, swing: 0.55, keys: [53, 58, 51], progs: [2, 4, 7], inst: "ep", lead: "flute", leadChance: 0.4, drums: "boom", tone: 2600 },
];
/** 한 곡의 길이 (초, 대략) */
const SONG_SEC = 170;

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class LofiEngine {
  private keysBus: GainNode;
  private drumBus: GainNode;
  private bassBus: GainNode;
  private leadBus: GainNode;
  private tone: BiquadFilterNode;
  private delay: DelayNode;
  private wow: GainNode; // 테이프 늘어짐 (cents)
  private noise: AudioBuffer;
  private rand: () => number;
  /** 지금 곡 (SONGS 번호) */
  song = 0;
  private recent: number[] = [];
  private bar = 0; // 곡 안에서 몇 번째 마디
  private bars = 48; // 이 곡은 몇 마디
  private beat = 60 / 74;
  private key = 53;
  private prog = PROGRESSIONS[0];
  private skipping = false;
  /** 새 곡이 시작될 때 (곡 번호, 들리기 시작하는 시각) */
  onSong: ((i: number, at: number) => void) | null = null;

  constructor(
    private ctx: BaseAudioContext,
    out: AudioNode,
    seed = Math.floor(Math.random() * 1e9),
    first?: number,
  ) {
    this.rand = rng(seed);
    // 흰 잡음 2초 (드럼·지지직·숨소리용)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // 믹스 → 먹먹하게(저역 통과) → 살짝 찌그러짐(따뜻함) → 압축 → 출력
    const mix = ctx.createGain();
    mix.gain.value = 0.9;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 2600;
    this.tone.Q.value = 0.5;
    const warm = ctx.createWaveShaper();
    warm.curve = softClip();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    mix.connect(this.tone).connect(warm).connect(comp).connect(out);

    const bus = (gain: number) => {
      const g = ctx.createGain();
      g.gain.value = gain;
      g.connect(mix);
      return g;
    };
    this.keysBus = bus(0.32);
    this.bassBus = bus(0.42);
    this.drumBus = bus(0.5);
    this.leadBus = bus(0.16);

    // 멜로디 잔향 (점8분 딜레이, 곡마다 빠르기에 맞춤)
    this.delay = ctx.createDelay(2);
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const dlp = ctx.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 1800;
    this.leadBus.connect(this.delay).connect(dlp).connect(fb).connect(this.delay);
    dlp.connect(mix);

    // 테이프 늘어짐: 0.35Hz 로 ±7 cents
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.35;
    this.wow = ctx.createGain();
    this.wow.gain.value = 7;
    lfo.connect(this.wow);
    lfo.start();

    // LP 지지직: 드문드문 '틱' + 아주 작은 쉭 소리, 4초 반복
    const crackle = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const c = crackle.getChannelData(0);
    const r = rng(seed + 7);
    for (let i = 0; i < c.length; i++) c[i] = (r() * 2 - 1) * 0.012;
    for (let k = 0; k < 70; k++) {
      const at = Math.floor(r() * (c.length - 200));
      const amp = 0.15 + r() * 0.5;
      for (let j = 0; j < 60; j++) c[at + j] += (r() * 2 - 1) * amp * Math.exp(-j / 12);
    }
    const crk = ctx.createBufferSource();
    crk.buffer = crackle;
    crk.loop = true;
    const crkF = ctx.createBiquadFilter();
    crkF.type = "bandpass";
    crkF.frequency.value = 3000;
    crkF.Q.value = 0.6;
    const crkG = ctx.createGain();
    crkG.gain.value = 0.22;
    crk.connect(crkF).connect(crkG).connect(out);
    crk.start();

    this.startSong(first ?? Math.floor(this.rand() * SONGS.length), 0);
  }

  /** 지금 곡 정보 */
  get current(): Song {
    return SONGS[this.song];
  }

  /** 다음 마디부터 다른 곡 (무작위) */
  skip() {
    this.skipping = true;
  }

  private startSong(i: number, t: number) {
    this.song = i;
    this.recent = [i, ...this.recent].slice(0, 2);
    const s = SONGS[i];
    this.beat = 60 / s.bpm;
    this.bar = 0;
    this.bars = Math.max(32, Math.round(SONG_SEC / (this.beat * 4) / 8) * 8);
    this.key = s.keys[Math.floor(this.rand() * s.keys.length)];
    this.prog = PROGRESSIONS[s.progs[0]];
    this.tone.frequency.setTargetAtTime(s.tone, t, 0.5);
    this.delay.delayTime.setValueAtTime(this.beat * 0.75, t);
    this.onSong?.(i, t);
  }

  /** 다음 곡: 방금 들은 두 곡은 빼고 무작위 */
  private pickNext(): number {
    const pool = SONGS.map((_, i) => i).filter((i) => !this.recent.includes(i));
    return pool[Math.floor(this.rand() * pool.length)];
  }

  /** 다음 마디를 시각 t 부터 예약하고, 그 마디의 길이(초)를 돌려준다 */
  next(t: number): number {
    if (this.skipping || this.bar >= this.bars) {
      this.skipping = false;
      this.startSong(this.pickNext(), t);
    }
    const s = SONGS[this.song];
    const B = this.beat;
    const bar = this.bar++;
    const r = this.rand;
    const sw = (s.swing - 0.5) * B; // 뒤쪽 8분음표가 늦는 정도
    if (bar % 16 === 0) {
      this.prog = PROGRESSIONS[s.progs[Math.floor(r() * s.progs.length)]];
      if (bar % 32 === 0 && bar > 0) this.key = s.keys[Math.floor(r() * s.keys.length)];
    }
    const last = bar === this.bars - 1; // 곡의 마지막 마디: 첫 화음을 길게 울리고 끝
    const [deg, q] = last ? this.prog[0] : this.prog[bar % 4];
    const root = this.key + deg;
    const intro = bar < 2; // 처음 두 마디는 건반만
    const breakBar = bar % 16 >= 14 && bar % 32 >= 16; // 가끔 드럼 쉬기

    // 건반: 마디 첫 박 + 가끔 2박 뒤에 다시 (패드는 한 마디 내내)
    const voicing = SHAPES[q].map((iv) => fitRange(root + iv, 57, 77));
    const hold = last ? B * 4 : s.inst === "pad" ? B * 4.2 : B * 2.6;
    const strum = s.inst === "pluck" ? 0.028 : 0.012;
    voicing.forEach((m, i) => this.keys(s.inst, mtof(m), t + i * strum, hold, 0.5 + r() * 0.15));
    if (last) return B * 4 + B; // 끝 화음이 사라질 한 박을 더 쉰다
    if (s.inst !== "pad" && r() < 0.55) {
      const at = t + B * 2.5 + sw;
      voicing.slice(0, 3).forEach((m, i) => this.keys(s.inst, mtof(m), at + i * strum * 0.8, B * 1.2, 0.32));
    }
    if (intro) return B * 4;

    // 베이스
    const bassRoot = fitRange(root, 36, 47);
    if (s.longBass) this.bass(mtof(bassRoot), t, B * 3.6, 0.8);
    else {
      this.bass(mtof(bassRoot), t, B * 1.6);
      this.bass(mtof(r() < 0.3 ? bassRoot + 7 : bassRoot), t + B * 1.5 + sw, B * 0.9, 0.7);
      this.bass(mtof(bassRoot), t + B * 2.5 + sw, B * 1.3, 0.85);
    }

    if (!breakBar && s.drums !== "none") {
      this.drums(s.drums, t, B, sw);
      // 킥에 맞춰 건반이 숨 쉬듯
      for (const k of s.drums === "half" ? [0] : [0, 2]) {
        const kt = t + k * B;
        this.keysBus.gain.setValueAtTime(0.2, kt);
        this.keysBus.gain.linearRampToValueAtTime(0.32, kt + B * 0.6);
      }
    }

    // 멜로디: 반 마디마다 짧은 펜타토닉 구절
    for (const half of [0, 1]) {
      if (r() > s.leadChance) continue;
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const pc = PENTA[Math.floor(r() * PENTA.length)];
        const m = fitRange(this.key + pc + 12, 69, 84);
        const at = t + half * B * 2 + i * (B / 2) + (i % 2 ? sw : 0);
        this.lead(s.lead, mtof(m), at, B * 0.7);
      }
    }
    return B * 4;
  }

  private drums(kind: DrumKind, t: number, B: number, sw: number) {
    const r = this.rand;
    if (kind === "swing") {
      // 킥 1·3박(+가끔 엇박), 스네어 2·4박, 하이햇 8분(스윙)
      this.kick(t);
      this.kick(t + B * 2);
      if (r() < 0.4) this.kick(t + B * 2.5 + sw);
      this.snare(t + B);
      this.snare(t + B * 3);
      for (let i = 0; i < 8; i++) if (r() < 0.9) this.hat(t + (i * B) / 2 + (i % 2 ? sw : 0), i % 2 ? 0.5 : 0.8);
    } else if (kind === "boom") {
      // 붐뱁: 킥 1·(2박 뒤)·3박, 단단한 스네어 2·4박, 하이햇 8분 + 가끔 열린 햇
      this.kick(t);
      if (r() < 0.6) this.kick(t + B * 1.5 + sw, 0.7);
      this.kick(t + B * 2);
      this.snare(t + B, 1.2);
      this.snare(t + B * 3, 1.2);
      for (let i = 0; i < 8; i++) this.hat(t + (i * B) / 2 + (i % 2 ? sw : 0), i % 2 ? 0.45 : 0.75);
      if (r() < 0.3) this.noiseHit(t + B * 3.5 + sw, 0.22, "highpass", 6500, 0.05);
    } else if (kind === "brush") {
      // 브러시: 부드러운 킥, 쓸어내는 스네어, 박마다 쉭
      this.kick(t, 0.5);
      this.kick(t + B * 2, 0.45);
      for (let i = 0; i < 4; i++) this.noiseHit(t + i * B, B * 0.8, "lowpass", 3200, 0.03);
      this.noiseHit(t + B, 0.3, "bandpass", 2400, 0.13, 0.5);
      this.noiseHit(t + B * 3, 0.3, "bandpass", 2400, 0.13, 0.5);
      for (let i = 0; i < 4; i++) this.noiseHit(t + i * B + B * 0.5 + sw, 0.12, "highpass", 5000, 0.03);
    } else if (kind === "half") {
      // 하프타임: 킥 1박, 스네어 3박, 하이햇 4분
      this.kick(t);
      if (r() < 0.35) this.kick(t + B * 1.5 + sw, 0.6);
      this.snare(t + B * 2, 0.9);
      for (let i = 0; i < 4; i++) this.hat(t + i * B, i % 2 ? 0.5 : 0.7);
    }
  }

  // ── 악기 ──

  private osc(type: OscillatorType, freq: number, t: number, stop: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    this.wow.connect(o.detune);
    o.start(t);
    o.stop(stop);
    return o;
  }

  /** 소리 크기 모양: 올라감 → 줄어듦 → 버팀 → 사라짐 (시각이 뒤바뀌어 '툭' 끊기지 않게 정리) */
  private env(t: number, peak: number, attack: number, sustainAt: number, sustain: number, holdTo: number, end: number) {
    holdTo = Math.max(holdTo, sustainAt);
    end = Math.max(end, holdTo + 0.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0002), sustainAt);
    g.gain.setValueAtTime(Math.max(sustain, 0.0002), holdTo);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    return g;
  }

  private keys(kind: KeysKind, freq: number, t: number, dur: number, vel: number) {
    if (kind === "ep") return this.ep(freq, t, dur, vel);
    if (kind === "piano") return this.piano(freq, t, dur, vel);
    if (kind === "vibes") return this.vibes(freq, t, dur, vel);
    if (kind === "pad") return this.pad(freq, t, dur, vel);
    return this.pluck(freq, t, dur, vel);
  }

  /** 로즈 전자피아노: 사인 반송파 + 사인 변조(FM), 변조 깊이가 줄며 둥근 소리 */
  private ep(freq: number, t: number, dur: number, vel: number) {
    const end = t + dur + 0.8;
    const car = this.osc("sine", freq, t, end);
    const mod = this.osc("sine", freq, t, end);
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(freq * 1.4, t);
    depth.gain.exponentialRampToValueAtTime(freq * 0.15, t + 1.2);
    mod.connect(depth).connect(car.frequency);
    car.connect(this.env(t, vel * 0.25, 0.01, t + 1.2, vel * 0.09, t + dur, end)).connect(this.keysBus);
  }

  /** 낡은 업라이트 피아노: 세모파 + 배음, 점점 어두워지며 빨리 잦아듦 */
  private piano(freq: number, t: number, dur: number, vel: number) {
    const end = t + Math.min(dur, B_MAX) + 0.7;
    const o = this.osc("triangle", freq, t, end);
    const o2 = this.osc("sine", freq * 2.002, t, t + 1);
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(Math.min(freq * 7, 5000), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.6, 300), t + 1.4);
    o.connect(f).connect(this.env(t, vel * 0.32, 0.004, t + 1.5, vel * 0.04, t + Math.min(dur, B_MAX), end)).connect(this.keysBus);
    o2.connect(this.env(t, vel * 0.06, 0.004, t + 0.6, 0.0004, t + 0.6, t + 0.9)).connect(this.keysBus);
  }

  /** 비브라폰: 사인 + 쇳소리 같은 짧은 변조, 떨림(트레몰로) */
  private vibes(freq: number, t: number, dur: number, vel: number) {
    const end = t + dur + 1.2;
    const car = this.osc("sine", freq, t, end);
    const mod = this.osc("sine", freq * 4, t, t + 0.4);
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(freq * 0.9, t);
    depth.gain.exponentialRampToValueAtTime(1, t + 0.35);
    mod.connect(depth).connect(car.frequency);
    const trem = this.ctx.createGain();
    trem.gain.value = 1;
    const lfo = this.osc("sine", 4.6, t, end);
    const lg = this.ctx.createGain();
    lg.gain.value = 0.28;
    lfo.connect(lg).connect(trem.gain);
    car.connect(trem).connect(this.env(t, vel * 0.22, 0.004, t + 1.8, vel * 0.05, t + dur, end)).connect(this.keysBus);
  }

  /** 패드: 살짝 어긋난 톱니파 둘을 어둡게 걸러 천천히 부풀었다 사라짐 */
  private pad(freq: number, t: number, dur: number, vel: number) {
    const end = t + dur + 1.4;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = Math.min(freq * 3, 1400);
    f.Q.value = 0.3;
    for (const cents of [-7, 7]) {
      const o = this.osc("sawtooth", freq, t, end);
      o.detune.value = cents;
      o.connect(f);
    }
    f.connect(this.env(t, vel * 0.09, dur * 0.35, t + dur, vel * 0.07, t + dur, end)).connect(this.keysBus);
  }

  /** 뜯는 기타 느낌: 톱니파를 빠르게 닫히는 필터로 */
  private pluck(freq: number, t: number, dur: number, vel: number) {
    const end = t + Math.min(dur, 1.6) + 0.3;
    const o = this.osc("sawtooth", freq, t, end);
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 350), t + 0.28);
    o.connect(f).connect(this.env(t, vel * 0.2, 0.003, t + 0.9, vel * 0.03, t + Math.min(dur, 1.6), end)).connect(this.keysBus);
  }

  private bass(freq: number, t: number, dur: number, vel = 1) {
    const end = t + dur + 0.15;
    const o = this.osc("triangle", freq, t, end);
    const o2 = this.osc("sine", freq, t, end);
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 380;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5 * vel, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.25 * vel, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(f);
    o2.connect(f);
    f.connect(g).connect(this.bassBus);
  }

  private kick(t: number, vol = 0.9) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.4);
  }

  private noiseHit(t: number, len: number, type: BiquadFilterType, freq: number, vol: number, q = 0.8, bus?: AudioNode) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(bus ?? this.drumBus);
    s.start(t, this.rand() * 1.5);
    s.stop(t + len + 0.02);
  }

  private snare(t: number, vol = 1) {
    this.noiseHit(t, 0.2, "bandpass", 1700, 0.35 * vol);
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.12);
  }

  private hat(t: number, vel: number) {
    this.noiseHit(t, 0.045, "highpass", 7000, 0.09 * vel, 0.5);
  }

  private lead(kind: LeadKind, freq: number, t: number, dur: number) {
    if (kind === "bell") {
      // 오르골·실로폰 같은 종소리: 3.5배 변조가 빨리 사라짐
      const end = t + 1.4;
      const car = this.osc("sine", freq, t, end);
      const mod = this.osc("sine", freq * 3.5, t, t + 0.6);
      const depth = this.ctx.createGain();
      depth.gain.setValueAtTime(freq * 2, t);
      depth.gain.exponentialRampToValueAtTime(1, t + 0.5);
      mod.connect(depth).connect(car.frequency);
      car.connect(this.env(t, 0.42, 0.003, t + 1.2, 0.0005, t + 1.2, end)).connect(this.leadBus);
      return;
    }
    const flute = kind === "flute";
    const end = t + dur + (flute ? 0.25 : 0.3);
    const o = this.osc(flute ? "sine" : "triangle", freq, t, end);
    const vib = this.ctx.createOscillator();
    vib.frequency.value = 5;
    const vg = this.ctx.createGain();
    vg.gain.value = flute ? 9 : 6;
    vib.connect(vg).connect(o.detune);
    vib.start(t);
    vib.stop(end);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(flute ? 0.6 : 0.5, t + (flute ? 0.07 : 0.03));
    if (flute) g.gain.setValueAtTime(0.5, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g).connect(this.leadBus);
    if (flute) this.noiseHit(t, dur * 0.6, "bandpass", Math.min(freq * 2, 6000), 0.025, 2, this.leadBus); // 숨소리
  }
}

/** 피아노 한 음이 울리는 최대 길이 (초) */
const B_MAX = 2.4;

function fitRange(m: number, lo: number, hi: number) {
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return m;
}

function softClip() {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.4) / Math.tanh(1.4);
  }
  return curve;
}

// ── 실시간 재생 ─────────────────────────────────────

/** 빗소리: 걸러낸 잡음 + 드문드문 빗방울 */
function rainBuffer(ctx: BaseAudioContext) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; // 낮은 쪽으로 기운 잡음
    d[i] = last * 3;
  }
  for (let k = 0; k < 400; k++) {
    const at = Math.floor(Math.random() * (d.length - 100));
    const amp = 0.05 + Math.random() * 0.15;
    for (let j = 0; j < 40; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 6);
  }
  return buf;
}

export class LofiPlayer {
  playing = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: LofiEngine | null = null;
  private timer = 0;
  private nextBarAt = 0;
  /** 지금 들리는 곡 이름 (아직 안 틀었으면 "") */
  title = "";
  /** 곡이 바뀌어 들리기 시작할 때 */
  onSong: ((title: string) => void) | null = null;
  private volume = 0.6;
  private rainGain: GainNode | null = null;
  private rainWanted = false;

  /** 사용자가 버튼을 눌렀을 때 불러야 소리가 난다 (브라우저 정책) */
  async play() {
    if (this.playing) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      // 아이폰: 다른 앱·전화·잠금 화면에서 돌아오면 소리가 멈춘 채(interrupted) "켜짐"으로 남는다 → 돌아올 때·다음 터치 때 다시 켬
      const ctx = this.ctx;
      const wake = () => this.playing && ctx.state !== "running" && void ctx.resume().catch(() => {});
      document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && wake());
      addEventListener("pointerdown", wake, { passive: true });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      this.engine = new LofiEngine(this.ctx, this.master);
      this.engine.onSong = (i, at) => {
        const show = () => {
          this.title = SONGS[i].title;
          this.onSong?.(this.title);
        };
        const wait = this.ctx ? (at - this.ctx.currentTime) * 1000 : 0;
        if (wait > 30) window.setTimeout(show, wait);
        else show();
      };
      this.title = this.engine.current.title;
      // 빗소리 (창밖에 비 올 때만 켜짐)
      const rain = this.ctx.createBufferSource();
      rain.buffer = rainBuffer(this.ctx);
      rain.loop = true;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 400;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rain.connect(hp).connect(this.rainGain).connect(this.ctx.destination);
      rain.start();
    }
    await this.ctx.resume();
    this.playing = true;
    const now = this.ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setValueAtTime(this.master!.gain.value, now);
    this.master!.gain.linearRampToValueAtTime(this.volume, now + 1.5);
    this.nextBarAt = now + 0.1;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 100);
    this.applyRain();
  }

  pause() {
    if (!this.playing || !this.ctx || !this.master) return;
    this.playing = false;
    clearInterval(this.timer);
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.6);
    this.applyRain();
    const ctx = this.ctx;
    window.setTimeout(() => !this.playing && ctx.suspend(), 700);
  }

  /** 다른 곡으로 (무작위). 꺼져 있으면 새 곡으로 켠다. 이미 예약된 1~2초는 소리를 줄여 넘긴다 */
  async nextSong() {
    if (!this.engine || !this.ctx || !this.master) return this.play();
    this.engine.skip();
    if (!this.playing) return this.play();
    const now = this.ctx.currentTime;
    const g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + 0.4);
    const at = Math.max(this.nextBarAt, now + 0.5);
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(this.volume, at + 0.6);
  }

  /** 켜져 있으면 끄고, 꺼져 있으면 켠다 (켜질 때까지 기다림) */
  async toggle() {
    if (this.playing) this.pause();
    else await this.play();
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.playing && this.ctx && this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
  }

  getVolume() {
    return this.volume;
  }

  /** 창밖에 비가 오는지 (scene 이 알려 줌). 음악이 켜져 있을 때만 들린다 */
  setRain(on: boolean) {
    if (on === this.rainWanted) return;
    this.rainWanted = on;
    this.applyRain();
  }

  private applyRain() {
    if (!this.ctx || !this.rainGain) return;
    const target = this.playing && this.rainWanted ? 0.35 * this.volume : 0;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 1.5);
  }

  private tick() {
    if (!this.ctx || !this.engine) return;
    // 다른 탭을 보면 브라우저가 타이머를 1초 이상 늦추므로 넉넉히 미리 예약하고,
    // 그래도 늦었으면 밀린 마디를 한꺼번에 몰아 치지 않고 건너뛴다
    if (this.nextBarAt < this.ctx.currentTime) this.nextBarAt = this.ctx.currentTime + 0.05;
    while (this.nextBarAt < this.ctx.currentTime + 2) this.nextBarAt += this.engine.next(this.nextBarAt);
  }
}

// ── 미리듣기 파일 (개발용) ───────────────────────────

/** 초 단위 길이만큼 미리 연주해서 WAV(모노 16bit) 바이트로 (song: SONGS 번호, 없으면 무작위) */
export async function renderPreviewWav(seconds: number, seed = 20261130, song?: number): Promise<Uint8Array> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(1, sr * seconds, sr);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);
  const engine = new LofiEngine(ctx, master, seed, song);
  for (let t = 0.05; t < seconds; ) t += engine.next(t);
  const out = await ctx.startRendering();
  const pcm = out.getChannelData(0);
  const fadeLen = sr * 2;
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const fade = Math.min(1, i / (sr * 0.5), (pcm.length - i) / fadeLen);
    const s = Math.max(-1, Math.min(1, pcm[i] * fade));
    v.setInt16(44 + i * 2, s * 32767, true);
  }
  return bytes;
}
