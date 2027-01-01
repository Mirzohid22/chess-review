import type { Color, Move } from "chess.js";

// The pieces are recordings (see public/sounds); the chimes are synthesised.

/** "move" is the reviewed player's, "reply" the opponent's. */
const FILES = ["move", "reply", "capture", "castle", "check", "promote", "illegal", "start", "end"] as const;
type Recording = (typeof FILES)[number];
export type Sound = Recording | "correct" | "wrong";
export type Recordings = Record<Recording, AudioBuffer>;

export async function loadRecordings(ctx: BaseAudioContext): Promise<Recordings> {
  const buffers = await Promise.all(
    FILES.map(async (name) => {
      const res = await fetch(`/sounds/${name}.wav`);
      if (!res.ok) throw new Error(`Missing sound: ${name}`);
      return ctx.decodeAudioData(await res.arrayBuffer());
    })
  );
  return Object.fromEntries(FILES.map((name, i) => [name, buffers[i]])) as Recordings;
}

function piece(ctx: BaseAudioContext, at: number, recording: AudioBuffer, volume = 1) {
  const source = ctx.createBufferSource();
  source.buffer = recording;
  // No two knocks are quite alike; exact repeats sound mechanical.
  source.playbackRate.value = 0.97 + Math.random() * 0.06;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(ctx.destination);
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

/** A quick rising sparkle, laid over the sound of a brilliant move. */
function sparkle(ctx: BaseAudioContext, at: number) {
  [1175, 1480, 1760, 2349].forEach((f, i) => {
    const start = at + 0.06 + i * 0.065;
    const ring = i === 3 ? 0.7 : 0.3;
    tone(ctx, start, f, 0.1, ring, "sine");
    tone(ctx, start, f * 2.76, 0.02, ring / 3, "sine"); // the overtone that makes it a bell
  });
}

export function schedule(ctx: BaseAudioContext, recordings: Recordings, sound: Sound, at: number, volume = 1) {
  switch (sound) {
    case "correct":
      piece(ctx, at, recordings.move);
      tone(ctx, at + 0.08, 587, 0.14, 0.16);
      return tone(ctx, at + 0.18, 880, 0.14, 0.3);
    case "wrong":
      tone(ctx, at, 220, 0.2, 0.14);
      return tone(ctx, at + 0.12, 165, 0.2, 0.24);
    default:
      return piece(ctx, at, recordings[sound], volume);
  }
}

let audio: { ctx: AudioContext; recordings: Promise<Recordings> } | null = null;
let lastPlayed = 0;

function getAudio() {
  if (!audio) {
    const ctx = new AudioContext();
    const recordings = loadRecordings(ctx);
    recordings.catch(() => {}); // handled in play(), which stays silent
    audio = { ctx, recordings };
  }
  return audio;
}

/** Fetches the recordings ahead of time, so the first move isn't late. */
export function preloadSounds() {
  try {
    getAudio();
  } catch {
    // No audio support: the review works just as well in silence.
  }
}

/** Call it from a tap or key press: browsers block sound until one happens. */
export async function play(sound: Sound, { brilliant = false, volume = 1 } = {}) {
  // Dragging along the graph passes dozens of moves; don't rattle through them.
  const asked = performance.now();
  if (asked - lastPlayed < 70) return;
  lastPlayed = asked;
  try {
    const { ctx, recordings } = getAudio();
    // iOS suspends audio when the page goes to the background.
    const [ready] = await Promise.all([recordings, ctx.state === "running" ? null : ctx.resume()]);
    // A knock long after its move is worse than none.
    if (performance.now() - asked < 400) {
      schedule(ctx, ready, sound, ctx.currentTime, volume);
      if (brilliant) sparkle(ctx, ctx.currentTime);
    }
  } catch {
    // Missing or blocked audio must not disturb the review.
  }
}

export function soundFor(move: Move, side: Color): Sound {
  if (move.san.endsWith("#")) return "end";
  if (move.san.endsWith("+")) return "check";
  if (move.san.startsWith("O-O")) return "castle";
  if (move.promotion) return "promote";
  if (move.captured) return "capture";
  return move.color === side ? "move" : "reply";
}

const MUTED_KEY = "chess-review:muted";

export const readMuted = () => localStorage.getItem(MUTED_KEY) === "1";
export const saveMuted = (muted: boolean) => localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
