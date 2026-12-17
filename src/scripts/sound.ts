type SoundName = "click" | "hover" | "swoosh" | "denied";

const VOLUME = 0.35; // master volume, 0 to 1
const TARGETS = "a[href], button, [role='button'], [data-sound], [data-locked]";

// Every visit starts silent. Only the sound button turns it on, and it stays on while you move
// between pages (this module lives for the whole session). A full reload starts silent again.
let enabled = false;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let breezeBuf: AudioBuffer | null = null;
let waveBuf: AudioBuffer | null = null;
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

    // brown noise sounds like wind, white noise sounds like hiss
    breezeBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const wind = breezeBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < wind.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      wind[i] = last * 3.5;
    }

    // a longer bed of the same soft noise for the hero's wave sound
    waveBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 8), ctx.sampleRate);
    const surf = waveBuf.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < surf.length; i++) {
      prev = (prev + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      surf[i] = prev * 3.5;
    }
    // fade both ends to silence so the loop point never clicks
    const fade = Math.floor(ctx.sampleRate * 0.08);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      surf[i] *= k;
      surf[surf.length - 1 - i] *= k;
    }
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
  delay = 0,
) => {
  const t = c.currentTime + delay;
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

// ---------- the hero wave ----------
// A soft, swelling surf that follows how fast the pointer sweeps across the hero's dot field.
// The hero sends a level from 0 to 1 (0 = still, 1 = a fast swipe): the faster the swipe, the
// louder and brighter the wave. A slow drift is barely there, and stillness is silent.
type Wave = {
  src: AudioBufferSourceNode;
  lp: BiquadFilterNode;
  gain: GainNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
};
let wave: Wave | null = null;
let waveStop: number | undefined;

const startWave = (c: AudioContext): Wave => {
  const src = c.createBufferSource();
  src.buffer = waveBuf;
  src.loop = true;

  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 110;

  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.5;
  lp.frequency.value = 400;

  const gain = c.createGain();
  gain.gain.value = 0;

  // a slow swell on top, like water coming in and going out
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.32;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 0;
  lfo.connect(lfoGain).connect(gain.gain);

  src.connect(hp).connect(lp).connect(gain).connect(out());
  src.start(0, Math.random() * 4);
  lfo.start();
  return { src, lp, gain, lfo, lfoGain };
};

const stopWave = () => {
  window.clearTimeout(waveStop);
  waveStop = undefined;
  if (!wave) return;
  try {
    wave.src.stop();
    wave.lfo.stop();
  } catch {}
  wave.gain.disconnect();
  wave = null;
};

const setWave = (level: number) => {
  if (!enabled || !unlocked || !ctx || !waveBuf) return;
  const t = ctx.currentTime;

  if (level > 0.02) {
    window.clearTimeout(waveStop);
    waveStop = undefined;
    wave ??= startWave(ctx);
    wave.gain.gain.setTargetAtTime(level * 0.6, t, 0.12);
    wave.lfoGain.gain.setTargetAtTime(level * 0.25, t, 0.2);
    wave.lp.frequency.setTargetAtTime(320 + level * 1500, t, 0.15);
  } else if (wave) {
    wave.gain.gain.setTargetAtTime(0, t, 0.25);
    wave.lfoGain.gain.setTargetAtTime(0, t, 0.25);
    waveStop ??= window.setTimeout(stopWave, 1600); // let it fade out, then switch it off
  }
};

// "errrr": a low sawtooth growl with a fast wobble on its pitch and volume, sliding down a little,
// like a game saying "nope". Rough on purpose, but short and quiet enough not to be annoying.
const buzz = (c: AudioContext) => {
  const t = c.currentTime;
  const dur = 0.38;

  const osc = c.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(95, t + dur);

  // pitch wobble gives the rasp
  const vib = c.createOscillator();
  vib.frequency.value = 34;
  const vibDepth = c.createGain();
  vibDepth.gain.value = 14;
  vib.connect(vibDepth).connect(osc.frequency);

  // volume chops at the same speed: the "r-r-r-r"
  const chop = c.createOscillator();
  chop.type = "square";
  chop.frequency.value = 34;
  const chopDepth = c.createGain();
  chopDepth.gain.value = 0.25;

  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 900;
  lp.Q.value = 2;

  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
  g.gain.setValueAtTime(0.3, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  chop.connect(chopDepth).connect(g.gain);

  osc.connect(lp).connect(g).connect(out());
  for (const o of [osc, vib, chop]) {
    o.start(t);
    o.stop(t + dur + 0.03);
  }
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
  // a soft breeze for the curtain
  swoosh: (c) => breeze(c),
  // "not allowed": two short, low, falling notes, a dull buzz rather than a harsh beep.
  // Used for anything marked data-locked (the Notes link, locked project links).
  denied: (c) => buzz(c),
};

const play = (name: SoundName) => {
  if (!enabled || !unlocked || !ctx) return;
  const now = performance.now();
  const gap = name === "hover" ? 70 : name === "denied" ? 500 : 30;
  if (now - (lastAt[name] ?? 0) < gap) return;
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
  if (!on) stopWave();
  syncToggles();
};

// ---------- wiring (event delegation, survives page transitions) ----------
// Walks the event's full path instead of using target.closest(). Inside a web component's shadow
// DOM (like the star rating) the document only sees the component itself as the target, so
// closest() would never find the buttons inside it.
const hit = (e: Event) => {
  const path = e
    .composedPath()
    .filter((n): n is Element => n instanceof Element);
  if (path.some((n) => n.matches("[data-no-sound]"))) return null;
  return path.find((n) => n.matches(TARGETS)) ?? null;
};

document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (enabled) ensure();
  const el = hit(e);
  if (el) play(el.hasAttribute("data-locked") ? "denied" : "click");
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
  if (e.detail === 0 && hit(e)) {
    if (enabled) ensure();
    play("click");
  }
});

// the element the pointer is over right now, so crossing its children doesn't repeat the sound
let hot: Element | null = null;

document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return;
  const el = hit(e);
  if (el === hot) return;
  hot = el;
  if (el) play(el.hasAttribute("data-locked") ? "denied" : "hover");
});

// keyboard: tabbing onto a locked item says no, too
document.addEventListener("focusin", (e) => {
  const t = e.target;
  if (!(t instanceof Element) || !t.matches("[data-locked]")) return;
  if (!t.matches(":focus-visible")) return;
  if (enabled) ensure();
  play("denied");
});

// anything else can trigger a sound: window.dispatchEvent(new CustomEvent("sound:play", { detail: "swoosh" }))
window.addEventListener("sound:play", (e) => {
  play((e as CustomEvent<SoundName>).detail);
});

// the hero reports how fast the pointer is sweeping across its dots (0 to 1)
window.addEventListener("sound:wave", (e) => {
  setWave((e as CustomEvent<number>).detail);
});

document.addEventListener("astro:page-load", syncToggles);
syncToggles();