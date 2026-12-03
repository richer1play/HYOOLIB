// 작은 효과음: 타이머 종소리, 연필 소리(필사), 사진 찍는 소리. 음원 파일 없이 브라우저에서 바로 합성한다.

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

/** 다른 앱·잠금 화면에 갔다 온 뒤 멈춘(suspended·interrupted) 소리를 다시 켠다 */
function ready(): AudioContext | null {
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}

export function chime() {
  const ctx = ready();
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

/** 연필로 한 줄 긋는 소리 (매번 조금씩 다르게) */
export function pencil() {
  const ctx = ready();
  if (!ctx) return;
  const c = ctx;
  const now = c.currentTime;
  const strokes = 3 + Math.floor(Math.random() * 2);
  for (let i = 0; i < strokes; i++) {
    const t = now + i * 0.07 + Math.random() * 0.02;
    const src = c.createBufferSource();
    src.buffer = noise(c);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.2;
    bp.frequency.value = 3200 + Math.random() * 1600;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    src.connect(bp).connect(g).connect(c.destination);
    src.start(t, Math.random() * 0.3);
    src.stop(t + 0.07);
  }
}

/** 찰칵 */
export function shutter() {
  const ctx = ready();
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
