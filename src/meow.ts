import Meyda from "meyda";

export type Sample = { features: number[]; cat: string };

export type Category = { key: string; label: string; emoji: string };

export const CATEGORIES: Category[] = [
  { key: "food", label: "Food", emoji: "🍗" },
  { key: "door", label: "Door/Out", emoji: "🚪" },
  { key: "attention", label: "Attention", emoji: "🫶" },
  { key: "litter", label: "Litter", emoji: "🪴" },
  { key: "play", label: "Play", emoji: "🧶" },
  { key: "noise", label: "Noise", emoji: "🔇" },
];

const TRIGGER = 0.045; // RMS threshold for a "loud event"
const COOLDOWN_MS = 1200;
const SMOOTH_FRAMES = 6; // average MFCCs across a short window for stability

export type Prediction = { cat: string; conf: number } | null;

type Handlers = {
  onLevel: (rms: number) => void;
  onHot: (hot: boolean) => void;
  onDetect: (features: number[], prediction: Prediction) => void;
  onStatus: (text: string) => void;
};

function euclid(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

// k-nearest-neighbors vote over the labeled library
export function classify(feat: number[], library: Sample[]): Prediction {
  if (library.length < 3) return null;
  const k = Math.min(5, library.length);
  const nearest = library
    .map((s) => ({ cat: s.cat, d: euclid(feat, s.features) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, k);
  const votes: Record<string, number> = {};
  nearest.forEach((n) => (votes[n.cat] = (votes[n.cat] || 0) + 1));
  let best = "",
    bestV = -1;
  for (const [c, v] of Object.entries(votes)) {
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return { cat: best, conf: Math.round((bestV / k) * 100) };
}

export class MeowEngine {
  private ctx?: AudioContext;
  private analyzer?: any;
  private stream?: MediaStream;
  private armed = true;
  private cooldownUntil = 0;
  private buffer: number[][] = [];
  private getLibrary: () => Sample[];
  private h: Handlers;
  running = false;

  constructor(getLibrary: () => Sample[], handlers: Handlers) {
    this.getLibrary = getLibrary;
    this.h = handlers;
  }

  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false },
      });
    } catch (e) {
      this.h.onStatus("Mic permission denied or unavailable.");
      throw e;
    }
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyzer = Meyda.createMeydaAnalyzer({
      audioContext: this.ctx,
      source: src,
      bufferSize: 1024,
      featureExtractors: ["rms", "mfcc"],
      callback: (f: any) => this.onFrame(f),
    });
    this.analyzer.start();
    this.running = true;
    this.h.onStatus("Listening for meows…");
  }

  stop() {
    this.analyzer?.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.running = false;
    this.buffer = [];
    this.h.onLevel(0);
    this.h.onHot(false);
    this.h.onStatus("Mic off.");
  }

  private onFrame(f: any) {
    if (!f) return;
    const rms: number = f.rms || 0;
    this.h.onLevel(rms);
    const now = performance.now();
    const hot = rms > TRIGGER;
    this.h.onHot(hot);

    // Keep a rolling buffer of recent MFCC frames while sound is present
    if (hot && f.mfcc) {
      this.buffer.push(f.mfcc as number[]);
      if (this.buffer.length > SMOOTH_FRAMES) this.buffer.shift();
    }

    if (hot && this.armed && now > this.cooldownUntil && this.buffer.length >= 2) {
      this.armed = false;
      this.cooldownUntil = now + COOLDOWN_MS;
      const avg = this.averageBuffer();
      this.buffer = [];
      this.h.onStatus("Caught a sound — analyzing…");
      const pred = classify(avg, this.getLibrary());
      this.h.onDetect(avg, pred);
      setTimeout(() => {
        this.armed = true;
        if (this.running) this.h.onStatus("Listening for meows…");
      }, COOLDOWN_MS);
    }
  }

  // average MFCCs across the captured window for a more stable fingerprint
  private averageBuffer(): number[] {
    const n = this.buffer.length;
    const len = this.buffer[0].length;
    const out = new Array(len).fill(0);
    for (const frame of this.buffer)
      for (let i = 0; i < len; i++) out[i] += frame[i];
    return out.map((v) => v / n);
  }
}
