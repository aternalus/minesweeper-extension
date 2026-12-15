"use strict";

// Visual effects: explosion particles, cracked-board overlay, and win confetti.
const FX = (() => {
  const canvas = document.getElementById("fx");
  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let particles = [];
  let raf = 0;

  function fitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter(p => p.step(ctx));
    raf = particles.length ? requestAnimationFrame(loop) : 0;
    if (!raf) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function run(newParticles) {
    if (reduceMotion) return;
    if (!raf) fitCanvas();
    particles.push(...newParticles);
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function clear() {
    particles = [];
    cancelAnimationFrame(raf);
    raf = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /* ---------- explosion ---------- */

  function explode(x, y) {
    const out = [];

    // Flash + shockwave ring.
    let t = 0;
    out.push({
      step(c) {
        t++;
        if (t > 26) return false;
        if (t < 7) {
          c.globalAlpha = 1 - t / 7;
          c.fillStyle = "#fff6d5";
          c.beginPath(); c.arc(x, y, 10 + t * 5, 0, Math.PI * 2); c.fill();
        }
        c.globalAlpha = Math.max(0, 1 - t / 26);
        c.strokeStyle = "#ff8a3d";
        c.lineWidth = 3 * (1 - t / 26) + 0.5;
        c.beginPath(); c.arc(x, y, t * 3.2, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1;
        return true;
      },
    });

    // Sparks / debris.
    const colors = ["#ffd166", "#ff8a3d", "#e5484d", "#fff3c4", "#2b2f38"];
    for (let i = 0; i < 46; i++) {
      const a = rand(0, Math.PI * 2), v = rand(1.5, 7.5);
      const p = { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5,
        r: rand(1.4, 3.6), life: rand(28, 55), age: 0, color: pick(colors) };
      p.step = c => {
        p.age++;
        if (p.age > p.life) return false;
        p.vx *= 0.95; p.vy = p.vy * 0.95 + 0.18;
        p.x += p.vx; p.y += p.vy;
        c.globalAlpha = 1 - p.age / p.life;
        c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        return true;
      };
      out.push(p);
    }

    // Smoke puffs.
    for (let i = 0; i < 10; i++) {
      const a = rand(0, Math.PI * 2), v = rand(0.3, 1.4);
      const p = { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
        r: rand(5, 9), life: rand(40, 65), age: 0 };
      p.step = c => {
        p.age++;
        if (p.age > p.life) return false;
        p.x += p.vx; p.y += p.vy; p.r += 0.35;
        c.globalAlpha = 0.35 * (1 - p.age / p.life);
        c.fillStyle = "#6b7280";
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        return true;
      };
      out.push(p);
    }
    run(out);
  }

  /* ---------- confetti ---------- */

  function confetti() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const colors = ["#4f6bed", "#e5484d", "#2f9e6b", "#ffb020", "#6e56cf", "#0e9aa7", "#ff7eb6"];
    const out = [];
    const make = (x, y, vx, vy, delay) => {
      const p = { x, y, vx, vy, delay, age: 0, rot: rand(0, Math.PI * 2), vr: rand(-0.25, 0.25),
        wob: rand(0, Math.PI * 2), w: rand(5, 9), h: rand(8, 13), color: pick(colors) };
      p.step = c => {
        if (p.delay > 0) { p.delay--; return true; }
        p.age++;
        p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.17;
        p.wob += 0.15;
        p.x += p.vx + Math.sin(p.wob) * 0.6; p.y += p.vy;
        p.rot += p.vr;
        if (p.y > h + 20 || p.age > 260) return false;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.scale(1, Math.cos(p.wob)); // flutter
        c.globalAlpha = p.age > 200 ? 1 - (p.age - 200) / 60 : 1;
        c.fillStyle = p.color;
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        c.restore();
        return true;
      };
      out.push(p);
    };
    // Two cannons from the bottom corners…
    for (let i = 0; i < 70; i++) {
      make(0, h, rand(2.5, 7.5), rand(-14, -8), rand(0, 12));
      make(w, h, -rand(2.5, 7.5), rand(-14, -8), rand(0, 12));
    }
    // …then a gentle shower from the top.
    for (let i = 0; i < 60; i++) {
      make(rand(0, w), -15, rand(-1, 1), rand(0.5, 2.5), rand(20, 70));
    }
    run(out);
  }

  /* ---------- cracks ---------- */

  // Small seeded RNG so a lost board shows the same cracks when the popup is reopened.
  function seeded(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function cracks(svg, W, H, ox, oy, seed, animate) {
    const rng = seeded(seed + 7);
    const branches = []; // { pts, width }

    const walk = (x, y, angle, width, maxSteps, depth) => {
      const pts = [[x, y]];
      for (let s = 0; s < maxSteps; s++) {
        angle += (rng() - 0.5) * 0.8;
        const len = 8 + rng() * 16;
        x += Math.cos(angle) * len;
        y += Math.sin(angle) * len;
        const out = x < 0 || y < 0 || x > W || y > H;
        x = Math.max(0, Math.min(W, x));
        y = Math.max(0, Math.min(H, y));
        pts.push([x, y]);
        if (out) break;
        if (depth < 2 && rng() < 0.2) {
          walk(x, y, angle + (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.6),
            width * 0.55, 2 + Math.floor(rng() * 5), depth + 1);
        }
      }
      branches.push({ pts, width });
    };

    const n = 6 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.6;
      walk(ox, oy, a, 2.6, 60, 0);
    }

    const NS = "http://www.w3.org/2000/svg";
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.replaceChildren();

    // Scorched impact mark.
    const defs = document.createElementNS(NS, "defs");
    defs.innerHTML =
      '<radialGradient id="scorch"><stop offset="0" stop-color="var(--crack)" stop-opacity=".55"/>' +
      '<stop offset="1" stop-color="var(--crack)" stop-opacity="0"/></radialGradient>';
    svg.appendChild(defs);
    const scorch = document.createElementNS(NS, "circle");
    scorch.setAttribute("cx", ox); scorch.setAttribute("cy", oy); scorch.setAttribute("r", 34);
    scorch.setAttribute("fill", "url(#scorch)");
    scorch.classList.add("scorch");
    svg.appendChild(scorch);

    branches.forEach((b, i) => {
      const d = "M" + b.pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
      for (const layer of ["hi", "line"]) {
        const path = document.createElementNS(NS, "path");
        path.setAttribute("d", d);
        path.setAttribute("pathLength", "1");
        path.setAttribute("class", "crack-" + layer);
        path.style.strokeWidth = layer === "hi" ? b.width + 1.4 : b.width;
        if (animate) {
          path.classList.add("grow");
          // Thicker (main) branches start first; offshoots follow.
          path.style.animationDelay = (120 + (b.width < 2 ? 140 : 0) + (i % 5) * 25) + "ms";
        }
        svg.appendChild(path);
      }
    });
    if (animate) scorch.classList.add("grow-scorch");
  }

  return { explode, confetti, cracks, clear, reduceMotion };
})();
