// All sounds are synthesized with Web Audio: no audio files to download, almost no CPU.

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = localStorage.getItem('fs-muted') === '1';

/** Must be called from a user gesture (iOS requirement). Safe to call repeatedly. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export const isMuted = () => muted;

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('fs-muted', m ? '1' : '0');
  if (ctx && master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.02);
}

export function buzz(ms: number | number[]) {
  if (!muted) navigator.vibrate?.(ms);
}

function ready(): Ctx | null {
  if (!ctx || !master || muted || ctx.state !== 'running') return null;
  return ctx;
}

interface ToneOpts {
  type?: OscillatorType;
  vol?: number;
  attack?: number;
  decay?: number;
  slideTo?: number;
  dest?: AudioNode;
}

function tone(c: Ctx, freq: number, t: number, o: ToneOpts = {}) {
  const { type = 'triangle', vol = 0.2, attack = 0.004, decay = 0.25, slideTo, dest = master! } = o;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + decay);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  osc.connect(g).connect(dest);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
}

function noise(c: Ctx, t: number, dur: number, o: { vol?: number; freq?: number; q?: number; type?: BiquadFilterType; dest?: AudioNode } = {}) {
  const { vol = 0.2, freq = 2000, q = 1, type = 'bandpass', dest = master! } = o;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

// ---------------------------------------------------------------------------
// Sound effects
// ---------------------------------------------------------------------------

export const sfx = {
  /** Button / pick up a piece */
  tap() {
    const c = ready();
    if (c) tone(c, 880, c.currentTime, { type: 'sine', vol: 0.12, decay: 0.06, slideTo: 1200 });
  },
  /** A piece is placed ("ポン") */
  place() {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, 520, t, { type: 'sine', vol: 0.3, decay: 0.12, slideTo: 1040 });
    tone(c, 1560, t + 0.02, { type: 'sine', vol: 0.06, decay: 0.08 });
  },
  /** 3-2-1 tick */
  tick(n: number) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    tone(c, n === 1 ? 784 : 587, t, { type: 'square', vol: 0.08, decay: 0.12 });
    // taiko hit
    tone(c, 140, t, { type: 'sine', vol: 0.5, decay: 0.3, slideTo: 60 });
  },
  /** Drumroll leading into the reveal */
  drumroll(seconds: number) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime;
    let t = t0;
    while (t < t0 + seconds) {
      const k = (t - t0) / seconds;
      noise(c, t, 0.06, { vol: 0.05 + 0.15 * k, freq: 900, q: 0.8 });
      t += 0.07 - 0.03 * k;
    }
  },
  /** Big reveal */
  fanfare() {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone(c, f, t + i * 0.09, { type: 'triangle', vol: 0.22, decay: 0.5 }));
    [1046.5, 1318.5, 1568].forEach((f) => tone(c, f, t + 0.36, { type: 'triangle', vol: 0.12, decay: 1.1 }));
    noise(c, t + 0.36, 1.2, { vol: 0.12, freq: 7000, type: 'highpass' });
    tone(c, 110, t + 0.36, { type: 'sine', vol: 0.5, decay: 0.5, slideTo: 50 });
  },
  /** Score landed: brighter chime for higher scores */
  score(percent: number) {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const notes = percent >= 75 ? [784, 988, 1175, 1568] : percent >= 40 ? [659, 784, 988] : [392, 370, 349];
    notes.forEach((f, i) => tone(c, f, t + i * 0.08, { type: 'triangle', vol: 0.16, decay: 0.35 }));
  },
  /** Pieces sliding to their correct places */
  whoosh() {
    const c = ready();
    if (!c) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + 0.5);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.connect(f).connect(g).connect(master!);
    src.start(t);
    src.stop(t + 0.65);
  },
};

// ---------------------------------------------------------------------------
// Background music: a light, festive koto-style loop on a Japanese pentatonic scale.
// ---------------------------------------------------------------------------

// D4 E4 G4 A4 B4 D5 E5
const SCALE = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25];
// 32 sixteenth-note steps; numbers are scale degrees, -1 is a rest.
const MELODY = [
  5, -1, 4, -1, 3, -1, 4, 5, 3, -1, 2, -1, 1, -1, -1, -1,
  2, -1, 3, -1, 4, -1, 3, 2, 1, -1, 0, -1, 1, -1, -1, -1,
];
const BASS = [0, -1, -1, -1, -1, -1, 0, -1, 2, -1, -1, -1, -1, -1, -1, -1];
const STEP = 60 / 100 / 4; // 100 bpm

let bgmTimer: number | null = null;
let bgmGain: GainNode | null = null;

export function startBgm() {
  if (bgmTimer !== null || !ctx || !master) return;
  const c = ctx;
  bgmGain = c.createGain();
  bgmGain.gain.value = 0.0001;
  bgmGain.gain.exponentialRampToValueAtTime(0.5, c.currentTime + 0.8);
  bgmGain.connect(master);
  const dest = bgmGain;
  let step = 0;
  let next = c.currentTime + 0.05;
  const schedule = () => {
    while (next < c.currentTime + 0.15) {
      const m = MELODY[step % MELODY.length];
      if (m >= 0) {
        // koto-ish pluck: triangle + soft octave
        tone(c, SCALE[m], next, { type: 'triangle', vol: 0.16, attack: 0.003, decay: 0.45, dest });
        tone(c, SCALE[m] * 2, next, { type: 'sine', vol: 0.04, attack: 0.003, decay: 0.2, dest });
      }
      const b = BASS[step % BASS.length];
      if (b >= 0) tone(c, SCALE[b] / 2, next, { type: 'sine', vol: 0.18, decay: 0.35, dest });
      if (step % 8 === 0) tone(c, 120, next, { type: 'sine', vol: 0.22, decay: 0.18, slideTo: 55, dest });
      if (step % 4 === 2) noise(c, next, 0.04, { vol: 0.03, freq: 6000, type: 'highpass', dest });
      step++;
      next += STEP;
    }
  };
  schedule();
  bgmTimer = window.setInterval(schedule, 40);
}

export function stopBgm() {
  if (bgmTimer !== null) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
  if (bgmGain && ctx) {
    const g = bgmGain;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    setTimeout(() => g.disconnect(), 600);
    bgmGain = null;
  }
}
