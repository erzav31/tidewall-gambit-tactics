// Tidewall Gambit — tiny WebAudio synth: no audio files, every sound is two oscillators.
let ctx = null;
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  } catch { /* audio is decoration; never break the game for it */ }
}
export const sfx = {
  move: () => tone(320, 0.09, 'triangle', 0.05, 120),
  hit: () => { tone(180, 0.14, 'square', 0.07, -90); tone(720, 0.06, 'sawtooth', 0.03, -300); },
  kill: () => { tone(520, 0.16, 'square', 0.06, -380); setTimeout(() => tone(140, 0.25, 'triangle', 0.08, -60), 90); },
  ability: () => { tone(880, 0.12, 'sine', 0.06, 440); setTimeout(() => tone(1320, 0.14, 'sine', 0.05), 80); },
  heal: () => tone(660, 0.2, 'sine', 0.06, 330),
  tide: () => tone(90, 0.7, 'sawtooth', 0.05, 60),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.08), i * 140)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.32, 'triangle', 0.08), i * 170)),
};
