type SoundName = "click" | "hover" | "swoosh";

const KEY = "sound";
const VOLUME = 0.35; // master volume, 0 to 1
const TARGETS = "a[href], button, [role='button'], [data-sound]";

let enabled = false;
try {
  enabled = localStorage.getItem(KEY) === "on";
} catch {}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let breezeBuf: AudioBuffer | null = null;
let unlocked = false; // flips on the first user gesture (browser rule)
const lastAt: Record<string, number> = {};

// created only inside a user gesture, so the browser never blocks it
const ensure = () => {
  unlocked = true;
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC() as AudioContext;
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  // brown noise sounds like wind, white noise sounds like hiss
    breezeBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const wind = breezeBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < wind.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      wind[i] = last * 3.5;
    }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
};

const out = () => master as GainNode;

const tone = (
  c: AudioContext,
  type: OscillatorType,
  from: number,
  to: number,
  dur: number,
  peak: number,
) => {
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out());
  osc.start(t);
  osc.stop(t + dur + 0.02);
};

const noise = (
  c: AudioContext,
  dur: number,
  freq: number,
  q: number,
  peak: number,
  sweepTo?: number,
) => {
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.01, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out());
  src.start(t);
  src.stop(t + dur + 0.02);
};

// a gentle gust: slow swell, soft filtered body, a slow drift across the stereo field
const breeze = (c: AudioContext) => {
  const t = c.currentTime;
  const dur = 1.5;

  const src = c.createBufferSource();
  src.buffer = breezeBuf;
  src.loop = true;

  const low = c.createBiquadFilter();
  low.type = "lowpass";
  low.Q.value = 0.4;
  low.frequency.setValueAtTime(450, t);
  low.frequency.linearRampToValueAtTime(1000, t + dur * 0.45);
  low.frequency.linearRampToValueAtTime(550, t + dur);

  const high = c.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 140;

  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.3, t + dur * 0.35); // slow swell
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur); // long fade

  src.connect(low).connect(high).connect(g);

  if (c.createStereoPanner) {
    const pan = c.createStereoPanner();
    pan.pan.setValueAtTime(-0.35, t);
    pan.pan.linearRampToValueAtTime(0.35, t + dur);
    g.connect(pan).connect(out());
  } else {
    g.connect(out());
  }

  src.start(t, Math.random() * 1.5); // random start so no two breezes are identical
  src.stop(t + dur + 0.05);
};

const SOUNDS: Record<SoundName, (c: AudioContext) => void> = {
  // soft low "thock" with a little air on top
  click: (c) => {
    tone(c, "sine", 300, 150, 0.16, 0.55);
    tone(c, "sine", 1180, 1500, 0.07, 0.1);
    noise(c, 0.025, 3200, 1.2, 0.05);
  },
  // lighter, higher, shorter
  hover: (c) => {
    tone(c, "sine", 640, 560, 0.05, 0.1);
    noise(c, 0.02, 4200, 1, 0.025);
  },
  // filtered noise sweep, for the curtain
    // a soft breeze for the curtain
  swoosh: (c) => breeze(c),
};

const play = (name: SoundName) => {
  if (!enabled || !unlocked || !ctx) return;
  const now = performance.now();
  if (now - (lastAt[name] ?? 0) < (name === "hover" ? 70 : 30)) return;
  lastAt[name] = now;
  SOUNDS[name](ctx);
};

// ---------- toggle state ----------
const syncToggles = () => {
  document.querySelectorAll<HTMLElement>("[data-sound-toggle]").forEach((el) => {
    el.dataset.on = String(enabled);
    el.setAttribute("aria-pressed", String(enabled));
  });
};

const setEnabled = (on: boolean) => {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  syncToggles();
};

// ---------- wiring (event delegation, survives page transitions) ----------
const hit = (target: EventTarget | null) => {
  if (!(target instanceof Element)) return null;
  const el = target.closest(TARGETS);
  return el && !el.closest("[data-no-sound]") ? el : null;
};

document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (enabled) ensure();
  if (hit(e.target)) play("click");
});

document.addEventListener("click", (e) => {
  if (e.target instanceof Element && e.target.closest("[data-sound-toggle]")) {
    setEnabled(!enabled);
    if (enabled) {
      ensure(); // enabling happens inside a click, which unlocks audio
      play("click");
    }
    return;
  }
  // keyboard activation (Enter / Space) has no pointerdown
  if (e.detail === 0 && hit(e.target)) {
    if (enabled) ensure();
    play("click");
  }
});

document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return;
  const el = hit(e.target);
  if (!el) return;
  const from = e.relatedTarget;
  if (from instanceof Node && el.contains(from)) return; // still inside the same element
  play("hover");
});

// anything else can trigger a sound: window.dispatchEvent(new CustomEvent("sound:play", { detail: "swoosh" }))
window.addEventListener("sound:play", (e) => {
  play((e as CustomEvent<SoundName>).detail);
});

document.addEventListener("astro:page-load", syncToggles);
syncToggles();