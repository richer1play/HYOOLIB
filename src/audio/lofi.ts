// 휴앤서관 라디오: 브라우저에서 바로 작곡·연주하는 chill lofi.
// 음원 파일이 없어 저작권 걱정이 없고, 내려받을 것도 없다. 같은 곡이 똑같이 반복되지 않는다.
//
// 구성: 74BPM, 재즈 7·9화음 진행(16마디마다 바뀜), 로즈 전자피아노(FM), 베이스, 드럼(스윙),
//       가끔 나오는 멜로디(+잔향), LP 지지직, 테이프 늘어짐(음정 흔들림), 먹먹한 고음, 킥에 맞춰 숨 쉬는 소리.
// LofiEngine 은 시각만 받아 한 마디씩 예약하므로, 실시간(AudioContext)과 미리듣기 파일(OfflineAudioContext) 둘 다 된다.

const BPM = 74;
const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
const SWING = 0.6; // 8분음표 뒤쪽을 살짝 늦게

type Quality = "maj9" | "m9" | "dom9" | "m7";
const SHAPES: Record<Quality, number[]> = {
  maj9: [4, 7, 11, 14], // 루트 없는 보이싱 (베이스가 루트)
  m9: [3, 7, 10, 14],
  dom9: [4, 10, 14, 21],
  m7: [3, 7, 10, 15],
};
/** [키 기준 반음, 화음 성질] × 4마디 */
const PROGRESSIONS: [number, Quality][][] = [
  [[2, "m9"], [7, "dom9"], [0, "maj9"], [9, "m9"]], // ii V I vi
  [[5, "maj9"], [4, "m7"], [2, "m9"], [0, "maj9"]], // IV iii ii I
  [[9, "m9"], [5, "maj9"], [0, "maj9"], [7, "dom9"]], // vi IV I V
  [[0, "maj9"], [9, "m9"], [2, "m9"], [7, "dom9"]], // I vi ii V
  [[5, "maj9"], [7, "dom9"], [4, "m7"], [9, "m9"]], // IV V iii vi
];
const KEYS = [53, 55, 51, 50, 56]; // F, G, Eb, D, Ab (MIDI)
const PENTA = [0, 2, 4, 7, 9];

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
  private wow: GainNode; // 테이프 늘어짐 (cents)
  private noise: AudioBuffer;
  private rand: () => number;
  private key = KEYS[0];
  private prog = PROGRESSIONS[0];

  constructor(
    private ctx: BaseAudioContext,
    out: AudioNode,
    seed = Math.floor(Math.random() * 1e9),
  ) {
    this.rand = rng(seed);
    // 흰 잡음 2초 (드럼·지지직용)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // 믹스 → 먹먹하게(저역 통과) → 살짝 찌그러짐(따뜻함) → 압축 → 출력
    const mix = ctx.createGain();
    mix.gain.value = 0.9;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    tone.Q.value = 0.5;
    const warm = ctx.createWaveShaper();
    warm.curve = softClip();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    mix.connect(tone).connect(warm).connect(comp).connect(out);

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

    // 멜로디 잔향 (점8분 딜레이)
    const delay = ctx.createDelay(2);
    delay.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const dlp = ctx.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 1800;
    this.leadBus.connect(delay).connect(dlp).connect(fb).connect(delay);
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
  }

  /** bar 번째 마디를 시각 t 부터 예약 */
  scheduleBar(bar: number, t: number) {
    const r = this.rand;
    if (bar % 16 === 0) {
      this.prog = PROGRESSIONS[Math.floor(r() * PROGRESSIONS.length)];
      if (bar % 32 === 0) this.key = KEYS[Math.floor(r() * KEYS.length)];
    }
    const [deg, q] = this.prog[bar % 4];
    const root = this.key + deg;
    const intro = bar < 2; // 처음 두 마디는 피아노만
    const breakBar = bar % 16 >= 14 && bar % 32 >= 16; // 가끔 드럼 쉬기

    // 피아노: 마디 첫 박 + 가끔 2박 뒤에 다시
    const voicing = SHAPES[q].map((iv) => fitRange(root + iv, 57, 77));
    voicing.forEach((m, i) => this.ep(mtof(m), t + i * 0.012, BEAT * 2.6, 0.5 + r() * 0.15));
    if (r() < 0.55) {
      const at = t + BEAT * (2.5 + (SWING - 0.5));
      voicing.slice(0, 3).forEach((m, i) => this.ep(mtof(m), at + i * 0.01, BEAT * 1.2, 0.32));
    }
    if (intro) return;

    // 베이스: 1박, 3박 앞(뒤쪽 8분), 가끔 5도
    const bassRoot = fitRange(root, 36, 47);
    this.bass(mtof(bassRoot), t, BEAT * 1.6);
    this.bass(mtof(r() < 0.3 ? bassRoot + 7 : bassRoot), t + BEAT * (1 + SWING), BEAT * 0.9, 0.7);
    this.bass(mtof(bassRoot), t + BEAT * 2.5 + BEAT * (SWING - 0.5), BEAT * 1.3, 0.85);

    if (!breakBar) {
      // 드럼: 킥 1·3박(+가끔 엇박), 스네어 2·4박, 하이햇 8분(스윙)
      this.kick(t);
      this.kick(t + BEAT * 2);
      if (r() < 0.4) this.kick(t + BEAT * (2 + SWING));
      this.snare(t + BEAT);
      this.snare(t + BEAT * 3);
      for (let i = 0; i < 8; i++) {
        const swing = i % 2 ? (SWING - 0.5) * BEAT : 0;
        if (r() < 0.9) this.hat(t + (i * BEAT) / 2 + swing, i % 2 ? 0.5 : 0.8);
      }
      // 킥에 맞춰 피아노가 숨 쉬듯
      for (const k of [0, 2]) {
        const kt = t + k * BEAT;
        this.keysBus.gain.setValueAtTime(0.2, kt);
        this.keysBus.gain.linearRampToValueAtTime(0.32, kt + BEAT * 0.6);
      }
    }

    // 멜로디: 반 마디마다 35% 확률로 짧은 펜타토닉 구절
    for (const half of [0, 1]) {
      if (r() > 0.35) continue;
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const pc = PENTA[Math.floor(r() * PENTA.length)];
        const m = fitRange(this.key + pc + 12, 69, 84);
        const at = t + half * BEAT * 2 + i * (BEAT / 2) + (i % 2 ? (SWING - 0.5) * BEAT : 0);
        this.lead(mtof(m), at, BEAT * 0.7);
      }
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

  /** 로즈 전자피아노: 사인 반송파 + 사인 변조(FM), 변조 깊이가 줄며 둥근 소리 */
  private ep(freq: number, t: number, dur: number, vel: number) {
    const end = t + dur + 0.8;
    const car = this.osc("sine", freq, t, end);
    const mod = this.osc("sine", freq, t, end);
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(freq * 1.4, t);
    depth.gain.exponentialRampToValueAtTime(freq * 0.15, t + 1.2);
    mod.connect(depth).connect(car.frequency);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vel * 0.25, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(vel * 0.09, t + 1.2);
    amp.gain.setValueAtTime(vel * 0.09, t + dur);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    car.connect(amp).connect(this.keysBus);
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

  private kick(t: number) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.4);
  }

  private noiseHit(t: number, len: number, type: BiquadFilterType, freq: number, vol: number, q = 0.8) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.drumBus);
    s.start(t, this.rand() * 1.5);
    s.stop(t + len + 0.02);
  }

  private snare(t: number) {
    this.noiseHit(t, 0.2, "bandpass", 1700, 0.35);
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.12);
  }

  private hat(t: number, vel: number) {
    this.noiseHit(t, 0.045, "highpass", 7000, 0.09 * vel, 0.5);
  }

  private lead(freq: number, t: number, dur: number) {
    const end = t + dur + 0.3;
    const o = this.osc("triangle", freq, t, end);
    const vib = this.ctx.createOscillator();
    vib.frequency.value = 5;
    const vg = this.ctx.createGain();
    vg.gain.value = 6;
    vib.connect(vg).connect(o.detune);
    vib.start(t);
    vib.stop(end);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g).connect(this.leadBus);
  }
}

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
  private bar = 0;
  private nextBarAt = 0;
  private volume = 0.6;
  private rainGain: GainNode | null = null;
  private rainWanted = false;

  /** 사용자가 버튼을 눌렀을 때 불러야 소리가 난다 (브라우저 정책) */
  async play() {
    if (this.playing) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      this.engine = new LofiEngine(this.ctx, this.master);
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
    this.bar = 0;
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
    while (this.nextBarAt < this.ctx.currentTime + 2) {
      this.engine.scheduleBar(this.bar++, this.nextBarAt);
      this.nextBarAt += BAR;
    }
  }
}

// ── 미리듣기 파일 (개발용) ───────────────────────────

/** 초 단위 길이만큼 미리 연주해서 WAV(모노 16bit) 바이트로 */
export async function renderPreviewWav(seconds: number, seed = 20261130): Promise<Uint8Array> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(1, sr * seconds, sr);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);
  const engine = new LofiEngine(ctx, master, seed);
  for (let bar = 0, t = 0.05; t < seconds; bar++, t += BAR) engine.scheduleBar(bar, t);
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
