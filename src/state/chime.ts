// 작은 효과음: 타이머 종소리, 책장 넘기는 소리, 사진 찍는 소리. 음원 파일 없이 브라우저에서 바로 합성한다.

let ctx: AudioContext | null = null;

/** 사용자가 버튼을 누를 때 한 번 불러서 소리를 낼 수 있게 준비 */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function chime() {
  if (!ctx) return;
  const now = ctx.currentTime;
  [659.25, 987.77].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = now + i * 0.18;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 1.7);
  });
}

let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** 종이가 스치며 넘어가는 소리 (매번 조금씩 다르게) */
export function paperFlip() {
  if (!ctx) return;
  const c = ctx;
  const now = c.currentTime;
  const v = 0.85 + Math.random() * 0.3;
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 0.7;
  bp.frequency.setValueAtTime(900 * v, now);
  bp.frequency.exponentialRampToValueAtTime(4200 * v, now + 0.2);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.1, now + 0.04);
  g.gain.exponentialRampToValueAtTime(0.035, now + 0.14);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  src.connect(bp).connect(g).connect(c.destination);
  src.start(now, Math.random() * 0.1);
  src.stop(now + 0.32);
  // 마지막에 종이가 내려앉는 작은 소리
  const thump = c.createBufferSource();
  thump.buffer = noise(c);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 500;
  const g2 = c.createGain();
  const t = now + 0.22;
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  thump.connect(lp).connect(g2).connect(c.destination);
  thump.start(t);
  thump.stop(t + 0.1);
}

/** 찰칵 */
export function shutter() {
  if (!ctx) return;
  const c = ctx;
  const now = c.currentTime;
  [0, 0.07].forEach((d, i) => {
    const src = c.createBufferSource();
    src.buffer = noise(c);
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = i ? 1800 : 2600;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now + d);
    g.gain.exponentialRampToValueAtTime(0.12, now + d + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.05);
    src.connect(hp).connect(g).connect(c.destination);
    src.start(now + d);
    src.stop(now + d + 0.06);
  });
}
