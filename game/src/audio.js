// Procedural sound for Lantern Depths: no audio files, just
// small WebAudio voices. Steps are soft stone taps, a shard
// is a warm chime, the flare is a breath of noise, and the
// gate answers with a low bell. M toggles the whole garden.

let context = null;
let muted = false;

export function initAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  context = new AudioCtor();
}

export function toggleSound() {
  muted = !muted;
  return !muted;
}

function tone(freq, seconds, gain, type = 'sine', slideTo = null) {
  if (!context || muted) return;
  const now = context.currentTime;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(context.destination);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export function playStepTone(inSilt) {
  // A short, dull tap; silt swallows the top of the sound.
  tone(inSilt ? 92 : 138, 0.09, 0.045, 'triangle', 70);
}

export function playBumpTone() {
  tone(74, 0.12, 0.06, 'triangle', 58);
}

export function playShardChime() {
  tone(880, 0.5, 0.09);
  tone(1318, 0.65, 0.06);
  tone(1760, 0.8, 0.035);
}

export function playFlareWhoosh() {
  tone(320, 0.55, 0.1, 'sawtooth', 1180);
  tone(640, 0.5, 0.05, 'sine', 1560);
}

export function playWispSting() {
  tone(1180, 0.35, 0.08, 'sine', 420);
}

export function playGateBell() {
  tone(196, 1.6, 0.14);
  tone(294, 1.4, 0.09);
  tone(392, 1.2, 0.07);
  tone(587, 0.9, 0.045);
}
