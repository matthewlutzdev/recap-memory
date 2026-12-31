/** A brain made of points, coloured by what is in the memory. Drawn by the processor, at 24 pictures a second or more, or it stands still. */
const HUES = { dark: ["#5cb3ff", "#f2b52c", "#2fd6b0", "#ff7eb6", "#a99bff", "#ff9d5c", "#8fe06a"], light: ["#1b6fc4", "#8f6200", "#00806a", "#b0306e", "#5b45c9", "#b04a0c", "#3c7a1a"] };
export function brain(canvas, weights = [1], much = 1) {
  const c = canvas.getContext("2d"); if (!c) return () => {};
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), all = [], sum = weights.reduce((a, b) => a + b, 0) || 1; let n = 7200, seed = 5, yaw = -.5, last = 0, raf = 0, slow = 0, still = calm.matches, w = 0, h = 0, on = true;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  while (all.length < n) {          // two halves with folds, a small one behind, and the stem
    const part = rnd(), a = rnd() * 6.2832, z = rnd() * 2 - 1, r = Math.sqrt(1 - z * z); let x = r * Math.cos(a), y = z, d = r * Math.sin(a);
    if (part < .84) { const fold = 1 + .05 * Math.sin(x * 11 + Math.sin(y * 9) * 2) * Math.cos(d * 10 + y * 5); if (Math.abs(d) < .05) continue; x *= 1.18 * fold; y = (y > -.45 ? y * .8 : -.36 + (y + .45) * .3 * (1 - Math.abs(x) * .5)) * fold; d *= .82 * fold; }
    else if (part < .95) { x = -.72 + x * .4; y = -.5 + y * .22; d *= .5; } else { x = -.28 + x * .1; y = -.62 + y * .3; d *= .1; }
    all.push([x, y, d, 0]);
  }
  const order = all.slice().sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0])); let g = 0, till = weights[0] / sum; order.forEach((p, i) => { while (i / n > till && g < weights.length - 1) till += weights[++g] / sum; p[3] = g; });
  n = Math.round(n * Math.min(1, Math.max(.3, much)));
  const size = () => { const k = Math.min(2, devicePixelRatio || 1); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * k; canvas.height = h * k; c.setTransform(k, 0, 0, k, 0, 0); if (still) paint(); };
  const paint = () => {
    c.clearRect(0, 0, w, h); const hue = HUES[document.documentElement.dataset.theme] ?? HUES.dark, s = Math.min(w / 2.9, h / 2.2), sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (let k = 0; k < weights.length; k++) { c.fillStyle = hue[k % hue.length]; for (let i = 0; i < n; i++) { const p = all[i]; if (p[3] !== k) continue; const x = p[0] * cos + p[2] * sin, z = p[2] * cos - p[0] * sin, f = 3.4 / (3.4 - z), dot = (z > 0 ? 2.2 : 1.6) * Math.max(1, s / 230); c.globalAlpha = z > 0 ? .95 : .5; c.fillRect(w / 2 + x * s * f, h / 2 - (p[1] + .06) * s * f, dot, dot); } } c.globalAlpha = 1;
  };
  const frame = (t) => { raf = 0; if (!canvas.isConnected) return stop(); const gone = last ? t - last : 16; last = t; if (gone > 42) { if (++slow > 12) { if (n > 1800) { n = Math.round(n * .7); slow = 0; } else still = true; } } else slow = Math.max(0, slow - 1); yaw += Math.min(gone, 40) / 1000 * .16; paint(); go(); };
  const go = () => { if (!raf && !still && on && !document.hidden) raf = requestAnimationFrame(frame); }, wake = () => { last = 0; go(); };
  const watch = new ResizeObserver(size), eye = new IntersectionObserver((e) => { on = e.at(-1).isIntersecting; wake(); }); watch.observe(canvas); eye.observe(canvas); document.addEventListener("visibilitychange", wake);
  const stop = () => { cancelAnimationFrame(raf); watch.disconnect(); eye.disconnect(); document.removeEventListener("visibilitychange", wake); }; size(); paint(); go(); return stop;
}
