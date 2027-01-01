import type { Move } from "chess.js";

// Every sound is synthesised, so there are no audio files to load or license.

export type Sound = "move" | "capture" | "castle" | "check" | "end" | "correct" | "wrong";

/**
 * How struck wood rings: each mode is a multiple of the base pitch, its
 * loudness, and how many seconds it takes to fade. High modes die first, which
 * is what makes it a dry "tock" rather than a note.
 */
const WOOD_MODES = [
  [1, 1, 0.022],
  [2.57, 0.7, 0.014],
  [4.95, 0.45, 0.008],
  [8.1, 0.25, 0.004],
];

/** A wooden piece landing on the board. `snap` is how hard the first contact is. */
function knock(ctx: BaseAudioContext, at: number, pitch: number, volume: number, snap = 0.5) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * 0.14), rate);
  const samples = buffer.getChannelData(0);
  // No two knocks are quite alike; exact repeats sound mechanical.
  const base = pitch * (0.97 + Math.random() * 0.06);
  let noise = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    let value = 0;
    for (const [ratio, gain, fade] of WOOD_MODES) {
      value += gain * Math.sin(2 * Math.PI * base * ratio * t) * Math.exp(-t / fade);
    }
    noise += 0.45 * (Math.random() * 2 - 1 - noise); // softened, so it taps rather than hisses
    value += noise * snap * 3 * Math.exp(-t / 0.003);
    samples[i] = value * Math.min(1, t / 0.0004);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  for (let i = 0; i < samples.length; i++) samples[i] *= volume / peak;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(at);
}

function tone(
  ctx: BaseAudioContext,
  at: number,
  frequency: number,
  volume: number,
  length: number,
  type: OscillatorType = "triangle"
) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

export function schedule(ctx: BaseAudioContext, sound: Sound, at: number) {
  switch (sound) {
    case "move":
      return knock(ctx, at, 330, 0.55);
    case "capture":
      // The taken piece is clipped first, then the capturing one lands.
      knock(ctx, at, 620, 0.5, 1.2);
      return knock(ctx, at + 0.032, 360, 0.6, 0.9);
    case "castle":
      knock(ctx, at, 330, 0.5);
      return knock(ctx, at + 0.1, 370, 0.55);
    case "check":
      knock(ctx, at, 480, 0.55, 0.8);
      return knock(ctx, at + 0.07, 720, 0.45, 0.6);
    case "end":
      knock(ctx, at, 330, 0.5);
      return [523, 784].forEach((f, i) => tone(ctx, at + 0.12 + i * 0.13, f, 0.14, 0.5, "sine"));
    case "correct":
      knock(ctx, at, 330, 0.45);
      tone(ctx, at + 0.05, 587, 0.16, 0.16);
      return tone(ctx, at + 0.15, 880, 0.16, 0.3);
    case "wrong":
      tone(ctx, at, 220, 0.2, 0.14);
      return tone(ctx, at + 0.12, 165, 0.2, 0.24);
  }
}

let context: AudioContext | null = null;
let lastPlayed = 0;

/** Call it from a tap or key press: browsers block sound until one happens. */
export function play(sound: Sound) {
  // Dragging along the graph passes dozens of moves; don't rattle through them.
  const now = performance.now();
  if (now - lastPlayed < 70) return;
  lastPlayed = now;
  try {
    context ??= new AudioContext();
    const ctx = context;
    // iOS suspends audio when the page goes to the background.
    if (ctx.state === "running") schedule(ctx, sound, ctx.currentTime);
    else ctx.resume().then(() => schedule(ctx, sound, ctx.currentTime), () => {});
  } catch {
    // No audio support: the review works just as well in silence.
  }
}

export function soundFor(move: Move): Sound {
  if (move.san.endsWith("#")) return "end";
  if (move.san.endsWith("+")) return "check";
  if (move.san.startsWith("O-O")) return "castle";
  return move.captured ? "capture" : "move";
}

const MUTED_KEY = "chess-review:muted";

export const readMuted = () => localStorage.getItem(MUTED_KEY) === "1";
export const saveMuted = (muted: boolean) => localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
