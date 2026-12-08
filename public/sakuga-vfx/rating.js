// Sakuga Rating: five stars that pop in one after another. The last one lit gets a fan of wedges and a hollow ポン;
// five stars gets a burst behind it as well.
//
// One file, no dependencies. Load it with a script tag and use <sakuga-rating label="Rating"></sakuga-rating>.
// Read el.value (0 to 5). It fires change. Clicking the lit star again clears it. With a name, it is sent with its form.
(() => {
  function component(fx) {
    const {
      Spring,
      clamp,
      later,
      at,
      esc,
      puff,
      ticks,
      burst,
      shards,
      sfx,
      kira,
      hollow,
    } = fx;
    const STAR =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg>';

    class SakugaRating extends fx.Base {
      static formAssociated = true;
      static observedAttributes = ["value", "disabled"];
      static css = `
    .stars { display: flex; }
    button { width: 44px; height: 44px; padding: 2px; border: 0; background: none; cursor: pointer; will-change: transform; }
    button:disabled { cursor: not-allowed; opacity: .5; }
    svg { width: 100%; height: 100%; fill: var(--sk-card); stroke: var(--sk-ink); stroke-width: 2.3; stroke-linejoin: round; overflow: visible; }
    .lit svg { fill: var(--sk-pri); }`;
      get value() {
        return this.score ?? +(this.getAttribute("value") || 0);
      }
      set value(n) {
        if (this.btns) this.set(clamp(Math.round(+n || 0), 0, 5), true);
        else this.setAttribute("value", n);
      }
      get disabled() {
        return this.hasAttribute("disabled");
      }
      set disabled(v) {
        this.toggleAttribute("disabled", !!v);
      }
      attributeChangedCallback(name, _, v) {
        if (!this.btns) return;
        if (name === "value") this.value = v;
        else for (const b of this.btns) b.disabled = this.disabled;
      }
      render() {
        return `<div class="stars" role="radiogroup" part="stars" aria-label="${esc(this.getAttribute("label") || "Rating")}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" part="star" aria-checked="false" tabindex="-1" aria-label="${n} star${n > 1 ? "s" : ""}"${this.disabled ? " disabled" : ""}>${STAR}</button>`).join("")}</div>`;
      }
      set(n, quiet) {
        const was = this.score;
        this.score = n;
        this.internals.setFormValue(n ? String(n) : null);
        this.btns.forEach((b, i) => {
          b.setAttribute("aria-checked", String(i + 1 === n));
          b.tabIndex = (n ? i + 1 === n : i === 0) ? 0 : -1;
          if (quiet) {
            b.classList.toggle("lit", i < n);
            return;
          }
          later(Math.max(0, i - was) * 60, () => {
            // they light one after another
            b.classList.toggle("lit", i < n);
            if (!(i < n && i >= was)) return;
            this.sp[i].x = 0.35;
            const c = at(b);
            puff(c.x, c.y + 14, { size: 5, n: 2, life: 0.4 });
            if (i !== n - 1) return;
            ticks(c.x, c.y, {
              dir: -Math.PI / 2,
              n: 9,
              r: 20,
              len: n === 5 ? 26 : 17,
              fan: 0.698,
              life: 0.55,
            });
            if (n === 5) {
              burst(c.x, c.y, { r: 46, life: 0.4, layer: this.back });
              shards(c.x, c.y, { n: 6, size: 5, arc: 6.28 });
            }
            sfx("pon", c.x + 20, c.y - 56, {
              size: n === 5 ? 120 : 92,
              rot: 0.08,
              life: 0.85,
              ...hollow(),
            });
            later(300, () => kira(c.x - 22, c.y - 30, { r: 8 }));
          });
        });
        if (!quiet) this.dispatchEvent(new Event("change", { bubbles: true }));
      }
      setup() {
        this.btns = this.$$("button");
        this.sp = this.btns.map(() => new Spring(1, 560, 12));
        this.back = this.backLayer();
        this.score = 0;
        this.btns.forEach((b, i) => {
          b.addEventListener("click", () =>
            this.set(this.score === i + 1 ? 0 : i + 1),
          );
          b.addEventListener("keydown", (e) => {
            const d = {
              ArrowRight: 1,
              ArrowUp: 1,
              ArrowLeft: -1,
              ArrowDown: -1,
            }[e.key];
            if (!d) return;
            e.preventDefault();
            const n = clamp((this.score || (d > 0 ? 0 : 2)) + d, 1, 5);
            this.set(n);
            this.btns[n - 1].focus();
          });
        });
        this.set(
          clamp(Math.round(+this.getAttribute("value") || 0), 0, 5),
          true,
        );
      }
      frame(dt) {
        this.btns.forEach((b, i) => {
          const y = this.sp[i].step(dt);
          b.style.transform =
            Math.abs(y - 1) < 0.001
              ? ""
              : `scale(${y}) rotate(${(1 - y) * -34}deg)`;
        });
      }
    }
    fx.define("sakuga-rating", SakugaRating);
  }

  // >>> sakuga core (copied from core.js by tools/build.mjs: edit core.js, not this block)
  // Sakuga VFX core: springs, the effects layer and the lettering, shared by every component.
  // Each component file carries a copy of this between its core markers, so any one file works on its own. The first one loaded
  // sets window.SakugaFX and the others use it. Edit this file, then run `node tools/build.mjs` to stamp it into the components.
  (() => {
    "use strict";
    if (window.SakugaFX) return;
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const rnd = (a = 1, b) =>
      b === undefined ? Math.random() * a : a + Math.random() * (b - a);
    const out = (t) => 1 - (1 - t) ** 3,
      inn = (t) => t * t * t,
      back = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

    // A spring: the thing that makes a control overshoot and settle instead of stopping dead.
    class Spring {
      constructor(x = 0, k = 300, d = 20) {
        this.x = x;
        this.v = 0;
        this.to = x;
        this.k = k;
        this.d = d;
      }
      step(dt) {
        if (!(dt > 0)) return this.x;
        for (let n = Math.ceil(dt / 0.008), h = dt / n; n--; ) {
          this.v += (-this.k * (this.x - this.to) - this.d * this.v) * h;
          this.x += this.v * h;
        }
        return this.x;
      }
    }

    // ───────── the palette ─────────
    // P is for the effects; the CSS variables below are for the controls.
    const P = {
      fill: "#ffffff",
      shade: "#b8b3ff",
      line: "#5a4fd8",
      accent: "#ff5fa8",
      ink: "#1d1a4a",
      sfx: ["#1d1a4a", "#ffffff"],
    };
    const VARS =
      "--sk-card:#fff;--sk-ink:#1d1a4a;--sk-dim:#8580b0;--sk-soft:#b8b3ff;--sk-pri:#8f8df7;--sk-pri-ink:#1d1a4a;--sk-acc:#ff5fa8;--sk-track:#c9cbe0;--sk-r:15px;--sk-bw:3.2px;--sk-sh:6px 7px 0 var(--sk-soft);--sk-btn-sh:var(--sk-sh);--sk-btn-line:var(--sk-ink);--sk-alt-sh:var(--sk-sh);--sk-alt-line:var(--sk-ink);--sk-tick:var(--sk-ink);--sk-fill:var(--sk-acc);--sk-on-pri:#fff;";
    // :where() keeps these at no specificity, so a page's own :root { --sk-acc: ... } wins.
    const pageCss = `:where(:root){${VARS}}
canvas.sakuga-fx{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000}`;
    const pageStyle = Object.assign(document.createElement("style"), {
      textContent: pageCss,
    });
    document.head.append(pageStyle);

    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let calm = reduce.matches;
    reduce.addEventListener?.("change", (e) => {
      calm = e.matches;
    });

    // ───────── layers ─────────
    // The front layer is one fixed canvas over the whole page. A component can also have a back layer: a canvas inside it, behind the control.
    // Effects are placed in page coordinates, so they scroll with their control.
    let g = null,
      dpr = 1;
    const front = { c: null, g: null, live: [], dirty: false },
      layers = [front];
    function ensureFront() {
      if (!document.body) return;
      // a page swap (Astro, Turbo, htmx) throws away the head style and the body canvas: put them back
      if (!pageStyle.isConnected) document.head.append(pageStyle);
      if (front.c) {
        if (!front.c.isConnected) document.body.append(front.c);
        return;
      }
      front.c = Object.assign(document.createElement("canvas"), {
        className: "sakuga-fx",
      });
      front.c.setAttribute("aria-hidden", "true");
      document.body.append(front.c);
      front.g = front.c.getContext("2d");
      size();
    }
    function size() {
      dpr = Math.min(2.5, devicePixelRatio || 1);
      if (front.c) {
        front.c.width = innerWidth * dpr;
        front.c.height = innerHeight * dpr;
      }
    }
    addEventListener("resize", size);
    function backLayer(canvas) {
      const L = {
        c: canvas,
        g: canvas.getContext("2d"),
        live: [],
        dirty: false,
      };
      layers.push(L);
      return L;
    }
    const add = (life, draw, L) => {
      const p = { t: 0, life, draw };
      if (!calm) {
        L = L || front;
        if (L === front) ensureFront();
        L.live.push(p);
        start();
      }
      return p;
    };
    // an effect with no end: it draws every frame until its handle is marked dead. layer puts it on a component's back layer.
    const persist = (draw, layer) => add(Infinity, draw, layer);
    function tick(dt) {
      for (const L of layers) {
        if (!L.c || (!L.live.length && !L.dirty)) continue;
        let ox = scrollX,
          oy = scrollY;
        if (L !== front) {
          // a back layer: keep its pixels matched to where it sits
          if (!L.c.isConnected) {
            L.live = [];
            L.dirty = false;
            continue;
          }
          const r = L.c.getBoundingClientRect(),
            w = Math.round(r.width * dpr),
            h = Math.round(r.height * dpr);
          if (L.c.width !== w) L.c.width = w;
          if (L.c.height !== h) L.c.height = h;
          ox += r.left;
          oy += r.top;
        }
        g = L.g;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, L.c.width / dpr, L.c.height / dpr);
        g.translate(-ox, -oy);
        g.lineJoin = g.lineCap = "round";
        L.live = L.live.filter((p) => !p.dead && (p.t += dt) < p.life);
        for (const p of L.live) {
          g.save();
          p.draw(p.t / p.life, p.t, dt);
          g.restore();
        }
        L.dirty = L.live.length > 0;
      }
    }

    // ───────── the clock ─────────
    // One loop for every component. later() runs on this clock, not on setTimeout, so a film can step it a frame at a time.
    let now = 0,
      last = 0,
      running = false;
    const frames = new Set(),
      timers = [];
    const later = (ms, f) => {
      timers.push({ at: now + ms / 1000, f });
      start();
    };
    function advance(dt) {
      now += dt;
      const due = timers.filter((q) => q.at <= now).sort((a, b) => a.at - b.at);
      if (due.length) for (const q of due) timers.splice(timers.indexOf(q), 1);
      for (const q of due) q.f();
      for (const f of frames) f(dt);
      tick(dt);
    }
    function loop(ms) {
      if (!running) return;
      const dt = clamp((ms - last) / 1000, 0, 0.034);
      last = ms; // a frame's timestamp can be earlier than the moment the loop started
      if (!api.paused) advance(dt);
      if (
        !frames.size &&
        !timers.length &&
        layers.every((L) => !L.live.length && !L.dirty)
      ) {
        running = false;
        return;
      }
      requestAnimationFrame(loop);
    }
    function start() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(loop);
    }

    // ───────── the effects ─────────
    // circles drawn as one shape: outline, shadow tone, then the light side slid up and to the left
    function blob(cs, lw = 1.5, _, { lx = -1, arcs = false, deep = 1 } = {}) {
      const u = new Path2D();
      for (const [x, y, r] of cs)
        if (r > 0.3) {
          u.moveTo(x + r, y);
          u.arc(x, y, r, 0, TAU);
        }
      g.save();
      g.lineWidth = lw * 2;
      g.strokeStyle = P.line;
      g.stroke(u);
      g.restore();
      g.save();
      g.clip(u);
      g.fillStyle = P.shade;
      g.fillRect(-1e4, -1e4, 2e4, 2e4);
      const r = cs[0] ? cs[0][2] : 8;
      g.save();
      g.translate(lx * r * 0.2 * deep, -r * 0.26 * deep);
      g.fillStyle = P.fill;
      g.fill(u);
      g.restore();
      if (arcs) {
        g.strokeStyle = P.line;
        g.lineWidth = lw * 0.75;
        g.beginPath();
        for (const [x, y, rr] of cs)
          if (rr > 3) {
            g.moveTo(x + Math.cos(-2.7) * rr, y + Math.sin(-2.7) * rr);
            g.arc(x, y, rr, -2.7, -0.5);
          }
        g.stroke();
      } // the cumulus lines inside the cloud
      g.restore();
    }
    function shape(path, lw = 1.5, off = 3, fill = P.fill) {
      g.save();
      g.lineWidth = lw * 2;
      g.strokeStyle = P.line;
      g.stroke(path);
      g.restore();
      g.save();
      g.clip(path);
      g.fillStyle = P.shade;
      g.fillRect(-1e4, -1e4, 2e4, 2e4);
      g.translate(-off * 0.7, -off);
      g.fillStyle = fill;
      g.fill(path);
      g.restore();
    }
    // a puff of smoke: lobes swell out with a little overshoot, roll, and shrink away
    function puff(
      x,
      y,
      { n = 5, size = 13, vx = 0, vy = -18, life = 0.8, spread = 1 } = {},
    ) {
      const lobes = Array.from({ length: n }, (_, i) => ({
        a: (i / n) * TAU + rnd(0.6),
        d: rnd(0.25, 0.9) * size * spread,
        r: rnd(0.55, 1) * size,
        ph: rnd(TAU),
        sp: rnd(0.6, 1.3),
      }));
      lobes.unshift({ a: 0, d: 0, r: size, ph: 0, sp: 1 });
      add(life, (k, t) => {
        const grow = back(clamp(t / 0.22)),
          die = 1 - inn(clamp((k - 0.55) / 0.45)),
          px = x + vx * out(k) * life,
          py = y + vy * out(k) * life;
        blob(
          lobes.map((l) => [
            px + Math.cos(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9),
            py +
              Math.sin(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9) -
              out(k) * 5 * l.sp,
            l.r * grow * die * (1 + Math.sin(t * 9 + l.ph) * 0.05),
          ]),
          1.5,
          true,
          { lx: 0.5, arcs: size > 6.5, deep: 1.5 },
        );
      });
    }
    // the impact: pink needles, a star in the shadow tone, and a white star on top; it leaves by its points thinning to nothing
    function burst(x, y, { r = 44, spikes = 13, life = 0.34, layer } = {}) {
      const j = Array.from({ length: spikes * 2 }, (_, i) =>
          i % 2 ? rnd(0.34, 0.5) : rnd(0.75, 1.15),
        ),
        rot = rnd(TAU),
        pins = Array.from({ length: 8 }, (_, i) => ({
          a: (i / 8) * TAU + rnd(0.5),
          l: rnd(1.25, 1.75),
          w: rnd(0.03, 0.055),
        }));
      const star = (R, turn, inner = 1) => {
        const p = new Path2D();
        j.forEach((m, i) => {
          const a = rot + turn + (i / j.length) * TAU,
            rr = R * (i % 2 ? m * inner : m);
          p[i ? "lineTo" : "moveTo"](
            x + Math.cos(a) * rr,
            y + Math.sin(a) * rr,
          );
        });
        p.closePath();
        return p;
      };
      add(
        life,
        (k) => {
          const R = r * out(clamp(k / 0.3)),
            hollow = 1 + inn(clamp((k - 0.35) / 0.65)) * 1.3,
            r0 = R * 0.6 * Math.min(1.9, hollow);
          g.save();
          g.fillStyle = P.accent;
          g.beginPath();
          for (const n of pins) {
            const l = R * n.l;
            if (l <= r0) continue;
            g.moveTo(
              x + Math.cos(n.a - n.w) * r0,
              y + Math.sin(n.a - n.w) * r0,
            );
            g.lineTo(x + Math.cos(n.a) * l, y + Math.sin(n.a) * l);
            g.lineTo(
              x + Math.cos(n.a + n.w) * r0,
              y + Math.sin(n.a + n.w) * r0,
            );
          }
          g.fill();
          g.restore();
          const big = star(R * 1.16, 0.19, hollow);
          g.save();
          g.fillStyle = P.shade;
          g.fill(big);
          g.strokeStyle = P.line;
          g.lineWidth = 1.2;
          g.stroke(big);
          g.restore();
          shape(star(R * 0.84, 0, hollow), 1.4, 3);
        },
        layer,
      );
    }
    // chips of crystal: long facets with one edge line, tumbling and falling
    function shards(
      x,
      y,
      {
        n = 7,
        speed = 190,
        size = 5,
        life = 0.75,
        dir = -Math.PI / 2,
        arc = Math.PI,
        grav = 420,
      } = {},
    ) {
      for (let i = 0; i < n; i++) {
        const a = dir + rnd(-arc, arc) / 2,
          v = speed * rnd(0.5, 1.15),
          s = size * rnd(0.6, 1.4),
          spin = rnd(-7, 7),
          pts = [
            [-1.4, 0.1],
            [-0.6, -0.7],
            [1.2, -0.45],
            [1.5, 0.15],
            [0.4, 0.75],
          ].map(([px, py]) => [px * rnd(0.8, 1.2), py * rnd(0.8, 1.2)]);
        add(life * rnd(0.7, 1), (k, t) => {
          const px = x + Math.cos(a) * v * t,
            py = y + Math.sin(a) * v * t + grav * t * t,
            sc = s * (1 - inn(clamp((k - 0.6) / 0.4)));
          g.translate(px, py);
          g.rotate(spin * t + a);
          const p = new Path2D();
          pts.forEach(([u, w], q) =>
            p[q ? "lineTo" : "moveTo"](u * sc, w * sc),
          );
          p.closePath();
          shape(p, 1.1, sc * 0.45, P.fill);
          if (sc > 2.5) {
            g.strokeStyle = P.line;
            g.lineWidth = 0.9;
            g.beginPath();
            g.moveTo(pts[1][0] * sc, pts[1][1] * sc);
            g.lineTo(pts[4][0] * sc, pts[4][1] * sc);
            g.stroke();
          }
        });
      }
    }
    function ring(x, y, { rx = 40, ry = 12, life = 0.5, w = 5 } = {}) {
      add(life, (k) => {
        const s = out(k),
          lw = w * (1 - k);
        g.beginPath();
        g.ellipse(x, y, rx * (0.3 + s), ry * (0.3 + s), 0, 0, TAU);
        g.strokeStyle = P.line;
        g.lineWidth = lw + 2.4;
        g.stroke();
        g.strokeStyle = P.fill;
        g.lineWidth = lw;
        if (lw > 0.3) g.stroke();
      });
    }
    // a splash crown: tongues of water rise out of a line and fall back with foam on their tips, drops fly
    function splash(x, y, { w = 34, h = 26, life = 0.7 } = {}) {
      const n = 7,
        ts = Array.from({ length: n }, (_, i) => ({
          u: i / (n - 1) - 0.5,
          h: h * rnd(0.55, 1.1) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.7),
          lean: rnd(-0.4, 0.4),
          d: rnd(0, 0.14),
        }));
      add(life, (k) => {
        const p = new Path2D(),
          tips = [];
        p.moveTo(x - w * 0.62, y);
        ts.forEach((s) => {
          const kk = clamp((k - s.d) / 0.8),
            up = Math.sin(kk * Math.PI) * s.h * (1 - kk * 0.25),
            bx = x + s.u * w,
            half = (w / n) * 0.62,
            tx = bx + (s.u * 1.6 + s.lean) * up * 0.5;
          tips.push([tx, y - up, up]);
          p.quadraticCurveTo(bx - half, y - up * 0.25, tx, y - up);
          p.quadraticCurveTo(bx + half * 0.5, y - up * 0.3, bx + half, y);
        });
        p.lineTo(x + w * 0.62, y);
        p.closePath();
        g.save();
        g.lineWidth = 2.8;
        g.strokeStyle = P.line;
        g.stroke(p);
        g.restore();
        g.fillStyle = P.shade;
        g.fill(p);
        g.save();
        g.clip(p);
        g.fillStyle = P.fill;
        for (const [tx, ty, up] of tips)
          if (up > 4) {
            g.beginPath();
            g.ellipse(tx, ty + up * 0.2, up * 0.2 + 1.4, up * 0.34, 0, 0, TAU);
            g.fill();
          }
        g.restore();
      });
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + rnd(-1.1, 1.1),
          v = rnd(100, 210),
          r0 = rnd(2, 4); // drops are teardrops, pointed the way they came from
        add(life * rnd(0.8, 1.15), (k, t) => {
          const px = x + Math.cos(a) * v * t,
            py = y - 6 + Math.sin(a) * v * t + 520 * t * t,
            r = r0 * (1 - inn(clamp((k - 0.6) / 0.4))),
            ang = Math.atan2(Math.sin(a) * v + 1040 * t, Math.cos(a) * v),
            d = new Path2D();
          g.translate(px, py);
          g.rotate(ang);
          d.moveTo(-r * 2.6, 0);
          d.quadraticCurveTo(-r * 0.6, -r * 1.05, r * 0.5, -r * 0.9);
          d.arc(r * 0.4, 0, r * 0.95, -1.4, 1.4);
          d.quadraticCurveTo(-r * 0.6, r * 1.05, -r * 2.6, 0);
          if (r > 0.5) shape(d, 1, r * 0.5);
        });
      }
    }
    // a slash: a crescent whose head races ahead and whose tail catches up
    function slash(
      x,
      y,
      { len = 110, ang = -0.5, life = 0.42, thick = 15, col } = {},
    ) {
      const R = len * 0.9,
        cx = x - Math.cos(ang - Math.PI / 2) * R * 0.86,
        cy = y - Math.sin(ang - Math.PI / 2) * R * 0.86,
        a0 = ang - Math.PI / 2 - 0.62,
        sweep = 1.24,
        c = col || P.accent;
      add(life, (k) => {
        const head = out(clamp(k / 0.42)),
          tail = inn(clamp((k - 0.22) / 0.78));
        if (head - tail < 0.01) return;
        const cres = (T) => {
          const p = new Path2D(),
            N = 26;
          for (let i = 0; i <= N; i++) {
            const u = lerp(tail, head, i / N),
              a = a0 + sweep * u;
            p[i ? "lineTo" : "moveTo"](
              cx + Math.cos(a) * R,
              cy + Math.sin(a) * R,
            );
          }
          for (let i = N; i >= 0; i--) {
            const q = i / N,
              u = lerp(tail, head, q),
              a = a0 + sweep * u,
              rr = R - T * Math.sin(q * Math.PI) ** 0.7;
            p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
          }
          p.closePath();
          return p;
        };
        g.save();
        g.fillStyle = c;
        g.fill(cres(thick));
        g.restore();
        g.fillStyle = P.fill;
        g.fill(cres(thick * 0.42));
        g.strokeStyle = P.line;
        g.lineWidth = 1.3;
        g.stroke(cres(thick));
      });
    }
    // speed lines: strokes that shoot out one way and thin away
    function lines(
      x,
      y,
      { n = 7, dir = Math.PI, len = 46, spread = 26, life = 0.3 } = {},
    ) {
      for (let i = 0; i < n; i++) {
        const o = rnd(-spread, spread),
          l = len * rnd(0.5, 1.3),
          d = rnd(0, 0.25),
          w = rnd(1, 2.6);
        add(life, (k) => {
          const kk = clamp((k - d) / (1 - d)),
            a = out(kk),
            b = inn(kk),
            px = x - Math.sin(dir) * o,
            py = y + Math.cos(dir) * o;
          g.strokeStyle = P.line;
          g.lineWidth = w * (1 - b);
          g.beginPath();
          g.moveTo(
            px + Math.cos(dir) * l * b * 1.4,
            py + Math.sin(dir) * l * b * 1.4,
          );
          g.lineTo(
            px + Math.cos(dir) * l * (0.2 + a * 1.2),
            py + Math.sin(dir) * l * (0.2 + a * 1.2),
          );
          if (kk > 0) g.stroke();
        });
      }
    }
    // accent ticks: little wedges that point at something and fly off it
    function ticks(
      x,
      y,
      { n = 3, r = 16, len = 9, dir = -0.9, life = 0.4, fan = 0.42 } = {},
    ) {
      add(life, (k) => {
        const a = out(clamp(k / 0.5)),
          b = inn(clamp((k - 0.4) / 0.6));
        g.save();
        g.fillStyle = P.accent;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const an = dir + (i - (n - 1) / 2) * fan,
            r0 = r + len * b * 1.25,
            r1 = r + len * a * 1.25,
            hw = 0.07 + 2.2 / (r1 + 8);
          if (r1 - r0 < 0.6) continue;
          g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0);
          g.lineTo(x + Math.cos(an - hw) * r1, y + Math.sin(an - hw) * r1);
          g.lineTo(x + Math.cos(an + hw) * r1, y + Math.sin(an + hw) * r1);
          g.closePath();
        }
        g.fill();
        g.restore();
      });
    }
    // a smoke ring: a lumpy hoop that drifts off and shrinks
    function donut(
      x,
      y,
      { r = 20, vx = 30, vy = -50, life = 1, tilt = -0.25 } = {},
    ) {
      const ph = rnd(TAU);
      add(life, (k, t) => {
        const s = back(clamp(t / 0.22)) * (1 - inn(clamp((k - 0.6) / 0.4))),
          px = x + vx * out(k) * life,
          py = y + vy * out(k) * life,
          hole = 0.42 + 0.22 * k,
          p = new Path2D();
        if (s < 0.03) return;
        for (const [m, bump] of [
          [1, 0.09],
          [hole, 0.05],
        ])
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * TAU,
              rr = r * s * m * (1 + bump * Math.sin(a * 9 + ph + t * 2)),
              ex = Math.cos(a) * rr,
              ey = Math.sin(a) * rr * 0.52;
            p[i ? "lineTo" : "moveTo"](
              px + ex * Math.cos(tilt) - ey * Math.sin(tilt),
              py + ex * Math.sin(tilt) + ey * Math.cos(tilt),
            );
          }
        g.save();
        g.lineWidth = 3;
        g.strokeStyle = P.line;
        g.stroke(p);
        g.restore();
        g.save();
        g.clip(p, "evenodd");
        g.fillStyle = P.shade;
        g.fillRect(-1e4, -1e4, 2e4, 2e4);
        g.translate(r * 0.06, -r * 0.2);
        g.fillStyle = P.fill;
        g.fill(p, "evenodd");
        g.restore();
      });
    }
    // wobble marks: the two little arcs beside something that has just stopped
    function wob(x, y, { dir = 1, r = 16, life = 0.45 } = {}) {
      add(life, (k) => {
        g.strokeStyle = P.line;
        g.lineWidth = 2.2 * (1 - k);
        if (g.lineWidth < 0.2) return;
        g.beginPath();
        for (const d of [0, 7]) {
          const rr = r + d + out(k) * 8,
            c = dir > 0 ? 0 : Math.PI;
          g.moveTo(
            x - dir * r + Math.cos(c - 0.45) * rr,
            y + Math.sin(c - 0.45) * rr,
          );
          g.arc(x - dir * r, y, rr, c - 0.45, c + 0.45);
        }
        g.stroke();
      });
    }
    // a glint: a four-pointed sparkle that opens and closes
    function kira(x, y, { r = 9, life = 0.6, col } = {}) {
      add(life, (k, t) => {
        const s = r * Math.sin(k * Math.PI) ** 0.6,
          q = s * 0.16,
          p = new Path2D();
        g.translate(x, y);
        g.rotate(Math.sin(t * 3) * 0.2);
        p.moveTo(0, -s);
        p.quadraticCurveTo(q, -q, s * 0.7, 0);
        p.quadraticCurveTo(q, q, 0, s);
        p.quadraticCurveTo(-q, q, -s * 0.7, 0);
        p.quadraticCurveTo(-q, -q, 0, -s);
        g.save();
        g.fillStyle = col || P.fill;
        g.fill(p);
        g.restore();
        g.strokeStyle = P.accent;
        g.lineWidth = 2;
        g.stroke(p);
      });
    }

    // ───────── the lettering ─────────
    // Sound-effect words, painted with GPT Image and traced into paths by tools/trace.py: [width, height, path].
    // This copy keeps only "pon", the one word the rating uses. The other five (don, gogo, kachi, shu, zuza) were left out to keep the file small.
    // >>> words (written by tools/trace.py)
    const WORDS = {
      pon: [
        520,
        297,
        "M323 296C302 290 292 271 300 254C305 244 313 239 330 234C383 222 420 197 456 149C473 126 477 123 490 123C502 123 515 131 518 142C527 165 495 216 452 248C410 280 348 303 323 296ZM154 295C141 292 137 288 134 273C132 265 125 222 120 190C116 160 116 163 113 164C112 164 99 168 85 172C41 186 32 187 19 183C4 179-3 162 2 147C10 127 29 118 84 107C96 104 107 102 107 101C107 101 106 98 105 94C99 74 97 61 101 53C107 40 128 29 147 29C169 29 177 40 177 73C177 83 177 88 178 88C179 88 185 86 193 84L207 81L204 76C191 56 197 29 217 14C242-4 271-4 289 15C314 42 302 84 266 96L260 98L260 105C259 125 245 133 191 145C180 148 180 147 182 159C186 175 192 223 194 242C197 276 193 286 175 293C169 295 157 296 154 295ZM42 292C26 286 21 269 27 246C35 221 50 196 62 189C69 185 86 185 93 189C109 197 110 213 97 249C85 281 74 292 55 293C48 293 44 293 42 292ZM240 251C227 246 218 234 203 204C192 183 192 175 203 165C220 149 242 154 266 178C284 196 288 209 282 227C276 243 253 256 240 251ZM366 172C350 167 309 151 303 147C289 136 289 116 303 100C316 85 333 83 360 94C389 106 404 122 404 138C404 160 386 177 366 172ZM256 63C268 57 270 40 258 34C244 26 226 43 234 56C238 64 248 67 256 63Z",
      ],
    };
    // <<< words
    const shapes = {},
      baked = new Map();
    const word = (name) =>
      shapes[name] ||
      (WORDS[name] &&
        (shapes[name] = {
          w: WORDS[name][0],
          h: WORDS[name][1],
          p: new Path2D(WORDS[name][2]),
        }));
    // The outline and fill are painted once per word and colour, so a word on screen costs one drawImage a frame.
    function bake(name, fc, oc, dots) {
      const key = name + fc + oc + dots;
      let c = baked.get(key);
      if (c) return c;
      const s = word(name),
        pad = 24,
        e = s.w * 0.035;
      c = document.createElement("canvas");
      c.width = s.w + pad * 2;
      c.height = s.h + pad * 2;
      const x = c.getContext("2d");
      x.translate(pad, pad);
      x.lineJoin = "round";
      x.strokeStyle = x.fillStyle = oc;
      x.lineWidth = e * 2;
      x.stroke(s.p);
      x.fill(s.p);
      if (dots) {
        // screentone letters: dots in the outline colour on white
        const t = document.createElement("canvas");
        t.width = 22;
        t.height = 44;
        const y = t.getContext("2d");
        y.fillStyle = "#fff";
        y.fillRect(0, 0, 22, 44);
        y.fillStyle = oc;
        y.beginPath();
        for (const [px, py] of [
          [0, 0],
          [22, 0],
          [0, 44],
          [22, 44],
          [11, 22],
        ]) {
          y.moveTo(px + 5.2, py);
          y.arc(px, py, 5.2, 0, TAU);
        }
        y.fill();
        x.fillStyle = x.createPattern(t, "repeat");
      } else x.fillStyle = fc;
      x.fill(s.p);
      baked.set(key, c);
      return c;
    }
    // A word lands a size too big and wobbles while it stays. col: fill colour. edge: outline colour. dots: screentone letters.
    function sfx(
      name,
      x,
      y,
      { size = 64, rot = -0.14, life = 0.95, col, edge, dots } = {},
    ) {
      if (!word(name)) return;
      const s = new Spring(0.2, 520, 17);
      s.to = 1;
      let lastT = 0;
      const c = bake(name, col || P.sfx[0], edge || P.sfx[1], !!dots),
        k0 = size / WORDS[name][0];
      add(life, (k, t) => {
        const sc = s.step(t - lastT) * (1 - inn(clamp((k - 0.86) / 0.14))) * k0;
        lastT = t;
        g.translate(x + Math.sin(t * 31) * 0.8, y + Math.cos(t * 27) * 0.8);
        g.rotate(rot + Math.sin(t * 6) * 0.03);
        g.drawImage(
          c,
          (-c.width / 2) * sc,
          (-c.height / 2) * sc,
          c.width * sc,
          c.height * sc,
        );
      });
    }
    // two lettering styles: hollow (white with an ink edge) and dotted (screentone letters)
    const hollow = () => ({ col: "#ffffff", edge: "#1d1a4a" }),
      dotted = () => ({ dots: true, edge: "#1d1a4a" });

    // ───────── for components ─────────
    const at = (el, fx = 0.5, fy = 0.5) => {
      const b = el.getBoundingClientRect();
      return {
        x: b.left + scrollX + b.width * fx,
        y: b.top + scrollY + b.height * fy,
        w: b.width,
        h: b.height,
      };
    };
    const esc = (s) =>
      String(s ?? "").replace(
        /[&<>"]/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
      );
    // a press: squash flat while held, overshoot on release. Call step(dt) every frame.
    function squashy(el, { low = 0.82, k = 520, d = 15, wide = 0.55 } = {}) {
      const s = new Spring(1, k, d),
        pop = new Spring(1, 300, 12),
        tilt = new Spring(0, 260, 10);
      el.addEventListener("pointerdown", () => {
        if (!el.disabled) s.to = low;
      });
      for (const e of ["pointerup", "pointerleave", "pointercancel", "blur"])
        el.addEventListener(e, () => {
          s.to = 1;
        });
      return {
        s,
        pop,
        tilt,
        step(dt) {
          const y = s.step(dt),
            p = pop.step(dt),
            r = tilt.step(dt),
            still =
              Math.abs(y - 1) < 0.001 &&
              Math.abs(s.v) < 0.01 &&
              Math.abs(p - 1) < 0.001 &&
              Math.abs(r) < 0.02;
          el.style.transform = still
            ? ""
            : `rotate(${r}deg) scale(${(1 + (1 - y) * wide) * p}, ${y * p})`;
        },
      };
    }
    const BASE_CSS = `:host{display:inline-block;position:relative;isolation:isolate;vertical-align:middle;color:var(--sk-ink);font:500 15px/1.4 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
:host([hidden]){display:none}*{box-sizing:border-box}button,input{font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2.5px solid var(--sk-acc);outline-offset:3px}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
canvas.back{position:absolute;left:-160px;top:-160px;width:calc(100% + 320px);height:calc(100% + 320px);pointer-events:none;z-index:-1}`;
    // The base for every component: a shadow root built on first connect, one frame callback on the shared clock while it is on the page.
    class Base extends HTMLElement {
      constructor() {
        super();
        this.root = this.attachShadow({
          mode: "open",
          delegatesFocus: !!this.constructor.delegates,
        });
        if (this.constructor.formAssociated)
          this.internals = this.attachInternals();
      }
      connectedCallback() {
        // a component built from its <option>s waits until the parser has read them
        if (
          !this.ready &&
          this.constructor.fromChildren &&
          document.readyState === "loading"
        ) {
          if (!this.waiting) {
            this.waiting = true;
            document.addEventListener(
              "DOMContentLoaded",
              () => {
                this.waiting = false;
                if (this.isConnected) this.connectedCallback();
              },
              { once: true },
            );
          }
          return;
        }
        if (!this.ready) {
          this.ready = true;
          this.root.innerHTML = `<style>${BASE_CSS}${this.constructor.css || ""}</style>${this.render()}`;
          this.setup();
        }
        this.tickFn ||= (dt) => this.frame(dt);
        frames.add(this.tickFn);
        start();
      }
      disconnectedCallback() {
        frames.delete(this.tickFn);
      }
      $(s) {
        return this.root.querySelector(s);
      }
      $$(s) {
        return [...this.root.querySelectorAll(s)];
      }
      render() {
        return "";
      }
      setup() {}
      frame() {}
      backLayer() {
        const c = document.createElement("canvas");
        c.className = "back";
        c.setAttribute("aria-hidden", "true");
        this.root.prepend(c);
        return backLayer(c);
      }
      emit(type, detail) {
        this.dispatchEvent(
          new CustomEvent(type, { bubbles: true, composed: true, detail }),
        );
      }
    }
    const define = (tag, cls) => {
      if (!customElements.get(tag)) customElements.define(tag, cls);
    };

    const api = (window.SakugaFX = {
      version: 1,
      paused: false,
      get P() {
        return P;
      },
      get calm() {
        return calm;
      },
      get now() {
        return now;
      },
      TAU,
      clamp,
      lerp,
      rnd,
      Spring,
      advance,
      later,
      persist,
      blob,
      shape,
      get g() {
        return g;
      },
      puff,
      burst,
      shards,
      ring,
      splash,
      slash,
      lines,
      ticks,
      donut,
      wob,
      kira,
      sfx,
      hollow,
      dotted,
      at,
      esc,
      squashy,
      Base,
      define,
      // the lettering as data: words[name] is [width, height, SVG path], and paint(name, { col, edge, dots }) returns the finished word on a canvas
      words: WORDS,
      paint: (name, { col, edge, dots } = {}) =>
        word(name) && bake(name, col || P.sfx[0], edge || P.sfx[1], !!dots),
    });
  })();
  // <<< sakuga core
  component(window.SakugaFX);
})();
