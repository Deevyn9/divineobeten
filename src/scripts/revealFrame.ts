import { gsap } from "gsap";

type MediaItem = {
  type: "image" | "video";
  src: string;
  alt?: string;
  hold?: number;
};
type El = HTMLImageElement | HTMLVideoElement;
// a square of the glass, in whole device pixels so neighbours never leave gaps or overlap
type Cell = { sx: number; sy: number; sw: number; sh: number; a: number };

type State = {
  frame: HTMLElement;
  img: HTMLImageElement;
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  glass: HTMLCanvasElement | null;
  W: number; // canvas size in device pixels
  H: number;
  media: MediaItem[];
  els: (El | undefined)[];
  loading: Map<number, Promise<El | null>>;
  cells: Cell[];
  ready: boolean; // the glass has been drawn
  idle: boolean; // the glass is whole and nothing is animating
  stale: boolean; // the frame was resized while the glass was clearing
  run: number; // bumped on every activate and deactivate, so stale async work can tell it is stale
  on: boolean;
  index: number; // which media item is showing, -1 for none
  call: gsap.core.Tween | null;
  rz: number | undefined;
};

const IMAGE_HOLD = 1.8; // seconds an image stays when it has no hold of its own
const VIDEO_CAP = 6; // longest a video plays before the sequence moves on
const SEQUENCE_DELAY = 0.9; // let the glass clear before the screens start

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = () =>
  window.matchMedia("(hover: none), (pointer: coarse)").matches;

const states = new Set<State>();
const byEl = new WeakMap<Element, State>();
const observers = new Set<ResizeObserver>();
let warmIO: IntersectionObserver | null = null;

// ---------- making the glass ----------
// the picture, cover-fitted and slightly zoomed to match the card's resting image
const coverDraw = (
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  W: number,
  H: number,
  zoom: number,
) => {
  const scale =
    Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
};

const step = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(4, Math.round(w));
  c.height = Math.max(4, Math.round(h));
  const x = c.getContext("2d");
  if (x) {
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
  }
  return c;
};

// Frosted, liquid glass: the picture blurred (by shrinking it and growing it back in two soft
// steps, which works in every browser), a milky body, light sliding across the surface, a soft
// bloom of highlight and a thin rim of light around the edge.
const makeGlass = (img: HTMLImageElement, W: number, H: number, dpr: number) => {
  const glass = document.createElement("canvas");
  glass.width = W;
  glass.height = H;
  const g = glass.getContext("2d");
  if (!g) return glass;

  const small = step(W / 16, H / 16);
  const sx = small.getContext("2d");
  if (sx) coverDraw(sx, img, small.width, small.height, 1.05);

  const mid = step(W / 5, H / 5);
  mid.getContext("2d")?.drawImage(small, 0, 0, mid.width, mid.height);

  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(mid, 0, 0, W, H);

  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(0, 0, W, H);

  const sheen = g.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, "rgba(255,255,255,0.40)");
  sheen.addColorStop(0.45, "rgba(255,255,255,0.05)");
  sheen.addColorStop(1, "rgba(0,0,0,0.12)");
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, H);

  const bloom = g.createRadialGradient(
    W * 0.22,
    H * 0.18,
    0,
    W * 0.22,
    H * 0.18,
    Math.max(W, H) * 0.55,
  );
  bloom.addColorStop(0, "rgba(255,255,255,0.35)");
  bloom.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = bloom;
  g.fillRect(0, 0, W, H);

  g.strokeStyle = "rgba(255,255,255,0.5)";
  g.lineWidth = 2 * dpr;
  g.strokeRect(dpr, dpr, W - 2 * dpr, H - 2 * dpr);

  return glass;
};

// (re)draw the glass for the frame's current size and split it into squares
const buildGlass = (st: State) => {
  const img = st.img;
  if (!img.complete || !img.naturalWidth) return false;

  const rect = st.frame.getBoundingClientRect();
  const cw = Math.round(rect.width);
  const ch = Math.round(rect.height);
  if (!cw || !ch) return false;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(cw * dpr);
  const H = Math.round(ch * dpr);
  st.W = W;
  st.H = H;
  st.canvas.width = W;
  st.canvas.height = H;
  st.ctx = st.canvas.getContext("2d");
  st.glass = makeGlass(img, W, H, dpr);

  const cell = Math.max(36, Math.min(72, Math.round(cw / 12)));
  const cols = Math.ceil(cw / cell);
  const rows = Math.ceil(ch / cell);
  // centre the grid so the partial squares are split between opposite edges
  const ox = (cw - cols * cell) / 2;
  const oy = (ch - rows * cell) / 2;
  const xs = Array.from({ length: cols + 1 }, (_, i) =>
    Math.min(W, Math.max(0, Math.round((ox + i * cell) * dpr))),
  );
  const ys = Array.from({ length: rows + 1 }, (_, i) =>
    Math.min(H, Math.max(0, Math.round((oy + i * cell) * dpr))),
  );

  st.cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sw = xs[c + 1] - xs[c];
      const sh = ys[r + 1] - ys[r];
      if (sw > 0 && sh > 0) st.cells.push({ sx: xs[c], sy: ys[r], sw, sh, a: 1 });
    }
  }
  return true;
};

// ---------- drawing ----------
// one shared ticker, running only while some frame has squares on the move
const drawing = new Set<State>();
let ticking = false;

const draw = (st: State) => {
  const ctx = st.ctx;
  const glass = st.glass;
  if (!ctx || !glass) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, st.W, st.H);

  let whole = true;
  for (const c of st.cells) {
    if (c.a < 0.995) {
      whole = false;
      break;
    }
  }
  if (whole) {
    ctx.drawImage(glass, 0, 0); // one piece, so no seams at rest
    return;
  }

  for (const c of st.cells) {
    if (c.a < 0.01) continue;
    ctx.globalAlpha = c.a;
    ctx.drawImage(glass, c.sx, c.sy, c.sw, c.sh, c.sx, c.sy, c.sw, c.sh);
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

const settle = (st: State) => {
  st.idle = true;
  stopDrawing(st);
  if (st.stale) {
    st.stale = false;
    if (buildGlass(st)) draw(st);
  }
};

// the glass clears square by square, in random order. nothing scales or moves.
const clear = (st: State, run: number) => {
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
      settle(st);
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

    // framed, never cropped or stretched: the whole picture sits inside the frame with room around it
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      "position:absolute;inset:7%;width:86%;height:86%;object-fit:contain;border-radius:6px;visibility:hidden;opacity:0";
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

// ---------- on and off (desktop) ----------
const activate = (st: State) => {
  if (st.on || !st.ready) return;
  st.on = true;
  st.run++;
  const run = st.run;
  st.idle = false;

  if (reduced()) {
    // no animation: the glass is simply gone while the frame is active, and nothing cycles
    st.cells.forEach((c) => (c.a = 0));
    draw(st);
    return;
  }

  clear(st, run);

  if (st.media.length) {
    // let the glass clear first, then bring the stage up and start the screens
    st.call = gsap.delayedCall(SEQUENCE_DELAY, () => {
      if (run !== st.run || !st.on) return;
      gsap.to(st.stage, { autoAlpha: 1, duration: 0.4, overwrite: true });
      playSequence(st, run);
    });
  }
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
  }

  const hideMedia = () => {
    if (st.run !== run) return; // it has been woken up again since
    for (const el of st.els) {
      if (!el) continue;
      gsap.set(el, { autoAlpha: 0 });
      if (el instanceof HTMLVideoElement) {
        el.pause();
        el.currentTime = 0;
      }
    }
  };

  if (reduced()) {
    st.cells.forEach((c) => (c.a = 1));
    draw(st);
    gsap.set(st.stage, { autoAlpha: 0 });
    hideMedia();
    settle(st);
    return;
  }

  gsap.to(st.stage, {
    autoAlpha: 0,
    duration: 0.25,
    overwrite: true,
    onComplete: hideMedia,
  });
  restore(st, run);
};

// start fetching the first item shortly before a frame comes into view (not on touch devices)
const warm = (st: State) => {
  if (coarse() || (navigator as any).connection?.saveData) return;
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
  const img = frame?.querySelector("img") ?? host.querySelector("img");
  if (!frame || !img) {
    host.dataset.rfReady = "true";
    return;
  }

  let media: MediaItem[] = [];
  try {
    media = JSON.parse(host.dataset.media ?? "[]");
  } catch {
    media = [];
  }

  // the layers sit on top of whatever is already in the frame, and take no part in layout
  const layer = (el: HTMLElement, extra = "") => {
    el.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;${extra}`;
    el.setAttribute("aria-hidden", "true");
    return el;
  };
  // the stage is where the screens play. it wears the frame's own background, so they sit framed
  const stage = layer(
    document.createElement("div"),
    "background-color:inherit;visibility:hidden;opacity:0;",
  );
  const canvas = layer(document.createElement("canvas")) as HTMLCanvasElement;
  if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
  frame.append(stage, canvas);

  const st: State = {
    frame,
    img,
    stage,
    canvas,
    ctx: null,
    glass: null,
    W: 0,
    H: 0,
    media,
    els: [],
    loading: new Map(),
    cells: [],
    ready: false,
    idle: true,
    stale: false,
    run: 0,
    on: false,
    index: -1,
    call: null,
    rz: undefined,
  };
  states.add(st);
  byEl.set(frame, st);

  // draw the glass as soon as the picture is there; only then does the picture un-hide
  const ready = () => {
    if (buildGlass(st)) {
      st.ready = true;
      st.idle = true;
      draw(st);
    }
    host.dataset.rfReady = "true";
  };
  if (img.complete && img.naturalWidth) ready();
  else {
    img.addEventListener("load", ready, { once: true });
    img.addEventListener(
      "error",
      () => {
        host.dataset.rfReady = "true";
      },
      { once: true },
    );
  }

  // keep the glass matched to the frame when the window or layout changes
  const ro = new ResizeObserver(() => {
    window.clearTimeout(st.rz);
    st.rz = window.setTimeout(() => {
      if (!st.ready) {
        if (buildGlass(st)) {
          st.ready = true;
          st.idle = true;
          draw(st);
        }
      } else if (st.idle) {
        if (buildGlass(st)) draw(st);
      } else {
        st.stale = true;
      }
    }, 120);
  });
  ro.observe(frame);
  observers.add(ro);

  // mouse and pen: hover. touch never clears the glass
  frame.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch") return;
    activate(st);
  });
  frame.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    deactivate(st);
  });

  // keyboard: the frame clears when a link in the card gets keyboard focus (the picture itself
  // is not a link in your card, so any link inside it counts)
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
};

const init = () => {
  document.querySelectorAll<HTMLElement>("[data-rf-card]").forEach((host) => {
    if (host.dataset.rfSetup) return;
    host.dataset.rfSetup = "true";
    setup(host);
  });
};

// the page is swapped out: stop everything that belonged to it
const teardown = () => {
  states.forEach((st) => {
    gsap.killTweensOf(st.cells);
    gsap.killTweensOf(st.stage);
    st.els.forEach((el) => el && gsap.killTweensOf(el));
    st.call?.kill();
    window.clearTimeout(st.rz);
  });
  states.clear();
  drawing.clear();
  if (ticking) {
    gsap.ticker.remove(tick);
    ticking = false;
  }
  observers.forEach((o) => o.disconnect());
  observers.clear();
  warmIO?.disconnect();
  warmIO = null;
};

document.addEventListener("astro:page-load", init);
document.addEventListener("astro:before-swap", teardown);
init();

// makes this file a module, so its names stay private to it instead of joining the global scope
export {};