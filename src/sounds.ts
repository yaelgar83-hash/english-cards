// Small game sounds made on the fly (no sound files to download).

let ctx: AudioContext | null = null;
const MUTE_KEY = 'ec.muted';

export function isMuted(): boolean {
  return localStorage.getItem(MUTE_KEY) === '1';
}

export function setMuted(m: boolean) {
  localStorage.setItem(MUTE_KEY, m ? '1' : '0');
}

/** Must first run inside a tap or click: phones only allow sound after one. */
export function unlockSound() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx?.state === 'suspended') ctx.resume();
}

function tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number) {
  if (!ctx || isMuted()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

export const sound = {
  shoot: () => tone('square', 900, 180, 0.14, 0.08),
  hit: () => {
    tone('triangle', 520, 1040, 0.12, 0.12);
    setTimeout(() => tone('triangle', 780, 1560, 0.14, 0.1), 90);
  },
  wrong: () => tone('sawtooth', 220, 90, 0.3, 0.1),
  lost: () => tone('sine', 400, 120, 0.5, 0.15),
};
