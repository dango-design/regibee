// The painted scenes. Each draws a wide and a tall picture: `port` is true for
// the tall one, which has its own layout.
const Scenes = {};
Scenes.winter = () => {
  const hz = port ? 0.56 : 0.6,
    P = Painted,
    st = [
      [0, "#4f80ad"],
      [0.2, "#7fabc9"],
      [0.4, "#c4cfd8"],
      [0.54, "#f8d3bd"],
      [0.64, "#ffc79c"],
      [1, "#f6d9c8"],
    ];
  P.sky(st);
  P.wisps(H * 0.15, port ? 3 : 5, "#ffeedd", 0.55);
  P.wisps(H * 0.36, 5, "#ffd9c0", 0.8);
  glow(W * 0.4, H * (hz - 0.02), W * (port ? 0.8 : 0.42), "#ffcf8c", 0.6);
  const cp = { shade: "#8f9dc0", mid: "#d9bfca", lit: "#ffdcc6", hi: "#fff6ea" };
  P.cloud(W * (port ? 0.95 : 0.9), H * (hz - 0.1), W * (port ? 0.8 : 0.4), H * 0.2, cp);
  P.cloud(W * (port ? 0.02 : 0.02), H * (hz - 0.08), W * (port ? 0.6 : 0.3), H * 0.14, cp);
  P.mountains(
    peaks(
      H * (hz + 0.02),
      port
        ? [
            [0.1, 0.16, 0.5],
            [0.42, 0.1, 0.4],
            [0.86, 0.22, 0.55],
          ]
        : [
            [0.08, 0.17, 0.2],
            [0.2, 0.11, 0.16],
            [0.63, 0.12, 0.17],
            [0.76, 0.21, 0.22],
            [0.93, 0.15, 0.2],
            [0.4, 0.06, 0.2],
          ],
      7,
      0.03,
    ),
    {
      shade: "#7f95bd",
      lit: "#ffe4d4",
      rock: "#7486ab",
      haze: "#f1d6cd",
      hazeY: H * (hz + 0.06),
      depth: H * 0.26,
      s: 4,
      n: 15000,
    },
  );
  P.mountains(
    peaks(
      H * (hz + 0.05),
      port
        ? [
            [0.3, 0.1, 0.5],
            [0.75, 0.08, 0.5],
          ]
        : [
            [0.32, 0.09, 0.2],
            [0.52, 0.08, 0.2],
            [0.02, 0.07, 0.2],
            [0.88, 0.08, 0.2],
          ],
      19,
      0.03,
    ),
    { shade: "#7d9abf", lit: "#f1dcdc", haze: "#e6d9dc", hazeY: H * (hz + 0.1), depth: H * 0.17, s: 9, n: 9000 },
  );
  const f1 = ridge(H * (hz + 0.08), H * 0.02, 3, 5, 3);
  P.forest(f1, { h: 52, c: "#7593b2", lit: "#dfe0ea", haze: "#e6e0e8", ha: 0.8, s: 3, gap: 7 });
  P.snow(f1, {
    y0: H * hz,
    y1: H * (hz + 0.2),
    top: "#ece7ee",
    bot: "#bcd0e6",
    shade: "#a5bedb",
    lit: "#fff0e2",
    s: 3,
  });
  const pf = {
      dark: "#3f6783",
      mid: "#507a92",
      light: "#7398ab",
      snow: "#f3eff2",
      snowShade: "#b3c6dc",
      trunk: "#56647d",
    },
    f2 = ridge(H * (hz + 0.135), H * 0.03, 2.4, 31, 3);
  for (let i = 0; i < (port ? 16 : 40); i++) {
    const x = R() * W;
    P.pine(x, f2(x) + 6 * u, H * rr(0.055, 0.09) * (port ? 0.8 : 1), pf);
  }
  P.haze(H * (hz + 0.06), H * (hz + 0.17), "#dfe2ec", 0.5);
  P.snow(f2, {
    y0: H * (hz + 0.1),
    y1: H * (hz + 0.32),
    top: "#f1f0f6",
    bot: "#a5c0dc",
    shade: "#8eafd2",
    lit: "#fff3e6",
    s: 6,
  });
  const pn = {
      dark: "#1c3a50",
      mid: "#2b5767",
      light: "#5a8a8c",
      snow: "#fff8ee",
      snowShade: "#9dbada",
      trunk: "#4a3b40",
    },
    hx = W * (port ? 0.68 : 0.265),
    hy = H * (hz + (port ? 0.205 : 0.24)),
    hs = H * (port ? 0.085 : 0.125);
  (port
    ? [
        [0.05, 0.0, 1],
        [0.21, 0.012, 0.7],
        [0.9, 0.0, 1.1],
        [0.5, -0.01, 0.62],
      ]
    : [
        [0.04, 0, 1],
        [0.1, 0.012, 1.25],
        [0.16, 0, 0.8],
        [0.385, 0, 0.9],
        [0.43, 0.015, 1.25],
        [0.49, 0, 0.7],
        [0.62, -0.01, 0.8],
        [0.665, 0.004, 1.2],
        [0.8, -0.005, 0.75],
        [0.86, 0.01, 1.2],
        [0.94, 0, 0.95],
      ]
  )
    .sort((a, b) => a[1] - b[1])
    .forEach(([x, d, k]) => P.pine(W * x, H * (hz + 0.185 + d), H * (port ? 0.12 : 0.155) * k, pn));
  P.smoke(hx + hs * 0.56, hy - hs * 1.03, hs * 1.5, "#fbeef0");
  P.house(hx, hy, hs, {
    wall: "#a8705a",
    dark: "#42406a",
    brick: "#8a5a58",
    roof: "#8fadd0",
    roofL: "#fff8f0",
    win: "#ffe08a",
    door: "#6b3a3c",
  });
  const f3 = (x) =>
    ridge(H * (hz + (port ? 0.212 : 0.25)), H * 0.03, 1.7, 47, 3)(x) -
    Math.exp(-(((x - hx - hs * 0.2) / (hs * 1.1)) ** 2)) * hs * 0.02;
  P.snow(f3, { y0: H * (hz + 0.2), top: "#f6f3f8", bot: "#86abd3", shade: "#7fa5d0", lit: "#fff6ea", s: 12, n: 7000 });
  for (const d of [-0.35, 0, 0.5]) glow(hx + d * hs, hy + hs * 0.2, hs * 0.9, "#ff9d3c", 0.8, "soft-light");
  glow(hx, hy + hs * 0.12, hs * 1.7, "#ffbf66", 0.3);
  for (let i = 0; i < 190; i++) {
    const t = i / 190,
      px = hx - hs * 0.2 + Math.sin(t * 3.1) * W * 0.05 * (port ? -1.6 : 1.2) + t * t * W * 0.06,
      py = hy + hs * 0.05 + t * (H * 1.02 - hy);
    for (let k = 0; k < 3; k++)
      dab(
        px + rr(-1, 1) * (4 + t * 34) * u,
        py + rr(-2, 2) * u,
        (4 + t * 20) * u,
        (1.2 + t * 4) * u,
        0,
        jit(k ? "#93b3d8" : "#e9eef8", 6),
        0.45,
      );
  }
  (port
    ? [
        [0.2, 0.3, 0.15],
        [-0.03, 0.4, 0.42],
        [1.04, 0.37, 0.36],
      ]
    : [
        [0.57, 0.315, 0.17],
        [0.9, 0.335, 0.25],
        [0.09, 0.345, 0.24],
        [-0.008, 0.39, 0.46],
        [0.99, 0.4, 0.5],
      ]
  ).forEach(([x, y, h]) => {
    const a = H * (hz + y);
    for (let i = 0; i < 26; i++)
      dab(
        W * x + (i * 0.02 + 0.02) * H * h * 2.4,
        a + i * 0.007 * H * h,
        H * h * 0.075,
        H * h * 0.02 * (1 - i / 34),
        0.14,
        "#7396c6",
        0.16,
      );
    P.pine(W * x, a, H * h, { ...pn, dark: "#15303f", mid: "#235060", light: "#4c8084" });
    for (let k = 0; k < 9; k++)
      dab(
        W * x + rr(-0.07, 0.07) * H * h,
        a + H * h * 0.012,
        H * h * 0.05,
        H * h * 0.013,
        0,
        mix("#b9d0ea", "#ffffff", R()),
        0.8,
      );
  });
  P.finish({ k: 2.5 });
  for (const [a, b, r] of meta.lights) glow(a * W, b * H, r * H * 1.2, "#ffbf60", 0.5);
  for (let i = 0; i < 110; i++) {
    const x = R() * W,
      y = f3(x) + R() * (H - f3(x));
    dab(x, y, 1.2 * u, 1.2 * u, 0, "#ffffff", 0.8);
  }
  P.after({ v: 0.2 });
};

const PK = {
  sakura: ["#a35a86", "#dd8fb0", "#f9c6d3", "#fff3f2"],
  green: ["#1f5150", "#37805c", "#7db35a", "#d3e07c"],
  deep: ["#173f45", "#2a6555", "#5c9a5a", "#b4cf72"],
  gold: ["#9c4a2c", "#d67a33", "#f2ac48", "#ffe08c"],
  red: ["#7e2f35", "#b9473a", "#e57a48", "#ffc27a"],
  dusk: ["#101d33", "#1c3647", "#33565a", "#77826a"],
};
const vine = (x0, y0, x1, y1, n, pal, fl, sz) => {
  // a near branch with blossom, kept sharp in the foreground
  const P = (t) => [lerp(x0, x1, t) * W + Math.sin(t * 3) * 18 * u, lerp(y0, y1, t) * H - Math.sin(t * 3.1) * 46 * u];
  X.lineCap = "round";
  for (let i = 0; i < 40; i++) {
    const a = P(i / 40),
      b = P((i + 1) / 40);
    X.strokeStyle = css(jit("#5a3b4a", 6));
    X.lineWidth = (1 - i / 42) * 15 * u + 2 * u;
    X.beginPath();
    X.moveTo(...a);
    X.lineTo(...b);
    X.stroke();
  }
  const B = [];
  for (let i = 0; i < n; i++) {
    const t = Math.pow(R(), 0.75),
      [a, b] = P(t);
    B.push([a + rr(-46, 46) * u, b + rr(-40, 44) * u, rr(0.7, 1.25) * sz * u]);
  }
  for (const [a, b, s] of B) {
    if (R() < 0.3)
      for (let k = 0; k < 2; k++)
        dab(a + rr(-2, 2) * s, b + rr(-2, 2) * s, s * 1.1, s * 0.42, R() * 3, jit(pal[4] || "#8fae6a", 12), 0.95);
  }
  for (const [a, b, s] of B) {
    const o = R() * 6,
      q = rr(0.65, 1);
    for (let k = 0; k < 5; k++) {
      const t = o + k * 1.2566;
      dab(
        a + Math.cos(t) * s * 0.72,
        b + Math.sin(t) * s * 0.72 * q,
        s * 0.62,
        s * 0.47,
        t,
        jit(mix(pal[1], pal[2], R() * 0.5 + 0.5), 5),
        0.96,
      );
      dab(a + Math.cos(t) * s * 0.86, b + Math.sin(t) * s * 0.86 * q, s * 0.34, s * 0.3, t, pal[3], 0.75);
    }
    dab(a, b, s * 0.2, s * 0.18, 0, fl, 1);
  }
};
const table = (x, y, s) => {
  // a long table with a cloth, candles and flowers
  const q = (p, c) => {
    X.fillStyle = css(c);
    X.beginPath();
    p.forEach(([a, b], i) => X[i ? "lineTo" : "moveTo"](x + a * s, y + b * s));
    X.closePath();
    X.fill();
  };
  for (const [a, f] of [
    [-1.02, 0],
    [-0.6, 0],
    [-0.18, 0],
    [0.24, 0],
    [0.66, 0],
    [1.02, 0],
  ]) {
    q(
      [
        [a - 0.1, -0.1],
        [a - 0.1, -0.62],
        [a + 0.1, -0.62],
        [a + 0.1, -0.1],
      ],
      "#7c5546",
    );
    q(
      [
        [a - 0.07, -0.2],
        [a - 0.07, -0.57],
        [a + 0.07, -0.57],
        [a + 0.07, -0.2],
      ],
      "#4a3a48",
    );
    for (let k = 0; k < 3; k++)
      q(
        [
          [a - 0.06 + k * 0.05, -0.2],
          [a - 0.06 + k * 0.05, -0.57],
          [a - 0.045 + k * 0.05, -0.57],
          [a - 0.045 + k * 0.05, -0.2],
        ],
        "#a87a5c",
      );
  }
  q(
    [
      [-1.3, -0.36],
      [1.3, -0.36],
      [1.36, -0.28],
      [-1.36, -0.28],
    ],
    "#ffeed6",
  );
  q(
    [
      [-1.36, -0.28],
      [1.36, -0.28],
      [1.3, 0.1],
      [-1.3, 0.1],
    ],
    "#d9b8b4",
  );
  for (let i = 0; i < 46; i++) {
    const a = rr(-1.3, 1.3);
    dab(x + a * s, y + rr(-0.2, 0.06) * s, s * 0.018, s * 0.11, rr(-0.1, 0.1), R() < 0.5 ? "#f3d6c6" : "#a98ba2", 0.5);
  }
  for (let i = 0; i < 26; i++) dab(x + (-1.3 + i * 0.104) * s, y + 0.1 * s, s * 0.05, s * 0.018, 0, "#c7a3a8", 1);
  for (let i = 0; i < 11; i++) {
    const a = -1.15 + i * 0.23;
    if (i % 3 === 1) {
      for (let k = 0; k < 26; k++)
        dab(
          x + (a + rr(-0.1, 0.1)) * s,
          y + (-0.42 + rr(-0.1, 0.05)) * s,
          s * 0.028,
          s * 0.022,
          R() * 3,
          pick(["#f7b7c0", "#fff1e4", "#e58b94", "#7c9a6b", "#5d8360", "#f6cf8c"]),
          1,
        );
    } else if (i % 3 === 0) {
      for (const [d, h] of [
        [-0.04, 0.2],
        [0.03, 0.28],
      ]) {
        q(
          [
            [a + d - 0.012, -0.36],
            [a + d - 0.012, -0.36 - h],
            [a + d + 0.012, -0.36 - h],
            [a + d + 0.012, -0.36],
          ],
          "#fff3df",
        );
        dab(x + (a + d) * s, y + (-0.395 - h) * s, s * 0.011, s * 0.026, 0, "#ffe9a0", 1);
        meta.lights.push([(x + (a + d) * s) / W, (y + (-0.4 - h) * s) / H, (s * 0.3) / H]);
      }
    } else {
      q(
        [
          [a - 0.03, -0.36],
          [a - 0.03, -0.5],
          [a - 0.01, -0.55],
          [a - 0.01, -0.62],
          [a + 0.015, -0.62],
          [a + 0.015, -0.55],
          [a + 0.035, -0.5],
          [a + 0.035, -0.36],
        ],
        "#4d6b5c",
      );
      dab(x + (a + 0.1) * s, y - 0.42 * s, s * 0.026, s * 0.05, 0, "#ffe3c2", 0.65);
    }
  }
};
Object.assign(Scenes, {
  garden() {
    const hz = port ? 0.58 : 0.62,
      P = Painted;
    P.sky([
      [0, "#7db7d6"],
      [0.3, "#b4d8e3"],
      [0.55, "#fbe9dc"],
      [0.66, "#fde0d0"],
      [1, "#f3e6cf"],
    ]);
    P.cloud(W * (port ? 0.3 : 0.5), H * (hz - 0.1), W * (port ? 0.9 : 0.44), H * 0.17, {
      shade: "#b5bfd9",
      mid: "#ecd9e0",
      lit: "#fff0e6",
      hi: "#ffffff",
      a: 0.9,
    });
    P.cloud(W * 0.98, H * (hz - 0.12), W * 0.3, H * 0.13, {
      shade: "#b5bfd9",
      mid: "#ecd9e0",
      lit: "#fff0e6",
      hi: "#ffffff",
      a: 0.8,
    });
    glow(W * 0.2, H * 0.4, H * 0.6, "#fff0c4", 0.4);
    P.grass(ridge(H * (hz - 0.015), H * 0.05, 2.6, 3, 3), {
      y0: H * (hz - 0.05),
      y1: H * (hz + 0.12),
      pal: ["#86b3ae", "#9cc6b4", "#bfdcba", "#e6eec6"],
      n: 5000,
      s: 2,
      k: 0.6,
    });
    P.forest(ridge(H * (hz + 0.035), H * 0.02, 3, 8, 3), {
      h: 38,
      c: "#7fae9f",
      lit: "#d6e6b8",
      haze: "#dcebdc",
      ha: 0.6,
      gap: 9,
      s: 4,
    });
    const g1 = ridge(H * (hz + 0.045), H * 0.03, 2, 15, 3);
    P.grass(g1, {
      y0: H * hz,
      y1: H * (hz + 0.2),
      pal: ["#5f9e7c", "#86ba74", "#b7d680", "#eaf0a8"],
      n: 7000,
      s: 5,
      k: 0.7,
    });
    const far = { pal: ["#b57a9c", "#e0a3bd", "#f7cdd8", "#fff1f1"], trunk: "#7a5a6a", dab: 0.9 };
    (port
      ? [
          [0.18, 0.07, 0.13],
          [0.8, 0.06, 0.14],
          [0.5, 0.065, 0.1],
        ]
      : [
          [0.36, 0.07, 0.15],
          [0.47, 0.06, 0.11],
          [0.6, 0.065, 0.13],
          [0.72, 0.06, 0.12],
        ]
    ).forEach(([x, y, h]) => P.tree(W * x, H * (hz + y), H * h, { ...far, spread: 1.25 }));
    const g2 = ridge(H * (hz + 0.12), H * 0.04, 1.6, 27, 3);
    P.grass(g2, { y0: H * (hz + 0.08), y1: H, pal: ["#2f6b56", "#5c9c58", "#a2cb68", "#ecf0a0"], n: 17000, s: 7 });
    // a stream
    X.save();
    X.beginPath();
    const sx = (t) => W * ((port ? 0.46 : 0.5) + Math.sin(t * 4.2 + 0.4) * 0.1 * (1 - t * 0.2) - t * 0.04),
      sy = (t) => H * (hz + 0.125) + t * t * (H * (0.89 - hz)),
      sw = (t) => (7 + t * t * 150) * u;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      X[i ? "lineTo" : "moveTo"](sx(t) - sw(t), sy(t));
    }
    for (let i = 40; i >= 0; i--) {
      const t = i / 40;
      X.lineTo(sx(t) + sw(t) * 1.2, sy(t));
    }
    X.clip();
    P.water(
      H * (hz + 0.1),
      H,
      [
        [0, "#f4e8dc"],
        [0.3, "#bfe0e2"],
        [1, "#5fa9b8"],
      ],
      { n: 4200, lit: "#ffffff" },
    );
    for (let i = 0; i < 120; i++) {
      const t = R();
      dab(sx(t) + rr(-1, 1) * sw(t), sy(t), (2 + t * 6) * u, (1 + t * 2.4) * u, 0, "#f9c6d3", 0.95);
    }
    X.restore();
    P.flowers(g2, { n: 900, c: ["#ffffff", "#ffd5df", "#fff0b8", "#f6a9c0"], s: 4, th: 0.5 });
    const big = { pal: PK.sakura, trunk: "#5b3b4c", dab: 0.82 };
    (port
      ? [
          [0.02, 0.2, 0.46, 1.2],
          [1.02, 0.16, 0.4, 1.2],
        ]
      : [
          [0.045, 0.21, 0.56, 1.25],
          [0.955, 0.19, 0.5, 1.3],
          [0.83, 0.12, 0.27, 1.2],
        ]
    ).forEach(([x, y, h, s]) => {
      for (let i = 0; i < 60; i++)
        dab(
          W * x + rr(-0.3, 0.34) * H * h,
          H * (hz + y) + rr(-0.02, 0.03) * H * h,
          H * h * 0.06,
          H * h * 0.012,
          0,
          "#3d6a5a",
          0.25,
        );
      P.tree(W * x, H * (hz + y), H * h, { ...big, spread: s, n: 19 });
    });
    P.bush(W * (port ? 0.1 : 0.28), H * (hz + (port ? 0.33 : 0.25)), H * 0.16, H * 0.06, {
      pal: ["#2d6a55", "#4f9160", "#9ac274", "#f7d2da"],
    });
    P.finish({ k: 2.3 });
    P.flowers((x) => H * (hz + 0.24), {
      n: 260,
      c: ["#ffffff", "#ffd5df", "#fff0b8", "#f9b3c8"],
      s: 9,
      th: 0.42,
      k: 1.15,
    });
    vine(1.03, -0.02, port ? 0.42 : 0.7, port ? 0.1 : 0.16, port ? 70 : 95, PK.sakura, "#d9587f", 11);
    if (!port) vine(-0.02, 0.02, 0.2, 0.07, 50, PK.sakura, "#d9587f", 10);
    P.after({ v: 0.1 });
  },
  evening() {
    const hz = port ? 0.6 : 0.64,
      P = Painted;
    P.sky([
      [0, "#26345f"],
      [0.24, "#54609a"],
      [0.42, "#a482aa"],
      [0.56, "#ee a98c".replace(" ", "")],
      [0.66, "#ffd193"],
      [1, "#ffd193"],
    ]);
    P.wisps(H * 0.3, 5, "#e7a3a8", 0.8);
    P.wisps(H * 0.43, 6, "#ffc79b", 0.9);
    P.wisps(H * 0.5, 5, "#ffe0b0", 0.8);
    glow(W * 0.42, H * hz, W * (port ? 0.8 : 0.4), "#ffdd9a", 0.65);
    for (let i = 0; i < (port ? 50 : 90); i++)
      dab(R() * W, R() * H * 0.26, 1.1 * u, 1.1 * u, 0, "#fff6e0", rr(0.3, 0.9));
    P.grass(ridge(H * (hz - 0.005), H * 0.05, 2.8, 13, 3), {
      y0: H * (hz - 0.05),
      y1: H * (hz + 0.1),
      pal: ["#6d6793", "#8c7896", "#b98e94", "#eab597"],
      n: 4000,
      s: 2,
      k: 0.6,
    });
    P.grass(ridge(H * (hz + 0.03), H * 0.04, 2.2, 19, 3), {
      y0: H * hz,
      y1: H * (hz + 0.14),
      pal: ["#42527a", "#5a6580", "#86817f", "#d0a382"],
      n: 5000,
      s: 4,
      k: 0.6,
    });
    const mid = { pal: ["#1d3350", "#2f4c60", "#546b69", "#c79b74"], trunk: "#2b2a41", dab: 0.95 };
    (port
      ? [
          [0.2, 0.06, 0.14],
          [0.82, 0.055, 0.16],
          [0.55, 0.05, 0.09],
        ]
      : [
          [0.2, 0.06, 0.15],
          [0.33, 0.05, 0.1],
          [0.66, 0.055, 0.13],
          [0.78, 0.06, 0.18],
          [0.5, 0.05, 0.08],
        ]
    ).forEach(([x, y, h]) => P.tree(W * x, H * (hz + y), H * h, { ...mid, spread: 1.2 }));
    const g = ridge(H * (hz + 0.075), H * 0.02, 1.6, 23, 3);
    P.grass(g, { y0: H * (hz + 0.04), y1: H, pal: ["#12303d", "#254f4d", "#547a56", "#c9b36c"], n: 17000, s: 7 });
    const tx = W * (port ? 0.5 : 0.27),
      ty = H * (hz + (port ? 0.2 : 0.235)),
      ts = H * (port ? 0.125 : 0.17);
    glow(tx, ty - ts * 0.4, ts * 2.7, "#ff9d45", 0.45);
    for (let i = 0; i < 70; i++)
      dab(tx + rr(-1.5, 1.6) * ts, ty + rr(0.02, 0.2) * ts, ts * 0.16, ts * 0.025, 0, "#0f2a36", 0.3);
    table(tx, ty, ts);
    for (let i = 0; i < 260; i++) {
      const a = rr(-1.9, 1.9);
      dab(
        tx + a * ts,
        ty + rr(0.12, 0.7) * ts,
        2 * u,
        7 * u,
        rr(-0.4, 0.4),
        mix("#f0c267", "#547a56", Math.min(1, Math.abs(a) / 1.9 + R() * 0.3)),
        0.6,
      );
    }
    const big = { pal: PK.dusk, trunk: "#1d1f33", dab: 0.85, n: 18 };
    (port
      ? [
          [-0.1, 0.16, 0.5],
          [1.1, 0.14, 0.44],
        ]
      : [
          [0.02, 0.2, 0.72],
          [0.985, 0.2, 0.66],
        ]
    ).forEach(([x, y, h]) => P.tree(W * x, H * (hz + y), H * h, { ...big, spread: 1.25 }));
    for (const [a, b, c] of port
      ? [
          [0.07, 0.43, 0.3],
          [0.97, 0.4, 0.34],
        ]
      : [
          [0.055, 0.42, 0.22],
          [0.545, 0.4, 0.16],
          [0.965, 0.42, 0.2],
        ]);
    P.finish({ k: 2.4 });
    P.lamp(
      port
        ? [
            [-0.03, 0.12, 1.03, 0.06, 0.09],
            [-0.03, 0.3, 1.03, 0.26, 0.12],
          ]
        : [
            [0.02, 0.2, 0.985, 0.17, 0.19],
            [-0.02, 0.11, 1.02, 0.02, 0.14],
            [0.06, 0.42, -0.03, 0.33, 0.05],
            [0.94, 0.42, 1.03, 0.35, 0.05],
          ],
    );
    for (const l of meta.lights)
      if (l[2] * H < ts * 0.32 && l[1] > 0.5) glow(l[0] * W, l[1] * H, ts * 0.3, "#ffb04a", 0.6);
    P.after({ v: 0.3 });
  },
  meadow() {
    const hz = port ? 0.6 : 0.64,
      P = Painted;
    P.sky([
      [0, "#2f7fc0"],
      [0.25, "#5ba6d8"],
      [0.48, "#a9d6ea"],
      [0.64, "#e6f3ee"],
      [1, "#e6f3ee"],
    ]);
    const c = { shade: "#8fabd0", mid: "#c9dcec", lit: "#fbfaf2", hi: "#ffffff" };
    P.cloud(W * (port ? 0.82 : 0.83), H * (hz - 0.06), W * (port ? 1 : 0.46), H * (port ? 0.27 : 0.4), { ...c, n: 6 });
    P.cloud(W * (port ? 0.02 : 0.1), H * (hz - 0.05), W * (port ? 0.7 : 0.36), H * (port ? 0.15 : 0.22), {
      ...c,
      n: 6,
    });
    P.cloud(W * 0.46, H * (hz - 0.03), W * 0.34, H * 0.1, { ...c, a: 0.9, n: 7 });
    P.wisps(H * 0.12, 3, "#ffffff", 0.5);
    P.mountains(
      peaks(
        H * (hz + 0.02),
        port
          ? [
              [0.2, 0.06, 0.5],
              [0.7, 0.08, 0.6],
            ]
          : [
              [0.25, 0.07, 0.25],
              [0.55, 0.06, 0.22],
              [0.8, 0.09, 0.3],
              [0.04, 0.06, 0.2],
            ],
        5,
        0.02,
      ),
      { shade: "#7fa9c9", lit: "#b4d3dc", haze: "#d4e8ea", hazeY: H * (hz + 0.05), depth: H * 0.12, s: 3, n: 5000 },
    );
    P.grass(ridge(H * (hz + 0.02), H * 0.035, 2.4, 9, 3), {
      y0: H * (hz - 0.02),
      y1: H * (hz + 0.12),
      pal: ["#5f9f95", "#7fb98c", "#a8d28a", "#dcec9f"],
      n: 5000,
      s: 3,
      k: 0.6,
    });
    P.forest(ridge(H * (hz + 0.05), H * 0.02, 3, 17, 3), {
      h: 34,
      c: "#4c8b7c",
      lit: "#a9d084",
      haze: "#c9e4cf",
      ha: 0.4,
      gap: 9,
      s: 5,
    });
    const g1 = ridge(H * (hz + 0.07), H * 0.04, 1.8, 33, 3);
    P.grass(g1, {
      y0: H * (hz + 0.03),
      y1: H * (hz + 0.24),
      pal: ["#3b8a5e", "#62ad56", "#a3d05c", "#e9f08c"],
      n: 9000,
      s: 6,
      k: 0.8,
    });
    const tx = W * (port ? 0.74 : 0.3),
      ty = g1(tx) + 10 * u;
    for (let i = 0; i < 50; i++)
      dab(tx + rr(-0.1, 0.2) * H * 0.3, ty + rr(0, 0.03) * H * 0.4, H * 0.02, H * 0.004, 0, "#2c6a55", 0.4);
    P.tree(tx, ty, H * (port ? 0.2 : 0.3), { pal: PK.green, trunk: "#5a4238", n: 17, spread: 1.3 });
    const g2 = ridge(H * (hz + 0.17), H * 0.06, 1.5, 45, 3);
    P.grass(g2, { y0: H * (hz + 0.12), y1: H, pal: ["#1f6a4c", "#46994a", "#94cb4e", "#f0f288"], n: 19000, s: 8 });
    P.flowers(g2, { n: 1500, c: ["#ffffff", "#ffe27a", "#ff9f8f", "#b9a5ee", "#ffffff"], s: 3, th: 0.48 });
    P.finish({ k: 2.3 });
    P.flowers((x) => H * (hz + 0.25), {
      n: 420,
      c: ["#ffffff", "#ffe27a", "#ff8f86", "#b9a5ee", "#ffffff"],
      s: 6,
      th: 0.42,
      k: 1.3,
    });
    P.after({ v: 0.1 });
  },
  balloons() {
    const hz = port ? 0.62 : 0.66,
      P = Painted;
    P.sky([
      [0, "#7fa9cf"],
      [0.22, "#b3c3da"],
      [0.42, "#f3cfc6"],
      [0.58, "#ffd6ab"],
      [0.68, "#ffe7b8"],
      [1, "#ffe7b8"],
    ]);
    P.wisps(H * 0.14, 5, "#fff0e2", 0.7);
    P.wisps(H * 0.4, 6, "#ffe6cf", 0.9);
    glow(W * (port ? 0.3 : 0.36), H * (hz - 0.06), W * (port ? 0.8 : 0.36), "#fff0b8", 0.9);
    dab(W * (port ? 0.3 : 0.36), H * (hz - 0.07), 26 * u, 26 * u, 0, "#fff9e0", 1);
    P.mountains(
      peaks(
        H * (hz + 0.02),
        port
          ? [
              [0.1, 0.1, 0.5],
              [0.66, 0.13, 0.5],
              [1, 0.1, 0.4],
            ]
          : [
              [0.08, 0.12, 0.22],
              [0.24, 0.08, 0.18],
              [0.56, 0.09, 0.2],
              [0.74, 0.15, 0.22],
              [0.94, 0.11, 0.2],
            ],
        3,
        0.02,
      ),
      { shade: "#a79fc4", lit: "#f6cdb9", haze: "#ffdfc0", hazeY: H * (hz + 0.05), depth: H * 0.2, s: 4, n: 7000 },
    );
    [
      [0.015, "#b7a3bd", "#cfb0b8", "#eec3ac", "#ffe0b4", 3],
      [0.06, "#8c93b0", "#a9a7ac", "#d3b99c", "#ffdf9e", 7],
      [0.11, "#5c8290", "#7d9c86", "#b3b57a", "#f7dc86", 11],
    ].forEach(([d, a, b, c, e, s], i) => {
      P.grass(ridge(H * (hz + d), H * 0.05, 2.2 + i * 0.2, s * 5, 3), {
        y0: H * (hz + d - 0.03),
        y1: H * (hz + d + 0.14),
        pal: [a, b, c, e],
        n: 5000,
        s,
        k: 0.6,
      });
      P.forest(ridge(H * (hz + d + 0.03), H * 0.03, 2.5, s * 7, 3), {
        h: 26 + i * 8,
        c: mix(a, "#47607a", 0.3),
        lit: e,
        haze: "#ffe2c4",
        ha: 0.55,
        gap: 10,
        s,
      });
    });
    P.wisps(H * (hz + 0.1), 5, "#fff0d8", 0.8);
    const g = ridge(H * (hz + 0.19), H * 0.05, 1.5, 61, 3);
    P.grass(g, { y0: H * (hz + 0.14), y1: H, pal: ["#2c5d5c", "#4c865a", "#9aae58", "#ffe38a"], n: 17000, s: 8 });
    P.flowers(g, { n: 900, c: ["#fff3da", "#ffc08a", "#f58f7c", "#ffe27a"], s: 3, th: 0.48 });
    P.finish({ k: 2.3 });
    (port
      ? [
          [0.84, 0.55, 0.062, ["#e8604c", "#fff0d8"], "#f6c14f"],
          [0.13, 0.6, 0.038, ["#3f8f97", "#f7d58a"], 0],
          [0.5, 0.585, 0.017, ["#d97a9a", "#fff0d8"], 0],
          [0.1, 0.1, 0.03, ["#f0a53c", "#e8604c"], 0],
        ]
      : [
          [0.065, 0.3, 0.085, ["#e8604c", "#fff0d8"], "#f6c14f"],
          [0.935, 0.2, 0.06, ["#3f8f97", "#f7d58a"], 0],
          [0.5, 0.1, 0.03, ["#f0a53c", "#c94f56"], 0],
          [0.19, 0.6, 0.024, ["#d97a9a", "#fff0d8"], 0],
          [0.265, 0.45, 0.04, ["#5a6fb0", "#f9e0b0"], "#e8604c"],
          [0.79, 0.565, 0.02, ["#f0a53c", "#fff0d8"], 0],
          [0.96, 0.6, 0.03, ["#c94f56", "#f6c14f"], 0],
        ]
    )
      .sort((a, b) => a[2] - b[2])
      .forEach(([x, y, r, c, b]) => {
        const f = cl(1 - r / 0.07) * 0.45;
        P.balloon(
          W * x,
          H * y,
          H * r,
          c.map((k) => mix(k, "#ffdcc0", f)),
          { band: b && mix(b, "#ffdcc0", f) },
        );
      });
    P.after({ v: 0.14 });
  },
  sea() {
    const hz = port ? 0.5 : 0.54,
      P = Painted;
    P.sky([
      [0, "#2c86c4"],
      [0.25, "#66b2dc"],
      [0.44, "#b9e0ec"],
      [0.54, "#fdf1dc"],
      [1, "#fdf1dc"],
    ]);
    const c = { shade: "#93b2d2", mid: "#d0e0ea", lit: "#fff8ea", hi: "#ffffff" };
    P.cloud(W * (port ? 0.1 : 0.08), H * (hz + 0.0), W * (port ? 1 : 0.42), H * (port ? 0.2 : 0.29), { ...c, n: 6 });
    P.cloud(W * (port ? 0.85 : 0.6), H * (hz + 0.005), W * (port ? 0.6 : 0.34), H * 0.12, { ...c, a: 0.9, n: 6 });
    P.wisps(H * 0.14, 3, "#ffffff", 0.55);
    const sh = H * (port ? 0.8 : 0.83);
    P.water(
      H * hz,
      sh + H * 0.05,
      [
        [0, "#5fa9cf"],
        [0.18, "#2f8fbd"],
        [0.5, "#2ba3b5"],
        [0.8, "#7fd3c4"],
        [1, "#cdeedd"],
      ],
      { n: 9000, s: 4 },
    );
    for (let i = 0; i < 900; i++) {
      const z = Math.pow(R(), 1.8),
        x = W * 0.42 + (R() + R() - 1) * W * (0.05 + z * 0.16);
      dab(x, H * hz + z * H * 0.2, (2 + z * 7) * u, (0.6 + z * 0.9) * u, 0, "#fffbe6", 0.85);
    }
    // headland and lighthouse
    const e0 = W * (port ? 0.6 : 0.75),
      wl = (x) => H * (hz + 0.055) + Math.pow(cl((x - e0) / (W - e0)), 1.4) * H * 0.1,
      hd = (x) =>
        x < e0
          ? H * 2
          : H * (hz + 0.05) -
            Math.pow(ss(e0 - W * 0.01, W * 1.04, x), 0.62) * H * (port ? 0.13 : 0.21) +
            (fbm(x / (50 * u), 2, 2, 4) - 0.5) * 16 * u;
    const L = onLayer(
      () => {
        P.mountains(hd, {
          shade: "#6f7298",
          lit: "#f6d6ae",
          rock: "#a3909a",
          haze: "#b9dbe0",
          hazeY: H * (hz + 0.2),
          depth: H * 0.22,
          s: 5,
          n: 9000,
        });
        X.save();
        X.clip(under(hd));
        for (let i = 0; i < 5200; i++) {
          const x = rr(e0, W),
            t = hd(x),
            d = R() * (16 + 26 * fbm(x / (40 * u), 4, 2, 3)) * u * 1.5;
          dab(
            x,
            t + d,
            rr(2, 5) * u,
            rr(4, 9) * u,
            rr(-0.4, 0.4),
            jit(
              ramp(
                [
                  [0, "#eaf09a"],
                  [0.4, "#a7cf63"],
                  [1, "#3f8a66"],
                ],
                d / (46 * u) + rr(-0.2, 0.2),
              ),
              7,
            ),
            0.85,
          );
        }
        X.restore();
      },
      (c) => {
        c.globalCompositeOperation = "destination-out";
        c.beginPath();
        c.moveTo(0, H);
        for (let x = e0 - 20; x <= W + 10; x += 6) c.lineTo(x, wl(x) + Math.sin(x / (13 * u)) * 4 * u);
        c.lineTo(W + 10, H);
        c.fill();
      },
    );
    put(L);
    for (let x = e0 - 30 * u; x < W; x += 4 * u)
      for (let k = 0; k < 3; k++) dab(x, wl(x) + rr(-5, 9) * u, rr(5, 15) * u, rr(1.5, 4) * u, 0, "#ffffff", 0.55);
    for (let i = 0; i < 500; i++) {
      const x = rr(e0, W),
        z = R();
      dab(x, wl(x) + z * 60 * u, rr(10, 30) * u, 2 * u, 0, "#2d6f8c", 0.16 * (1 - z));
    }
    {
      const x = W * (port ? 0.88 : 0.93),
        y = hd(W * (port ? 0.88 : 0.93)) + 8 * u,
        s = H * (port ? 0.12 : 0.2);
      const q = (p, c) => {
        X.fillStyle = css(c);
        X.beginPath();
        p.forEach(([a, b], i) => X[i ? "lineTo" : "moveTo"](x + a * s, y + b * s));
        X.closePath();
        X.fill();
      };
      for (let i = 0; i < 5; i++) {
        const a = i / 5,
          b = (i + 1) / 5,
          w = (t) => lerp(0.13, 0.085, t);
        q(
          [
            [-w(a), -a * 0.75],
            [w(a), -a * 0.75],
            [w(b), -b * 0.75],
            [-w(b), -b * 0.75],
          ],
          i % 2 ? "#d9574a" : "#fff6ea",
        );
        q(
          [
            [w(a) * 0.15, -a * 0.75],
            [w(a), -a * 0.75],
            [w(b), -b * 0.75],
            [w(b) * 0.15, -b * 0.75],
          ],
          i % 2 ? "#a5404d" : "#cbc7d6",
        );
      }
      q(
        [
          [-0.12, -0.75],
          [0.12, -0.75],
          [0.12, -0.78],
          [-0.12, -0.78],
        ],
        "#4c5370",
      );
      q(
        [
          [-0.07, -0.78],
          [0.07, -0.78],
          [0.07, -0.9],
          [-0.07, -0.9],
        ],
        "#ffe9a8",
      );
      q(
        [
          [-0.09, -0.9],
          [0.09, -0.9],
          [0, -1.02],
        ],
        "#c24a48",
      );
      q(
        [
          [0.16, 0.02],
          [0.16, -0.14],
          [0.42, -0.14],
          [0.42, 0.02],
        ],
        "#fbeede",
      );
      q(
        [
          [0.13, -0.13],
          [0.2, -0.26],
          [0.39, -0.26],
          [0.45, -0.13],
        ],
        "#c4534c",
      );
    }
    // sand and foam
    const bx = (x) => sh + Math.sin((x / W) * 5 + 1) * H * 0.014 - (x / W - 0.5) * H * 0.03;
    for (const [d, a] of [
      [-0.045, 0.5],
      [-0.022, 0.75],
      [0, 0.95],
    ]) {
      for (let x = -10; x < W + 10; x += 4 * u) {
        const y = bx(x) + d * H + (fbm(x / (150 * u), d * 70, 3, 4) - 0.5) * 54 * u,
          q = fbm(x / (90 * u), d * 50 + 5, 8, 3);
        if (d && q < 0.46) continue;
        for (let k = 0; k < 2; k++)
          dab(x, y + rr(-4, 4) * u, rr(5, 16) * u, rr(1.2, d ? 3 : 5) * u, rr(-0.12, 0.12), "#ffffff", a * rr(0.45, 1));
      }
    }
    P.snow((x) => bx(x) + 6 * u, {
      y0: sh,
      y1: H,
      top: "#e6cda2",
      bot: "#f6dfb2",
      shade: "#dcb98a",
      lit: "#fff0cf",
      s: 8,
      n: 4200,
    });
    for (let x = 0; x < W; x += 8 * u) dab(x, bx(x) + 14 * u, rr(10, 22) * u, 5 * u, 0, "#c9a982", 0.4);
    for (const [x, y, s] of port
      ? [[0.25, 0.535, 0.035]]
      : [
          [0.3, 0.575, 0.04],
          [0.58, 0.56, 0.02],
        ]) {
      const a = W * x,
        b = H * y,
        k = H * s;
      X.fillStyle = "#fffdf5";
      X.beginPath();
      X.moveTo(a, b - k * 1.5);
      X.quadraticCurveTo(a + k * 0.7, b - k * 0.7, a + k * 0.72, b - k * 0.12);
      X.lineTo(a, b - k * 0.12);
      X.fill();
      X.fillStyle = "#e8ddd8";
      X.beginPath();
      X.moveTo(a - k * 0.06, b - k * 1.35);
      X.quadraticCurveTo(a - k * 0.45, b - k * 0.6, a - k * 0.5, b - k * 0.12);
      X.lineTo(a - k * 0.06, b - k * 0.12);
      X.fill();
      X.fillStyle = "#b5473f";
      X.beginPath();
      X.moveTo(a - k * 0.65, b - k * 0.06);
      X.lineTo(a + k * 0.8, b - k * 0.06);
      X.lineTo(a + k * 0.5, b + k * 0.17);
      X.lineTo(a - k * 0.45, b + k * 0.17);
      X.fill();
      for (let i = 0; i < 14; i++)
        dab(a + rr(-0.4, 0.5) * k, b + k * (0.3 + R() * 0.8), k * 0.2, k * 0.03, 0, "#ffffff", 0.5);
    }
    P.finish({ k: 2.3 });
    {
      const x = W * (port ? 0.24 : 0.16),
        y = H * (port ? 0.94 : 0.955),
        s = H * (port ? 0.085 : 0.125);
      for (let i = 0; i < 40; i++)
        dab(x + rr(-0.5, 1.9) * s, y + rr(-0.04, 0.1) * s, s * 0.22, s * 0.035, 0, "#b08a62", 0.2);
      const t = [
        [0.55, -0.02],
        [1.75, -0.02],
        [1.95, 0.14],
        [0.6, 0.14],
      ].map(([a, b]) => [x + a * s, y + b * s]);
      X.save();
      X.beginPath();
      t.forEach((p, i) => X[i ? "lineTo" : "moveTo"](...p));
      X.clip();
      X.fillStyle = "#f9eed8";
      X.fillRect(x, y - s, 3 * s, 2 * s);
      X.fillStyle = "#4f9fb0";
      for (let i = 0; i < 7; i++) {
        X.beginPath();
        const q = 0.55 + i * 0.2;
        X.moveTo(x + q * s, y - 0.03 * s);
        X.lineTo(x + (q + 0.09) * s, y - 0.03 * s);
        X.lineTo(x + (q + 0.13) * s, y + 0.16 * s);
        X.lineTo(x + (q + 0.03) * s, y + 0.16 * s);
        X.fill();
      }
      X.restore();
      P.parasol(x, y, s, "#e2604e", "#fff4df");
    }
    P.after({ v: 0.1 });
  },
  autumn() {
    const hz = port ? 0.56 : 0.6,
      P = Painted;
    P.sky([
      [0, "#7ea3b6"],
      [0.25, "#bcc8c0"],
      [0.45, "#f5dcb0"],
      [0.6, "#ffdf9f"],
      [1, "#ffdf9f"],
    ]);
    P.wisps(H * 0.18, 5, "#fff0d8", 0.7);
    P.cloud(W * (port ? 0.8 : 0.8), H * (hz - 0.1), W * (port ? 0.8 : 0.4), H * 0.15, {
      shade: "#b7a9ae",
      mid: "#e9cdb2",
      lit: "#ffeccb",
      hi: "#fffaf0",
      a: 0.85,
    });
    glow(W * 0.4, H * (hz - 0.05), W * 0.4, "#fff0b0", 0.8);
    P.mountains(
      peaks(
        H * (hz + 0.02),
        port
          ? [
              [0.2, 0.12, 0.5],
              [0.75, 0.15, 0.5],
            ]
          : [
              [0.1, 0.12, 0.22],
              [0.3, 0.08, 0.2],
              [0.62, 0.1, 0.22],
              [0.85, 0.16, 0.24],
            ],
        5,
        0.02,
      ),
      { shade: "#93a0b4", lit: "#e9cbaa", haze: "#f8deb4", hazeY: H * (hz + 0.05), depth: H * 0.2, s: 4, n: 7000 },
    );
    [
      [0.02, ["#b79a8c", "#cfaa84", "#eac488", "#ffe3a6"], 3],
      [0.07, ["#9a6c5c", "#c48a54", "#e9b25c", "#ffe08c"], 7],
    ].forEach(([d, pal, s], i) => {
      const f = ridge(H * (hz + d), H * 0.05, 2.2, s * 5, 3);
      P.grass(f, { y0: H * (hz + d - 0.03), y1: H * (hz + d + 0.12), pal, n: 4500, s, k: 0.6 });
      for (let k = 0; k < (port ? 16 : 46); k++) {
        const x = R() * W,
          q = pick([PK.gold, PK.red, PK.gold]).map((c) => mix(c, "#f6d9a8", 0.5 - i * 0.22));
        P.bush(x, f(x) + rr(6, 40) * u, H * rr(0.03, 0.055), H * rr(0.035, 0.06), { pal: q, n: 4 });
      }
      P.wisps(H * (hz + d + 0.05), 2, "#fff0cf", 0.5);
    });
    const g = ridge(H * (hz + 0.15), H * 0.04, 1.6, 27, 3);
    P.grass(g, { y0: H * (hz + 0.1), y1: H, pal: ["#6d4a34", "#a9763c", "#dba94c", "#ffe38c"], n: 16000, s: 7 });
    const px = (t) => W * ((port ? 0.5 : 0.47) + Math.sin(t * 3.6) * 0.09 - t * 0.06),
      py = (t) => H * (hz + 0.16) + t * t * (H * (0.86 - hz));
    for (let i = 0; i < 500; i++) {
      const t = R(),
        w = (8 + t * t * 120) * u;
      dab(
        px(t) + rr(-1, 1) * w,
        py(t),
        (6 + t * 26) * u,
        (1.5 + t * 5) * u,
        0,
        jit(pick(["#e9cfa4", "#d9b88c", "#c79f78"]), 7),
        0.6,
      );
    }
    const T = (x, y, h, pal, s = 1.2) => {
      for (let i = 0; i < 40; i++)
        dab(
          W * x + rr(-0.1, 0.5) * H * h,
          H * (hz + y) + rr(-0.01, 0.02) * H * h,
          H * h * 0.07,
          H * h * 0.011,
          0,
          "#6b4338",
          0.28,
        );
      P.tree(W * x, H * (hz + y), H * h, { pal, trunk: "#4b3436", spread: s, dab: 0.85, n: 16 });
    };
    (port
      ? [
          [0.22, 0.165, 0.2, PK.gold],
          [0.8, 0.17, 0.22, PK.red],
          [-0.02, 0.24, 0.46, PK.red, 1.3],
          [1.04, 0.25, 0.42, PK.gold, 1.3],
        ]
      : [
          [0.17, 0.17, 0.24, PK.gold],
          [0.3, 0.165, 0.19, PK.red],
          [0.6, 0.17, 0.2, PK.gold],
          [0.72, 0.17, 0.24, PK.red],
          [0.87, 0.18, 0.25, PK.gold],
          [0.03, 0.25, 0.58, PK.red, 1.35],
          [0.985, 0.27, 0.56, PK.gold, 1.35],
        ]
    ).forEach((a) => T(...a));
    for (let i = 0; i < 900; i++) {
      const x = R() * W,
        z = R(),
        y = g(x) + z * (H - g(x));
      dab(
        x,
        y,
        (2 + z * 5) * u,
        (1 + z * 2.6) * u,
        R() * 3,
        jit(pick(["#d9562f", "#f0a23c", "#b23f33", "#ffd56a"]), 8),
        0.9,
      );
    }
    P.finish({ k: 2.3 });
    P.after({ v: 0.2 });
  },
  night() {
    const hz = port ? 0.58 : 0.62,
      P = Painted;
    P.sky([
      [0, "#0c1636"],
      [0.25, "#1a2c5c"],
      [0.45, "#3c4f8a"],
      [0.57, "#8a77a8"],
      [0.66, "#e5a39a"],
      [1, "#e5a39a"],
    ]);
    // the milky way
    for (let i = 0; i < 2600; i++) {
      const t = R(),
        a = lerp(W * (port ? -0.1 : 0.3), W * (port ? 1.1 : 0.95), t),
        b = lerp(H * 0.52, -H * 0.05, t),
        d = (R() + R() + R() - 1.5) * H * 0.13,
        x = a + d * 0.6,
        y = b + d;
      const q = fbm(x / (120 * u), y / (120 * u), 6, 4);
      if (q < 0.42) continue;
      dab(x, y, rr(14, 44) * u, rr(8, 22) * u, -0.6, mix("#3f5fb0", "#b9a2dc", cl(q * 1.5 - 0.4)), 0.045);
    }
    for (let i = 0; i < (port ? 420 : 900); i++) {
      const x = R() * W,
        y = Math.pow(R(), 1.3) * H * 0.56,
        s = Math.pow(R(), 5) * 2.4 + 0.9;
      dab(x, y, s * u, s * u, 0, pick(["#ffffff", "#ffeed0", "#cfe0ff"]), rr(0.4, 1) * (1 - y / (H * 0.64)));
    }
    glow(W * 0.45, H * hz, W * 0.4, "#ffb79a", 0.5);
    const m1 = peaks(
      H * (hz + 0.0),
      port
        ? [
            [0.15, 0.14, 0.5],
            [0.6, 0.1, 0.4],
            [0.95, 0.18, 0.5],
          ]
        : [
            [0.06, 0.16, 0.2],
            [0.22, 0.1, 0.18],
            [0.42, 0.06, 0.2],
            [0.7, 0.14, 0.2],
            [0.86, 0.2, 0.2],
            [1, 0.12, 0.2],
          ],
      8,
      0.02,
    );
    P.mountains(m1, {
      shade: "#39406f",
      lit: "#8c7aa6",
      haze: "#a9839f",
      hazeY: H * (hz + 0.0),
      depth: H * 0.2,
      s: 4,
      n: 8000,
    });
    P.forest((x) => H * (hz + 0.004), { h: 30, c: "#232c53", gap: 7, s: 3 });
    const y0 = H * hz,
      y1 = H * (port ? 0.9 : 0.92);
    const top = X.getImageData ? cv(W, H) : 0;
    top.getContext("2d").drawImage(X.canvas, 0, 0);
    X.save();
    X.beginPath();
    X.rect(0, y0, W, H);
    X.clip();
    X.translate(0, 2 * y0);
    X.scale(1, -1);
    X.drawImage(top, 0, 0);
    X.restore();
    X.fillStyle = vgrad(y0, H, [
      [0, "#26305e", 0.12],
      [0.5, "#121c42", 0.5],
      [1, "#0a1230", 0.85],
    ]);
    X.fillRect(0, y0, W, H - y0);
    X.save();
    X.beginPath();
    X.rect(0, y0, W, H);
    X.clip();
    for (let i = 0; i < 2600; i++) {
      const z = Math.pow(R(), 1.5),
        y = y0 + z * (y1 - y0),
        x = R() * W;
      dab(
        x,
        y,
        rr(16, 60) * u * (0.4 + z),
        rr(0.8, 2.2) * u * (0.5 + z),
        0,
        pick(["#f0b0a0", "#5a659f", "#1a2650", "#8d7bab"]),
        0.28 * (1 - z * 0.6),
      );
    }
    // town lights across the water
    const L = [];
    for (let i = 0; i < (port ? 34 : 80); i++) {
      const c = R() < 0.6 ? (port ? 0.3 : 0.32) : port ? 0.72 : 0.66;
      L.push([W * (c + rr(-0.13, 0.13) * (R() + 0.3)), y0 - rr(1, 13) * u]);
    }
    X.restore();
    for (const [x, y] of L) {
      for (let k = 0; k < 9; k++)
        dab(x + rr(-3, 3) * u, y0 + (4 + k * k * 2.1) * u, rr(4, 9) * u, 1.4 * u, 0, "#ffc877", 0.5 * (1 - k / 9));
    }
    const pn = { dark: "#0b1630", mid: "#132447", light: "#27406a", trunk: "#0b1226" };
    const g = ridge(H * (port ? 0.9 : 0.9), H * 0.05, 1.8, 41, 3);
    P.grass(g, { y0: H * 0.86, y1: H, pal: ["#060c20", "#0c1733", "#1a2b52", "#4a4f7d"], n: 6000, s: 4 });
    (port
      ? [
          [0.04, 0.93, 0.42],
          [0.2, 0.94, 0.2],
          [0.97, 0.95, 0.46],
          [0.82, 0.935, 0.24],
        ]
      : [
          [0.015, 0.94, 0.52],
          [0.085, 0.95, 0.36],
          [0.15, 0.945, 0.22],
          [0.985, 0.95, 0.56],
          [0.915, 0.95, 0.38],
          [0.85, 0.945, 0.24],
          [0.56, 0.94, 0.13],
          [0.6, 0.945, 0.17],
        ]
    ).forEach(([x, y, h]) => P.pine(W * x, H * y, H * h, pn));
    P.finish({ k: 1.8 });
    for (const [x, y] of L) {
      glow(x, y, 15 * u, "#ffb85c", 0.6);
      dab(x, y, 1.9 * u, 1.9 * u, 0, "#fff0c0", 1);
    }
    for (let i = 0; i < (port ? 24 : 54); i++) {
      const x = R() * W,
        y = Math.pow(R(), 1.2) * H * 0.5;
      glow(x, y, rr(4, 9) * u, "#dfe8ff", 0.35);
      dab(x, y, 1.6 * u, 1.6 * u, 0, "#fff", 1);
    }
    for (let i = 0; i < 14; i++) {
      const l = pick(L);
      meta.lights.push([l[0] / W, l[1] / H, (18 * u) / H]);
    }
    P.after({ v: 0.35 });
  },
});
