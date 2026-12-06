const root = document.documentElement;

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const apply = (dark: boolean) => {
  root.classList.toggle("dark", dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {}
  // anything that samples colours (the nav) syncs in this same frame
  window.dispatchEvent(new Event("theme:change"));
};

const toggleFrom = (origin: HTMLElement) => {
  const dark = !root.classList.contains("dark");
  const start = (document as any).startViewTransition?.bind(document);

  if (!start || reduced()) {
    apply(dark);
    return;
  }

  // the circle starts at the centre of the button and grows to cover the farthest corner
  const rect = origin.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  root.classList.add("theme-switching"); // switches off every css transition until we are done
  const transition = start(() => apply(dark));

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 700,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});

  transition.finished
    .finally(() => root.classList.remove("theme-switching"))
    .catch(() => {});
};

document.addEventListener("click", (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const btn = t.closest<HTMLElement>(".theme-toggle");
  if (btn) toggleFrom(btn);
});