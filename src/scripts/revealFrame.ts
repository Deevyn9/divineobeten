// Reveal frames. Each [data-rf] element (see RevealFrame.astro) starts covered by a solid colour.
// On hover the colour breaks into large squares that scatter in a random, organic order, and a
// sequence of screenshots and clips plays underneath, one at a time. Leaving puts everything back.
//
//  - desktop: hover (or keyboard focus on the surrounding link)
//  - touch: the frame wakes up when it is mostly on screen and rests when it leaves
//  - reduced motion: no particles and no cycling. The first item simply shows while it is active
//  - media is created and loaded lazily, never before the frame is near the screen
//  - every hover change bumps a run number and kills the old tweens, so rapid in and out is safe

import { gsap } from "gsap";

type MediaItem = {
  type: "image" | "video";
  src: string;
  alt?: string;
  hold?: number;
};
type El = HTMLImageElement | HTMLVideoElement;
type Cell = { x: number; y: number; s: number; a: number; dx: number; dy: number };

type State = {
  root: HTMLElement;
  stage: HTMLElement;
  cover: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  media: MediaItem[];
  color: string;
  els: (El | undefined)[];
  loading: Map<number, Promise<El | null>>;
  cells: Cell[];
  cell: number;
  w: number;
  h: number;
  run: number; // bumped on every activate and deactivate, so stale async work can tell it is stale
  on: boolean;
  idle: boolean; // true while the plain colour cover is showing and nothing is animating
  index: number; // which media item is currently showing, -1 for none
  call: gsap.core.Tween | null;
};

const IMAGE_HOLD = 1.8; // seconds an image stays when it has no hold of its own
const VIDEO_CAP = 6; // longest a video plays before the sequence moves on

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = () =>
  window.matchMedia("(hover: none), (pointer: coarse)").matches;

const states = new Set<State>();
const byEl = new WeakMap<Element, State>();
let warmIO: IntersectionObserver | null = null;
let touchIO: IntersectionObserver | null = null;

// ---------- drawing the squares ----------
// one shared ticker, running only while some frame has squares on screen
const drawing = new Set<State>();
let ticking = false;

const draw = (st: State) => {
  const ctx = st.ctx;
  if (!ctx) return;
  ctx.clearRect(0, 0, st.w, st.h);
  ctx.fillStyle = st.color;
  for (const c of st.cells) {
    if (c.a < 0.01 || c.s < 0.01) continue;
    const size = st.cell * c.s;
    const off = (st.cell - size) / 2;
    const pad = c.s > 0.99 ? 0.5 : 0; // a hair of overlap so whole squares never show seams
    ctx.globalAlpha = c.a;
    ctx.fillRect(
      c.x + off + c.dx - pad,
      c.y + off + c.dy - pad,
      size + pad * 2,
      size + pad * 2,
    );
  }
  ctx.globalAlpha = 1;
};

const tick = () => {
  drawing.forEach(draw);
};

const startDrawing = (st: State) => {
  drawing.add(st);
  if (!ticking) {
    gsap.ticker.add(tick);
    ticking = true;
  }
};

const stopDrawing = (st: State) => {
  drawing.delete(st);
  if (!drawing.size && ticking) {
    gsap.ticker.remove(tick);
    ticking = false;
  }
};

const buildMask = (st: State) => {
  const rect = st.root.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (!w || !h) return false;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cell = Math.max(28, Math.min(64, Math.round(w / 14)));
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  // centre the grid so the partial squares are split between opposite edges
  const ox = (w - cols * cell) / 2;
  const oy = (h - rows * cell) / 2;

  st.w = w;
  st.h = h;
  st.cell = cell;
  st.cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      st.cells.push({ x: ox + c * cell, y: oy + r * cell, s: 1, a: 1, dx: 0, dy: 0 });
    }
  }

  st.canvas.width = Math.round(w * dpr);
  st.canvas.height = Math.round(h * dpr);
  st.ctx = st.canvas.getContext("2d");
  st.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return true;
};

const showCanvas = (st: State) => {
  st.cover.style.visibility = "hidden";
  st.canvas.style.visibility = "visible";
};

const showCover = (st: State) => {
  st.cover.style.visibility = "visible";
  st.canvas.style.visibility = "hidden";
  stopDrawing(st);
  st.idle = true;
};

// the colour breaks up: random order, each square shrinks, fades and drifts a little
const dissolve = (st: State, run: number) => {
  startDrawing(st);
  gsap.to(st.cells, {
    s: 0.3,
    a: 0,
    dx: () => gsap.utils.random(-18, 18),
    dy: () => gsap.utils.random(-18, 18),
    duration: 0.5,
    ease: "power2.in",
    stagger: { amount: 0.7, from: "random" },
    overwrite: true,
    onComplete: () => {
      if (st.run !== run) return;
      draw(st); // one last clear, then stop spending frames on it
      stopDrawing(st);
    },
  });
};

// ...and comes back together the same way
const restore = (st: State, run: number) => {
  startDrawing(st);
  gsap.to(st.cells, {
    s: 1,
    a: 1,
    dx: 0,
    dy: 0,
    duration: 0.35,
    ease: "power2.out",
    stagger: { amount: 0.45, from: "random" },
    overwrite: true,
    onComplete: () => {
      if (st.run !== run) return;
      draw(st);
      showCover(st);
    },
  });
};

// ---------- the media sequence ----------
const ensureEl = (st: State, i: number): Promise<El | null> => {
  const known = st.loading.get(i);
  if (known) return known;

  const item = st.media[i];
  const p = new Promise<El | null>((resolve) => {
    if (!item) return resolve(null);

    let el: El;
    if (item.type === "video") {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "metadata";
      v.addEventListener("loadedmetadata", () => resolve(v), { once: true });
      v.addEventListener("error", () => resolve(null), { once: true });
      v.src = item.src;
      el = v;
    } else {
      const im = new Image();
      im.decoding = "async";
      im.alt = item.alt ?? "";
      im.addEventListener("load", () => resolve(im), { once: true });
      im.addEventListener("error", () => resolve(null), { once: true });
      im.src = item.src;
      el = im;
    }

    el.setAttribute("aria-hidden", "true");
    el.className = "absolute inset-0 h-full w-full object-contain";
    el.style.visibility = "hidden";
    el.style.opacity = "0";
    st.stage.append(el);
    st.els[i] = el;

    window.setTimeout(() => resolve(null), 8000); // never wait forever on a slow file
  });

  st.loading.set(i, p);
  return p;
};

const playSequence = (st: State, run: number) => {
  const n = st.media.length;
  if (!n) return;

  const show = async (i: number) => {
    const el = await ensureEl(st, i);
    if (run !== st.run || !st.on) return;

    if (!el) {
      // this item failed to load: skip it
      if (n > 1) st.call = gsap.delayedCall(0.4, () => show((i + 1) % n));
      return;
    }

    const prev = st.index >= 0 && st.index !== i ? st.els[st.index] : null;

    gsap.killTweensOf(el);
    if (el instanceof HTMLVideoElement) {
      el.currentTime = 0;
      el.loop = n === 1; // a lone clip loops, clips in a sequence play once
      void el.play().catch(() => {});
    }

    gsap.fromTo(
      el,
      { autoAlpha: 0, y: 28, scale: 1.04 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 0.7, ease: "power3.out", overwrite: true },
    );

    if (prev) {
      gsap.to(prev, {
        autoAlpha: 0,
        y: -20,
        scale: 0.97,
        duration: 0.45,
        ease: "power2.in",
        overwrite: true,
        onComplete: () => {
          if (prev instanceof HTMLVideoElement) prev.pause();
        },
      });
    }

    st.index = i;
    if (n === 1) return; // one item: it stays (and loops, if it is a clip)

    void ensureEl(st, (i + 1) % n); // get the next one ready while this one plays

    const item = st.media[i];
    let moved = false;
    const next = () => {
      if (moved || run !== st.run || !st.on) return;
      moved = true;
      st.call?.kill();
      void show((i + 1) % n);
    };

    const wait = item.hold ?? (item.type === "video" ? VIDEO_CAP : IMAGE_HOLD);
    st.call = gsap.delayedCall(wait, next);
    if (el instanceof HTMLVideoElement && item.hold === undefined) {
      el.onended = next;
    }
  };

  void show(0);
};

// reduced motion: no particles, no cycling, just the first item while the frame is active
const showStatic = async (st: State, run: number) => {
  const el = await ensureEl(st, 0);
  if (run !== st.run || !st.on || !el) return;
  gsap.set(el, { autoAlpha: 1, y: 0, scale: 1 });
  if (el instanceof HTMLVideoElement) {
    el.pause();
    el.currentTime = 0.05;
  }
  st.index = 0;
};

// ---------- on and off ----------
const activate = (st: State) => {
  if (st.on) return;
  st.on = true;
  st.run++;
  const run = st.run;
  st.root.dataset.active = "true";

  if (reduced()) {
    st.cover.style.visibility = "hidden";
    st.canvas.style.visibility = "hidden";
    st.idle = false;
    void showStatic(st, run);
    return;
  }

  // a fresh grid whenever we start from the plain cover, so it always matches the frame's size
  if (st.idle || !st.cells.length) {
    if (!buildMask(st)) {
      st.on = false;
      return;
    }
  }
  st.idle = false;
  showCanvas(st);
  dissolve(st, run);
  playSequence(st, run);
};

const deactivate = (st: State) => {
  if (!st.on) return;
  st.on = false;
  st.run++;
  const run = st.run;
  delete st.root.dataset.active;

  st.call?.kill();
  st.call = null;
  st.index = -1;

  for (const el of st.els) {
    if (!el) continue;
    if (el instanceof HTMLVideoElement) el.onended = null;
    gsap.killTweensOf(el);
    if (reduced()) {
      gsap.set(el, { autoAlpha: 0 });
      if (el instanceof HTMLVideoElement) el.pause();
    } else {
      gsap.to(el, {
        autoAlpha: 0,
        duration: 0.25,
        overwrite: true,
        onComplete: () => {
          if (st.run !== run) return; // it has been woken up again since
          if (el instanceof HTMLVideoElement) {
            el.pause();
            el.currentTime = 0;
          }
        },
      });
    }
  }

  if (reduced() || st.idle) {
    showCover(st);
    return;
  }
  restore(st, run);
};

// start fetching the first item shortly before a frame comes into view
const warm = (st: State) => {
  if ((navigator as any).connection?.saveData) return;
  void ensureEl(st, 0);
};

// ---------- setup ----------
const setup = (root: HTMLElement) => {
  const stage = root.querySelector<HTMLElement>("[data-rf-stage]");
  const cover = root.querySelector<HTMLElement>("[data-rf-cover]");
  const canvas = root.querySelector<HTMLCanvasElement>("[data-rf-mask]");
  if (!stage || !cover || !canvas) return;

  let media: MediaItem[] = [];
  try {
    media = JSON.parse(root.dataset.media ?? "[]");
  } catch {
    media = [];
  }

  const st: State = {
    root,
    stage,
    cover,
    canvas,
    ctx: null,
    media,
    color: root.dataset.color || "#ddd",
    els: [],
    loading: new Map(),
    cells: [],
    cell: 48,
    w: 0,
    h: 0,
    run: 0,
    on: false,
    idle: true,
    index: -1,
    call: null,
  };
  states.add(st);
  byEl.set(root, st);

  // mouse and pen: hover. touch events are ignored here, the observer below handles touch
  root.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch") return;
    activate(st);
  });
  root.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    deactivate(st);
  });

  // keyboard: the frame wakes up when the link around it gets focus
  const trigger = root.closest("a");
  if (trigger) {
    trigger.addEventListener("focusin", () => {
      if (trigger.matches(":focus-visible")) activate(st);
    });
    trigger.addEventListener("focusout", () => deactivate(st));
  }

  warmIO ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const s = byEl.get(e.target);
        if (s) warm(s);
        warmIO?.unobserve(e.target);
      }
    },
    { rootMargin: "600px 0px" },
  );
  warmIO.observe(root);

  // touch has no hover: wake the frame when it is mostly visible, rest it when it is not.
  // whether this device is touch is checked at the moment it fires, not once at load.
  touchIO ??= new IntersectionObserver(
    (entries) => {
      if (!coarse()) return;
      for (const e of entries) {
        const s = byEl.get(e.target);
        if (!s) continue;
        if (e.intersectionRatio >= 0.6) activate(s);
        else if (e.intersectionRatio < 0.25) deactivate(s);
      }
    },
    { threshold: [0, 0.25, 0.6] },
  );
  touchIO.observe(root);
};

const init = () => {
  document.querySelectorAll<HTMLElement>("[data-rf]").forEach((root) => {
    if (root.dataset.rfReady) return;
    root.dataset.rfReady = "true";
    setup(root);
  });
};

// the page is swapped out: stop everything that belonged to it
const teardown = () => {
  states.forEach((st) => {
    gsap.killTweensOf(st.cells);
    st.els.forEach((el) => el && gsap.killTweensOf(el));
    st.call?.kill();
  });
  states.clear();
  drawing.clear();
  if (ticking) {
    gsap.ticker.remove(tick);
    ticking = false;
  }
  warmIO?.disconnect();
  touchIO?.disconnect();
  warmIO = null;
  touchIO = null;
};

document.addEventListener("astro:page-load", init);
document.addEventListener("astro:before-swap", teardown);
init();

// makes this file a module, so its names stay private to it instead of joining the global scope
export {};