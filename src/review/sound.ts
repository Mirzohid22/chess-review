import type { Move } from "chess.js";

// Every sound is synthesised, so there are no audio files to load or license.

export type Sound = "move" | "capture" | "castle" | "check" | "end" | "correct" | "wrong";

/** A piece landing on wood: a filtered click over a short low thump. */
function knock(ctx: BaseAudioContext, at: number, pitch: number, volume: number) {
  const length = 0.06;
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 4;
  }
  const click = ctx.createBufferSource();
  click.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = pitch * 8;
  filter.Q.value = 0.9;
  const clickGain = ctx.createGain();
  clickGain.gain.value = volume;
  click.connect(filter).connect(clickGain).connect(ctx.destination);
  click.start(at);

  tone(ctx, at, pitch, volume * 0.6, 0.09, "sine", pitch * 0.6);
}

function tone(
  ctx: BaseAudioContext,
  at: number,
  frequency: number,
  volume: number,
  length: number,
  type: OscillatorType = "triangle",
  slideTo = frequency
) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  oscillator.frequency.exponentialRampToValueAtTime(slideTo, at + length);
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
      return knock(ctx, at, 190, 0.5);
    case "capture":
      knock(ctx, at, 280, 0.6);
      return knock(ctx, at + 0.045, 170, 0.6);
    case "castle":
      knock(ctx, at, 190, 0.5);
      return knock(ctx, at + 0.11, 210, 0.45);
    case "check":
      knock(ctx, at, 200, 0.5);
      return tone(ctx, at + 0.03, 740, 0.16, 0.22);
    case "end":
      knock(ctx, at, 190, 0.5);
      return [392, 523, 659].forEach((f, i) => tone(ctx, at + 0.08 + i * 0.1, f, 0.16, 0.5));
    case "correct":
      knock(ctx, at, 200, 0.4);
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
