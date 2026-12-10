// Scroll-driven curve for the whole site. While the page scrolls, large images, videos and
// image containers bend: scrolling down curves the bottom edge, scrolling up curves the top
// edge, and they settle back to flat when you stop.
//
// What curves, with no markup needed:
//   - any big <img> or <video> inside <main>; if its parent clips it (overflow hidden), the parent
//     curves instead, so the background and padding bend together with the picture
//   - anything you mark with data-scroll-curve (the element needs overflow-hidden)
// What stays flat: small things (icons, avatars), anything inside [data-no-curve], and the
// hover previews in lists.
//
// One loop for the whole site, rebuilt on every page load.

const MAX = 44; // most the edge can curve, in px (desktop)
const MAX_MOBILE = 26; // and on phones
const GAIN = 0.9; // px of curve per px scrolled per frame
const EASE = 0.12; // how quickly it follows the scroll and settles back
const MIN_W = 200; // smaller than this stays flat
const MIN_H = 120;

let els: HTMLElement[] = [];
let raf = 0;
let lastY = 0;
let curve = 0; // eased and signed: positive while scrolling down, negative while scrolling up
let lastDown = -1;
let lastUp = -1;
let timers: number[] = [];

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clip = (el: HTMLElement) => {
  const s = getComputedStyle(el);
  const hides = (v: string) => v === "hidden" || v === "clip";
  return hides(s.overflowX) && hides(s.overflowY);
};

const flatten = (el: HTMLElement) => {
  el.style.borderBottomLeftRadius = "";
  el.style.borderBottomRightRadius = "";
  el.style.borderTopLeftRadius = "";
  el.style.borderTopRightRadius = "";
};

// work out what should curve on this page right now
const refresh = () => {
  const found = new Set<HTMLElement>();

  document
    .querySelectorAll<HTMLElement>("[data-scroll-curve]")
    .forEach((el) => found.add(el));

  document
    .querySelectorAll<HTMLElement>("main img, main video")
    .forEach((media) => {
      if (
        media.closest(
          "[data-no-curve], [data-ll-frame], .ll-media-wrap, [data-scroll-curve]",
        )
      )
        return;
      const parent = media.parentElement;
      const host =
        parent && parent !== document.body && clip(parent) ? parent : media;
      if (host.closest("[data-no-curve]")) return;
      found.add(host);
    });

  // tiny things (icons, avatars) stay flat
  const next = [...found].filter(
    (el) => el.offsetWidth >= MIN_W && el.offsetHeight >= MIN_H,
  );

  for (const el of els) if (!next.includes(el)) flatten(el);
  els = next;
  lastDown = -1; // force a repaint on the next frame
  lastUp = -1;
};

const paint = (down: number, up: number) => {
  // radii are elliptical: 50% across, `px` deep, which draws one smooth curve through the middle
  const bottom = down > 0.2 ? `50% ${down.toFixed(1)}px` : "";
  const top = up > 0.2 ? `50% ${up.toFixed(1)}px` : "";
  for (const el of els) {
    el.style.borderBottomLeftRadius = bottom;
    el.style.borderBottomRightRadius = bottom;
    el.style.borderTopLeftRadius = top;
    el.style.borderTopRightRadius = top;
  }
};

const frame = () => {
  const y = window.scrollY;
  const velocity = y - lastY;
  lastY = y;

  const max = window.innerWidth < 768 ? MAX_MOBILE : MAX;
  const target = Math.max(-max, Math.min(max, velocity * GAIN));
  curve += (target - curve) * EASE;

  const down = Math.max(0, curve);
  const up = Math.max(0, -curve);

  // only touch the DOM when the shape actually changed
  if (Math.abs(down - lastDown) > 0.05 || Math.abs(up - lastUp) > 0.05) {
    lastDown = down;
    lastUp = up;
    paint(down, up);
  }

  raf = requestAnimationFrame(frame);
};

const teardown = () => {
  cancelAnimationFrame(raf);
  raf = 0;
  timers.forEach((t) => window.clearTimeout(t));
  timers = [];
  for (const el of els) flatten(el);
  els = [];
  curve = 0;
  lastDown = -1;
  lastUp = -1;
};

let debounce: number | undefined;
const refreshSoon = () => {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(refresh, 150);
};

const start = () => {
  teardown();
  if (reduced()) return;
  refresh();
  lastY = window.scrollY;
  raf = requestAnimationFrame(frame);
  // lazy images get their size after the page loads, so look again shortly
  timers.push(window.setTimeout(refresh, 600), window.setTimeout(refresh, 1800));
};

document.addEventListener("astro:page-load", start);
document.addEventListener("astro:before-swap", teardown);
window.addEventListener("resize", refreshSoon);
// an image finishing loading can change what counts as "big"
document.addEventListener("load", refreshSoon, true);
start();

// makes this file a module, so its names stay private to it instead of joining the global scope
export {};