// Bütün sesler WebAudio ile üretilir; ses dosyası yok.
import { settings } from './settings.js';

// Ayarlardaki kanal başına ses düzeyi
const CH = { hit: 'volHit', killed: 'volHit', headkill: 'volHit', step: 'volStep', land: 'volStep' };
let gain = 1;
let ctx, master, noise;
const pos = { x: 0, y: 0, z: 0, yaw: 0 };

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = settings.vol;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14;
  master.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export const setVolume = (v = settings.vol) => { if (master) master.gain.value = v; };
export function listener(x, y, z, yaw) { Object.assign(pos, { x, y, z, yaw }); }

// at yoksa ses oyuncunun kendisindendir
function out(vol, at, range = 40) {
  vol *= gain;
  const g = ctx.createGain();
  if (!at) { g.gain.value = vol; g.connect(master); return g; }
  const dx = at.x - pos.x, dz = at.z - pos.z, d = Math.hypot(dx, dz);
  if (d > range * 1.6) return null;
  g.gain.value = vol / (1 + (d / (range * 0.22)) ** 1.5);
  const pan = ctx.createStereoPanner();
  pan.pan.value = d < 0.5 ? 0 : Math.max(-0.9, Math.min(0.9, (Math.cos(pos.yaw) * dx - Math.sin(pos.yaw) * dz) / d));
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000 / (1 + d / 14);
  g.connect(lp).connect(pan).connect(master);
  return g;
}
function burst(o, { t = 0, len, freq, q = 0.7, type = 'lowpass', vol = 1, to }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), T = ctx.currentTime + t;
  s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, T);
  if (to) f.frequency.exponentialRampToValueAtTime(to, T + len);
  g.gain.setValueAtTime(vol, T); g.gain.exponentialRampToValueAtTime(0.001, T + len);
  s.connect(f).connect(g).connect(o); s.start(T, Math.random() * 0.5, len + 0.02);
}
function tone(o, { t = 0, len, freq, to = freq, type = 'sine', vol = 1 }) {
  const s = ctx.createOscillator(), g = ctx.createGain(), T = ctx.currentTime + t;
  s.type = type; s.frequency.setValueAtTime(freq, T); s.frequency.exponentialRampToValueAtTime(to, T + len);
  g.gain.setValueAtTime(vol, T); g.gain.exponentialRampToValueAtTime(0.001, T + len);
  s.connect(g).connect(o); s.start(T); s.stop(T + len + 0.02);
}

// [tiz frekans, süre, gövde frekansı, şiddet]
const GUN = {
  glock: [3800, 0.13, 190, 0.5], usp: [1500, 0.1, 130, 0.25], deagle: [2600, 0.28, 110, 0.85], mp5: [3400, 0.12, 170, 0.45], p90: [4200, 0.1, 210, 0.42],
  nova: [1800, 0.35, 80, 0.95], galil: [3000, 0.18, 140, 0.6], famas: [3500, 0.16, 160, 0.58], ak47: [2300, 0.22, 105, 0.72], m4a1: [3200, 0.17, 145, 0.6], ssg: [2400, 0.4, 100, 0.85], awp: [1700, 0.65, 65, 1.1],
};
const FX = {
  shot(at, w) {
    const [f, len, body, v] = GUN[w] || GUN.glock, o = out(v, at, 70); if (!o) return;
    burst(o, { len: 0.03, freq: 7000, type: 'highpass', vol: 0.6 });
    burst(o, { len, freq: f, to: 300 }); burst(o, { len: len * 2.6, freq: 500, to: 120, vol: 0.4 });
    tone(o, { len: len * 0.7, freq: body * 2, to: body * 0.5, vol: 0.9 });
  },
  step(at) { const o = out(at ? 0.5 : 0.12, at, 22); if (o) { burst(o, { len: 0.07, freq: 700 + Math.random() * 300, to: 200 }); } },
  land(at) { const o = out(at ? 0.6 : 0.25, at, 22); if (o) burst(o, { len: 0.14, freq: 500, to: 100 }); },
  reload(at) { const o = out(0.35, at, 14); if (!o) return; for (const t of [0.15, 0.9, 1.5]) { burst(o, { t, len: 0.05, freq: 2500, type: 'bandpass', q: 3 }); tone(o, { t, len: 0.03, freq: 900, type: 'square', vol: 0.15 }); } },
  switch() { burst(out(0.2), { len: 0.08, freq: 1800, type: 'bandpass', q: 2 }); },
  empty() { tone(out(0.15), { len: 0.03, freq: 1400, type: 'square' }); },
  zoom() { tone(out(0.08), { len: 0.05, freq: 900, to: 1500, type: 'triangle' }); },
  hit(at, head) { const o = out(0.35); tone(o, { len: head ? 0.16 : 0.06, freq: head ? 2100 : 1100, to: head ? 1500 : 700, type: 'triangle' }); },
  killed() { const o = out(0.25); tone(o, { len: 0.1, freq: 660, type: 'triangle' }); tone(o, { t: 0.08, len: 0.18, freq: 990, type: 'triangle' }); },
  headkill() { const o = out(0.5); tone(o, { len: 0.35, freq: 2637, to: 2600, type: 'sine' }); tone(o, { len: 0.22, freq: 3951, type: 'triangle', vol: 0.5 }); burst(o, { len: 0.05, freq: 5200, type: 'bandpass', q: 4 }); },
  ui() { tone(out(0.06), { len: 0.03, freq: 1900, to: 1500, type: 'triangle' }); },
  hurt() { burst(out(0.5), { len: 0.12, freq: 420, to: 120 }); },
  knife(at) { const o = out(0.35, at, 14); if (o) burst(o, { len: 0.14, freq: 1200, to: 4200, type: 'bandpass', q: 1.5 }); },
  throw(at) { const o = out(0.25, at, 14); if (o) burst(o, { len: 0.18, freq: 700, to: 1700, type: 'bandpass' }); },
  bounce(at) { const o = out(0.3, at, 25); if (o) tone(o, { len: 0.06, freq: 1300 + Math.random() * 500, to: 700, type: 'triangle' }); },
  boom(at, big) { const o = out(big ? 2.4 : 1.4, at, big ? 200 : 90); if (!o) return; burst(o, { len: big ? 2.4 : 1.1, freq: 1400, to: 50 }); tone(o, { len: big ? 1.4 : 0.5, freq: 110, to: 28 }); },
  flash(at) { const o = out(1.1, at, 70); if (o) { burst(o, { len: 0.3, freq: 6000, to: 400 }); } },
  ring(_, d) { tone(out(0.12), { len: d, freq: 3300 }); },
  smoke(at) { const o = out(0.4, at, 30); if (o) burst(o, { len: 0.95, freq: 3500, to: 900, type: 'bandpass', q: 0.5 }); },
  beep(at) { const o = out(0.6, at, 45); if (o) tone(o, { len: 0.09, freq: 1750, type: 'square', vol: 0.4 }); },
  plant(at) { const o = out(0.35, at, 25); if (o) for (let i = 0; i < 6; i++) tone(o, { t: 0.3 + i * 0.4, len: 0.07, freq: 1200 + (i % 3) * 200, type: 'square', vol: 0.4 }); },
  defuse(at) { const o = out(0.45, at, 25); if (o) for (let i = 0; i < 4; i++) burst(o, { t: i * 0.25, len: 0.06, freq: 2400, type: 'bandpass', q: 4 }); },
  start() { const o = out(0.22); for (const [i, f] of [392, 523].entries()) tone(o, { t: i * 0.16, len: 0.3, freq: f, type: 'triangle' }); },
  win() { const o = out(0.22); for (const [i, f] of [392, 494, 587, 784].entries()) tone(o, { t: i * 0.13, len: 0.4, freq: f, type: 'triangle' }); },
  lose() { const o = out(0.22); for (const [i, f] of [392, 349, 294].entries()) tone(o, { t: i * 0.18, len: 0.45, freq: f, type: 'triangle' }); },
};
export function play(name, at, arg) { if (ctx?.state === 'running' && settings.vol > 0) { gain = settings[CH[name]] ?? 1; if (gain > 0) FX[name](at, arg); } }
