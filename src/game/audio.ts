"use client";

import { useAudioPrefs } from "./audioPrefs";

/**
 * All sound in Castaway Isles is synthesized live with the Web Audio API: no audio files.
 * Music is a small lookahead sequencer playing a short composed loop per mood; ambience is shaped
 * noise and tiny scheduled voices; effects are one-shot synth patches. Starts on the first user
 * gesture (browsers block audio before that) and follows the Music and Sound switches.
 */

export type Mood = "title" | "day" | "night" | "storm" | "cave" | "hut" | "sail" | "sleep";
export type Sfx =
  | "step_sand"
  | "step_grass"
  | "step_wood"
  | "step_stone"
  | "chop"
  | "rock"
  | "rustle"
  | "creak"
  | "dig"
  | "pickup"
  | "splash"
  | "drink"
  | "eat"
  | "whoosh"
  | "hit"
  | "hurt"
  | "pop"
  | "craft"
  | "coin"
  | "gem"
  | "door"
  | "chest"
  | "fire"
  | "sleep"
  | "wake"
  | "levelup"
  | "fanfare"
  | "thunder"
  | "horn"
  | "click";

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "E5" -> MIDI number; "-" is a rest. */
const parse = (s: string) => (s === "-" ? null : 12 * (Number(s.slice(-1)) + 1) + NOTE[s[0]] + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0));
const bar = (s: string) => s.trim().split(/\s+/).map(parse);

interface Song {
  bpm: number;
  /** One chord root (MIDI) and quality per bar. */
  chords: [number, "maj" | "min"][];
  /** Melody in eighth notes, one string per bar (8 tokens). */
  melody?: (number | null)[][];
  bass?: boolean;
  arp?: "mallet" | "pluck" | "pad" | "accordion";
  shaker?: boolean;
  drone?: boolean;
  wet: number;
}

const SONGS: Record<Exclude<Mood, "sleep">, Song> = {
  day: {
    bpm: 96,
    chords: [[48, "maj"], [45, "min"], [41, "maj"], [43, "maj"], [48, "maj"], [45, "min"], [41, "maj"], [43, "maj"]],
    melody: ["E5 - G5 - A5 G5 E5 -", "C5 - E5 - D5 - C5 -", "A4 - C5 - D5 C5 A4 -", "G4 - - - D5 - - -", "E5 G5 A5 - G5 - E5 D5", "C5 - - E5 D5 - C5 -", "A4 C5 D5 - E5 - D5 C5", "D5 - - - G4 - - -"].map(bar),
    bass: true,
    arp: "mallet",
    shaker: true,
    wet: 0.22,
  },
  title: {
    bpm: 84,
    chords: [[48, "maj"], [45, "min"], [41, "maj"], [43, "maj"]],
    melody: ["E5 - - G5 - - A5 -", "G5 - E5 - - - - -", "A4 - C5 - D5 - C5 -", "D5 - - - - - - -"].map(bar),
    bass: true,
    arp: "mallet",
    wet: 0.3,
  },
  night: {
    bpm: 68,
    chords: [[45, "min"], [41, "maj"], [48, "maj"], [43, "maj"]],
    melody: ["A5 - - - E5 - - -", "- - G5 - E5 - D5 -", "C5 - - - - - E5 -", "D5 - - - - - - -"].map(bar),
    arp: "pad",
    wet: 0.4,
  },
  storm: {
    bpm: 100,
    chords: [[40, "min"], [40, "min"], [36, "maj"], [38, "maj"]],
    bass: true,
    arp: "pad",
    wet: 0.3,
  },
  cave: {
    bpm: 60,
    chords: [[38, "min"], [38, "min"], [41, "maj"], [36, "maj"]],
    melody: ["- - A5 - - - - -", "- - - - F5 - - -", "- - - - - - E5 -", "D5 - - - - - - -"].map(bar),
    drone: true,
    wet: 0.55,
  },
  hut: {
    bpm: 80,
    chords: [[41, "maj"], [38, "min"], [46, "maj"], [48, "maj"]],
    arp: "pluck",
    bass: true,
    wet: 0.25,
  },
  sail: {
    bpm: 112,
    chords: [[43, "maj"], [48, "maj"], [43, "maj"], [50, "maj"]],
    melody: ["G4 - B4 - D5 - B4 -", "C5 - E5 - G5 - E5 -", "D5 - B4 - G4 - B4 -", "A4 - F#4 - D4 - - -"].map(bar),
    bass: true,
    arp: "accordion",
    shaker: true,
    wet: 0.2,
  },
};

const AMBIENCE: Record<Mood, { waves: number; rain: number; wind: number; birds: boolean; crickets: boolean; drips: boolean }> = {
  title: { waves: 0.32, rain: 0, wind: 0, birds: true, crickets: false, drips: false },
  day: { waves: 0.3, rain: 0, wind: 0, birds: true, crickets: false, drips: false },
  night: { waves: 0.26, rain: 0, wind: 0, birds: false, crickets: true, drips: false },
  storm: { waves: 0.45, rain: 0.35, wind: 0.3, birds: false, crickets: false, drips: false },
  cave: { waves: 0, rain: 0, wind: 0.05, birds: false, crickets: false, drips: true },
  hut: { waves: 0.08, rain: 0, wind: 0, birds: false, crickets: false, drips: false },
  sail: { waves: 0.5, rain: 0, wind: 0.08, birds: true, crickets: false, drips: false },
  sleep: { waves: 0.1, rain: 0, wind: 0, birds: false, crickets: false, drips: false },
};

class Engine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private wetSend!: GainNode;
  private noise!: AudioBuffer;
  private waves!: GainNode;
  private rain!: GainNode;
  private wind!: GainNode;
  private mood: Mood = "title";
  private weather: "clear" | "rain" | "storm" = "clear";
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastSfx = new Map<string, number>();

  /** Creates the audio graph on the first user gesture. */
  unlock() {
    if (typeof window === "undefined") return;
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.ambBus.connect(this.master);
    // A soft echo shared by music and some effects.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.32;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2200;
    this.wetSend = ctx.createGain();
    this.wetSend.gain.value = 0.25;
    this.wetSend.connect(delay);
    delay.connect(tone).connect(fb).connect(delay);
    tone.connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.waves = this.noiseLoop("lowpass", 520, 0.7, 0.085, 0.6);
    this.rain = this.noiseLoop("highpass", 1600, 0.5, 0, 0);
    this.wind = this.noiseLoop("bandpass", 420, 0.9, 0.13, 0.7);
    this.applyPrefs();
    useAudioPrefs.subscribe(() => this.applyPrefs());
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 30);
    this.applyMood();
  }

  private noiseLoop(type: BiquadFilterType, freq: number, q: number, lfoHz: number, lfoDepth: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const swell = ctx.createGain();
    swell.gain.value = lfoHz ? 0.55 : 1;
    if (lfoHz) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = lfoHz;
      const depth = ctx.createGain();
      depth.gain.value = 0.45 * lfoDepth;
      lfo.connect(depth).connect(swell.gain);
      lfo.start();
    }
    const out = ctx.createGain();
    out.gain.value = 0;
    src.connect(f).connect(swell).connect(out).connect(this.ambBus);
    src.start();
    return out;
  }

  private applyPrefs() {
    if (!this.ctx) return;
    const { music, sfx } = useAudioPrefs.getState();
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(music ? 0.42 : 0, t, 0.25);
    this.ambBus.gain.setTargetAtTime(music ? 0.55 : 0, t, 0.25);
    this.sfxBus.gain.setTargetAtTime(sfx ? 0.7 : 0, t, 0.05);
  }

  setMood(mood: Mood, weather: "clear" | "rain" | "storm" = "clear") {
    if (mood === this.mood && weather === this.weather) return;
    const changed = mood !== this.mood;
    this.mood = mood;
    this.weather = weather;
    if (changed) this.step = 0;
    this.applyMood();
  }

  private applyMood() {
    if (!this.ctx) return;
    const a = AMBIENCE[this.mood];
    const t = this.ctx.currentTime;
    const outside = this.mood === "day" || this.mood === "night" || this.mood === "storm" || this.mood === "title" || this.mood === "sail";
    const rain = outside && this.weather !== "clear" ? (this.weather === "storm" ? 0.38 : 0.24) : a.rain;
    const wind = outside && this.weather === "storm" ? 0.32 : a.wind;
    this.waves.gain.setTargetAtTime(a.waves, t, 0.8);
    this.rain.gain.setTargetAtTime(rain, t, 0.8);
    this.wind.gain.setTargetAtTime(wind, t, 0.8);
    this.wetSend.gain.setTargetAtTime(this.mood === "sleep" ? 0.1 : SONGS[this.mood].wet, t, 0.5);
  }

  /* ------------------------------------------------------------ sequencer */

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const song = this.mood === "sleep" ? null : SONGS[this.mood];
    const spb = 60 / (song?.bpm ?? 70) / 4; // seconds per 16th
    while (this.nextTime < ctx.currentTime + 0.15) {
      if (song) this.playStep(song, this.step, this.nextTime, spb);
      this.ambientStep(this.step, this.nextTime);
      this.nextTime += spb;
      this.step++;
    }
  }

  private playStep(song: Song, step: number, t: number, spb: number) {
    const barIdx = Math.floor(step / 16) % song.chords.length;
    const s = step % 16;
    const [root, q] = song.chords[barIdx];
    const tones = [0, q === "maj" ? 4 : 3, 7];
    if (song.bass && (s === 0 || s === 8 || (song.arp === "accordion" && s % 4 === 0))) this.voice("bass", midi(root - 12 + (s === 8 && song.arp !== "pad" ? 7 : 0)), t, spb * 6, 0.2);
    if (song.arp === "mallet" && s % 2 === 0) this.voice("mallet", midi(root + 12 + tones[(s / 2) % 3] + (s >= 8 ? 12 : 0)), t, spb * 3, 0.06);
    if (song.arp === "pluck" && s % 2 === 0) this.voice("pluck", midi(root + 12 + [0, 7, 12, tones[1] + 12][(s / 2) % 4]), t, spb * 4, 0.07);
    if (song.arp === "accordion" && (s === 2 || s === 6 || s === 10 || s === 14)) for (const tn of tones) this.voice("reed", midi(root + 12 + tn), t, spb * 1.6, 0.035);
    if (song.arp === "pad" && s === 0) for (const tn of tones) this.voice("pad", midi(root + 12 + tn), t, spb * 16, 0.045);
    if (song.drone && s === 0) {
      this.voice("pad", midi(root - 12), t, spb * 16, 0.06);
      this.voice("pad", midi(root - 5), t, spb * 16, 0.04);
    }
    if (song.shaker && s % 2 === 1) this.noiseHit(t, 0.03, 7000, s % 4 === 3 ? 0.05 : 0.025, "highpass", this.musicBus);
    if (song.melody && s % 2 === 0) {
      const n = song.melody[barIdx % song.melody.length][s / 2];
      if (n !== null) this.voice(song.arp === "accordion" ? "reed" : song.arp === "pad" || song.drone ? "bell" : "lead", midi(n), t, spb * (song.drone ? 6 : 3), song.drone ? 0.06 : 0.085, true);
    }
  }

  private voice(kind: "bass" | "mallet" | "pluck" | "pad" | "lead" | "bell" | "reed", f: number, t: number, len: number, vol: number, wet = false) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const out = this.musicBus;
    const osc = ctx.createOscillator();
    let attack = 0.005;
    let release = len;
    switch (kind) {
      case "bass":
        osc.type = "triangle";
        release = len * 0.9;
        break;
      case "mallet": {
        osc.type = "sine";
        const o2 = ctx.createOscillator();
        o2.type = "sine";
        o2.frequency.value = f * 4;
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(vol * 0.35, t);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o2.connect(g2).connect(out);
        o2.start(t);
        o2.stop(t + 0.15);
        release = len * 0.8;
        break;
      }
      case "pluck":
        osc.type = "triangle";
        release = len;
        break;
      case "pad":
        osc.type = "sine";
        attack = Math.min(1.2, len * 0.3);
        break;
      case "bell":
        osc.type = "sine";
        release = len * 1.4;
        break;
      case "reed":
        osc.type = "sawtooth";
        attack = 0.03;
        break;
      default:
        osc.type = "triangle";
    }
    osc.frequency.value = f;
    let node: AudioNode = osc;
    if (kind === "reed" || kind === "pluck") {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = kind === "reed" ? 1400 : 2400;
      node.connect(lp);
      node = lp;
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    node.connect(g).connect(out);
    if (wet || kind === "pad" || kind === "bell") g.connect(this.wetSend);
    osc.start(t);
    osc.stop(t + attack + release + 0.05);
  }

  private ambientStep(step: number, t: number) {
    const a = AMBIENCE[this.mood];
    const r = Math.random();
    if (a.birds && this.weather === "clear" && r < 0.012) this.chirp(t);
    if (a.crickets && step % 6 === 0 && r < 0.55) for (let i = 0; i < 3; i++) this.tone(4300 + Math.random() * 300, t + i * 0.045, 0.025, 0.012, "sine", this.ambBus);
    if (a.drips && r < 0.02) {
      const f = 900 + Math.random() * 700;
      this.sweep(f, f * 0.55, t, 0.09, 0.06, "sine", this.ambBus, true);
    }
  }

  private chirp(t: number) {
    const n = 2 + Math.floor(Math.random() * 3);
    const base = 2200 + Math.random() * 900;
    for (let i = 0; i < n; i++) this.sweep(base, base * 1.35, t + i * 0.11, 0.07, 0.018, "sine", this.ambBus);
  }

  /* -------------------------------------------------------------- effects */

  private tone(f: number, t: number, len: number, vol: number, type: OscillatorType, out: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  private sweep(f0: number, f1: number, t: number, len: number, vol: number, type: OscillatorType, out: AudioNode, wet = false) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out);
    if (wet) g.connect(this.wetSend);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  private noiseHit(t: number, len: number, freq: number, vol: number, type: BiquadFilterType, out: AudioNode, sweepTo?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + len + 0.02);
  }

  debug() {
    return {
      mood: this.mood,
      music: this.ctx ? Math.round(this.musicBus.gain.value * 100) / 100 : null,
      sfx: this.ctx ? Math.round(this.sfxBus.gain.value * 100) / 100 : null,
      lastSfx: [...this.lastSfx.keys()],
    };
  }

  sfx(name: Sfx) {
    const ctx = this.ctx;
    if (!ctx || !useAudioPrefs.getState().sfx) return;
    // Rate-limit repeats so a burst of events does not stack into noise.
    const now = ctx.currentTime;
    const last = this.lastSfx.get(name) ?? -1;
    if (now - last < (name.startsWith("step") ? 0.08 : 0.04)) return;
    this.lastSfx.set(name, now);
    const t = now + 0.005;
    const o = this.sfxBus;
    const v = 0.5 + Math.random() * 0.1;
    switch (name) {
      case "step_sand":
        return this.noiseHit(t, 0.07, 900, 0.12 * v, "lowpass", o);
      case "step_grass":
        return this.noiseHit(t, 0.06, 2600, 0.08 * v, "bandpass", o);
      case "step_wood":
        this.tone(190 + Math.random() * 30, t, 0.06, 0.12, "triangle", o);
        return this.noiseHit(t, 0.03, 1500, 0.05, "bandpass", o);
      case "step_stone":
        this.noiseHit(t, 0.04, 3200, 0.06, "highpass", o);
        return this.tone(420 + Math.random() * 60, t, 0.03, 0.04, "square", o);
      case "chop":
        this.sweep(160, 70, t, 0.12, 0.35, "sine", o);
        return this.noiseHit(t, 0.08, 1800, 0.18, "bandpass", o);
      case "rock":
        this.sweep(700, 220, t, 0.06, 0.12, "square", o);
        return this.noiseHit(t, 0.07, 4000, 0.14, "highpass", o);
      case "rustle":
        return this.noiseHit(t, 0.18, 3500, 0.09, "bandpass", o, 1800);
      case "creak":
        return this.sweep(240, 180, t, 0.25, 0.08, "sawtooth", o);
      case "dig":
        this.noiseHit(t, 0.12, 700, 0.2, "lowpass", o);
        return this.noiseHit(t + 0.05, 0.08, 2500, 0.06, "bandpass", o);
      case "pickup":
        this.tone(660, t, 0.07, 0.12, "triangle", o);
        return this.tone(990, t + 0.07, 0.1, 0.12, "triangle", o);
      case "splash":
        this.noiseHit(t, 0.35, 2400, 0.25, "lowpass", o, 300);
        return this.sweep(500, 140, t, 0.2, 0.08, "sine", o);
      case "drink":
        for (let i = 0; i < 3; i++) this.sweep(300, 520, t + i * 0.12, 0.08, 0.12, "sine", o);
        return;
      case "eat":
        for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.09, 0.05, 1800, 0.15, "bandpass", o);
        return;
      case "whoosh":
        return this.noiseHit(t, 0.16, 600, 0.16, "bandpass", o, 3000);
      case "hit":
        this.sweep(300, 90, t, 0.1, 0.25, "square", o);
        return this.noiseHit(t, 0.06, 2000, 0.12, "bandpass", o);
      case "hurt":
        this.sweep(260, 110, t, 0.22, 0.28, "square", o);
        return this.noiseHit(t, 0.1, 900, 0.1, "lowpass", o);
      case "pop":
        return this.sweep(900, 300, t, 0.08, 0.15, "sine", o);
      case "craft":
        this.noiseHit(t, 0.05, 2500, 0.15, "bandpass", o);
        this.tone(520, t, 0.08, 0.1, "square", o);
        this.noiseHit(t + 0.14, 0.05, 2500, 0.15, "bandpass", o);
        return this.tone(780, t + 0.14, 0.12, 0.1, "square", o);
      case "coin":
        this.tone(988, t, 0.08, 0.12, "square", o);
        return this.tone(1319, t + 0.08, 0.28, 0.12, "square", o);
      case "gem":
        [1047, 1319, 1568, 2093, 2637].forEach((f, i) => this.sweep(f, f, t + i * 0.07, 0.4, 0.09, "sine", o, true));
        return;
      case "door":
        this.noiseHit(t, 0.3, 300, 0.2, "lowpass", o, 900);
        return this.sweep(120, 60, t + 0.15, 0.2, 0.25, "sine", o);
      case "chest":
        this.sweep(260, 200, t, 0.3, 0.08, "sawtooth", o);
        this.tone(784, t + 0.32, 0.12, 0.1, "triangle", o);
        return this.tone(1175, t + 0.44, 0.25, 0.1, "triangle", o);
      case "fire":
        this.noiseHit(t, 0.4, 500, 0.2, "lowpass", o, 1800);
        for (let i = 0; i < 4; i++) this.noiseHit(t + 0.1 + i * 0.07, 0.02, 4000, 0.08, "highpass", o);
        return;
      case "sleep":
        [784, 659, 523, 392].forEach((f, i) => this.tone(f, t + i * 0.22, 0.6, 0.08, "sine", o));
        return;
      case "wake":
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.16, 0.5, 0.08, "triangle", o));
        return;
      case "levelup":
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * 0.08, 0.2, 0.1, "square", o));
        return;
      case "fanfare":
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, t + i * 0.12, i === 3 ? 0.6 : 0.15, 0.11, "triangle", o));
        return;
      case "thunder":
        this.noiseHit(t, 1.6, 400, 0.45, "lowpass", o, 60);
        return this.sweep(80, 35, t, 1.2, 0.25, "sine", o);
      case "horn":
        this.tone(147, t, 0.9, 0.12, "sawtooth", o);
        return this.tone(220, t, 0.9, 0.06, "sawtooth", o);
      case "click":
        return this.tone(1600, t, 0.025, 0.05, "square", o);
    }
  }
}

const engine = new Engine();

/** For tests (only with ?debug): what the engine is doing right now. */
if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) {
  (window as unknown as { __audio: unknown }).__audio = () => ({
    state: engine.ctx?.state ?? "locked",
    time: engine.ctx?.currentTime ?? 0,
    ...engine.debug(),
  });
}

/** Start audio (call from a user gesture). Safe to call repeatedly. */
export const unlockAudio = () => engine.unlock();
export const setMood = (mood: Mood, weather?: "clear" | "rain" | "storm") => engine.setMood(mood, weather);
export const sfx = (name: Sfx) => engine.sfx(name);
