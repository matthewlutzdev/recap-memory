/* The brain of recapmemory.com, packed into one file. */

// lib/chip.ts
var PRETEND = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i, known, called = "";
function chip() {
  if (known !== void 0) return known;
  if (typeof navigator < "u" && /^Apple/.test(navigator.vendor ?? ""))
    return called = "Apple", known = !0;
  try {
    let el = typeof document < "u" && "createElement" in document ? document.createElement("canvas") : new OffscreenCanvas(1, 1), gl = el.getContext("webgl2") ?? el.getContext("webgl");
    if (!gl) return known = !1;
    let more = gl.getExtension("WEBGL_debug_renderer_info"), names = [gl.getParameter(gl.RENDERER), more && gl.getParameter(more.UNMASKED_RENDERER_WEBGL)].join(" ");
    return called = names, gl.getExtension("WEBGL_lose_context")?.loseContext(), known = !PRETEND.test(names);
  } catch {
    return known = !1;
  }
}
var WEAK = /mali-(4|t)|mali-g(31|51|52|57)\b|adreno[^0-9]*([2-5]\d\d|6[01]\d)\b|powervr|videocore|vivante|intel.*(hd graphics|gma)/i, GREAT = /apple|nvidia.*(rtx|gtx 1[06]|quadro)|radeon (rx|pro)|adreno[^0-9]*(7[3-9]\d|8\d\d)\b|mali-g(7[1-9]\d|9\d\d)|immortalis|xclipse|\barc\b/i, level;
function power() {
  if (level !== void 0) return level;
  if (!chip()) return level = 0;
  let nav = navigator, phone = /Android/.test(nav.userAgent ?? "");
  return WEAK.test(called) || (nav.deviceMemory ?? 8) <= 3 || phone && (nav.hardwareConcurrency ?? 8) <= 4 ? level = 1 : level = GREAT.test(called) ? 3 : 2;
}
var many = (n) => Math.round(n * [0.4, 0.5, 1, 1.7][power()]);

// lib/colors.ts
var HUES = { dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"], light: ["#257de0", "#d95a1a", "#00806a", "#a87400", "#d4568b", "#008a17", "#6a4ce2", "#d93a3b"] }, GREY = { dark: "#6f747e", light: "#7b808b" }, MATTE = "#17181c", ORDER = ["coding", "work", "home", "money", "people", "food", "learning", "health", "travel", "creative", "hobbies", "tech", "admin"];
function topicColors(ids, light) {
  let hues = light ? HUES.light : HUES.dark, taken = /* @__PURE__ */ new Set(), out = {};
  for (let id of ids.filter((x) => x !== "other").slice(0, 8)) {
    let i = Math.max(0, ORDER.indexOf(id)) % 8;
    for (; taken.has(i); ) i = (i + 1) % 8;
    taken.add(i), out[id] = hues[i];
  }
  return new Proxy(out, { get: (o, k) => o[k] ?? (light ? GREY.light : GREY.dark) });
}
var rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// lib/plain.ts
function turned(yaw, pitch, flat) {
  let cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
  return flat ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
}
var wave = (x, z, t) => 0.15 * Math.sin(x * 1.5 + t * 0.55 + Math.sin(z * 1.3 + t * 0.2)) + 0.11 * Math.sin(z * 2.6 - t * 0.8 + x * 0.6) + 0.05 * Math.sin(x * 4.1 - z * 3 + t * 1.1);
function settled(s, m, sea) {
  let out = new Float32Array(s.at.length);
  for (let i = 0; i < out.length; i += 3) {
    let x = s.at[i] + s.around[i], y = s.at[i + 1] + s.around[i + 1] + (sea ? wave(s.at[i], s.at[i + 2], 0) : 0), z = s.at[i + 2] + s.around[i + 2];
    for (let r = 0; r < 3; r++) out[i + r] = m[r] * x + m[3 + r] * y + m[6 + r] * z;
  }
  return out;
}
var MOST = 12e3, Plain = class {
  constructor(el, shape, o) {
    this.el = el;
    this.shape = shape;
    this.o = o;
    let c = el.getContext("2d");
    if (!c) throw new Error("no canvas");
    this.c = c, this.yaw = o.yaw ?? -0.5, this.pitch = o.sea ? 0.34 : 0.16;
    let all = shape.group.length;
    if (this.n = Math.min(MOST, all), this.pick = Uint32Array.from({ length: this.n }, (_, i) => Math.min(all - 1, Math.floor((i + Math.random()) * all / this.n))), this.seed = Float32Array.from({ length: this.n }, Math.random), this.vel = new Float32Array(this.n * 3), this.pos = new Float32Array(this.n * 3), o.still || o.flat || o.sea) this.settle();
    else for (let i = 0; i < this.n; i++) {
      let a = Math.random() * 6.283, r = 1.6 + Math.random() * 1.6;
      this.pos.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 2], i * 3);
    }
    this.sort(), this.watch = new ResizeObserver(() => {
      this.size(), this.wake();
    }), this.watch.observe(el), this.eye = new IntersectionObserver((e) => {
      this.seen = e[e.length - 1].isIntersecting, this.wake();
    }), this.eye.observe(el), document.addEventListener("visibilitychange", this.wake), this.size(), this.wake();
  }
  c;
  n;
  pick;
  pos;
  vel;
  seed;
  order = [];
  raf = 0;
  last = 0;
  time = 0;
  born = 0;
  share = 1;
  slow = 0;
  crawl = 0;
  jerk = 0;
  seen = !0;
  stopped = !1;
  hand = { x: 9, y: 9, on: 0, want: 0 };
  ring = { x: 0, y: 0, t: -1 };
  grab = null;
  yaw;
  pitch;
  turn = 0;
  lens = [1, 1];
  watch;
  eye;
  focus = -1;
  settle() {
    let all = settled(this.shape, turned(this.yaw, this.pitch, this.o.flat), this.o.sea);
    for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) this.pos[i * 3 + k] = all[this.pick[i] * 3 + k];
  }
  /** One colour after another, because changing the colour is what costs time. Shuffled, so that a slow computer drops particles everywhere. */
  sort() {
    this.order = this.o.colors.map(() => []);
    for (let i = 0; i < this.n; i++) this.order[this.shape.group[this.pick[i]]]?.push(i);
    for (let l of this.order) l.sort((a, b) => this.seed[a] * 97 % 1 - this.seed[b] * 97 % 1);
  }
  size() {
    let r = Math.min(devicePixelRatio || 1, 1.5), w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.el.width = w * r, this.el.height = h * r;
    let a = w / h, s = this.o.flat ? 1 : this.o.sea ? 0.82 : Math.min(0.82, a * 0.72);
    this.lens = [s / a, s];
  }
  wake = () => {
    !this.raf && !this.stopped && this.seen && !document.hidden && (this.last = 0, this.raf = requestAnimationFrame(this.frame));
  };
  morph(s) {
    this.shape = s, this.sort(), this.o.still && this.settle(), this.wake();
  }
  set(o) {
    let more = o.colors && o.colors.length !== this.o.colors.length;
    Object.assign(this.o, o), more && this.sort(), this.wake();
  }
  look(group) {
    this.focus = group, this.wake();
  }
  spot(x, y) {
    let r = this.el.getBoundingClientRect();
    return { x: ((x - r.left) / r.width * 2 - 1) / this.lens[0], y: (1 - (y - r.top) / r.height * 2) / this.lens[1] };
  }
  point(x, y) {
    if (Object.assign(this.hand, this.spot(x, y), { want: 1 }), !this.grab) return;
    let dx = x - this.grab.x, dy = y - this.grab.y;
    Math.abs(dx) + Math.abs(dy) > 3 && (this.grab.moved = !0), this.yaw += dx * 6e-3, this.turn = dx * 0.36, this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch + dy * 4e-3)), this.grab.x = x, this.grab.y = y, this.o.still && (this.settle(), this.wake());
  }
  press(x, y) {
    this.grab = { x, y, moved: !1 };
  }
  release(x, y) {
    this.grab && !this.grab.moved && !this.o.still && (this.ring = { ...this.spot(x, y), t: 0 }), this.grab = null;
  }
  away() {
    this.hand.want = 0, this.grab = null;
  }
  move(m, dt) {
    let { pos, vel, seed, pick, shape: { at, around }, hand, ring, o, time: t } = this, slow = Math.exp(-5.2 * dt), push = this.grab ? 0 : hand.on;
    for (let i = 0, j = 0; i < this.n; i++, j += 3) {
      let k = pick[i] * 3, s = seed[i], ax = at[k], az = at[k + 2], ay = at[k + 1] + (o.sea ? wave(ax, az, t) : 0), hx, hy, hz;
      if (o.flat) {
        let a = t * 0.35 * (0.7 + s * 0.6), c = Math.cos(a), d = Math.sin(a);
        hx = around[k] + c * ax + d * az, hy = around[k + 1] + ay, hz = around[k + 2] - d * ax + c * az;
      } else {
        let x2 = around[k] + ax, y2 = around[k + 1] + ay, z2 = around[k + 2] + az;
        hx = m[0] * x2 + m[3] * y2 + m[6] * z2, hy = m[1] * x2 + m[4] * y2 + m[7] * z2, hz = m[2] * x2 + m[5] * y2 + m[8] * z2;
      }
      let x = pos[j], y = pos[j + 1], z = pos[j + 2], ex = hx - x, ey = hy - y, ez = hz - z, q = t * 0.22 + s * 2, pull = (9 + s * 22) * dt, stray = (0.05 + Math.min(Math.sqrt(ex * ex + ey * ey + ez * ez), 1) * 1.6) * dt, vx = vel[j] + ex * pull + Math.sin(y * 3.1 + q + s * 6) * stray, vy = vel[j + 1] + ey * pull + Math.sin(z * 3.1 + q + s * 4) * stray, vz = vel[j + 2] + ez * pull + Math.sin(x * 3.1 + q + s * 5) * stray;
      if (push > 0.01) {
        let dx = x - hand.x, dy = y - hand.y, r = Math.hypot(dx, dy) + 1e-5;
        if (r < 0.34) {
          let f = push * (1 - r / 0.34) * 9 * dt / r;
          vx += dx * f, vy += dy * f;
        }
      }
      if (ring.t >= 0) {
        let dx = x - ring.x, dy = y - ring.y, r = Math.hypot(dx, dy) + 1e-5, d = r - ring.t * 1.9, f = Math.exp(-d * d * 60) * 7 * dt * Math.max(0, 1 - ring.t / 1.4);
        vx += dx / r * f, vy += dy / r * f, vz += 0.4 * f;
      }
      vel[j] = vx *= slow, vel[j + 1] = vy *= slow, vel[j + 2] = vz *= slow, pos[j] = x + vx * dt, pos[j + 1] = y + vy * dt, pos[j + 2] = z + vz * dt;
    }
  }
  paint() {
    let { c, el, o, pos, seed, lens } = this, W = el.width, H = el.height, base = Math.max(1.9, H / 290);
    c.globalCompositeOperation = "source-over", c.clearRect(0, 0, W, H), o.light || (c.globalCompositeOperation = "lighter"), this.order.forEach((list, g) => {
      let on = this.focus < 0 || this.focus === g ? 1 : 0.16, count = Math.floor(list.length * this.share);
      c.fillStyle = `rgb(${o.colors[g].map((v) => Math.round((o.light ? v * 0.4 + 0.05 : v * 0.9 + 0.1) * 255)).join()})`;
      for (let i = 0; i < count; i++) {
        let j = list[i] * 3, z = pos[j + 2], k = o.flat ? 1 : 3.4 / (3.4 - z), near = Math.max(0, Math.min(1, (z + 0.25) / 0.8)), s = seed[list[i]], size = base * (0.6 + s * s) * k;
        c.globalAlpha = (o.light ? 0.34 + near * 0.66 : 0.28 + near * 0.72) * on * this.born, c.fillRect((pos[j] * lens[0] * k + 1) / 2 * W - size / 2, (1 - pos[j + 1] * lens[1] * k) / 2 * H - size / 2, size, size);
      }
    }), c.globalAlpha = 1;
  }
  frame = (now) => {
    if (this.raf = 0, this.stopped) return;
    let real = this.last ? now - this.last : 16, { still, flat } = this.o, dt = Math.min(real / 1e3, 0.033);
    if (this.last = now, still) this.born = 1;
    else {
      if (this.time += dt, this.born = Math.min(1, this.born + dt * 1.4), real > 34 ? ++this.slow > 15 && this.share > 0.35 && (this.share *= 0.8, this.slow = 0) : this.slow = Math.max(0, this.slow - 1), this.crawl = real > 110 ? this.crawl + 1 : Math.max(0, this.crawl - 1), this.crawl === 12 && this.o.onSlow?.(), this.jerk = real > 42 && this.share <= 0.35 ? this.jerk + 1 : Math.max(0, this.jerk - 1), this.jerk === 48 && (this.o = { ...this.o, still: !0 }), !this.grab && (this.turn *= Math.exp(-2.5 * dt), this.yaw += (this.turn + (this.o.spin ?? 0)) * dt, !this.o.spin)) {
        let off = (this.o.yaw ?? -0.5) - this.yaw;
        this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 2);
      }
      this.hand.on += (this.hand.want - this.hand.on) * Math.min(1, dt * 8), this.ring.t >= 0 && (this.ring.t += dt, this.ring.t > 1.6 && (this.ring.t = -1));
    }
    let m = turned(this.yaw, this.pitch, flat);
    still || this.move(m, dt), this.paint();
    let w = this.el.clientWidth, h = this.el.clientHeight;
    this.o.onFrame?.((x, y, z) => {
      let p = [0, 1, 2].map((r) => m[r] * x + m[3 + r] * y + m[6 + r] * z), k = flat ? 1 : 3.4 / (3.4 - p[2]);
      return { x: (p[0] * this.lens[0] * k + 1) / 2 * w, y: (1 - p[1] * this.lens[1] * k) / 2 * h, depth: p[2] };
    }), !still && !this.stopped && this.seen && !document.hidden && (this.raf = requestAnimationFrame(this.frame));
  };
  destroy() {
    this.stopped = !0, cancelAnimationFrame(this.raf), this.watch.disconnect(), this.eye.disconnect(), document.removeEventListener("visibilitychange", this.wake);
  }
};

// lib/particles.ts
var STEP = `#version 300 es
precision highp float;
in vec3 aPos, aVel, aAt, aAround; in float aSeed;
uniform mat3 uTurn; uniform float uTime, uDt, uFlat, uSpin, uSea; uniform vec3 uHand; uniform vec3 uWave;
out vec3 vPos, vVel;
void main() {
  vec3 p = aPos, v = aVel;
  float a = uTime * uSpin * (.7 + aSeed * .6);
  mat3 own = mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a));
  vec3 rest = aAt;
  if (uSea > .5) rest.y += .15 * sin(aAt.x * 1.5 + uTime * .55 + sin(aAt.z * 1.3 + uTime * .2)) + .11 * sin(aAt.z * 2.6 - uTime * .8 + aAt.x * .6) + .05 * sin(aAt.x * 4.1 - aAt.z * 3. + uTime * 1.1);
  vec3 home = uFlat > .5 ? aAround + own * rest : uTurn * (aAround + rest);
  vec3 q = p * 3.1 + uTime * .22 + aSeed * 2.;
  vec3 drift = vec3(sin(q.y + cos(q.z * 1.3)), sin(q.z + cos(q.x * 1.7)), sin(q.x + cos(q.y * 1.1)));
  float far = length(home - p);
  v += (home - p) * (9. + aSeed * 22.) * uDt;
  v += drift * (.05 + min(far, 1.) * 1.6) * uDt;
  vec2 d = p.xy - uHand.xy; float r = length(d);
  v.xy += normalize(d + 1e-5) * uHand.z * smoothstep(.34, 0., r) * 9. * uDt;
  vec2 w = p.xy - uWave.xy; float ring = length(w) - uWave.z * 1.9;
  v += vec3(normalize(w + 1e-5), .4) * exp(-ring * ring * 60.) * step(0., uWave.z) * 7. * uDt * smoothstep(1.4, 0., uWave.z);
  v *= exp(-5.2 * uDt);
  vVel = v; vPos = p + v * uDt;
}`, DRAW = `#version 300 es
precision highp float;
in vec3 aPos, aVel, aAt; in float aSeed, aGroup;
uniform vec2 uLens; uniform float uSize, uTime, uFlat, uLight, uFocus, uFade, uGlow; uniform vec3 uColor[12];
out vec4 vColor;
void main() {
  float depth = uFlat > .5 ? 1. : 3.4 - aPos.z;
  gl_Position = vec4(aPos.xy * uLens * (uFlat > .5 ? 1. : 3.4), 0., 1.); gl_Position.xy /= depth; 
  float near = uFlat > .5 ? smoothstep(-.15, .3, aAt.z) * .6 + .3 : smoothstep(-.25, .55, aPos.z);
  float thought = pow(max(0., sin(dot(aAt, vec3(2.3, 3.1, 1.7)) * 2.2 - uTime * 1.5 + sin(aAt.y * 5. + uTime * .4) * 1.3)), 26.) * near;
  float on = uFocus < 0. || abs(uFocus - aGroup) < .5 ? 1. : .16;
  vec3 c = uColor[int(aGroup)];
  if (uLight > .5) c = mix(c, vec3(.075, .078, .09), .6);          // by day: matte, like ink on paper
  c = mix(c, uLight > .5 ? c * .55 : vec3(1.), thought * .4 + min(length(aVel) * .18, .3));
  float a = (uLight > .5 ? .34 + near * .66 : .05 + near * .6 + thought * .4) * on * uFade;
  if (uGlow > .5) a *= .02 * (.5 + near + thought * 1.2);
  vColor = vec4(c * a, a);
  gl_PointSize = uSize * (.55 + aSeed * aSeed * 1.5 + thought * .5) * (uFlat > .5 ? 1. : 3.4 / depth) * (on > .5 && uFocus >= 0. ? 1.2 : 1.) * (uGlow > .5 ? 9. : 1.);
}`, DOT = `#version 300 es
precision highp float;
in vec4 vColor; uniform float uLight; out vec4 o;
void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .15, r); o = vColor * a; if (uLight < .5) o.a = max(o.r, max(o.g, o.b)); }`;
function program(gl, v, f, out) {
  let p = gl.createProgram();
  for (let [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    let s = gl.createShader(type);
    gl.shaderSource(s, text), gl.compileShader(s), gl.attachShader(p, s);
  }
  if (out && gl.transformFeedbackVaryings(p, out, gl.SEPARATE_ATTRIBS), gl.linkProgram(p), !gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? "shader");
  return p;
}
var Particles = class {
  constructor(el, shape, o) {
    this.el = el;
    this.o = o;
    let gl = el.getContext("webgl2", { alpha: !0, premultipliedAlpha: !0, antialias: !1, depth: !1, powerPreference: "low-power" });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl, this.n = shape.group.length, this.yaw = o.yaw ?? -0.5, this.pitch = o.sea ? 0.34 : 0.16, this.step = program(gl, STEP, `#version 300 es
precision lowp float; void main() {}`, ["vPos", "vVel"]), this.draw = program(gl, DRAW, DOT);
    let make = (data, use) => {
      let b = gl.createBuffer();
      return gl.bindBuffer(gl.ARRAY_BUFFER, b), gl.bufferData(gl.ARRAY_BUFFER, data, use), b;
    }, start = o.still ? settled(shape, turned(this.yaw, this.pitch, o.flat), o.sea) : new Float32Array(this.n * 3), seed = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) {
      seed[i] = Math.random();
      let a = Math.random() * 6.283, r = 1.6 + Math.random() * 1.6;
      if (!o.still) for (let k = 0; k < 3; k++) start[i * 3 + k] = o.flat || o.sea ? shape.around[i * 3 + k] + shape.at[i * 3 + k] * (o.sea ? 1 : 0.1) : [Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 2][k];
    }
    let D = gl.DYNAMIC_COPY, S = gl.STATIC_DRAW;
    this.bufs = { pos: [make(start, D), make(start, D)], vel: [make(new Float32Array(this.n * 3), D), make(new Float32Array(this.n * 3), D)], at: make(shape.at, S), around: make(shape.around, S), group: make(shape.group, S), seed: make(seed, S) }, [this.step, this.draw].forEach((p, w) => {
      this.vaos.push([0, 1].map((side) => {
        let vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        for (let [name, b, size] of [["aPos", this.bufs.pos[side], 3], ["aVel", this.bufs.vel[side], 3], ["aAt", this.bufs.at, 3], ["aAround", this.bufs.around, 3], ["aSeed", this.bufs.seed, 1], ["aGroup", this.bufs.group, 1]]) {
          let l = gl.getAttribLocation(p, name);
          l < 0 || (gl.bindBuffer(gl.ARRAY_BUFFER, b), gl.enableVertexAttribArray(l), gl.vertexAttribPointer(l, size, gl.FLOAT, !1, 0, 0));
        }
        return vao;
      }));
      for (let u of ["uTurn", "uTime", "uDt", "uFlat", "uSpin", "uSea", "uHand", "uWave", "uLens", "uSize", "uLight", "uFocus", "uFade", "uGlow", "uColor"]) this.uni[w + u] = gl.getUniformLocation(p, u);
    }), gl.bindVertexArray(null), gl.bindBuffer(gl.ARRAY_BUFFER, null);
    for (let side of [0, 1]) {
      let t = gl.createTransformFeedback();
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t), gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.bufs.pos[1 - side]), gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, this.bufs.vel[1 - side]), this.tf.push(t);
    }
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null), this.watch = new ResizeObserver(() => {
      this.size(), this.o.still && this.wake();
    }), this.watch.observe(el), this.eye = new IntersectionObserver((e) => {
      this.seen = e[e.length - 1].isIntersecting, this.wake();
    }), this.eye.observe(el), document.addEventListener("visibilitychange", this.wake), el.addEventListener("webglcontextlost", this.lost), this.size(), this.wake();
  }
  gl;
  step;
  draw;
  n;
  bufs;
  vaos = [];
  tf = [];
  uni = {};
  side = 0;
  raf = 0;
  last = 0;
  time = 0;
  born = 0;
  slow = 0;
  crawl = 0;
  share = 1;
  seen = !0;
  hand = { x: 9, y: 9, on: 0, want: 0 };
  wave = { x: 0, y: 0, t: -1 };
  grab = null;
  yaw;
  pitch;
  turn = 0;
  lens = [1, 1];
  watch;
  eye;
  stopped = !1;
  focus = -1;
  lost = (e) => {
    e.preventDefault(), !this.stopped && (this.stopped = !0, this.o.onLost?.());
  };
  size() {
    let r = Math.min(devicePixelRatio || 1, power() < 2 ? 1.25 : 2), w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.el.width = w * r, this.el.height = h * r;
    let a = w / h, s = this.o.flat ? 1 : this.o.sea ? 0.82 : Math.min(0.82, a * 0.72);
    this.lens = [s / a, s];
  }
  wake = () => {
    !this.raf && !this.stopped && this.seen && !document.hidden && (this.last = 0, this.raf = requestAnimationFrame(this.frame));
  };
  /** Moves every particle to a new shape. The number of particles must be the same. */
  morph(s) {
    let { gl } = this;
    for (let [b, d] of [[this.bufs.at, s.at], [this.bufs.around, s.around], [this.bufs.group, s.group]])
      gl.bindBuffer(gl.ARRAY_BUFFER, b), gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    if (this.o.still) for (let b of this.bufs.pos) {
      let p = settled(s, turned(this.yaw, this.pitch, this.o.flat), this.o.sea);
      gl.bindBuffer(gl.ARRAY_BUFFER, b), gl.bufferData(gl.ARRAY_BUFFER, p, gl.DYNAMIC_COPY);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null), this.wake();
  }
  set(o) {
    Object.assign(this.o, o), this.wake();
  }
  look(group) {
    this.focus = group, this.wake();
  }
  spot(x, y) {
    let r = this.el.getBoundingClientRect();
    return { x: ((x - r.left) / r.width * 2 - 1) / this.lens[0], y: (1 - (y - r.top) / r.height * 2) / this.lens[1] };
  }
  point(x, y) {
    if (Object.assign(this.hand, this.spot(x, y), { want: 1 }), this.grab) {
      let dx = x - this.grab.x, dy = y - this.grab.y;
      Math.abs(dx) + Math.abs(dy) > 3 && (this.grab.moved = !0), this.yaw += dx * 6e-3, this.turn = dx * 6e-3 * 60, this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch + dy * 4e-3)), this.grab.x = x, this.grab.y = y, this.o.still && this.wake();
    }
  }
  press(x, y) {
    this.grab = { x, y, moved: !1 };
  }
  release(x, y) {
    this.grab && !this.grab.moved && !this.o.still && (this.wave = { ...this.spot(x, y), t: 0 }), this.grab = null;
  }
  away() {
    this.hand.want = 0, this.grab = null;
  }
  frame = (now) => {
    if (this.raf = 0, this.stopped) return;
    let { gl, uni: u } = this, real = this.last ? now - this.last : 16, still = this.o.still, dt = still ? 0.02 : Math.min(real / 1e3, 0.033);
    this.last = now, this.time += still ? 0 : dt, this.born = Math.min(1, this.born + (still ? 1 : dt * 1.4)), real > 30 ? ++this.slow > 20 && this.share > 0.3 && (this.share *= 0.75, this.slow = 0) : this.slow = Math.max(0, this.slow - 1), this.crawl = real > 70 || real > 42 && this.share <= 0.3 ? this.crawl + 1 : Math.max(0, this.crawl - 1), this.crawl === 12 && this.o.onSlow?.();
    let count = Math.floor(this.n * this.share);
    if (!this.grab && (this.turn *= Math.exp(-2.5 * dt), !still && (this.yaw += (this.turn + (this.o.spin ?? 0)) * dt, !this.o.spin))) {
      let off = (this.o.yaw ?? -0.5) - this.yaw;
      this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 2);
    }
    this.hand.on += (this.hand.want - this.hand.on) * Math.min(1, dt * 8), this.wave.t >= 0 && (this.wave.t += dt, this.wave.t > 1.6 && (this.wave.t = -1));
    let turn = turned(this.yaw, this.pitch, this.o.flat);
    still || (gl.useProgram(this.step), gl.uniformMatrix3fv(u["0uTurn"], !1, turn), gl.uniform1f(u["0uTime"], this.time), gl.uniform1f(u["0uDt"], dt), gl.uniform1f(u["0uFlat"], +!!this.o.flat), gl.uniform1f(u["0uSpin"], 0.35), gl.uniform1f(u["0uSea"], +!!this.o.sea), gl.uniform3f(u["0uHand"], this.hand.x, this.hand.y, this.grab ? 0 : this.hand.on), gl.uniform3f(u["0uWave"], this.wave.x, this.wave.y, this.wave.t), gl.bindVertexArray(this.vaos[0][this.side]), gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf[this.side]), gl.enable(gl.RASTERIZER_DISCARD), gl.beginTransformFeedback(gl.POINTS), gl.drawArrays(gl.POINTS, 0, this.n), gl.endTransformFeedback(), gl.disable(gl.RASTERIZER_DISCARD), gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null), this.side = 1 - this.side), gl.viewport(0, 0, this.el.width, this.el.height), gl.clearColor(0, 0, 0, 0), gl.clear(gl.COLOR_BUFFER_BIT), gl.enable(gl.BLEND), gl.blendFunc(gl.ONE, this.o.light ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE), gl.useProgram(this.draw), gl.uniform2f(u["1uLens"], this.lens[0], this.lens[1]), gl.uniform1f(u["1uSize"], Math.max(1.6, this.el.height / 270) * (this.o.flat, 1) / Math.sqrt(this.share)), gl.uniform1f(u["1uTime"], this.time), gl.uniform1f(u["1uFlat"], +!!this.o.flat), gl.uniform1f(u["1uLight"], +this.o.light), gl.uniform1f(u["1uFocus"], this.focus), gl.uniform1f(u["1uFade"], this.born), gl.uniform3fv(u["1uColor"], this.o.colors.flat()), gl.bindVertexArray(this.vaos[1][this.side]), gl.uniform1f(u["1uGlow"], 0), gl.drawArrays(gl.POINTS, 0, count), power() === 3 && this.share === 1 && !this.o.light && !this.o.flat && (gl.uniform1f(u["1uGlow"], 1), gl.drawArrays(gl.POINTS, 0, count >> 2)), gl.bindVertexArray(null);
    let w = this.el.clientWidth, h = this.el.clientHeight;
    this.o.onFrame?.((x, y, z) => {
      let p = [0, 1, 2].map((r) => turn[r] * x + turn[3 + r] * y + turn[6 + r] * z), k = this.o.flat ? 1 : 3.4 / (3.4 - p[2]);
      return { x: (p[0] * this.lens[0] * k + 1) / 2 * w, y: (1 - p[1] * this.lens[1] * k) / 2 * h, depth: p[2] };
    }), still || this.wake2();
  };
  wake2() {
    !this.raf && this.seen && !document.hidden && (this.raf = requestAnimationFrame(this.frame));
  }
  destroy() {
    this.stopped = !0, cancelAnimationFrame(this.raf), this.watch.disconnect(), this.eye.disconnect(), document.removeEventListener("visibilitychange", this.wake), this.el.removeEventListener("webglcontextlost", this.lost);
    let { gl, bufs: b } = this;
    for (let x of [...b.pos, ...b.vel, b.at, b.around, b.group, b.seed]) gl.deleteBuffer(x);
    this.vaos.flat().forEach((v) => gl.deleteVertexArray(v)), this.tf.forEach((t) => gl.deleteTransformFeedback(t)), gl.deleteProgram(this.step), gl.deleteProgram(this.draw);
  }
};

// lib/shapes.ts
var dice = (s) => () => {
  s = s + 1831565813 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  return t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t, ((t ^ t >>> 14) >>> 0) / 4294967296;
}, ball = (r) => {
  let z = r() * 2 - 1, a = r() * 6.28319, k = Math.sqrt(1 - z * z);
  return [Math.cos(a) * k, z, Math.sin(a) * k];
}, pack = (pts, group, around = () => [0, 0, 0]) => ({ at: new Float32Array(pts.flat()), around: new Float32Array(pts.flatMap((_, i) => around(i))), group: new Float32Array(pts.map(group)) });
function brainPoints(n) {
  let r = dice(7), out = [];
  for (; out.length < n; ) {
    let pick = r();
    if (pick < 0.1) {
      let [x, y, z] = ball(r);
      if (Math.abs(Math.sin(y * 13)) < 0.35 && r() < 0.9) continue;
      out.push([-0.6 + x * 0.32, -0.42 + y * 0.22, z * 0.42]);
    } else if (pick < 0.125) {
      let s = r(), a = r() * 6.28;
      out.push([-0.3 - s * 0.1 + Math.cos(a) * 0.085, -0.42 - s * 0.42, Math.sin(a) * 0.085]);
    } else {
      let [x, y, z] = ball(r), s = z < 0 ? -1 : 1, inner = r() < 0.04, u = x * 2.6 + 0.55 * Math.sin(y * 4.2 + z * 2 + s) + 0.3 * Math.sin(z * 7 + x * 5), v = y * 2.6 + 0.55 * Math.sin(x * 4.6 - s * 1.3) + 0.3 * Math.sin(x * 8 + z * 4), ridge = Math.abs(Math.sin(u * 3.1 + 1.5 * Math.sin(v * 2.3)) * 0.62 + Math.sin(v * 3.4 + 1.6 * Math.sin(u * 2.1)) * 0.5), side = Math.abs(y + 0.12 + x * 0.22 - 0.05 * Math.sin(x * 9)) < 0.035 && x > -0.45 && Math.abs(z) > 0.35;
      if (!inner && (ridge < 0.2 || side) && r() < 0.97) continue;
      let split = 1 - 0.3 * Math.exp(-((z / 0.09) ** 2)) * (y > -0.2 ? 1 : 0), k = (inner ? Math.cbrt(r()) * 0.85 : 0.9 + 0.1 * Math.min(1, ridge * 1.6)) * split, low = y < 0 ? 0.5 + 0.12 * Math.cos((x - 0.15) * 2.6) : 0.68;
      out.push([x * k * 0.98, y * low * k * (1 - 0.1 * x * x) + 0.06, (z * 0.7 + s * 0.03) * k * (1 - 0.16 * Math.max(0, x))]);
    }
  }
  return out;
}
function regions(pts, weights) {
  let out = new Float32Array(pts.length), cut = (ids, ws) => {
    if (ws.length < 2 || !ids.length) {
      ids.forEach((i) => {
        out[i] = ws[0]?.g ?? 0;
      });
      return;
    }
    let all = ws.reduce((a, b) => a + b.w, 0), k = 1, sum = ws[0].w;
    for (; k < ws.length - 1 && sum + ws[k].w / 2 < all / 2; ) sum += ws[k++].w;
    let span = [0, 1, 2].map((a) => {
      let lo = 9, hi = -9;
      for (let i of ids)
        lo = Math.min(lo, pts[i][a]), hi = Math.max(hi, pts[i][a]);
      return (hi - lo) * (a === 2 ? 0.55 : 1);
    }), axis = span.indexOf(Math.max(...span));
    ids.sort((a, b) => pts[a][axis] - pts[b][axis]);
    let at = Math.round(ids.length * (sum / all));
    cut(ids.slice(0, at), ws.slice(0, k)), cut(ids.slice(at), ws.slice(k));
  };
  return cut(pts.map((_, i) => i), weights.map((w, g) => ({ g, w })).filter((x) => x.w > 0)), out;
}
function brain(n, weights) {
  let pts = brainPoints(n), g = regions(pts, weights);
  return pack(pts, (_, i) => g[i]);
}
function middles(s, groups) {
  let sum = Array.from({ length: groups }, () => [0, 0, 0, 0]);
  return s.group.forEach((g, i) => {
    for (let k = 0; k < 3; k++) sum[g][k] += s.at[i * 3 + k];
    sum[g][3]++;
  }), sum.map(([x, y, z, c]) => c ? [x / c * 1.35, y / c * 1.35, z / c * 1.35] : [0, 0, 0]);
}
function knots(b, most) {
  let step = Math.max(1, Math.floor(b.group.length / 900)), some = Array.from({ length: Math.floor(b.group.length / step) }, (_, i) => i * step), far = new Float32Array(some.length).fill(9), out = [];
  for (let next = 0; out.length < most && out.length < some.length; ) {
    let at = some[next];
    out.push(at);
    let best = -1;
    for (let i = 0; i < some.length; i++) {
      let o = some[i] * 3, d = (b.at[o] - b.at[at * 3]) ** 2 + (b.at[o + 1] - b.at[at * 3 + 1]) ** 2 + (b.at[o + 2] - b.at[at * 3 + 2]) ** 2;
      d < far[i] && (far[i] = d), far[i] > best && (best = far[i], next = i);
    }
  }
  return out;
}
var KNOTS = 150, known2 = /* @__PURE__ */ new WeakMap();
function grown(b, how) {
  let g = Math.max(0, Math.min(1, how)), n = b.group.length, k = known2.get(b);
  if (!k) {
    let at2 = knots(b, KNOTS), far = (i, j) => (b.at[at2[i] * 3] - b.at[at2[j] * 3]) ** 2 + (b.at[at2[i] * 3 + 1] - b.at[at2[j] * 3 + 1]) ** 2 + (b.at[at2[i] * 3 + 2] - b.at[at2[j] * 3 + 2]) ** 2;
    k = { at: at2, near: at2.map((_, i) => {
      let l = Array.from({ length: i }, (_2, j) => j).sort((x, y) => far(i, x) - far(i, y));
      return [l[0] ?? 0, l[1] ?? l[0] ?? 0];
    }) }, known2.set(b, k);
  }
  let count = Math.max(1, Math.round(1 + (KNOTS - 1) * g ** 1.7)), skin = Math.max(0, Math.min(1, (g - 0.3) / 0.62)) ** 1.4 * 0.78, big = 0.3 + 0.7 * Math.min(1, g / 0.45), one = count === 1, r = dice(11), at = new Float32Array(n * 3), group = new Float32Array(n), spot = (i, a) => one ? 0 : b.at[k.at[i] * 3 + a] * big;
  for (let i = 0; i < n; i++) {
    let u = r(), v = r(), w = r(), t = r(), [x, y, z] = ball(r), o = i * 3;
    if (u < skin) {
      for (let a = 0; a < 3; a++) at[o + a] = b.at[o + a];
      group[i] = b.group[i];
      continue;
    }
    let j = Math.min(count - 1, Math.floor(v * count));
    if (one || w < 0.4) {
      let size = one ? t < 0.55 ? 0.035 + t * 0.05 : 0.07 + (t - 0.55) ** 3 * 3.4 : 0.03 * (1 - g * 0.6) * Math.cbrt(t) * (i % 9 ? 1 : 2.4);
      at[o] = spot(j, 0) + x * size, at[o + 1] = spot(j, 1) + y * size, at[o + 2] = spot(j, 2) + z * size, group[i] = b.group[k.at[j]];
      continue;
    }
    let from = j || 1, to = k.near[from][i & 1], thin = 35e-4;
    at[o] = spot(from, 0) * t + spot(to, 0) * (1 - t) + x * thin, at[o + 1] = spot(from, 1) * t + spot(to, 1) * (1 - t) + y * thin, at[o + 2] = spot(from, 2) * t + spot(to, 2) * (1 - t) + z * thin, group[i] = b.group[k.at[t > 0.5 ? from : to]];
  }
  return { at, around: b.around, group };
}
var growth = (things, plan = 0) => Math.min(1, Math.log10(1 + Math.max(0, things)) / 3 + Math.max(0, plan) * 0.25);
var STAGES = [[0, "One dot", "Everybody starts here."], [0.1, "First connections", "Things you told it begin to belong together."], [0.4, "Taking shape", "A brain appears around the connections."], [0.8, "A whole brain", "Every colour is a part of life."]], stage = (g) => STAGES.reduce((now, s, i) => g >= s[0] - 1e-9 ? i : now, 0);

// lib/home-brain.ts
var was = 0, simple = !1;
function show(box, o) {
  let still = matchMedia("(prefers-reduced-motion: reduce)").matches || !chip(), g = growth(o.things), base = brain(many(innerWidth < 640 ? 14e3 : 34e3), o.weights.length ? o.weights : [1]), whole = g >= 0.4, spots = whole ? middles(base, o.weights.length) : [], from = still ? g : was, colors = (o.colors.length ? o.colors : [o.light ? MATTE : "#6366f1"]).map(rgb), field = null, timer = 0;
  simple ||= !chip();
  let start = () => {
    box.querySelector("canvas")?.remove(), field?.destroy();
    let el = document.createElement("canvas");
    el.setAttribute("aria-hidden", "true"), el.dataset.drawn = simple ? "plain" : "card", box.prepend(el);
    let instead = () => {
      simple || (simple = !0, setTimeout(start));
    };
    try {
      field = new (simple ? Plain : Particles)(el, grown(base, from), { colors, light: o.light, still, spin: o.weights.length ? 0.07 : 0.15, onLost: instead, onSlow: instead, onFrame: (to) => {
        let put = [], w = el.clientWidth;
        for (let p of (whole ? o.labels ?? [] : []).map((l, i) => ({ ...to(...spots[i]), l })).sort((a, b) => a.y - b.y)) {
          let half = p.l.offsetWidth / 2, x = Math.max(half + 6, Math.min(w - half - 6, p.x)), y = p.y;
          for (let q of put) Math.abs(q.x - x) < 120 && y - q.y < 30 && (y = q.y + 30);
          put.push({ x, y }), p.l.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`, p.l.style.opacity = String(Math.max(0.5, Math.min(1, 0.85 + p.depth)));
        }
      } });
    } catch {
      simple || instead();
    }
    was = g, clearTimeout(timer), from !== g && (timer = window.setTimeout(() => {
      field?.morph(grown(base, g)), whole && (timer = window.setTimeout(() => o.labels?.forEach((l) => {
        l.hidden = !1;
      }), 1200));
    }, 900));
  };
  o.labels?.forEach((l) => {
    l.hidden = !whole || from !== g, box.append(l);
  }), start();
  let on = { pointermove: (e) => field?.point(e.clientX, e.clientY), pointerleave: () => field?.away(), pointerdown: (e) => {
    e.target.closest("a,button") || field?.press(e.clientX, e.clientY);
  }, pointerup: (e) => field?.release(e.clientX, e.clientY) };
  for (let [k, f] of Object.entries(on)) box.addEventListener(k, f);
  return { look: (i) => field?.look(i), stop: () => {
    clearTimeout(timer), field?.destroy(), field = null;
    for (let [k, f] of Object.entries(on)) box.removeEventListener(k, f);
  } };
}
var palette = (ids, light) => {
  let c = topicColors(ids, light);
  return ids.map((x) => c[x]);
}, grey = (light) => light ? GREY.light : GREY.dark;
export {
  STAGES,
  grey,
  growth,
  palette,
  show,
  stage
};
