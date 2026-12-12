// ---------- layered cut paper: every shape is its own sheet with a shadow, a tooth and a cut edge
const sheet = (p, c, o = {}) => {
  const d = o.d ?? 1,
    r = o.rule || "nonzero";
  X.save();
  X.shadowColor = `rgba(${o.sh || "20,22,52"},${o.sa ?? 0.42})`;
  X.shadowBlur = 20 * u * d;
  X.shadowOffsetY = (o.up ? -5 : 7) * u * d;
  X.shadowOffsetX = 2 * u * d;
  const F =
      Array.isArray(c) && c.length === 2
        ? vgrad(o.y0 ?? 0, o.y1 ?? H, [
            [0, c[0]],
            [1, c[1]],
          ])
        : css(c),
    hi = o.e ?? 0.5;
  X.fillStyle = F;
  X.fill(p, r);
  X.shadowColor = "transparent";
  X.save();
  X.clip(p, r);
  X.globalCompositeOperation = "soft-light";
  X.globalAlpha = o.t ?? 0.62;
  X.fillStyle = X.createPattern(tile("paper"), "repeat");
  X.fill(p, r);
  X.restore();
  if (hi) {
    const w = 1.5 * u * Math.min(1, d + 0.35);
    X.save();
    X.clip(p, r);
    const q = new Path2D();
    q.rect(-W, -H, 3 * W, 3 * H);
    q.addPath(p);
    X.globalAlpha = hi;
    X.translate(w * 0.5, w);
    X.fillStyle = "#fff";
    if (o.union) {
      X.globalAlpha = 0;
    } else X.fill(q, "evenodd");
    X.restore();
  }
  X.restore();
};
const P2 = () => new Path2D();
const circ = (p, x, y, r) => {
  p.moveTo(x + r, y);
  p.arc(x, y, r, 0, 6.2832);
};
const pcloud = (x, y, w, h, s = 1) => {
  rs(s * 977 + 5);
  const p = P2();
  p.roundRect(x - w / 2, y - h * 0.3, w, h * 0.3, h * 0.15);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1,
      r = h * (0.28 + 0.34 * (1 - t * t)) * rr(0.85, 1.12);
    circ(p, x + t * w * 0.4, Math.min(y - h * 0.22 - r * 0.35, y - r), r);
  }
  return p;
};
const firs = (x, y, h, c, sn, d = 0.6) => {
  const T = 4;
  const tr = P2();
  tr.rect(x - h * 0.025, y - h * 0.12, h * 0.05, h * 0.13);
  sheet(tr, "#5c4350", { d: d * 0.4 });
  for (let i = 0; i < T; i++) {
    const b = y - h * (0.08 + i * 0.205),
      w = h * (0.27 - i * 0.052),
      t = b - h * (0.36 - i * 0.018);
    const tri = (W1, B, T0) => {
      const p = P2();
      p.moveTo(x, T0);
      p.quadraticCurveTo(x + W1 * 0.3, (B + T0) / 2 + h * 0.03, x + W1, B);
      const n = 4;
      for (let k = n; k > 0; k--) {
        const a = x - W1 + (2 * W1 * (k - 0.5)) / n,
          e = x - W1 + (2 * W1 * (k - 1)) / n;
        p.quadraticCurveTo(a, B + h * 0.045, e, B);
      }
      p.quadraticCurveTo(x - W1 * 0.3, (B + T0) / 2 + h * 0.03, x, T0);
      p.closePath();
      return p;
    };
    sheet(tri(w, b, t), mix(c, "#ffffff", i * 0.045), { d });
    if (sn) sheet(tri(w * 0.6, lerp(t, b, 0.56), t - h * 0.004), sn, { d: d * 0.45 });
  }
};
const leafP = (x, y, l, w, a) => {
  const p = P2(),
    c = Math.cos(a),
    s = Math.sin(a),
    q = (u0, v) => [x + u0 * l * c - v * w * s, y + u0 * l * s + v * w * c];
  p.moveTo(...q(0, 0));
  p.bezierCurveTo(...q(0.28, -0.62), ...q(0.75, -0.5), ...q(1, 0));
  p.bezierCurveTo(...q(0.75, 0.5), ...q(0.28, 0.62), ...q(0, 0));
  return [p, q];
};
const pleaf = (x, y, l, w, a, c, d = 0.5) => {
  const [p, q] = leafP(x, y, l, w, a);
  sheet(p, c, { d });
  X.save();
  X.clip(p);
  const h = P2();
  h.moveTo(...q(0, 0));
  h.lineTo(...q(1, 0));
  h.lineTo(...q(1, 1));
  h.lineTo(...q(0, 1));
  h.closePath();
  X.fillStyle = "rgba(20,30,60,.17)";
  X.fill(h);
  X.strokeStyle = "rgba(255,255,255,.35)";
  X.lineWidth = 1.2 * u;
  X.beginPath();
  X.moveTo(...q(0, 0));
  X.lineTo(...q(1, 0));
  X.stroke();
  X.restore();
};
const pspray = (x, y, l, n, a, c, bend = 0.5, w = 0.16) => {
  let px = x,
    py = y,
    t = a;
  const st = P2();
  st.moveTo(x, y);
  const A = [];
  for (let i = 0; i < n; i++) {
    t += bend / n;
    px += (Math.cos(t) * l) / n;
    py += (Math.sin(t) * l) / n;
    st.lineTo(px, py);
    A.push([px, py, t, i / n]);
  }
  X.save();
  X.shadowColor = "rgba(20,22,52,.35)";
  X.shadowBlur = 6 * u;
  X.shadowOffsetY = 3 * u;
  X.strokeStyle = css(mix(c, "#20304a", 0.2));
  X.lineWidth = 3.4 * u;
  X.lineCap = "round";
  X.stroke(st);
  X.restore();
  for (const [a1, b, t1, k] of A) {
    const L = l * 0.27 * (1 - k * 0.45);
    for (const s of [-1, 1]) pleaf(a1, b, L, L * w * 3, t1 + s * (0.95 - k * 0.3), mix(c, "#ffffff", rr(0, 0.16)), 0.4);
  }
  pleaf(px, py, l * 0.17, l * 0.07, t, mix(c, "#ffffff", 0.15), 0.4);
};
const pflower = (x, y, r, cs, n = 8, o = {}) => {
  const L = o.layers || 3;
  for (let k = 0; k < L; k++) {
    const R0 = r * (1 - k * 0.27),
      off = (k * Math.PI) / n + (o.rot || 0),
      c = cs[Math.min(k, cs.length - 1)];
    for (let i = 0; i < n; i++) {
      const a = off + (i * 6.2832) / n,
        p = P2(),
        ca = Math.cos(a),
        sa = Math.sin(a),
        q = (m, v) => [x + m * R0 * ca - v * R0 * sa, y + m * R0 * sa + v * R0 * ca],
        w = 2.5 / n;
      p.moveTo(...q(0.05, 0));
      p.bezierCurveTo(...q(0.35, -w * 0.9), ...q(0.85, -w * 1.05), ...q(1, -w * 0.16));
      p.quadraticCurveTo(...q(0.94, 0), ...q(1, w * 0.16));
      p.bezierCurveTo(...q(0.85, w * 1.05), ...q(0.35, w * 0.9), ...q(0.05, 0));
      sheet(p, c, { d: 0.38, sa: 0.38 });
      X.save();
      X.clip(p);
      const g = X.createRadialGradient(x, y, 0, x, y, R0);
      g.addColorStop(0, css(mix(c, "#5a2048", 0.62), 0.62));
      g.addColorStop(0.55, css(c, 0));
      X.fillStyle = g;
      X.fillRect(x - r, y - r, 2 * r, 2 * r);
      X.strokeStyle = "rgba(90,30,70,.13)";
      X.lineWidth = 1.1 * u;
      X.beginPath();
      X.moveTo(...q(0.1, 0));
      X.lineTo(...q(0.85, 0));
      X.stroke();
      X.restore();
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      d = Math.sqrt(i / 14) * r * 0.17,
      p = P2();
    circ(p, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.045);
    sheet(p, o.eye || "#f4bf4f", { d: 0.16 });
  }
};
const pballoon = (x, y, r, cs) => {
  const W0 = [1, 0.72, 0.4, 0.1];
  const shp = (k) => {
    const p = P2(),
      a = r * k;
    p.moveTo(x - r * 0.16 * Math.max(k, 0.3), y + r * 1.25);
    p.bezierCurveTo(x - a * 0.5, y + r * 0.85, x - a, y + r * 0.5, x - a, y);
    p.bezierCurveTo(x - a, y - r * 1.2, x + a, y - r * 1.2, x + a, y);
    p.bezierCurveTo(x + a, y + r * 0.5, x + a * 0.5, y + r * 0.85, x + r * 0.16 * Math.max(k, 0.3), y + r * 1.25);
    p.closePath();
    return p;
  };
  W0.forEach((k, i) => sheet(shp(k), cs[i % cs.length], { d: 0.55 }));
  X.strokeStyle = "#6b4a52";
  X.lineWidth = 1.6 * u;
  for (const q of [-0.14, 0, 0.14]) {
    X.beginPath();
    X.moveTo(x + q * r, y + r * 1.25);
    X.lineTo(x + q * r * 0.9, y + r * 1.55);
    X.stroke();
  }
  const b = P2();
  b.roundRect(x - r * 0.17, y + r * 1.53, r * 0.34, r * 0.25, r * 0.05);
  sheet(b, "#b98155", { d: 0.4 });
};
const pwave = (y, a, l, s, c, o = {}) => {
  const f = (x) => y + Math.sin(x / (l * u) + s) * a * u + Math.sin(x / (l * u * 0.43) + s * 2) * a * 0.3 * u;
  if (o.foam)
    sheet(
      under((x) => f(x) - 9 * u),
      "#f7fbf7",
      { d: 0.5, up: 1 },
    );
  sheet(under(f), c, { d: o.d ?? 0.9, up: 1, y0: y, y1: y + H * 0.2 });
  return f;
};
const lightbox = (n, c0, c1, s, o = {}) => {
  // sheets with ragged holes, darkest nearest to us
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      p = P2();
    p.rect(-20, -20, W + 40, H + 40);
    const cx = W * (o.x ?? 0.5),
      cy = H * (o.y ?? 0.48),
      a = W * (port ? 0.4 + 0.2 * t : 0.3 + 0.235 * t),
      b = H * (port ? 0.33 + 0.2 * t : 0.3 + 0.28 * t);
    let f = 1;
    for (let k = 0; k <= 200; k++) {
      const q = (k / 200) * 6.2832,
        m = 1 + (fbm(Math.cos(q) * 1.6 + 5, Math.sin(q) * 1.6 + 5, s + i, 3) - 0.5) * 0.42,
        x = cx + Math.cos(q) * a * m,
        y = cy + Math.sin(q) * b * m;
      if (f) {
        p.moveTo(x, y);
        f = 0;
      } else p.lineTo(x, y);
    }
    p.closePath();
    sheet(p, mix(c0, c1, t), { rule: "evenodd", d: 1.15 });
  }
};
const pstar = (x, y, r, c) => {
  const p = P2();
  for (let i = 0; i < 10; i++) {
    const a = -1.5708 + i * 0.62832,
      q = i % 2 ? r * 0.45 : r;
    p[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  p.closePath();
  sheet(p, c, { d: 0.35 });
};
const phouse = (x, y, s, c) => {
  const q = (a, col, d = 0.5) => {
    const p = P2();
    a.forEach(([m, n], i) => p[i ? "lineTo" : "moveTo"](x + m * s, y + n * s));
    p.closePath();
    sheet(p, col, { d });
  };
  q(
    [
      [0.22, -0.6],
      [0.22, -0.95],
      [0.36, -0.95],
      [0.36, -0.6],
    ],
    c.brick,
    0.3,
  );
  q(
    [
      [-0.45, 0.02],
      [-0.45, -0.42],
      [0, -0.82],
      [0.45, -0.42],
      [0.45, 0.02],
    ],
    c.wall,
  );
  for (const [a, b, w, h] of [
    [-0.24, -0.22, 0.09, 0.11],
    [0.24, -0.22, 0.09, 0.11],
    [0, -0.5, 0.08, 0.08],
  ]) {
    const p = P2();
    p.roundRect(x + (a - w) * s, y + (b - h) * s, 2 * w * s, 2 * h * s, s * 0.03);
    sheet(p, c.win, { d: 0.15, t: 0.2 });
    glow(x + a * s, y + b * s, s * 0.34, "#ffd27a", 0.6);
    X.strokeStyle = css(c.wall);
    X.lineWidth = s * 0.02;
    X.beginPath();
    X.moveTo(x + a * s, y + (b - h) * s);
    X.lineTo(x + a * s, y + (b + h) * s);
    X.moveTo(x + (a - w) * s, y + b * s);
    X.lineTo(x + (a + w) * s, y + b * s);
    X.stroke();
    meta.lights.push([(x + a * s) / W, (y + b * s) / H, (s * 0.4) / H]);
  }
  q(
    [
      [-0.08, 0.02],
      [-0.08, -0.22],
      [0.08, -0.22],
      [0.08, 0.02],
    ],
    c.door,
    0.2,
  );
  q(
    [
      [-0.58, -0.34],
      [0, -0.92],
      [0.58, -0.34],
      [0.5, -0.27],
      [0, -0.76],
      [-0.5, -0.27],
    ],
    c.roof,
    0.5,
  );
};
const PaperScenes = {
  winter() {
    X.fillStyle = vgrad(0, H, [
      [0, "#8fb2dd"],
      [0.5, "#f3dfe6"],
      [0.7, "#ffe9cf"],
    ]);
    X.fillRect(0, 0, W, H);
    const hz = port ? 0.6 : 0.62;
    const mx = W * (port ? 0.72 : 0.5),
      my = H * (port ? 0.2 : 0.2),
      m = P2();
    circ(m, mx, my, H * (port ? 0.06 : 0.085));
    glow(mx, my, H * 0.4, "#fff6dd", 0.9);
    sheet(m, "#fff8e6", { d: 0.7, sa: 0.2 });
    lightbox(5, "#a9c1e2", "#23386a", 3);
    glow(W * 0.5, H * 0.5, W * 0.4, "#fff1d8", 0.3, "soft-light");
    rs(8);
    for (const [x, y, w, h, s] of port
      ? [
          [0.2, 0.33, 0.42, 0.06, 2],
          [0.86, 0.42, 0.4, 0.055, 5],
        ]
      : [
          [0.2, 0.3, 0.2, 0.1, 2],
          [0.84, 0.36, 0.22, 0.11, 5],
          [0.62, 0.5, 0.14, 0.06, 7],
        ])
      sheet(pcloud(W * x, H * y, W * w, H * h, s), ["#ffffff", "#d5e0f3"], {
        union: 1,
        d: 0.9,
        y0: H * (y - h),
        y1: H * y,
      });
    const hl = [
      [0, "#b6cbe6", 0.1, 11],
      [0.07, "#cfdef0", 0.08, 23],
      [0.15, "#e3ecf7", 0.07, 31],
      [0.24, "#f3f7fc", 0.06, 45],
    ];
    const fr = ["#7d9cc4", "#54799f", "#376482", "#24506b"];
    hl.forEach(([d, c, a, s], i) => {
      const f = ridge(H * (hz + d), H * a, 1.9 + i * 0.2, s, 3);
      rs(70 + i);
      const n = [port ? 7 : 15, port ? 5 : 11, port ? 3 : 7, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.15, 0.85)) / n) * W;
        if (i > 0 && Math.abs(x - W * (port ? 0.62 : 0.275)) < H * 0.1) continue;
        firs(
          x,
          f(x) + 9 * u,
          H * (port ? 0.07 : 0.095) * (1 + i * 0.36) * rr(0.75, 1.2),
          fr[i],
          i ? "#f7fbff" : "#d5e2f2",
          0.4 + i * 0.15,
        );
      }
      sheet(under(f), [c, mix(c, "#9db9de", 0.45)], { d: 1, up: 1, y0: H * (hz + d - 0.05), y1: H * (hz + d + 0.2) });
      if (i === 1) {
        const x = W * (port ? 0.62 : 0.275);
        phouse(x, f(x) + H * 0.02, H * (port ? 0.085 : 0.125), {
          wall: "#c9645a",
          roof: "#fbfdff",
          win: "#ffe9a6",
          door: "#7b3a44",
          brick: "#8c5560",
        });
        sheet(
          under((x) => f(x) + H * 0.018),
          [mix(c, "#ffffff", 0.25), mix(c, "#9db9de", 0.4)],
          { d: 0.5, up: 1, y0: H * (hz + d), y1: H * (hz + d + 0.2) },
        );
      }
    });
    rs(5);
    for (const [x, y, h] of port
      ? [
          [0.03, 1.01, 0.36],
          [0.99, 1.02, 0.4],
          [0.22, 1.02, 0.2],
        ]
      : [
          [0.025, 1.02, 0.52],
          [0.115, 1.02, 0.34],
          [0.975, 1.03, 0.56],
          [0.885, 1.02, 0.36],
          [0.8, 1.02, 0.22],
          [0.2, 1.02, 0.2],
        ])
      firs(W * x, H * y, H * h, "#173f5c", "#f7fbff", 0.85);
    const g = ridge(H * 0.955, H * 0.03, 1.6, 55, 3);
    sheet(under(g), ["#ffffff", "#cfdff2"], { d: 1, up: 1, y0: H * 0.93, y1: H });
    rs(3);
    for (let i = 0; i < (port ? 36 : 80); i++) {
      const p = P2();
      circ(p, R() * W, R() * H * 0.86, rr(1.8, 4.6) * u);
      sheet(p, "#ffffff", { d: 0.2, sa: 0.3 });
    }
  },
  garden() {
    X.fillStyle = vgrad(0, H, [
      [0, "#fdf1e6"],
      [1, "#fbe3dc"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.5);
    lightbox(4, "#fbe0d6", "#e7a9a6", 9);
    rs(21);
    const G = ["#8fb08c", "#5f8f7c", "#3f7468", "#b9cba0"],
      F = [
        ["#f6a8a8", "#fbc4bd", "#ffe0d6"],
        ["#fff4ea", "#ffe9dc", "#ffdccf"],
        ["#e2758a", "#ef98a3", "#f9bfc0"],
        ["#f7c07a", "#fbd59b", "#ffe8c0"],
        ["#b9a0d8", "#cfbbe6", "#e5d8f3"],
      ];
    const corner = (x, y, a, k) => {
      for (let i = 0; i < 9; i++)
        pspray(
          W * x + rr(-20, 20) * u,
          H * y + rr(-20, 20) * u,
          rr(230, 400) * u * k,
          7,
          a + rr(-0.85, 0.85),
          pick(G),
          rr(-0.6, 0.6),
        );
    };
    const set = port
      ? [
          [0, 0, 0.75, 0.62],
          [1, 0, 2.4, 0.6],
          [0, 1, -0.75, 0.95],
          [1, 1, -2.4, 0.95],
        ]
      : [
          [0, 0, 0.75, 1],
          [1, 0, 2.4, 0.95],
          [0, 1, -0.75, 1.15],
          [1, 1, -2.4, 1.2],
          [0.5, 1.04, -1.57, 0.6],
        ];
    set.forEach((a) => corner(...a));
    const fl = port
      ? [
          [0.07, 0.03, 0.06, 0],
          [0.93, 0.025, 0.05, 2],
          [0.27, 0.012, 0.035, 1],
          [0.05, 0.95, 0.085, 2],
          [0.25, 0.985, 0.065, 1],
          [0.93, 0.94, 0.09, 0],
          [0.72, 0.985, 0.06, 3],
          [0.06, 0.84, 0.045, 4],
          [0.95, 0.83, 0.045, 1],
          [0.48, 0.995, 0.045, 4],
        ]
      : [
          [0.045, 0.06, 0.11, 0],
          [0.155, 0.035, 0.07, 1],
          [0.035, 0.23, 0.06, 3],
          [0.955, 0.055, 0.1, 2],
          [0.86, 0.02, 0.06, 4],
          [0.97, 0.22, 0.06, 1],
          [0.06, 0.9, 0.15, 2],
          [0.175, 0.96, 0.1, 1],
          [0.035, 0.72, 0.07, 4],
          [0.27, 0.985, 0.065, 3],
          [0.95, 0.89, 0.16, 0],
          [0.83, 0.965, 0.1, 3],
          [0.97, 0.7, 0.075, 1],
          [0.74, 0.99, 0.06, 4],
          [0.5, 1, 0.07, 0],
          [0.4, 1.01, 0.05, 1],
          [0.6, 1.01, 0.05, 2],
        ];
    fl.sort((a, b) => a[2] - b[2]).forEach(([x, y, r, c], i) =>
      pflower(W * x, H * y, H * r, F[c], [8, 7, 9][i % 3], { rot: i, layers: r > 0.06 ? 4 : 3 }),
    );
  },
  sea() {
    X.fillStyle = vgrad(0, H * 0.6, [
      [0, "#8ed0e0"],
      [0.6, "#fbe6c4"],
      [1, "#ffd9a8"],
    ]);
    X.fillRect(0, 0, W, H);
    const hz = port ? 0.5 : 0.52,
      sx = W * (port ? 0.5 : 0.47),
      sy = H * (hz - 0.04);
    ["#ffe7b4", "#ffd58c", "#ffbe6b", "#ffa45c"].forEach((c, i) => {
      const p = P2();
      circ(p, sx, sy, H * (port ? 0.17 : 0.25) * (1 - i * 0.21));
      sheet(p, c, { d: 0.7, sa: 0.2, sh: "150,80,50" });
    });
    lightbox(3, "#8cc7d6", "#2f7c98", 14, { y: 0.42 });
    rs(4);
    for (const [x, y, w, h, s] of port
      ? [
          [0.16, 0.14, 0.5, 0.07, 3],
          [0.9, 0.3, 0.5, 0.07, 4],
        ]
      : [
          [0.16, 0.17, 0.24, 0.13, 3],
          [0.87, 0.13, 0.22, 0.11, 4],
          [0.66, 0.36, 0.14, 0.06, 9],
        ])
      sheet(pcloud(W * x, H * y, W * w, H * h, s), ["#ffffff", "#d9eaee"], {
        union: 1,
        d: 0.9,
        y0: H * (y - h),
        y1: H * y,
      });
    const C = ["#a8dcd9", "#79c5cb", "#4dabba", "#2f8ea6", "#1f6f8e", "#17557a"];
    C.forEach((c, i) => {
      if (i === 2) {
        const x = W * (port ? 0.66 : 0.3),
          y = H * (hz + 0.1),
          s = H * (port ? 0.1 : 0.15);
        const q = (a, col) => {
          const p = P2();
          p.moveTo(x + a[0][0] * s, y + a[0][1] * s);
          for (let k = 1; k < a.length; k++)
            p.quadraticCurveTo(x + a[k][0] * s, y + a[k][1] * s, x + a[k][2] * s, y + a[k][3] * s);
          p.closePath();
          sheet(p, col, { d: 0.6 });
        };
        q(
          [
            [0.03, -1.2],
            [0.62, -0.6, 0.66, -0.16],
            [0.3, -0.12, 0.03, -0.14],
          ],
          "#fffaf0",
        );
        q(
          [
            [-0.04, -1.05],
            [-0.42, -0.5, -0.46, -0.16],
            [-0.2, -0.12, -0.04, -0.14],
          ],
          "#f7c9a4",
        );
        q(
          [
            [-0.62, -0.08],
            [0, -0.02, 0.78, -0.08],
            [0.6, 0.26, 0.4, 0.28],
            [0, 0.32, -0.4, 0.28],
            [-0.58, 0.2, -0.62, -0.08],
          ],
          "#d9594c",
        );
      }
      pwave(
        H * (hz + 0.02 + i * (port ? 0.085 : 0.083)),
        10 + i * 4,
        95 + i * 34,
        i * 1.7,
        [c, mix(c, "#0f3f66", 0.3)],
        { foam: i > 0, d: 1 },
      );
    });
    rs(6);
    const b = (x) =>
      H * 0.95 -
      Math.pow(Math.abs(x / W - 0.5) * 2, 2.4) * H * (port ? 0.1 : 0.16) +
      (fbm(x / (90 * u), 1, 3, 3) - 0.5) * 20 * u;
    sheet(under(b), ["#fbe3b8", "#eec48c"], { d: 1, up: 1, y0: H * 0.8, y1: H });
    for (const [x, y, l, a, c] of port
      ? [
          [0.02, 0.9, 200, -0.9, "#e98a72"],
          [0.98, 0.9, 210, -2.3, "#f0a58c"],
        ]
      : [
          [0.03, 0.86, 260, -1.1, "#e98a72"],
          [0.07, 0.92, 200, -0.6, "#f2b09a"],
          [0.97, 0.86, 270, -2, "#e98a72"],
          [0.93, 0.93, 200, -2.5, "#f2b09a"],
        ])
      for (let i = 0; i < 4; i++)
        pspray(W * x, H * y + 40 * u, l * u * rr(0.7, 1), 6, a + rr(-0.4, 0.4), c, rr(-0.5, 0.5), 0.1);
    for (const [x, y] of port
      ? [
          [0.3, 0.97],
          [0.68, 0.975],
        ]
      : [
          [0.2, 0.965],
          [0.78, 0.96],
          [0.6, 0.985],
        ])
      pstar(W * x, H * y, 24 * u, "#f08a5f");
  },
  autumn() {
    X.fillStyle = vgrad(0, H, [
      [0, "#ffeccb"],
      [1, "#ffd9a0"],
    ]);
    X.fillRect(0, 0, W, H);
    const s = P2();
    circ(s, W * 0.5, H * 0.36, H * (port ? 0.13 : 0.2));
    glow(W * 0.5, H * 0.4, H * 0.6, "#fff7dc", 0.9);
    sheet(s, "#fff4d6", { d: 0.6, sa: 0.2, sh: "150,80,40" });
    lightbox(4, "#ffd79b", "#c8643c", 19);
    const C = [
      ["#eeb872", "#e0a05c"],
      ["#dc8a4c", "#c8713f"],
      ["#b9583a", "#a34732"],
      ["#7f3430", "#63272c"],
    ];
    rs(31);
    C.forEach(([a, b], i) => {
      const f = ridge(H * ((port ? 0.63 : 0.62) + i * 0.09), H * 0.075, 1.9 + i * 0.2, i * 13 + 5, 3);
      const n = [port ? 6 : 13, port ? 4 : 9, port ? 3 : 6, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.2, 0.8)) / n) * W,
          h = H * (port ? 0.075 : 0.1) * (1 + i * 0.35) * rr(0.8, 1.15),
          y = f(x) + 8 * u,
          c = pick(["#f2a541", "#e9783c", "#d4503c", "#f7c65c"]),
          t = P2();
        t.rect(x - h * 0.03, y - h * 0.5, h * 0.06, h * 0.52);
        sheet(t, "#6d4038", { d: 0.3 });
        [
          [0, -0.72, 0.3],
          [-0.17, -0.58, 0.22],
          [0.17, -0.6, 0.23],
          [0, -0.9, 0.19],
        ].forEach(([p, q, r], j) => {
          const m = P2();
          for (let z = 0; z < 9; z++) {
            const A = (z / 9) * 6.283;
            circ(m, x + p * h + Math.cos(A) * r * h * 0.62, y + q * h + Math.sin(A) * r * h * 0.62, r * h * 0.42);
          }
          circ(m, x + p * h, y + q * h, r * h * 0.7);
          sheet(m, mix(c, "#fff0c0", j * 0.1), { union: 1, d: 0.45 });
        });
      }
      sheet(under(f), [a, b], { d: 1, up: 1, y0: f(W / 2) - 30 * u, y1: f(W / 2) + H * 0.2 });
    });
    const L = ["#f2a541", "#e9783c", "#cf4a39", "#f7c65c", "#9a3b35", "#c9843e"];
    const set = port
      ? [
          [0, 0, 0.75],
          [1, 0, 2.4],
          [0, 1, -0.75],
          [1, 1, -2.4],
        ]
      : [
          [0, 0, 0.75],
          [1, 0, 2.4],
          [0, 1, -0.75],
          [1, 1, -2.4],
          [0, 0.55, 0],
          [1, 0.5, 3.14],
        ];
    rs(77);
    for (const [x, y, a] of set)
      for (let i = 0; i < 7; i++)
        pspray(W * x, H * y, rr(190, 360) * u * (port ? 0.8 : 1), 6, a + rr(-0.8, 0.8), pick(L), rr(-0.7, 0.7), 0.2);
  },
  balloons() {
    X.fillStyle = vgrad(0, H, [
      [0, "#a9d4ea"],
      [0.6, "#fdeee0"],
      [1, "#ffe3c8"],
    ]);
    X.fillRect(0, 0, W, H);
    const hz = port ? 0.7 : 0.7;
    const s = P2();
    circ(s, W * (port ? 0.3 : 0.36), H * 0.34, H * 0.11);
    glow(W * (port ? 0.3 : 0.36), H * 0.34, H * 0.5, "#fff4d0", 0.8);
    sheet(s, "#ffe9ae", { d: 0.6, sa: 0.2 });
    lightbox(3, "#b9dcec", "#5fa0c6", 24, { y: 0.44 });
    const cl0 = (a) =>
      a.forEach(([x, y, w, h, s]) =>
        sheet(pcloud(W * x, H * y, W * w, H * h, s), ["#ffffff", "#d2e2f0"], {
          union: 1,
          d: 1,
          y0: H * (y - h),
          y1: H * y,
        }),
      );
    cl0(
      port
        ? [
            [0.8, 0.2, 0.5, 0.07, 3],
            [0.12, 0.4, 0.5, 0.07, 4],
          ]
        : [
            [0.22, 0.2, 0.2, 0.1, 3],
            [0.8, 0.42, 0.24, 0.12, 4],
            [0.52, 0.12, 0.14, 0.06, 8],
          ],
    );
    (port
      ? [
          [0.83, 0.56, 0.055, 0],
          [0.15, 0.63, 0.04, 1],
          [0.66, 0.1, 0.028, 2],
        ]
      : [
          [0.07, 0.32, 0.1, 0],
          [0.93, 0.22, 0.075, 1],
          [0.33, 0.67, 0.036, 2],
          [0.2, 0.63, 0.034, 3],
          [0.8, 0.6, 0.036, 0],
        ]
    )
      .sort((a, b) => a[2] - b[2])
      .forEach(([x, y, r, c]) =>
        PB(
          W * x,
          H * y,
          H * r,
          [
            ["#e8604c", "#fff1dc", "#f6b24f", "#e8604c"],
            ["#3f95a0", "#fff1dc", "#f39a7e", "#3f95a0"],
            ["#8d7fc4", "#ffe3d4", "#f6c55c", "#8d7fc4"],
            ["#f0a53c", "#fff1dc", "#d9596a", "#f0a53c"],
          ][c],
        ),
      );
    cl0(
      port
        ? [
            [0.02, 0.62, 0.6, 0.07, 6],
            [1, 0.6, 0.6, 0.08, 7],
          ]
        : [
            [0.02, 0.6, 0.22, 0.13, 6],
            [1, 0.56, 0.22, 0.13, 7],
          ],
    );
    [
      ["#b7d7a8", "#93c19a"],
      ["#86b98a", "#62a283"],
      ["#4f9479", "#37796c"],
      ["#2c665f", "#1f4f50"],
    ].forEach(([a, b], i) => {
      const f = ridge(H * (hz + 0.02 + i * 0.075), H * 0.07, 2 + i * 0.2, i * 17 + 3, 3);
      rs(50 + i);
      if (i < 3)
        for (let k = 0; k < (port ? 4 : 9); k++) {
          const x = ((k + rr(0.2, 0.8)) / (port ? 4 : 9)) * W;
          firs(x, f(x) + 8 * u, H * 0.06 * (1 + i * 0.4) * rr(0.8, 1.2), mix(a, "#1d5050", 0.45), 0, 0.4);
        }
      sheet(under(f), [a, b], { d: 1, up: 1, y0: f(W / 2) - 20 * u, y1: f(W / 2) + H * 0.16 });
    });
    rs(9);
    for (let i = 0; i < (port ? 9 : 20); i++) {
      const x = (i + rr(0.1, 0.9)) / (port ? 9 : 20);
      pflower(
        W * x,
        H * rr(0.93, 1),
        rr(17, 34) * u,
        pick([
          ["#fff4ea", "#ffe9dc"],
          ["#f6a8a8", "#fbc4bd"],
          ["#f7c65c", "#ffe3a0"],
          ["#e2758a", "#f9bfc0"],
        ]),
        6,
        { layers: 2 },
      );
    }
  },
};
