// Project cover. Used on the projects page: each project's picture sits behind a regular frosted
// blur with the project's name written across the middle of it in script lettering.
//
// On desktop, hovering the frame fades the blur (and the name with it) away to the sharp picture,
// and then the project's other screens play inside the frame, framed rather than cropped. They do
// not animate: each one cuts to the next every few seconds, forever. Leaving brings the blur back.
//
// On touch devices nothing fades and nothing plays: the blur and the name just stay, and the
// project's own page has the full set of images. That keeps the page calm and light on a phone.
//
// It attaches to any element marked data-rf-card (a wrapper around one project card). It finds the
// card's picture frame and adds its layers inside it, so the frame's size, shape and everything
// around it stay exactly as they were.
//
//   data-title  the name written on the blur
//   data-media  JSON: [{ type: "image" | "video", src, alt?, hold? }, ...]  (optional)
//
//  - desktop: hover (or keyboard focus on a link in the card)
//  - reduced motion: the blur goes and returns instantly, and nothing cycles
//  - media is created lazily, shortly before the frame is near the screen (desktop only)
//  - every change bumps a run number and kills the old tweens, so rapid in and out is safe

import { gsap } from "gsap";

type MediaItem = {
  type: "image" | "video";
  src: string;
  alt?: string;
  hold?: number;
};
type El = HTMLImageElement | HTMLVideoElement;

type State = {
  frame: HTMLElement;
  stage: HTMLElement;
  glass: HTMLElement;
  media: MediaItem[];
  els: (El | undefined)[];
  loading: Map<number, Promise<El | null>>;
  run: number; // bumped on every activate and deactivate, so stale async work can tell it is stale
  on: boolean;
  index: number; // which media item is showing, -1 for none
  call: gsap.core.Tween | null;
};

const IMAGE_HOLD = 1.4; // seconds each image stays before cutting to the next
const VIDEO_CAP = 4; // longest a video plays before the sequence moves on
const SEQUENCE_DELAY = 0.7; // let the blur fade before the screens start

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = () =>
  window.matchMedia("(hover: none), (pointer: coarse)").matches;

const states = new Set<State>();
const byEl = new WeakMap<Element, State>();
let warmIO: IntersectionObserver | null = null;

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

// show or hide one item instantly: no fades, no movement
const cut = (el: El | undefined | null, on: boolean) => {
  if (!el) return;
  el.style.visibility = on ? "visible" : "hidden";
  el.style.opacity = on ? "1" : "0";
};

// the screens cut to the next one every few seconds, and go round forever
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
    if (prev instanceof HTMLVideoElement) prev.pause();
    cut(prev, false);
    cut(el, true);
    if (el instanceof HTMLVideoElement) {
      el.currentTime = 0;
      el.loop = n === 1; // a lone clip loops, clips in a sequence play once
      void el.play().catch(() => {});
    }

    st.index = i;
    if (n === 1) return; // one item: it stays (and loops, if it is a clip)

    void ensureEl(st, (i + 1) % n); // get the next one ready while this one is showing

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
  if (st.on) return;
  st.on = true;
  st.run++;
  const run = st.run;

  // the blur, and the name on it, fade away to the sharp picture
  gsap.to(st.glass, {
    autoAlpha: 0,
    duration: reduced() ? 0 : 0.6,
    ease: "power2.out",
    overwrite: true,
  });
  if (reduced()) return; // no cycling with reduced motion

  if (st.media.length) {
    // once the blur has gone, the screens cut in and start cycling
    st.call = gsap.delayedCall(SEQUENCE_DELAY, () => {
      if (run !== st.run || !st.on) return;
      st.stage.style.visibility = "visible";
      st.stage.style.opacity = "1";
      playSequence(st, run);
    });
  }
};

const deactivate = (st: State) => {
  if (!st.on) return;
  st.on = false;
  st.run++;

  st.call?.kill();
  st.call = null;
  st.index = -1;

  // put the stage away at once; the blur comes back over the cover picture
  st.stage.style.visibility = "hidden";
  st.stage.style.opacity = "0";
  for (const el of st.els) {
    if (!el) continue;
    if (el instanceof HTMLVideoElement) {
      el.onended = null;
      el.pause();
      el.currentTime = 0;
    }
    cut(el, false);
  }

  gsap.to(st.glass, {
    autoAlpha: 1,
    duration: reduced() ? 0 : 0.4,
    ease: "power1.out",
    overwrite: true,
  });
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

  // the cover: a blurred copy of the picture, a soft tint, and the project's name in script.
  // until the blurred copy has loaded it wears the frame's own colour, so the sharp picture
  // underneath is never seen for a moment before the blur arrives.
  const glass = layer(
    document.createElement("div"),
    "overflow:hidden;background-color:inherit;",
  );

  const blur = new Image();
  blur.alt = "";
  blur.decoding = "async";
  blur.loading = "lazy";
  // a little bigger than the frame, so the soft edges of the blur are cropped away
  blur.style.cssText =
    "position:absolute;left:-6%;top:-6%;width:112%;height:112%;object-fit:cover;filter:blur(14px) saturate(1.1);opacity:0;";
  blur.addEventListener("load", () => {
    blur.style.opacity = "1";
  });
  blur.src = img.currentSrc || img.src;

  const tint = layer(document.createElement("div"), "background:rgba(0,0,0,0.18);");

  const name = document.createElement("span");
  name.textContent = host.dataset.title ?? "";
  name.style.cssText =
    'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max-content;max-width:90%;text-align:center;color:#fff;font-family:"Satisfy",serif;font-size:clamp(1.25rem,2.6vw,1.75rem);line-height:1.1;text-shadow:0 2px 16px rgba(0,0,0,0.35);';

  glass.append(blur, tint, name);

  if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
  frame.append(stage, glass);

  const st: State = {
    frame,
    stage,
    glass,
    media,
    els: [],
    loading: new Map(),
    run: 0,
    on: false,
    index: -1,
    call: null,
  };
  states.add(st);
  byEl.set(frame, st);

  host.dataset.rfReady = "true"; // the cover is in place, so the card's own picture may show

  // mouse and pen: hover. touch never fades the blur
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
    gsap.killTweensOf(st.glass);
    st.call?.kill();
  });
  states.clear();
  warmIO?.disconnect();
  warmIO = null;
};

document.addEventListener("astro:page-load", init);
document.addEventListener("astro:before-swap", teardown);
init();

// makes this file a module, so its names stay private to it instead of joining the global scope
export {};