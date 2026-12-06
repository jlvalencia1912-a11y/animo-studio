import type { AudioSound } from "../types";

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  harmonic?: number,
) {
  const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContext) return;

  const ctx = new AudioContext();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime);
  osc.connect(gain);
  osc.start();
  osc.stop(ctx.currentTime + duration);

  if (harmonic) {
    const osc2 = ctx.createOscillator();
    osc2.type = type;
    osc2.frequency.setValueAtTime(frequency * harmonic, ctx.currentTime);
    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(0, ctx.currentTime);
    gain2.gain.linearRampToValueAtTime(volume * 0.4, ctx.currentTime + 0.02);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration * 0.8);
    gain2.connect(ctx.destination);
    osc2.connect(gain2);
    osc2.start();
    osc2.stop(ctx.currentTime + duration);
  }

  setTimeout(() => ctx.close().catch(() => {}), duration * 1000 + 100);
}

function playBell(volume: number) {
  // Low-frequency sine with a harmonic to mimic a bell/chime
  playTone(220, 3, "sine", volume, 1.5);
  setTimeout(() => playTone(220, 3, "sine", volume * 0.7, 1.5), 150);
  setTimeout(() => playTone(220, 3, "sine", volume * 0.4, 1.5), 300);
}

function playChime(volume: number) {
  playTone(880, 2, "sine", volume, 2);
  setTimeout(() => playTone(1100, 2, "sine", volume * 0.7, 2), 100);
}

function playPiano(volume: number) {
  playTone(523.25, 1.5, "triangle", volume);
  setTimeout(() => playTone(659.25, 1.5, "triangle", volume * 0.8), 150);
  setTimeout(() => playTone(783.99, 2, "triangle", volume * 0.6), 300);
}

export function playNotificationSound(sound: AudioSound, volume: number) {
  if (sound === "silent" || volume <= 0) return;
  const safeVolume = Math.max(0, Math.min(1, volume));

  try {
    if (sound === "bell") playBell(safeVolume);
    else if (sound === "chime") playChime(safeVolume);
    else if (sound === "piano") playPiano(safeVolume);
  } catch {
    // Ignore audio context errors
  }
}
