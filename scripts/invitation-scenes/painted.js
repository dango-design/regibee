// ---------- painted storybook background
const LX = -0.62,
  LY = -0.78; // light comes from the upper left
const Painted = {
  name: "painted",
  sky(st, o = {}) {
    X.fillStyle = vgrad(0, H, st);
    X.fillRect(0, 0, W, H);
    const n = (W * H) / 900;
    for (let i = 0; i < n; i++) {
      const x = R() * W,
        y = R() * H * 1.02,
        f = fbm((x / W) * 3, (y / H) * 5, 7);
      const c = ramp(st, y / H + (f - 0.5) * 0.1);
      dab(x, y, rr(40, 170) * u, rr(5, 17) * u, (f - 0.5) * 0.7, jit(c, 4), 0.2);
    }
  },
  haze(y0, y1, c, a) {
    X.fillStyle = vgrad(y0, y1, [
      [0, c, 0],
      [0.6, c, a],
      [1, c, a * 0.6],
    ]);
    X.fillRect(0, y0, W, y1 - y0);
  },
  wisps(y, n, c, a) {
    for (let k = 0; k < n; k++) {
      const cx = R() * W,
        cy = y + rr(-0.5, 0.5) * 130 * u,
        w = rr(160, 460) * u;
      for (let i = 0; i < 70; i++) {
        const t = R() * 2 - 1;
        dab(
          cx + t * w,
          cy + Math.sin(t * 3 + k) * 9 * u + rr(-9, 9) * u * (1 - t * t),
          rr(26, 90) * u,
          rr(2, 7) * u * (1 - t * t * 0.8),
          -0.06,
          c,
          a * (1 - t * t) * 0.35,
        );
      }
    }
  },
  mountains(fy, p) {
    X.save();
    X.clip(under(fy));
    X.fillStyle = css(p.shade);
    X.fillRect(0, 0, W, H);
    const n = p.n || 9000;
    for (let i = 0; i < n; i++) {
      const x = R() * W,
        t = fy(x),
        d = Math.pow(R(), 1.5) * p.depth,
        y = t + d;
      const q = fbm(x / (95 * u) + y / (230 * u), y / (150 * u) - x / (400 * u), p.s, 4),
        sl = (fy(x + 14 * u) - fy(x - 14 * u)) / (28 * u);
      const lit = ss(-0.07, 0.1, (q - 0.5) * 0.95 - sl * 0.17 + (0.1 - (d / p.depth) * 0.12));
      let c = mix(p.shade, p.lit, lit);
      if (p.rock && fbm(x / (50 * u), y / (34 * u), p.s + 5, 3) > 0.6 + lit * 0.05 - (d / p.depth) * 0.12)
        c = mix(c, p.rock, 0.6);
      dab(x, y, rr(7, 20) * u, rr(3, 7) * u, (q > 0.5 ? 1 : -1) * rr(0.6, 1.1), jit(c, 4), 0.62);
    }
    X.fillStyle = vgrad(H * 0.2, 0 + Math.max(p.hazeY, H * 0.21), [
      [0, p.haze, 0],
      [0.55, p.haze, 0.05],
      [1, p.haze, 0.96],
    ]);
    X.fillRect(0, 0, W, H);
    X.restore();
    return fy;
  },
  forest(fy, p) {
    const st = (p.gap || 9) * u;
    for (let x = -20; x < W + 20; x += st * rr(0.5, 1.3)) {
      const h = p.h * u * rr(0.5, 1.2) * (0.55 + 0.9 * fbm(x / (130 * u), 3, p.s || 2, 3)),
        y = fy(x) + 3 * u,
        c = jit(p.c, 5);
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        dab(x, y - h * t, h * 0.19 * (1 - t) + 1 * u, h * 0.1, 0, p.lit && R() < 0.28 ? mix(c, p.lit, 0.45) : c, 0.9);
      }
    }
    if (p.haze) Painted.haze(fy(W / 2) - p.h * u * 0.9, fy(W / 2) + 70 * u, p.haze, p.ha || 0.6);
  },
  snow(fy, p) {
    X.save();
    X.clip(under(fy));
    const y0 = p.y0,
      y1 = p.y1 || H;
    X.fillStyle = vgrad(y0, y1, [
      [0, p.top],
      [1, p.bot],
    ]);
    X.fillRect(0, 0, W, H);
    const n = p.n || 5200;
    for (let i = 0; i < n; i++) {
      const x = R() * W,
        t = fy(x),
        y = t + Math.pow(R(), 1.25) * (y1 - t) * 1.05,
        z = (y - t) / (y1 - t || 1),
        sl = (fy(x + 30 * u) - fy(x - 30 * u)) / (60 * u);
      const q = fbm(x / (330 * u) + 3, y / (95 * u), p.s, 4);
      const lit = ss(0.36, 0.64, q - sl * 0.5);
      let c = mix(p.shade, p.lit, lit);
      c = mix(c, mix(p.top, p.bot, z), 0.35);
      dab(
        x,
        y,
        rr(26, 90) * u * (0.6 + z * 0.7),
        rr(3, 10) * u * (0.6 + z * 0.7),
        Math.atan(sl) * (1 - z * 0.4) + (q - 0.5) * 0.25,
        jit(c, 3),
        0.42,
      );
    }
    for (let x = 0; x < W; x += 7 * u)
      dab(x, fy(x) + 3 * u, rr(10, 24) * u, rr(2, 4.5) * u, Math.atan((fy(x + 9) - fy(x - 9)) / 18), p.lit, 0.5);
    X.restore();
    return fy;
  },
  grass(fy, p) {
    X.save();
    X.clip(under((x) => fy(x) - 7 * u));
    const y1 = p.y1 || H;
    X.fillStyle = vgrad(p.y0, y1, [
      [0, p.pal[2]],
      [0.45, p.pal[1]],
      [1, p.pal[0]],
    ]);
    X.fillRect(0, 0, W, H);
    const n = p.n || 15000;
    const D = [];
    for (let i = 0; i < n; i++) {
      const x = R() * W,
        t = fy(x);
      D.push([x, t + Math.pow(R(), 1.35) * (y1 + 20 * u - t), t]);
    }
    D.sort((a, b) => a[1] - b[1]);
    for (const [x, y, t] of D) {
      const z = cl((y - t) / (y1 - t || 1)),
        sl = (fy(x + 30 * u) - fy(x - 30 * u)) / (60 * u),
        q = fbm(x / (230 * u), y / (62 * u) / (1 + z * 0.7), p.s, 4),
        v = cl(0.62 - z * 0.5 + (q - 0.5) * 1.9 - sl * 0.6 + rr(-0.1, 0.1));
      const c = ramp(
        [
          [0, p.pal[0]],
          [0.38, p.pal[1]],
          [0.72, p.pal[2]],
          [1, p.pal[3]],
        ],
        v,
      );
      const s = (0.4 + z * 1.5) * (p.k || 1);
      dab(
        x,
        y,
        rr(2, 4.6) * u * s * (z < 0.25 ? 2.4 : 1),
        rr(5, 13) * u * s * (z < 0.25 ? 0.45 : 1),
        rr(-0.35, 0.35) + (z < 0.25 ? Math.atan(sl) : 0),
        jit(c, 6),
        0.75,
      );
    }
    X.restore();
    return fy;
  },
  flowers(fy, p) {
    const D = [];
    for (let i = 0; i < p.n; i++) {
      const x = R() * W,
        t = fy(x),
        z = Math.pow(R(), 0.8);
      if (fbm(x / (150 * u), z * 4, p.s, 3) < (p.th || 0.47)) continue;
      D.push([x, t + z * (H - t), z]);
    }
    D.sort((a, b) => a[2] - b[2]);
    for (const [x, y, z] of D) {
      const s = (1 + z * 4.2) * u * (p.k || 1),
        c = pick(p.c);
      if (z > 0.35) {
        for (let k = 0; k < 5; k++) {
          const a = k * 1.257 + R();
          dab(x + Math.cos(a) * s * 0.9, y + Math.sin(a) * s * 0.62, s * 0.85, s * 0.6, a, jit(c, 8), 0.95);
        }
        dab(x, y, s * 0.5, s * 0.4, 0, p.eye || "#f6d66a", 1);
      } else dab(x, y, s * 1.3, s * 0.9, 0, jit(c, 8), 0.9);
    }
  },
  leaves(S, h, p) {
    const z = (p.dab || 1) * Math.max(h * 0.016, 2.1 * u),
      top = Math.min(...S.map((s) => s[1] - s[2])),
      bot = Math.max(...S.map((s) => s[1] + s[2]));
    for (const [a, b, r] of S) {
      const hh = 1 - (b - top) / (bot - top || 1);
      [
        [p.pal[0], 0, 1.05, 1.25],
        [p.pal[1], 0.17, 0.92, 1],
        [p.pal[2], 0.4, 0.7, 0.85],
        [p.pal[3], 0.6, 0.46, 0.62],
      ].forEach(([c, off, rad, d], q) => {
        const N = Math.round(((r * r * 3.1) / (z * z)) * [0.62, 0.5, 0.34, 0.13][q] * (q > 1 ? 0.45 + hh * 0.9 : 1));
        for (let i = 0; i < N; i++) {
          const t = R() * 6.283,
            e = Math.sqrt(R()) * r * rad * (R() < 0.1 ? 1.2 : 1);
          dab(
            a + LX * r * off + Math.cos(t) * e,
            b + LY * r * off + Math.sin(t) * e * 0.86,
            z * rr(0.8, 1.6) * d,
            z * rr(0.5, 0.95) * d,
            rr(-0.9, 0.9),
            jit(q === 1 && hh > 0.6 ? mix(c, p.pal[2], 0.25) : c, 8),
            0.9,
          );
        }
      });
    }
  },
  bush(x, y, w, h, p) {
    const S = [];
    const n = p.n || 8;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * 2 - 1;
      S.push([
        x + t * w * 0.5,
        y - h * 0.34 * Math.sqrt(1 - t * t * 0.9) + rr(-0.08, 0.08) * h,
        h * rr(0.32, 0.5) * (1 - 0.35 * t * t),
      ]);
    }
    S.sort((a, b) => a[1] - b[1]);
    Painted.leaves(S, h * 1.3, p);
  },
  house(x, y, s, p) {
    const q = (pts, c, a = 1) => {
      X.fillStyle = css(c, a);
      X.beginPath();
      pts.forEach(([a, b], i) => X[i ? "lineTo" : "moveTo"](x + a * s, y + b * s));
      X.closePath();
      X.fill();
    };
    q(
      [
        [-0.52, 0.02],
        [-0.52, -0.36],
        [-0.16, -0.74],
        [0.2, -0.36],
        [0.2, 0.02],
      ],
      p.wall,
    );
    q(
      [
        [0.2, 0.02],
        [0.2, -0.36],
        [0.84, -0.36],
        [0.84, 0.02],
      ],
      mix(p.wall, p.dark, 0.42),
    );
    for (let i = 0; i < 70; i++) {
      const a = rr(-0.5, 0.82);
      dab(
        x + a * s,
        y + rr(-0.34, 0) * s,
        s * 0.05,
        s * 0.012,
        0,
        jit(a < 0.2 ? p.wall : mix(p.wall, p.dark, 0.42), 9),
        0.5,
      );
    }
    q(
      [
        [0.5, -0.55],
        [0.5, -0.98],
        [0.62, -0.98],
        [0.62, -0.55],
      ],
      p.brick,
    );
    q(
      [
        [0.485, -0.96],
        [0.485, -1.03],
        [0.64, -1.03],
        [0.64, -0.96],
      ],
      p.roofL,
    );
    q(
      [
        [-0.16, -0.8],
        [0.22, -0.33],
        [0.95, -0.33],
        [0.6, -0.8],
      ],
      p.roof,
    );
    q(
      [
        [-0.16, -0.84],
        [0.2, -0.4],
        [0.95, -0.4],
        [0.62, -0.84],
      ],
      p.roofL,
    );
    for (let i = 0; i < 46; i++) {
      const t = R(),
        e = R();
      dab(
        x + lerp(-0.1, 0.6, e) * s + t * 0.32 * s,
        y + lerp(-0.8, -0.42, t) * s,
        s * 0.07,
        s * 0.016,
        0.0,
        jit(mix(p.roofL, p.roof, R() * 0.5), 5),
        0.6,
      );
    }
    X.lineCap = "round";
    for (const [c, o, w] of [
      [p.roof, 0.035, 0.1],
      [p.roofL, 0, 0.075],
    ]) {
      X.strokeStyle = css(c);
      X.lineWidth = w * s;
      X.beginPath();
      X.moveTo(x - 0.6 * s, y + (-0.3 + o) * s);
      X.lineTo(x - 0.16 * s, y + (-0.79 + o) * s);
      X.lineTo(x + 0.25 * s, y + (-0.33 + o) * s);
      X.stroke();
    }
    q(
      [
        [-0.3, 0.02],
        [-0.3, -0.24],
        [-0.2, -0.29],
        [-0.1, -0.24],
        [-0.1, 0.02],
      ],
      p.door || "#6b3f35",
    );
    const L = [
      [-0.42, -0.2, 0.07, 0.1],
      [0.02, -0.2, 0.07, 0.1],
      [-0.16, -0.5, 0.06, 0.07],
      [0.38, -0.18, 0.09, 0.09],
      [0.63, -0.18, 0.09, 0.09],
    ];
    for (const [a, b, w, h] of L) {
      q(
        [
          [a - w - 0.015, b - h - 0.015],
          [a + w + 0.015, b - h - 0.015],
          [a + w + 0.015, b + h + 0.015],
          [a - w - 0.015, b + h + 0.015],
        ],
        mix(p.wall, p.dark, 0.6),
      );
      q(
        [
          [a - w, b - h],
          [a + w, b - h],
          [a + w, b + h],
          [a - w, b + h],
        ],
        p.win,
      );
      q(
        [
          [a - w, b],
          [a + w, b],
          [a + w, b + h],
          [a - w, b + h],
        ],
        mix(p.win, "#ff9a3c", 0.35),
      );
      X.strokeStyle = css(mix(p.wall, p.dark, 0.6));
      X.lineWidth = s * 0.014;
      X.beginPath();
      X.moveTo(x + a * s, y + (b - h) * s);
      X.lineTo(x + a * s, y + (b + h) * s);
      X.moveTo(x + (a - w) * s, y + b * s);
      X.lineTo(x + (a + w) * s, y + b * s);
      X.stroke();
      meta.lights.push([(x + a * s) / W, (y + b * s) / H, (s * 0.36) / H]);
    }
  },
  smoke(x, y, s, c) {
    for (let i = 0; i < 60; i++) {
      const t = i / 60;
      dab(
        x + Math.sin(t * 5) * s * 0.16 * t + t * s * 0.5,
        y - t * s * 1.25,
        s * (0.03 + t * 0.13) * rr(0.7, 1.2),
        s * (0.025 + t * 0.07),
        -0.4,
        c,
        0.13 * (1 - t),
      );
    }
  },
  finish(o = {}) {
    const k = kuwahara(X.canvas, (o.k || 3) * Math.max(1, u));
    X.globalAlpha = 0.86;
    X.drawImage(k, 0, 0);
    X.globalAlpha = 1;
  },
  after(o = {}) {
    tooth("canvas", 0.34);
    const g = X.createRadialGradient(W / 2, H * 0.5, H * 0.4, W / 2, H * 0.5, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, "rgba(20,15,40,0)");
    g.addColorStop(1, `rgba(20,15,40,${o.v ?? 0.22})`);
    X.fillStyle = g;
    X.fillRect(0, 0, W, H);
  },
};
let meta = { lights: [] };

// peaks: composed mountains. [[x,height,width],...] in fractions of the picture
const peaks =
  (y, L, s, j = 0.05) =>
  (x) => {
    let m = 0;
    for (const [a, h, w] of L) {
      const d = Math.abs(x / W - a) / w;
      if (d < 1) {
        const v = h * Math.pow(1 - d, 1.3) * (1 + (fbm(x / (60 * u), a * 9, s, 4) - 0.5) * 0.5 * Math.min(1, d * 4));
        m = Math.max(m, v);
      }
    }
    return y - H * (m + (fbm(x / (120 * u), s + 4, s, 5) - 0.5) * j);
  };
// a cloud is a pile of balls growing on balls, lit like a solid thing
Painted.cloud = (x, y, w, h, p) => {
  const k = 2,
    S = [];
  const grow = (a, b, r, d) => {
    if (b - r * 0.2 > y + h * 0.08) return;
    S.push([a, b, r]);
    if (!d) return;
    const n = d > 1 ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const t = (-Math.PI * (i + 0.5 + rr(-0.35, 0.35))) / n;
      grow(a + Math.cos(t) * r * rr(0.72, 1), b + Math.sin(t) * r * rr(0.66, 0.95), r * rr(0.36, 0.6), d - 1);
    }
  };
  const n = p.n || 5;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1,
      e = Math.pow(1 - t * t * 0.86, 0.8) * rr(0.72, 1.1);
    grow(x + t * w * 0.4, y - h * 0.1 * e, h * 0.36 * e, 2);
  }
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9;
  for (const [a, b, r] of S) {
    x0 = Math.min(x0, a - r);
    x1 = Math.max(x1, a + r);
    y0 = Math.min(y0, b - r);
  }
  x0 -= 12;
  x1 += 12;
  y0 -= 12;
  const y1 = y + h * 0.22,
    cw = Math.ceil((x1 - x0) / k),
    ch = Math.ceil((y1 - y0) / k);
  const Z = new Float32Array(cw * ch).fill(-1);
  for (const [a, b, r] of S) {
    const i0 = Math.max(0, ((a - r - x0) / k) | 0),
      i1 = Math.min(cw - 1, ((a + r - x0) / k + 1) | 0),
      j0 = Math.max(0, ((b - r - y0) / k) | 0),
      j1 = Math.min(ch - 1, ((b + r - y0) / k + 1) | 0);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = (x0 + i * k - a) / r,
          dy = (y0 + j * k - b) / r,
          d = dx * dx + dy * dy;
        if (d < 1) {
          const z = r * Math.sqrt(1 - d) + (h * 0.36 - r) * 0.35;
          if (z > Z[j * cw + i]) Z[j * cw + i] = z;
        }
      }
  }
  const bl = Math.max(2, Math.round((h * 0.032) / k));
  for (let pass = 0; pass < 3; pass++)
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ]) {
      const N = dx ? ch : cw,
        M = dx ? cw : ch;
      const row = new Float32Array(M);
      for (let l = 0; l < N; l++) {
        let sum = 0,
          n = 0;
        const at = (t) => (dx ? l * cw + t : t * cw + l);
        for (let t = 0; t < M; t++) row[t] = Z[at(t)];
        for (let t = -bl; t < M; t++) {
          const A = t + bl,
            B = t - bl - 1;
          if (A < M && row[A] >= 0) {
            sum += row[A];
            n++;
          }
          if (B >= 0 && row[B] >= 0) {
            sum -= row[B];
            n--;
          }
          if (t >= 0 && row[t] >= 0) Z[at(t)] = sum / n;
        }
      }
    }
  const sc = h * 0.3;
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const q = j * cw + i;
      if (Z[q] >= 0) Z[q] += (fbm((x0 + i * k) / sc, (y0 + j * k) / sc, 21, 2) - 0.5) * h * 0.06;
    }
  const c = cv(cw, ch),
    g = c.getContext("2d"),
    D = g.createImageData(cw, ch),
    st = [
      [0, p.shade],
      [0.36, mix(p.shade, p.mid, 0.75)],
      [0.56, p.mid],
      [0.74, p.lit],
      [1, p.hi || p.lit],
    ];
  const hid = 2;
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const q = j * cw + i;
      if (Z[q] < 0) continue;
      const L = Z[q - hid] ?? -1,
        Rr = Z[q + hid] ?? -1,
        T = Z[q - hid * cw] ?? -1,
        B = Z[q + hid * cw] ?? -1;
      const nx = ((L < 0 ? Z[q] - 6 : L) - (Rr < 0 ? Z[q] - 6 : Rr)) / (4 * k),
        ny = ((T < 0 ? Z[q] - 6 : T) - (B < 0 ? Z[q] - 6 : B)) / (4 * k),
        m = Math.hypot(nx, ny, 1),
        yy = y0 + j * k;
      let v = (p.lx ?? LX) * -nx * -1 + LY * -1 * -ny * -1;
      v = (nx * (p.lx ?? LX) + ny * LY + 0.5) / m;
      const up = cl((y - yy) / h);
      v = v * 0.6 + up * 0.46 + 0.08;
      v += (fbm((x0 + i * k) / (h * 0.09), yy / (h * 0.07), 5, 3) - 0.5) * 0.1;
      const C = ramp(st, v),
        f = 1 - ss(y - h * 0.2, y1, yy + (fbm((x0 + i * k) / (h * 0.4), yy / (h * 0.08), 8, 3) - 0.5) * h * 0.3),
        e = ss(0, h * 0.07, Z[q] + h * 0.02);
      const o = q * 4;
      D.data[o] = C[0];
      D.data[o + 1] = C[1];
      D.data[o + 2] = C[2];
      D.data[o + 3] = 255 * f * e;
    }
  g.putImageData(D, 0, 0);
  X.save();
  X.globalAlpha = p.a ?? 1;
  X.imageSmoothingQuality = "high";
  X.drawImage(c, x0, y0, cw * k, ch * k);
  X.restore();
};
// a fir: ragged skirts of branches, each carrying its own heap of snow
Painted.pine = (x, y, h, p) => {
  X.fillStyle = css(p.trunk || "#3c3340");
  X.fillRect(x - h * 0.014, y - h * 0.12, h * 0.028, h * 0.13);
  const T = Math.round(cl(h / (26 * u), 6, 10)),
    lean = rr(-0.01, 0.01) * h;
  for (let i = 0; i < T; i++) {
    const t = i / T,
      yy = y - h * (0.06 + 0.82 * Math.pow(t, 0.93)),
      w = h * (0.25 * Math.pow(1 - t, 0.8) + 0.012) * rr(0.88, 1.12),
      dr = h * (0.085 * (1 - t) + 0.03),
      cx = x + lean * t,
      n = Math.round(4 + (1 - t) * 7),
      top = yy - dr * 1.7;
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const q = (k / n) * 2 - 1;
      pts.push([cx + w * q * rr(0.9, 1.08), yy + dr * (Math.abs(q) * 0.55 - 0.12) + rr(-0.2, 0.45) * dr]);
    }
    const skirt = (dy, c) => {
      X.fillStyle = css(c);
      X.beginPath();
      X.moveTo(cx, top + dy);
      pts.forEach(([a, b], k) => {
        if (k) {
          const [m, o] = pts[k - 1];
          X.quadraticCurveTo((a + m) / 2, (b + o) / 2 - dr * 0.75 + dy, a, b + dy);
        } else X.quadraticCurveTo(cx - w * 0.35, yy - dr * 0.7 + dy, a, b + dy);
      });
      X.quadraticCurveTo(cx + w * 0.35, yy - dr * 0.7 + dy, cx, top + dy);
      X.fill();
    };
    skirt(dr * 0.16, p.dark);
    skirt(0, mix(p.dark, p.mid, 0.55));
    for (let k = 0; k < n * 9; k++) {
      const q = rr(-1, 1),
        e = R(),
        px = cx + w * q * lerp(0.25, 1, e),
        py = lerp(top + dr * 0.5, yy + dr * (Math.abs(q) * 0.55), e) + rr(-0.1, 0.18) * dr,
        s = ss(0.7, -0.8, q);
      dab(
        px,
        py,
        h * 0.015 * (1.3 - t * 0.6),
        h * 0.0052,
        q * 0.95 + (q < 0 ? 0.25 : -0.25) * 0,
        jit(mix(p.mid, p.light, s * rr(0.2, 1)), 7),
        0.8,
      );
    }
    if (p.snow) {
      const m = Math.round(3 + (1 - t) * 4);
      for (let k = 0; k < m; k++) {
        if (R() < 0.12) continue;
        const q = ((k + 0.5 + rr(-0.28, 0.28)) / m) * 2 - 1,
          s = ss(0.55, -0.7, q),
          px = cx + w * q * 0.78,
          py = yy - dr * 0.5 + Math.abs(q) * dr * 0.72,
          rx = (w / m) * rr(0.75, 1.25) + h * 0.006,
          ry = dr * rr(0.26, 0.42);
        dab(px, py + ry * 0.35, rx * 1.05, ry, q * 0.5, mix(p.snowShade, p.mid, 0.12), 1);
        dab(px - rx * 0.05, py, rx, ry * 0.82, q * 0.5, jit(mix(p.snowShade, p.snow, 0.25 + s * 0.75), 3), 1);
        if (s > 0.3) dab(px - rx * 0.2, py - ry * 0.25, rx * 0.6, ry * 0.38, q * 0.5, p.snow, 0.95);
      }
    }
  }
  dab(x + lean, y - h * 0.9, h * 0.009, h * 0.055, 0, p.mid, 1);
  if (p.snow) dab(x + lean - h * 0.002, y - h * 0.915, h * 0.009, h * 0.028, 0, p.snow, 1);
};
Painted.water = (y0, y1, st, p = {}) => {
  X.save();
  X.beginPath();
  X.rect(0, y0, W, y1 - y0);
  X.clip();
  X.fillStyle = vgrad(y0, y1, st);
  X.fillRect(0, y0, W, y1 - y0);
  const n = p.n || 5200;
  for (let i = 0; i < n; i++) {
    const z = Math.pow(R(), 1.4),
      y = y0 + z * (y1 - y0),
      x = R() * W,
      q = fbm(x / (260 * u), y / (26 * u * (0.5 + z)), p.s || 3, 4),
      c = ramp(st, z + (q - 0.5) * 0.5);
    dab(
      x,
      y,
      rr(14, 52) * u * (0.4 + z * 1.2),
      rr(1.2, 3.4) * u * (0.5 + z * 1.3),
      0,
      jit(mix(c, p.lit || "#ffffff", q > 0.6 ? (q - 0.6) * 2.2 : 0), 5),
      0.6,
    );
  }
  X.restore();
};
Painted.balloon = (x, y, r, cs, p = {}) => {
  const g = 10;
  X.save();
  const path = () => {
    X.beginPath();
    X.moveTo(x - r * 0.2, y + r * 1.28);
    X.bezierCurveTo(x - r * 0.55, y + r * 0.82, x - r, y + r * 0.5, x - r, y - r * 0.05);
    X.bezierCurveTo(x - r, y - r * 1.22, x + r, y - r * 1.22, x + r, y - r * 0.05);
    X.bezierCurveTo(x + r, y + r * 0.5, x + r * 0.55, y + r * 0.82, x + r * 0.2, y + r * 1.28);
    X.closePath();
  };
  path();
  X.clip();
  X.fillStyle = css(cs[0]);
  X.fillRect(x - r, y - r * 1.2, 2 * r, r * 2.6);
  for (let i = 0; i < g; i++) {
    const a0 = -1.5708 + (i * Math.PI) / g,
      a1 = a0 + Math.PI / g,
      f = (v) => Math.sin(v);
    X.fillStyle = css(cs[i % cs.length]);
    X.beginPath();
    const e = (v) => [x + f(v) * r * 1.02, x + f(v) * r * 0.2];
    X.moveTo(x + f(a0) * r * 0.05, y - r * 1.05);
    X.quadraticCurveTo(e(a0)[0] * 1, y - r * 0.6, e(a0)[0], y - r * 0.05);
    X.quadraticCurveTo(x + f(a0) * r * 0.86, y + r * 0.7, e(a0)[1], y + r * 1.3);
    X.lineTo(e(a1)[1], y + r * 1.3);
    X.quadraticCurveTo(x + f(a1) * r * 0.86, y + r * 0.7, e(a1)[0], y - r * 0.05);
    X.quadraticCurveTo(e(a1)[0], y - r * 0.6, x + f(a1) * r * 0.05, y - r * 1.05);
    X.fill();
  }
  if (p.band) {
    X.fillStyle = css(p.band);
    X.beginPath();
    X.moveTo(x - r * 1.1, y - r * 0.02);
    X.quadraticCurveTo(x, y + r * 0.3, x + r * 1.1, y - r * 0.02);
    X.lineTo(x + r * 1.1, y + r * 0.2);
    X.quadraticCurveTo(x, y + r * 0.52, x - r * 1.1, y + r * 0.2);
    X.fill();
  }
  for (let i = 0; i < 120; i++) {
    const a = rr(-1, 1),
      b = rr(-1.05, 1.2);
    dab(x + a * r, y + b * r, r * 0.13, r * 0.05, 1.4, a < -0.1 ? "#fff4dc" : "#3b2a55", 0.06);
  }
  let G = X.createRadialGradient(x - r * 0.45, y - r * 0.5, r * 0.1, x - r * 0.1, y - r * 0.1, r * 1.5);
  G.addColorStop(0, "rgba(255,246,220,.6)");
  G.addColorStop(0.4, "rgba(255,240,210,.08)");
  G.addColorStop(0.62, "rgba(60,40,90,.08)");
  G.addColorStop(1, "rgba(45,35,90,.55)");
  X.fillStyle = G;
  X.fillRect(x - r * 1.1, y - r * 1.2, r * 2.2, r * 2.6);
  X.restore();
  X.strokeStyle = "rgba(60,45,50,.8)";
  X.lineWidth = Math.max(1, r * 0.018);
  for (const q of [-1, -0.35, 0.35, 1]) {
    X.beginPath();
    X.moveTo(x + q * r * 0.19, y + r * 1.27);
    X.lineTo(x + q * r * 0.13, y + r * 1.56);
    X.stroke();
  }
  X.fillStyle = "#7a5236";
  X.fillRect(x - r * 0.15, y + r * 1.55, r * 0.3, r * 0.22);
  X.fillStyle = "#a87548";
  X.fillRect(x - r * 0.15, y + r * 1.55, r * 0.14, r * 0.22);
  X.fillStyle = "#5b3b2a";
  X.fillRect(x - r * 0.17, y + r * 1.53, r * 0.34, r * 0.05);
};
Painted.lamp = (pts, o = {}) => {
  X.save();
  X.strokeStyle = css(o.wire || "#1d2233", 0.9);
  X.lineWidth = 1.6 * u;
  for (const [a, b, c, d, sag] of pts) {
    const mx = ((a + c) / 2) * W,
      my = ((b + d) / 2) * H + sag * H;
    X.beginPath();
    X.moveTo(a * W, b * H);
    X.quadraticCurveTo(mx, my, c * W, d * H);
    X.stroke();
    const L = Math.hypot((c - a) * W, (d - b) * H),
      n = Math.round(L / (54 * u));
    for (let i = 1; i < n; i++) {
      const t = i / n,
        x = (1 - t) ** 2 * a * W + 2 * t * (1 - t) * mx + t * t * c * W,
        y = (1 - t) ** 2 * b * H + 2 * t * (1 - t) * my + t * t * d * H + 7 * u;
      glow(x, y, 40 * u, "#ffb347", 0.55);
      dab(x, y, 4.6 * u, 5.8 * u, 0, "#fff3c8", 1);
      meta.lights.push([x / W, y / H, (40 * u) / H]);
    }
  }
  X.restore();
};

// trees as separate boughs, each lit on top and dark underneath
Painted.tree = (x, y, h, p) => {
  const sp = p.spread || 1.2,
    cx = x + rr(-0.04, 0.04) * h,
    cy = y - h * 0.66,
    B = [];
  const n = p.n ? Math.min(p.n, 15) : 12;
  let tries = 0;
  while (B.length < n && tries++ < 400) {
    const a = R() * 6.283,
      d = Math.sqrt(R()),
      bx = cx + Math.cos(a) * d * h * 0.33 * sp,
      by = cy + Math.sin(a) * d * h * 0.25,
      r = h * rr(0.085, 0.145) * (1.12 - d * 0.35);
    if (B.every((q) => Math.hypot(q[0] - bx, (q[1] - by) * 1.25) > (q[2] + r) * 0.62)) B.push([bx, by, r]);
  }
  const fk = [x + rr(-0.012, 0.012) * h, y - h * 0.3],
    wd = h * 0.028;
  const limb = (a, b, c, d, w0, w1) => {
    const m = [(a + c) / 2 + (c - a) * 0.12, (b + d) / 2 - Math.abs(c - a) * 0.1];
    for (let i = 0; i < 16; i++) {
      const t = i / 16,
        s = (i + 1.3) / 16,
        P = (t) => [
          (1 - t) ** 2 * a + 2 * t * (1 - t) * m[0] + t * t * c,
          (1 - t) ** 2 * b + 2 * t * (1 - t) * m[1] + t * t * d,
        ],
        A = P(t),
        C = P(s),
        w = lerp(w0, w1, t);
      X.lineCap = "round";
      X.strokeStyle = css(jit(p.trunk, 5));
      X.lineWidth = w;
      X.beginPath();
      X.moveTo(...A);
      X.lineTo(...C);
      X.stroke();
      X.strokeStyle = css(mix(p.trunk, p.pal[3], 0.35), 0.65);
      X.lineWidth = w * 0.28;
      X.beginPath();
      X.moveTo(A[0] - w * 0.27, A[1]);
      X.lineTo(C[0] - w * 0.27, C[1]);
      X.stroke();
    }
  };
  for (let k = 0; k < 4; k++)
    limb(fk[0], fk[1] + h * 0.12, x + rr(-0.055, 0.055) * h, y + h * rr(0.008, 0.022), wd * 1.2, wd * 0.7);
  limb(x, y, fk[0], fk[1], wd * 2.3, wd * 1.8);
  for (const [a, b, r] of B) limb(fk[0], fk[1], a, b + r * 0.4, wd * rr(0.75, 1.15), wd * 0.3);
  B.sort((a, b) => a[1] - b[1]);
  const z = (p.dab || 1) * cl(h * 0.0125, 1.5 * u, 4.4 * u),
    top = cy - h * 0.33,
    bot = cy + h * 0.3;
  for (const [a, b, r] of B) {
    const hh = 1 - cl((b - top) / (bot - top)),
      K = [[0, 0, r]];
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * 6.283 + R();
      K.push([Math.cos(t) * r * 0.82 * 1.12, Math.sin(t) * r * 0.52, r * rr(0.4, 0.62)]);
    }
    K.sort((m, q) => m[1] - q[1]);
    [
      [p.pal[0], 0.1, 1.04, 0.8, 1.15],
      [p.pal[1], 0.12, 0.9, 0.62, 1],
      [p.pal[2], 0.36, 0.7, 0.42, 0.85],
      [p.pal[3], 0.56, 0.46, 0.2, 0.66],
    ].forEach(([c, off, rad, den, d], q) => {
      for (const [m, o, s] of K) {
        const N = ((s * s * 3.1) / (z * z)) * den * (q > 1 ? 0.35 + hh * 0.95 : 1);
        for (let i = 0; i < N; i++) {
          const t = R() * 6.283,
            e = Math.sqrt(R()) * s * rad * (q < 2 && R() < 0.12 ? rr(1.05, 1.4) : 1),
            px = a + m + LX * s * off * 0.8 + Math.cos(t) * e,
            py = b + o + LY * s * off + Math.sin(t) * e * 0.82;
          let k = c;
          if (q === 1) k = mix(c, p.pal[0], cl(((py - b) / r) * 0.6 + 0.1));
          if (q === 2 && hh < 0.4) k = mix(c, p.pal[1], 0.35);
          dab(px, py, z * rr(0.75, 1.5) * d, z * rr(0.5, 0.9) * d, rr(-1, 1), jit(k, 8), 0.92);
        }
      }
    });
  }
};
Painted.parasol = (x, y, s, c1, c2) => {
  X.strokeStyle = "#7d5740";
  X.lineWidth = s * 0.05;
  X.lineCap = "round";
  X.beginPath();
  X.moveTo(x + s * 0.3, y);
  X.lineTo(x - s * 0.02, y - s * 1.2);
  X.stroke();
  X.save();
  X.translate(x, y - s * 0.95);
  X.rotate(-0.26);
  const n = 8,
    rx = s * 1.05,
    ry = s * 0.6;
  for (let i = 0; i < n; i++) {
    const A = (t) => Math.cos(Math.PI - t * Math.PI) * rx,
      a = A(i / n),
      b = A((i + 1) / n),
      d = (t) => Math.sin(t * Math.PI) * s * 0.16;
    X.fillStyle = css(mix(i % 2 ? c2 : c1, "#43315c", 0.04 + (i / n) * 0.34));
    X.beginPath();
    X.moveTo(0, -ry);
    X.quadraticCurveTo(a * 0.95, -ry * 0.86, a, d(i / n));
    X.quadraticCurveTo((a + b) / 2, (d(i / n) + d((i + 1) / n)) / 2 - s * 0.07, b, d((i + 1) / n));
    X.quadraticCurveTo(b * 0.95, -ry * 0.86, 0, -ry);
    X.fill();
  }
  X.fillStyle = css(c1);
  X.beginPath();
  X.arc(0, -ry, s * 0.04, 0, 7);
  X.fill();
  X.restore();
};
