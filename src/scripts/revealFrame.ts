// Project reveal. Used on the projects page: each project's picture is covered by a solid colour.
// On hover the colour breaks into large squares that turn transparent in a random, organic order,
// and a sequence of screenshots and clips plays underneath, one at a time. Leaving puts it back.
//
// It attaches to any element marked data-rf-card (a wrapper around one project card). It finds the
// card's picture frame and adds its layers inside it, so the frame's size, shape and everything
// around it stay exactly as they were.
//
//   data-color  the mask colour
//   data-media  JSON: [{ type: "image" | "video", src, alt?, hold? }, ...]
//
//  - desktop: hover (or keyboard focus on the link around the card)
//  - touch: the frame wakes when it is mostly on screen and rests when it leaves
//  - reduced motion: no squares and no cycling, the first item simply shows while active
//  - media is created lazily, shortly before the frame is near the screen
//  - every change bumps a run number and kills the old tweens, so rapid in and out is safe

import { gsap } from "gsap";

type MediaItem = {
  type: "image" | "video";
  src: string;
  alt?: string;
  hold?: number;
};
type El = HTMLImageElement | HTMLVideoElement;
type Cell = { x: number; y: number; a: number };

type State = {
  frame: HTMLElement;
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
  index: number; // which media item is showing, -1 for none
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
    if (c.a < 0.01) continue;
    // fully solid squares overlap by a hair so no seams show; fading ones sit edge to edge
    const pad = c.a > 0.98 ? 0.5 : 0;
    ctx.globalAlpha = c.a;
    ctx.fillRect(c.x - pad, c.y - pad, st.cell + pad * 2, st.cell + pad * 2);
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
  const rect = st.frame.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (!w || !h) return false;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cell = Math.max(36, Math.min(72, Math.round(w / 12)));
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  // centre the grid so the partial squares are split between opposite edges
  const ox = Math.round((w - cols * cell) / 2);
  const oy = Math.round((h - rows * cell) / 2);

  st.w = w;
  st.h = h;
  st.cell = cell;
  st.cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      st.cells.push({ x: ox + c * cell, y: oy + r * cell, a: 1 });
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

// the colour fades away square by square, in random order. nothing scales or moves.
const dissolve = (st: State, run: number) => {
  startDrawing(st);
  gsap.to(st.cells, {
    a: 0,
    duration: 0.45,
    ease: "power1.inOut",
    stagger: { amount: 0.75, from: "random" },
    overwrite: true,
    onComplete: () => {
      if (st.run !== run) return;
      draw(st); // one last clear, then stop spending frames on it
      stopDrawing(st);
    },
  });
};

// ...and comes back the same way
const restore = (st: State, run: number) => {
  startDrawing(st);
  gsap.to(st.cells, {
    a: 1,
    duration: 0.3,
    ease: "power1.out",
    stagger: { amount: 0.4, from: "random" },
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
    el.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;visibility:hidden;opacity:0";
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

// reduced motion: no squares, no cycling, just the first item while the frame is active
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
const clips = (el: HTMLElement) => {
  const s = getComputedStyle(el);
  const hides = (v: string) => v === "hidden" || v === "clip";
  return hides(s.overflowX) && hides(s.overflowY);
};

// the picture frame is the nearest clipping box around the card's image
const findFrame = (host: HTMLElement) => {
  const img = host.querySelector("img");
  if (!img) return null;
  let node: HTMLElement | null = img.parentElement;
  while (node && node !== host) {
    if (clips(node)) return node;
    node = node.parentElement;
  }
  return img.parentElement;
};

const setup = (host: HTMLElement) => {
  const frame = findFrame(host);
  if (!frame) return;

  let media: MediaItem[] = [];
  try {
    media = JSON.parse(host.dataset.media ?? "[]");
  } catch {
    media = [];
  }
  const color = host.dataset.color || "#ddd";

  // the layers sit on top of whatever is already in the frame, and take no part in layout
  const layer = (el: HTMLElement, extra = "") => {
    el.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;${extra}`;
    return el;
  };
  const stage = layer(document.createElement("div"));
  const cover = layer(document.createElement("div"), `background:${color};`);
  const canvas = layer(document.createElement("canvas"), "visibility:hidden;") as HTMLCanvasElement;
  cover.setAttribute("aria-hidden", "true");
  canvas.setAttribute("aria-hidden", "true");
  stage.setAttribute("aria-hidden", "true");
  if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
  frame.append(stage, cover, canvas);

  const st: State = {
    frame,
    stage,
    cover,
    canvas,
    ctx: null,
    media,
    color,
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
  byEl.set(frame, st);

  // mouse and pen: hover. touch is handled by the observer below
  frame.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch") return;
    activate(st);
  });
  frame.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    deactivate(st);
  });

  // keyboard: the frame wakes when a link in the card gets keyboard focus (the picture itself is
  // not a link in your card, so any link inside it counts)
  const trigger = frame.closest("a") ?? host;
  trigger.addEventListener("focusin", (e) => {
    const target = e.target as Element;
    if (target.matches(":focus-visible")) activate(st);
  });
  trigger.addEventListener("focusout", () => deactivate(st));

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
  warmIO.observe(frame);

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
  touchIO.observe(frame);
};

const init = () => {
  document.querySelectorAll<HTMLElement>("[data-rf-card]").forEach((host) => {
    if (host.dataset.rfReady) return;
    setup(host);
    host.dataset.rfReady = "true"; // also un-hides the card image (see the page's style)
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