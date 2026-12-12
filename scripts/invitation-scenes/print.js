// ---------- storybook print: few inks, big shapes, shading made of grain
const gr = (p, c, fn, o = {}) => {
  // grain in ink c inside path p; fn gives its density at a point
  const s = o.s || Math.max(1, Math.round(1.15 * u)),
    w = Math.ceil(W / s),
    h = Math.ceil(H / s),
    cvs = cv(w, h),
    g = cvs.getContext("2d"),
    D = g.createImageData(w, h),
    C = hex(c),
    b = o.b || [0, 0, W, H],
    sd = (R() * 1e6) | 0;
  for (let j = Math.max(0, (b[1] / s) | 0); j < Math.min(h, b[3] / s); j++)
    for (let i = Math.max(0, (b[0] / s) | 0); i < Math.min(w, b[2] / s); i++) {
      const d = fn(i * s, j * s);
      if (d <= 0) continue;
      if (h2(i, j, sd) < d * (0.62 + 0.76 * vn(i / 5, j / 5, sd))) {
        const q = (j * w + i) * 4;
        D.data[q] = C[0];
        D.data[q + 1] = C[1];
        D.data[q + 2] = C[2];
        D.data[q + 3] = 255;
      }
    }
  g.putImageData(D, 0, 0);
  X.save();
  X.clip(p);
  X.globalAlpha = o.a ?? 1;
  X.imageSmoothingEnabled = s > 1;
  X.drawImage(cvs, 0, 0, w * s, h * s);
  X.restore();
};
const flat = (p, c) => {
  X.fillStyle = css(c);
  X.fill(p);
};
const full = () => {
  const p = P2();
  p.rect(0, 0, W, H);
  return p;
};
const wob = (x, y, r, k = 0.06) => {
  const p = P2(),
    o = R() * 9;
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * 6.2832,
      m = r * (1 + (vn(Math.cos(a) * 1.6 + o, Math.sin(a) * 1.6 + o) - 0.5) * k * 2);
    p[i ? "lineTo" : "moveTo"](x + Math.cos(a) * m, y + Math.sin(a) * m);
  }
  p.closePath();
  return p;
};
const prhill = (f, c, dk, lt, o = {}) => {
  const p = under(f);
  flat(p, c);
  const y = f(W / 2),
    d = o.d || H * 0.2;
  gr(p, dk, (a, b) => {
    const t = f(a);
    return cl((b - t) / d - 0.12) * (o.k || 0.85);
  });
  gr(p, lt, (a, b) => {
    const t = b - f(a),
      sl = (f(a + 20) - f(a - 20)) / 40;
    return t < 0 ? 0 : cl(0.85 - t / (H * 0.05)) * (0.65 - sl * 1.6);
  });
  if (o.rows) {
    X.save();
    X.clip(p);
    X.strokeStyle = css(dk, 0.55);
    X.lineWidth = 2 * u;
    for (let i = 0; i < o.rows; i++) {
      X.beginPath();
      for (let x = -10; x < W + 10; x += 12 * u) {
        const y = f(x) + (12 + i * (13 + i * 1.6)) * u + Math.sin(x / (60 * u) + i) * 2 * u;
        R() < 0.09 ? X.moveTo(x, y) : X.lineTo(x, y);
      }
      X.stroke();
    }
    X.restore();
  }
  return p;
};
const prfir = (x, y, h, c, dk, lt) => {
  const p = P2(),
    w = h * 0.21,
    T = 5;
  p.moveTo(x, y - h);
  for (let i = 1; i <= T; i++) {
    const t = i / T;
    p.lineTo(x + w * t, y - h + h * 0.9 * t);
    if (i < T) p.lineTo(x + w * t * 0.58, y - h + h * 0.9 * t - h * 0.012);
  }
  p.lineTo(x - w, y - h * 0.1);
  for (let i = T - 1; i > 0; i--) {
    const t = i / T;
    p.lineTo(x - w * (t + 0.2) * 0.6, y - h + h * 0.9 * t - h * 0.012);
    p.lineTo(x - w * t, y - h + h * 0.9 * t);
  }
  p.closePath();
  const tr = P2();
  tr.rect(x - h * 0.022, y - h * 0.11, h * 0.044, h * 0.12);
  flat(tr, dk);
  flat(p, c);
  const b = [x - w, y - h, x + w, y];
  gr(p, dk, (a, d) => cl(0.15 + ((a - x) / w) * 0.75 + ((d - y + h * 0.4) / h) * 0.4), { b });
  if (lt)
    gr(
      p,
      lt,
      (a, d) => cl(-0.12 - ((a - x) / w) * 0.9) + ((((y - d) / h) * T) % 1 > 0.72 ? 0.5 : 0) * cl(0.6 - (a - x) / w),
      { b },
    );
};
const prtree = (x, y, h, c, dk, lt, k = 0) => {
  const tr = P2();
  tr.moveTo(x - h * 0.022, y);
  tr.lineTo(x - h * 0.009, y - h * 0.8);
  tr.lineTo(x + h * 0.009, y - h * 0.8);
  tr.lineTo(x + h * 0.022, y);
  const p = P2(),
    rx = h * (k === 1 ? 0.17 : 0.25),
    ry = h * (k === 1 ? 0.36 : 0.28),
    cy = y - h * (k === 1 ? 0.6 : 0.66);
  const o = R() * 9;
  for (let i = 0; i <= 44; i++) {
    const a = (i / 44) * 6.2832,
      m = 1 + (vn(Math.cos(a) * 2 + o, Math.sin(a) * 2 + o) - 0.5) * 0.16;
    p[i ? "lineTo" : "moveTo"](
      x + Math.cos(a) * rx * m,
      cy + Math.sin(a) * ry * m * (Math.sin(a) < 0 && k === 1 ? 1.15 : 1),
    );
  }
  flat(p, c);
  const b = [x - rx * 1.2, cy - ry * 1.4, x + rx * 1.2, cy + ry * 1.2];
  gr(p, dk, (a, d) => cl(Math.hypot((a - x) / rx + 0.42, (d - cy) / ry + 0.42) - 0.72) * 0.95, { b });
  gr(p, lt, (a, d) => cl(0.62 - Math.hypot((a - x) / rx + 0.5, (d - cy) / ry + 0.5)) * 1.25, { b });
  flat(tr, mix(dk, "#2a1a2a", 0.45));
  X.strokeStyle = css(mix(dk, "#2a1a2a", 0.45));
  X.lineWidth = h * 0.009;
  X.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const a = y - h * (0.42 + i * 0.085),
      s = i % 2 ? 1 : -1;
    X.beginPath();
    X.moveTo(x, a);
    X.lineTo(x + s * rx * (0.62 - i * 0.07), a - h * 0.085);
    X.stroke();
  }
};
const prcloud = (x, y, w, h, c, dk) => {
  const p = pcloud(x, y, w, h, Math.round(x));
  flat(p, c);
  gr(p, dk, (a, b) => cl((b - (y - h * 0.42)) / (h * 0.5)) * 0.8, { b: [x - w, y - h * 1.3, x + w, y + 4] });
};
const prsky = (c, dk, lt, y, o = {}) => {
  const p = full();
  flat(p, c);
  X.fillStyle = vgrad(0, y, [
    [0, dk, 0.55],
    [1, dk, 0],
  ]);
  X.fillRect(0, 0, W, H);
  glow(W * (o.x || 0.5), y, H * 0.62, lt, 0.55, "source-over");
  gr(p, dk, (a, b) => Math.pow(cl(1 - b / y), 1.25) * (o.k || 0.9), { a: 0.42, s: 1 });
  gr(
    p,
    lt,
    (a, b) => {
      const d = Math.hypot((a - W * (o.x || 0.5)) / 1.5, b - y);
      return cl(1 - d / (H * 0.62)) * 0.95;
    },
    { a: 0.45, s: 1 },
  );
};
const prend = () => {
  tooth("paper", 0.55);
  X.save();
  X.globalCompositeOperation = "screen";
  for (let i = 0; i < 700; i++) {
    X.globalAlpha = rr(0.05, 0.3);
    X.fillStyle = "#fff";
    X.fillRect(R() * W, R() * H, rr(0.6, 2) * u, rr(0.6, 2) * u);
  }
  X.restore();
};
const PrintScenes = {
  winter() {
    const hz = port ? 0.58 : 0.6;
    prsky("#4a78a4", "#20406f", "#f5b8a0", H * (hz + 0.04), { x: 0.42 });
    const mx = W * (port ? 0.75 : 0.43),
      my = H * (port ? 0.17 : 0.2),
      m = wob(mx, my, H * 0.07, 0.02);
    glow(mx, my, H * 0.26, "#ffe9c8", 0.5);
    flat(m, "#fff2d8");
    gr(m, "#f3c9a0", (a, b) => cl(Math.hypot(a - mx + H * 0.03, b - my + H * 0.03) / (H * 0.07) - 0.75));
    for (let i = 0; i < (port ? 50 : 110); i++) flat(wob(R() * W, R() * H * 0.42, rr(1, 2.6) * u), "#fdeedd");
    const mt = (L, s, c, d, l) => {
      const f = peaks(H * (hz + 0.03), L, s, 0.015),
        p = under(f);
      flat(p, c);
      gr(p, d, (a, b) => {
        const sl = (f(a + 16 * u) - f(a - 16 * u)) / (32 * u);
        return cl(0.28 + sl * 1.1 - (b - f(a)) / (H * 0.5));
      });
      gr(p, l, (a, b) => {
        const sl = (f(a + 16 * u) - f(a - 16 * u)) / (32 * u),
          t = b - f(a);
        return cl(0.95 - t / (H * 0.11) - sl * 1.2 + (fbm(a / (40 * u), b / (60 * u), s, 3) - 0.5) * 1.4);
      });
    };
    mt(
      port
        ? [
            [0.12, 0.16, 0.4],
            [0.5, 0.12, 0.4],
            [0.9, 0.22, 0.5],
          ]
        : [
            [0.08, 0.17, 0.17],
            [0.23, 0.13, 0.15],
            [0.58, 0.12, 0.15],
            [0.73, 0.22, 0.2],
            [0.93, 0.16, 0.17],
          ],
      7,
      "#7f9cc0",
      "#43648f",
      "#fff1e4",
    );
    const C = [
      ["#b4cbe0", "#7fa2c6", "#fff3e6"],
      ["#d3e0ec", "#8fb0d2", "#ffffff"],
      ["#eaf0f6", "#9bb9d8", "#ffffff"],
      ["#f8f6f2", "#a9c4de", "#ffffff"],
    ];
    rs(60);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.04 + i * 0.085), H * 0.06, 1.8 + i * 0.2, i * 9 + 4, 3);
      const n = [port ? 9 : 24, port ? 5 : 12, port ? 3 : 6, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.1, 0.9)) / n) * W;
        if (i > 0 && Math.abs(x - W * (port ? 0.67 : 0.285)) < H * 0.13) continue;
        prfir(
          x,
          f(x) + 6 * u,
          H * (port ? 0.06 : 0.08) * (1 + i * 0.5) * rr(0.7, 1.25),
          ["#4c7398", "#2f5a78", "#1f4a60"][i],
          ["#31527c", "#1a3b5a", "#102f45"][i],
          ["#a9c3da", "#dfeaf2", "#eef4f6"][i],
        );
      }
      prhill(f, c, d, l, { d: H * 0.22 });
      if (i === 1) {
        const x = W * (port ? 0.66 : 0.27),
          s = H * (port ? 0.085 : 0.125),
          y = f(x) + H * 0.05,
          q = (a, c, d) => {
            const p = P2();
            a.forEach(([m, n], i) => p[i ? "lineTo" : "moveTo"](x + m * s, y + n * s));
            p.closePath();
            flat(p, c);
            if (d) gr(p, d, (e, g) => cl(((e - x) / s) * 0.8 + 0.25), { b: [x - s, y - s * 1.2, x + s * 1.2, y] });
          };
        q(
          [
            [0.3, -0.55],
            [0.3, -0.95],
            [0.43, -0.95],
            [0.43, -0.55],
          ],
          "#8d4a45",
          "#5a2f3c",
        );
        q(
          [
            [-0.5, 0],
            [-0.5, -0.4],
            [-0.12, -0.8],
            [0.8, -0.4],
            [0.8, 0],
          ],
          "#c9564a",
          "#7f3340",
        );
        q(
          [
            [-0.6, -0.34],
            [-0.14, -0.88],
            [0.66, -0.88],
            [0.92, -0.36],
            [0.26, -0.36],
            [-0.13, -0.78],
            [-0.54, -0.28],
          ],
          "#fff8ee",
          "#b8cde2",
        );
        for (const [a, b] of [
          [-0.32, -0.22],
          [0.06, -0.22],
          [0.42, -0.2],
          [0.64, -0.2],
        ]) {
          const p = P2();
          p.rect(x + (a - 0.07) * s, y + (b - 0.1) * s, 0.14 * s, 0.2 * s);
          flat(p, "#ffd874");
          X.strokeStyle = "#7f3340";
          X.lineWidth = s * 0.018;
          X.stroke(p);
          X.beginPath();
          X.moveTo(x + a * s, y + (b - 0.1) * s);
          X.lineTo(x + a * s, y + (b + 0.1) * s);
          X.moveTo(x + (a - 0.07) * s, y + b * s);
          X.lineTo(x + (a + 0.07) * s, y + b * s);
          X.stroke();
          glow(x + a * s, y + b * s, s * 0.4, "#ffc860", 0.4);
          meta.lights.push([(x + a * s) / W, (y + b * s) / H, (s * 0.4) / H]);
        }
      }
    });
    rs(4);
    for (const [x, y, h] of port
      ? [
          [0.04, 0.95, 0.36],
          [0.97, 0.97, 0.4],
        ]
      : [
          [0.02, 0.97, 0.5],
          [0.105, 0.96, 0.32],
          [0.98, 0.98, 0.54],
          [0.895, 0.965, 0.34],
          [0.58, 0.9, 0.15],
        ])
      prfir(W * x, H * y, H * h, "#17424f", "#0b2a38", "#f3f7f6");
    prend();
  },
  evening() {
    const hz = port ? 0.62 : 0.64;
    prsky("#8d5a86", "#2c2a62", "#ffb56b", H * (hz + 0.03), { k: 1.05 });
    const sx = W * 0.46,
      sy = H * (hz - 0.02),
      s = wob(sx, sy, H * (port ? 0.09 : 0.13), 0.01);
    flat(s, "#ffdf94");
    gr(s, "#ff9d5c", (a, b) => cl((b - sy) / (H * 0.13) + 0.25));
    for (let i = 0; i < (port ? 45 : 90); i++)
      flat(wob(R() * W, Math.pow(R(), 1.3) * H * 0.34, rr(1, 2.5) * u), "#ffeccb");
    X.strokeStyle = "#f6a47c";
    for (let i = 0; i < (port ? 9 : 16); i++) {
      X.globalAlpha = 0.75;
      X.lineCap = "round";
      X.lineWidth = rr(2, 6) * u;
      const x = R() * W,
        y = H * rr(0.3, hz - 0.05),
        w = rr(60, 230) * u;
      X.beginPath();
      X.moveTo(x, y);
      X.lineTo(x + w, y);
      X.stroke();
    }
    X.globalAlpha = 1;
    const C = [
      ["#8a4f73", "#5d3763", "#ffae7a"],
      ["#5b3b68", "#37285a", "#e58b7a"],
      ["#343560", "#1d2148", "#8e6a86"],
      ["#1d2a4c", "#0e1734", "#4b5c7a"],
    ];
    rs(12);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.02 + i * 0.08), H * 0.06, 1.8 + i * 0.2, i * 9 + 8, 3);
      const n = [port ? 6 : 14, port ? 4 : 8, 0, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.1, 0.9)) / n) * W;
        prtree(
          x,
          f(x) + 6 * u,
          H * (port ? 0.07 : 0.1) * (1 + i * 0.4) * rr(0.75, 1.2),
          mix(c, "#1d2148", 0.35),
          mix(d, "#12122e", 0.4),
          l,
          k % 3 === 0 ? 1 : 0,
        );
      }
      prhill(f, c, d, l, { d: H * 0.2, rows: i === 1 ? 5 : 0 });
    });
    const T = (x, y, h, k) => prtree(W * x, H * y, H * h, "#1c3a50", "#0c1c34", "#5f8a82", k);
    if (port) {
      T(-0.02, 0.93, 0.62, 0);
      T(1.03, 0.95, 0.56, 0);
    } else {
      T(0.03, 0.95, 0.78, 0);
      T(0.975, 0.97, 0.72, 0);
      T(0.135, 0.93, 0.36, 1);
      T(0.875, 0.94, 0.4, 1);
    }
    Painted.lamp(
      port
        ? [
            [-0.03, 0.12, 1.03, 0.06, 0.09],
            [-0.03, 0.3, 1.03, 0.26, 0.12],
          ]
        : [
            [0.02, 0.24, 0.985, 0.2, 0.2],
            [-0.02, 0.1, 1.02, 0.03, 0.13],
          ],
      { wire: "#14142e" },
    );
    const tx = W * (port ? 0.5 : 0.28),
      ty = H * (port ? 0.87 : 0.885),
      ts = H * (port ? 0.11 : 0.15);
    glow(tx, ty - ts * 0.4, ts * 2.4, "#ffa552", 0.4);
    table(tx, ty, ts);
    for (const l of meta.lights)
      if (l[2] * H < ts * 0.32 && l[1] > 0.6) glow(l[0] * W, l[1] * H, ts * 0.3, "#ffb04a", 0.5);
    prend();
  },
  sea() {
    const hz = port ? 0.5 : 0.54;
    prsky("#7cc4d4", "#3a93b8", "#ffe6bd", H * (hz + 0.02), { x: 0.45 });
    const sx = W * (port ? 0.7 : 0.45),
      sy = H * (port ? 0.2 : 0.25),
      s = wob(sx, sy, H * 0.075, 0.015);
    flat(s, "#fff3cf");
    gr(s, "#ffcf83", (a, b) => cl(Math.hypot(a - sx + 20 * u, b - sy + 20 * u) / (H * 0.075) - 0.6));
    for (const [x, y, w, h] of port
      ? [
          [0.2, 0.34, 0.5, 0.07],
          [0.95, 0.44, 0.4, 0.06],
        ]
      : [
          [0.1, 0.36, 0.24, 0.11],
          [0.84, 0.18, 0.2, 0.09],
          [0.66, 0.48, 0.16, 0.06],
        ])
      prcloud(W * x, H * y, W * w, H * h, "#fffaf0", "#a9d3dc");
    const p = P2();
    p.rect(0, H * hz, W, H);
    flat(p, "#2f93a8");
    gr(p, "#165f86", (a, b) => cl(0.75 - (b - H * hz) / (H * 0.14)) * 0.9);
    gr(p, "#86d3c8", (a, b) => cl((b - H * (hz + 0.12)) / (H * 0.2)));
    X.lineCap = "round";
    for (let i = 0; i < (port ? 90 : 190); i++) {
      const z = Math.pow(R(), 1.3),
        y = H * hz + z * H * 0.34,
        x = R() * W,
        w = (8 + z * 70) * u;
      X.strokeStyle = css(pick(["#e8f7ee", "#1d6f92", "#bfe8dc"]), 0.75);
      X.lineWidth = (1 + z * 4) * u;
      X.beginPath();
      X.moveTo(x, y);
      X.quadraticCurveTo(x + w / 2, y - (2 + z * 7) * u, x + w, y);
      X.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const z = R();
      X.strokeStyle = "#fff0c4";
      X.lineWidth = (1.5 + z * 3) * u;
      const x = sx + rr(-1, 1) * (20 + z * 110) * u,
        y = H * hz + z * H * 0.17;
      X.beginPath();
      X.moveTo(x, y);
      X.lineTo(x + (8 + z * 26) * u, y);
      X.stroke();
    }
    const e0 = W * (port ? 0.62 : 0.74),
      f = (x) =>
        x < e0 ? H * 2 : H * (hz + 0.07) - Math.pow(ss(e0 - 9, W * 1.05, x), 0.55) * H * (port ? 0.15 : 0.24),
      w = (x) => H * (hz + 0.07) + Math.pow(cl((x - e0) / (W - e0)), 1.3) * H * 0.12,
      cp = P2();
    cp.moveTo(e0, w(e0));
    for (let x = e0; x <= W + 9; x += 5) cp.lineTo(x, f(x));
    for (let x = W + 9; x >= e0; x -= 5) cp.lineTo(x, w(x) + Math.sin(x / (15 * u)) * 4 * u);
    flat(cp, "#e9a978");
    gr(cp, "#9b5a5c", (a, b) => cl(0.2 + (b - f(a)) / (H * 0.28) + (vn(a / (26 * u), b / (120 * u)) - 0.5) * 1.3));
    const gp = P2();
    gp.moveTo(e0, w(e0));
    for (let x = e0; x <= W + 9; x += 5) gp.lineTo(x, f(x) - 2 * u);
    for (let x = W + 9; x >= e0; x -= 5) gp.lineTo(x, f(x) + (16 + 22 * vn(x / (22 * u), 3)) * u);
    flat(gp, "#7fb069");
    gr(gp, "#3f7a5c", (a, b) => cl((b - f(a)) / (34 * u)));
    {
      const x = W * (port ? 0.9 : 0.92),
        y = f(x) + 6 * u,
        s = H * (port ? 0.15 : 0.24);
      for (let i = 0; i < 5; i++) {
        const a = i / 5,
          b = (i + 1) / 5,
          q = (t) => lerp(0.12, 0.075, t) * s,
          p = P2();
        p.moveTo(x - q(a), y - a * 0.74 * s);
        p.lineTo(x + q(a), y - a * 0.74 * s);
        p.lineTo(x + q(b), y - b * 0.74 * s);
        p.lineTo(x - q(b), y - b * 0.74 * s);
        p.closePath();
        flat(p, i % 2 ? "#d9503f" : "#fff7ea");
        gr(p, i % 2 ? "#8d2f3c" : "#b9bcc6", (m, n) => cl(((m - x) / (s * 0.12)) * 0.9), {
          b: [x - s * 0.2, y - s, x + s * 0.2, y],
        });
      }
      const q = (a, c) => {
        const p = P2();
        a.forEach(([m, n], i) => p[i ? "lineTo" : "moveTo"](x + m * s, y + n * s));
        p.closePath();
        flat(p, c);
      };
      q(
        [
          [-0.11, -0.74],
          [0.11, -0.74],
          [0.11, -0.77],
          [-0.11, -0.77],
        ],
        "#24425c",
      );
      q(
        [
          [-0.06, -0.77],
          [0.06, -0.77],
          [0.06, -0.88],
          [-0.06, -0.88],
        ],
        "#ffe08a",
      );
      q(
        [
          [-0.085, -0.88],
          [0.085, -0.88],
          [0, -1],
        ],
        "#d9503f",
      );
    }
    for (const [x, y, k] of port
      ? [[0.26, 0.56, 0.05]]
      : [
          [0.3, 0.6, 0.065],
          [0.6, 0.575, 0.028],
        ]) {
      const a = W * x,
        b = H * y,
        s = H * k,
        q = (P, c, d) => {
          const p = P2();
          p.moveTo(a + P[0][0] * s, b + P[0][1] * s);
          P.slice(1).forEach((v) => p.quadraticCurveTo(a + v[0] * s, b + v[1] * s, a + v[2] * s, b + v[3] * s));
          p.closePath();
          flat(p, c);
          gr(p, d, (m, n) => cl(((m - a) / s) * 0.9 + 0.15), { b: [a - s, b - 2 * s, a + s, b + s] });
        };
      q(
        [
          [0.03, -1.5],
          [0.6, -0.7, 0.66, -0.12],
          [0.3, -0.1, 0.03, -0.12],
        ],
        "#fff9ec",
        "#e6b995",
      );
      q(
        [
          [-0.05, -1.3],
          [-0.42, -0.6, -0.48, -0.12],
          [-0.2, -0.1, -0.05, -0.12],
        ],
        "#f5c08a",
        "#c97f5c",
      );
      q(
        [
          [-0.66, -0.05],
          [0, 0, 0.8, -0.05],
          [0.6, 0.2, 0.45, 0.22],
          [0, 0.25, -0.45, 0.22],
          [-0.6, 0.14, -0.66, -0.05],
        ],
        "#c84a3e",
        "#7b2b3a",
      );
    }
    const b = (x) => H * (port ? 0.86 : 0.87) + Math.sin((x / W) * 5 + 1) * H * 0.014 - (x / W - 0.5) * H * 0.03;
    for (const d of [0.035, 0.016]) {
      const q = under((x) => b(x) - d * H + Math.sin(x / (50 * u) + d * 99) * 5 * u);
      flat(q, d > 0.02 ? "#a8e0d2" : "#f6fbf2");
    }
    prhill(b, "#f3d7a2", "#cf9f68", "#fff3cf", { d: H * 0.2, k: 0.7 });
    {
      const x = W * (port ? 0.24 : 0.17),
        y = H * 0.965,
        s = H * (port ? 0.085 : 0.125);
      Painted.parasol(x, y, s, "#d9503f", "#fff3dc");
    }
    prend();
  },
  autumn() {
    const hz = port ? 0.56 : 0.58;
    prsky("#f2c98a", "#d98e5a", "#fff0c8", H * (hz + 0.02), { k: 0.55 });
    const sx = W * 0.5,
      sy = H * (port ? 0.3 : 0.33),
      s = wob(sx, sy, H * (port ? 0.1 : 0.15), 0.01);
    flat(s, "#fff3d2");
    gr(s, "#ffcb86", (a, b) => cl(((b - sy) / (H * 0.15)) * 0.8 + 0.1));
    const C = [
      ["#e8b56c", "#c98448", "#ffe6ac"],
      ["#d98a48", "#a85a38", "#ffcb80"],
      ["#b85c38", "#7f3838", "#f2a35c"],
      ["#7d3b38", "#4a2432", "#d0744a"],
    ];
    rs(22);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.03 + i * 0.1), H * 0.075, 1.8 + i * 0.2, i * 9 + 2, 3);
      const n = [port ? 8 : 20, port ? 5 : 11, port ? 3 : 6, 0][i];
      const A = [];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.1, 0.9)) / n) * W;
        A.push([x, f(x) + 7 * u, H * (port ? 0.075 : 0.105) * (1 + i * 0.5) * rr(0.75, 1.2)]);
      }
      for (const [x, y, h] of A) {
        const q = pick([
          ["#e07b39", "#a3452f", "#ffc069"],
          ["#f0b040", "#c2732f", "#ffe394"],
          ["#c2452f", "#7c2a33", "#f08a54"],
          ["#8f9a56", "#56683f", "#d5cf80"],
        ]).map((z) => mix(z, c, 0.28 - i * 0.1));
        prtree(x, y, h, ...q, R() < 0.35 ? 1 : 0);
      }
      prhill(f, c, d, l, { d: H * 0.22, rows: i === 1 ? 6 : 0 });
    });
    if (port) {
      prtree(W * -0.02, H * 0.95, H * 0.5, "#d4562f", "#85303a", "#ffab5c");
      prtree(W * 1.03, H * 0.97, H * 0.46, "#efa83a", "#b4622c", "#ffe08e");
    } else {
      prtree(W * 0.035, H * 0.97, H * 0.68, "#d4562f", "#85303a", "#ffab5c");
      prtree(W * 0.97, H * 0.98, H * 0.64, "#efa83a", "#b4622c", "#ffe08e");
      prtree(W * 0.14, H * 0.96, H * 0.34, "#f0b040", "#c2732f", "#ffe394", 1);
      prtree(W * 0.865, H * 0.965, H * 0.36, "#c2452f", "#7c2a33", "#f08a54", 1);
    }
    for (let i = 0; i < (port ? 60 : 130); i++) {
      const x = R() * W,
        y = H * rr(0.1, 1);
      X.save();
      X.translate(x, y);
      X.rotate(R() * 6);
      const p = P2(),
        r = rr(4, 9) * u;
      p.moveTo(0, -r * 1.3);
      p.quadraticCurveTo(r, -r * 0.2, 0, r * 1.2);
      p.quadraticCurveTo(-r, -r * 0.2, 0, -r * 1.3);
      flat(p, pick(["#d4562f", "#efa83a", "#a3383a", "#f7cf6a"]));
      X.restore();
    }
    prend();
  },
  garden() {
    const hz = port ? 0.56 : 0.58;
    prsky("#f9ded0", "#f3b8ac", "#fff6e4", H * (hz + 0.02), { k: 0.6 });
    for (const [x, y, w, h] of port
      ? [
          [0.2, 0.16, 0.5, 0.06],
          [0.85, 0.3, 0.5, 0.06],
        ]
      : [
          [0.2, 0.2, 0.2, 0.09],
          [0.8, 0.14, 0.22, 0.1],
          [0.55, 0.36, 0.16, 0.06],
        ])
      prcloud(W * x, H * y, W * w, H * h, "#fffaf3", "#f2c3b8");
    const C = [
      ["#bcd3b0", "#8db492", "#f2f1c9"],
      ["#94bd8a", "#5d9678", "#e1eaae"],
      ["#5f9c78", "#34705f", "#b8d990"],
      ["#356f60", "#1c4b4b", "#7fb57f"],
    ];
    rs(33);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.03 + i * 0.095), H * 0.07, 1.8 + i * 0.2, i * 9 + 6, 3);
      const n = [port ? 6 : 15, port ? 4 : 8, port ? 2 : 4, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.1, 0.9)) / n) * W;
        const q = pick([
          ["#f0a3b0", "#c9688a", "#ffdcd8"],
          ["#f6c3c0", "#dd8c9a", "#fff0e8"],
          ["#7fae83", "#477c69", "#d3e3a4"],
        ]).map((z) => mix(z, c, 0.25 - i * 0.1));
        prtree(x, f(x) + 6 * u, H * (port ? 0.075 : 0.1) * (1 + i * 0.45) * rr(0.75, 1.2), ...q, 0);
      }
      prhill(f, c, d, l, { d: H * 0.22, rows: i === 1 ? 6 : 0 });
    });
    if (port) {
      prtree(W * -0.02, H * 0.94, H * 0.5, "#ef98aa", "#b4557e", "#ffe0da");
      prtree(W * 1.03, H * 0.96, H * 0.46, "#f6bdbf", "#d47c93", "#fff2ea");
    } else {
      prtree(W * 0.035, H * 0.95, H * 0.68, "#ef98aa", "#b4557e", "#ffe0da");
      prtree(W * 0.97, H * 0.96, H * 0.62, "#f6bdbf", "#d47c93", "#fff2ea");
    }
    for (let i = 0; i < (port ? 55 : 120); i++) {
      const z = R(),
        x = R() * W,
        y = H * lerp(0.9, 1.01, z),
        h = (26 + z * 40) * u;
      X.strokeStyle = css(pick(["#7fb57f", "#a5cf8c", "#1c4b4b"]));
      X.lineWidth = 2.4 * u;
      X.lineCap = "round";
      const b = rr(-12, 12) * u;
      X.beginPath();
      X.moveTo(x, y + 10 * u);
      X.quadraticCurveTo(x, y - h * 0.5, x + b, y - h);
      X.stroke();
      const c = pick([
          ["#fff6ea", "#f0c8bc"],
          ["#ef7f92", "#b4446a"],
          ["#f7c65c", "#d98a3a"],
          ["#c3a4dd", "#8867b0"],
        ]),
        r = (6 + z * 7) * u;
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047,
          q = P2();
        q.ellipse(x + b + Math.cos(a) * r * 0.75, y - h + Math.sin(a) * r * 0.75, r * 0.6, r * 0.4, a, 0, 6.3);
        flat(q, c[k % 2 && z > 0.5 ? 0 : 0]);
        if (k > 1 && k < 4) gr(q, c[1], () => 0.4, { b: [x + b - r * 2, y - h - r * 2, x + b + r * 2, y - h + r * 2] });
      }
      flat(wob(x + b, y - h, r * 0.36), "#f4b23f");
    }
    prend();
  },
};
