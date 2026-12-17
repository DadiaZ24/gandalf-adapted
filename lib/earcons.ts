// Sons curtos que substituem pistas visuais. Gerados com Web Audio, sem ficheiros.
"use client";

type Earcon = "start" | "listening" | "correct" | "wrong" | "blocked" | "levelUp";

const PATTERNS: Record<Earcon, Array<[frequency: number, duration: number]>> = {
  start: [[523, 0.12], [659, 0.12]],
  listening: [[880, 0.08]],
  correct: [[523, 0.1], [659, 0.1], [784, 0.2]],
  wrong: [[330, 0.15], [262, 0.25]],
  blocked: [[196, 0.12], [196, 0.12], [196, 0.12]],
  levelUp: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]],
};

let context: AudioContext | null = null;

export function playEarcon(name: Earcon, volume = 0.2): void {
  if (typeof window === "undefined") return;
  context ??= new AudioContext();
  let time = context.currentTime;
  for (const [frequency, duration] of PATTERNS[name]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    oscillator.type = "sine";
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + duration);
    time += duration + 0.03;
  }
}
