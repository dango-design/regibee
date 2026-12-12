// ---------- baby shower scenes. Animals are drawn in a 100-unit box with their feet at y = 100.
const at = (d, x, y, s, flip) => {
  const p = new Path2D(),
    k = s / 100;
  p.addPath(new Path2D(d), new DOMMatrix([flip ? -k : k, 0, 0, k, x, y - s]));
  return p;
};
const oval = (cx, cy, rx, ry = rx) =>
  `M${cx - rx},${cy} A${rx},${ry} 0 1 1 ${cx + rx},${cy} A${rx},${ry} 0 1 1 ${cx - rx},${cy}Z`;
const ANIMALS = {
  bunny: [
    ["M60,28 C50,12 49,-2 55,-5 C63,-7 69,12 69,27Z", "b"],
    ["M62,22 C56,11 55,2 58,1 C62,2 65,12 66,22Z", "pink", 1],
    [oval(15, 85, 9), "l"],
    ["M20,100 C5,99 4,76 15,62 C24,49 43,45 55,52 C64,57 70,68 71,80 C72,90 70,96 68,100Z", "a"],
    ["M26,100 C20,86 26,72 40,72 C52,74 56,88 52,100Z", "b"],
    ["M69,26 C66,10 70,-5 76,-5 C83,-2 80,16 76,29Z", "a"],
    ["M71,23 C70,11 72,2 75,1 C78,4 76,14 75,23Z", "pink", 1],
    ["M49,42 C49,30 59,23 70,25 C81,27 88,35 86,44 C84,54 74,59 65,58 C56,57 49,51 49,42Z", "a"],
    ["M60,96 C58,86 64,84 70,88 C76,91 78,97 76,100 L61,100Z", "l"],
    [oval(75, 40, 2.4, 2.9), "ink", 1],
    [oval(75.8, 39, 0.8), "white", 1],
    [oval(86, 44, 2, 1.6), "pink", 1],
    [oval(70, 49, 4, 2.6), "blush", 1],
  ],
  fox: [
    ["M62,98 C92,102 102,78 90,56 C88,72 78,78 66,80Z", "a"],
    ["M90,56 C96,66 97,76 93,85 C90,80 86,77 82,75.5 C86,70 89,63 90,56Z", "l"],
    ["M30,100 C22,78 32,54 50,52 C68,54 78,78 70,100Z", "a"],
    ["M41,100 C38,82 42,66 50,60 C58,66 62,82 59,100Z", "l"],
    ["M24,30 L26,4 L42,18 C47,16.5 53,16.5 58,18 L74,4 L76,30 C74,42 60,51 50,57 C40,51 26,42 24,30Z", "a"],
    ["M30,22 L30,11 L38,18.5Z", "dark", 1],
    ["M70,22 L70,11 L62,18.5Z", "dark", 1],
    ["M24,30 C34,29 43,36 50,57 C40,51 26,42 24,30Z", "l"],
    ["M76,30 C66,29 57,36 50,57 C60,51 74,42 76,30Z", "l"],
    [oval(50, 55, 3.6, 2.8), "ink", 1],
    [oval(40, 34, 2.3, 2.8), "ink", 1],
    [oval(60, 34, 2.3, 2.8), "ink", 1],
    [oval(34, 40, 3.4, 2.2), "blush", 1],
    [oval(66, 40, 3.4, 2.2), "blush", 1],
  ],
  bear: [
    ["M18,100 C10,72 28,50 50,50 C72,50 90,72 82,100Z", "a"],
    [oval(50, 82, 19, 20), "l"],
    [oval(31, 14, 9), "a"],
    [oval(69, 14, 9), "a"],
    [oval(31, 14.5, 4.6), "l"],
    [oval(69, 14.5, 4.6), "l"],
    [oval(50, 33, 25, 23), "a"],
    [oval(50, 42, 11, 8.5), "l"],
    [oval(50, 38, 4, 2.9), "ink", 1],
    [oval(39, 30, 2.3, 2.8), "ink", 1],
    [oval(61, 30, 2.3, 2.8), "ink", 1],
    [oval(33, 38, 3.8, 2.4), "blush", 1],
    [oval(67, 38, 3.8, 2.4), "blush", 1],
    [oval(22, 74, 8, 14), "b"],
    [oval(78, 74, 8, 14), "b"],
  ],
  duck: [
    ["M58,64 C53,49 60,40 58,29 C57,16 68,9 79,14 C88,19 88,32 82,38 C76,45 79,56 78,66Z", "a"],
    ["M3,42 C10,50 24,55 38,55 C52,56 66,50 76,56 C86,64 80,78 64,85 C40,93 8,86 2,62 C0,54 1,47 3,42Z", "a"],
    ["M18,58 C30,52 50,54 60,62 C54,76 32,78 18,58Z", "b"],
    ["M85,22 C93,22 100,27 100,30 C96,35 88,34 84,31Z", "beak"],
    [oval(77, 23, 2.2, 2.6), "ink", 1],
    [oval(77.7, 22.2, 0.7), "white", 1],
    [oval(73, 31, 4, 2.5), "blush", 1],
  ],
  duckling: [
    ["M6,52 C14,60 26,62 38,60 C54,58 70,62 70,74 C68,90 44,94 26,90 C10,86 4,70 6,52Z", "a"],
    ["M22,68 C32,63 46,66 52,72 C46,83 30,83 22,68Z", "b"],
    [oval(62, 44, 20), "a"],
    ["M80,40 C88,40 94,44 94,47 C90,51 83,50 79,48Z", "beak"],
    [oval(69, 39, 2.6, 3), "ink", 1],
    [oval(69.8, 38, 0.9), "white", 1],
    [oval(64, 50, 4.5, 2.8), "blush", 1],
  ],
  elephant: [
    ["M14,55 C6,62 4,72 5,82 L9,82 C9,73 11,66 17,60Z", "b"],
    [
      "M13,100 C12,84 8,70 12,54 C18,32 42,23 66,25 C80,25 90,27 98,33 C104,25 118,23 128,31 C139,40 139,54 137,66 C135.500,78 137,89 145,87 C149,85 149,79 148,74 L156,74 C159,87 154,98 142,98 C128,98 123,86 123,71 C119,74 113,74 108,72 C109,82 108,92 108,100 L90,100 C90,92 88,86 84,82 C72,86 56,86 44,82 C40,88 39,94 39,100Z",
      "a",
    ],
    ["M99,31 C84,25 71,40 75,58 C79,74 98,74 105,60 C110,49 108,37 99,31Z", "b"],
    ["M97,38 C87,34 79,44 82,57 C85,67 96,66 100,57 C103,49 102,42 97,38Z", "pink", 1],
    [oval(121, 46, 2.3, 2.8), "ink", 1],
    [oval(121.7, 45.2, 0.8), "white", 1],
    [oval(116, 57, 5, 3), "blush", 1],
  ],
  stork: [
    ["M34,52 L2,62 L3,65 L38,57Z", "beak"],
    ["M36,55 L6,70 L8,73 L42,58Z", "beak"],
    ["M57,45 C58,22 70,3 92,-8 C90,14 82,34 72,48Z", "b"],
    ["M92,-8 C91.500,1 90,8 88,14 C83,11 78,9 73,9 C78,2 84,-4 92,-8Z", "ink"],
    ["M34,47 L14,44 L31,57Z", "ink"],
    ["M29,50 C40,39 62,38 76,46 C66,60 42,63 29,50Z", "a"],
    ["M70,44 C81,41 84,32 92,29 L96,36 C90,39 86,51 73,54Z", "a"],
    [oval(95, 32, 5.5, 5), "a"],
    ["M99,29.500 L124,38 L99,36.500Z", "beak"],
    ["M45,48 C36,24 22,8 2,-4 C28,-6 56,12 66,46Z", "a"],
    ["M2,-4 C13,2 22,9 29,17 C20,15 9,15 -1,18 C5,11 4,2 2,-4Z", "ink"],
    [oval(96, 31, 1.3, 1.5), "ink", 1],
    ["M122,38 L113,31 L119,40 L129,32Z", "l"],
    ["M121,37 C108,47 104,62 111,70 C118,77 131,76 134,66 C137,55 130,45 121,37Z", "l"],
    [oval(121, 62, 7.5, 7), "skin", 1],
    [oval(118.5, 61.5, 0.9), "ink", 1],
    [oval(124, 61.5, 0.9), "ink", 1],
  ],
};
const animal = (kind, x, y, s, c, draw, flip) => {
  const C = {
    ink: "#3a2e33",
    white: "#ffffff",
    pink: "#f3b3b0",
    blush: "#f09a94",
    beak: "#f0a040",
    skin: "#f6cfb4",
    dark: mix(c.a, "#3a2430", 0.45),
    l: "#fff4e6",
    ...c,
  };
  for (const [d, k, fine] of ANIMALS[kind])
    draw(at(d, x, y, s, flip), C[k], fine, k, [x - (flip ? s * 1.6 : 0), y - s * 1.1, x + (flip ? 0 : s * 1.6), y]);
};
const paperAnimal = (k, x, y, s, c, flip) =>
  animal(k, x, y, s, c, (p, col, fine) => sheet(p, col, fine ? { d: 0.12, e: 0, sa: 0.2 } : { d: 0.42 }), flip);
const printAnimal = (k, x, y, s, c, flip, dk = "#3d2f5a") =>
  animal(
    k,
    x,
    y,
    s,
    c,
    (p, col, fine, key, b) => {
      flat(p, col);
      if (!fine && key !== "ink")
        gr(p, mix(col, dk, 0.5), (a, q) => cl((q - (y - s * 0.62)) / (s * 0.75)) * 0.75, { b, s: 1 });
      if (!fine && key === "a")
        gr(p, mix(col, "#ffffff", 0.6), (a, q) => cl(0.55 - (q - (y - s)) / (s * 0.6)) * 0.7, { b, s: 1 });
    },
    flip,
  );
const paintAnimal = (k, x, y, s, c, flip, o = {}) =>
  animal(
    k,
    x,
    y,
    s,
    c,
    (p, col, fine) => {
      X.fillStyle = css(col);
      X.fill(p);
      if (fine) return;
      X.save();
      X.clip(p);
      for (let i = 0; i < 90; i++) {
        const px = x + (flip ? -1 : 1) * rr(-0.05, 1.1) * s,
          py = y - rr(0, 1.05) * s,
          t = 1 - (y - py) / s;
        dab(
          px,
          py,
          s * rr(0.03, 0.07),
          s * rr(0.012, 0.025),
          rr(-0.6, 0.2),
          jit(t < 0.45 ? mix(col, "#fffbe8", 0.4 * (1 - t * 2)) : mix(col, o.sh || "#6a6a9c", (t - 0.45) * 0.75), 4),
          0.5,
        );
      }
      X.restore();
    },
    flip,
  );
const hang = (x, y0, y, c) => {
  X.save();
  X.strokeStyle = css(c || "#8f8fa8", 0.75);
  X.lineWidth = 1.5 * u;
  X.beginPath();
  X.moveTo(x, y0);
  X.lineTo(x, y);
  X.stroke();
  X.restore();
};
const starP = (x, y, r, rot = 0, k = 0.5) => {
  const p = P2();
  const q = [];
  for (let i = 0; i < 10; i++) {
    const a = -1.5708 + rot + i * 0.62832,
      m = i % 2 ? r * k : r;
    q.push([x + Math.cos(a) * m, y + Math.sin(a) * m]);
  }
  q.forEach(([a, b], i) => {
    const [c, d] = q[(i + 1) % 10];
    i ? 0 : p.moveTo((a + c) / 2, (b + d) / 2);
    const [e, f] = q[(i + 2) % 10];
    p.quadraticCurveTo(c, d, (c + e) / 2, (d + f) / 2);
  });
  p.closePath();
  return p;
};
const crescent = (x, y, r, rot = -0.5) => {
  const p = P2(),
    q = new DOMMatrix().translateSelf(x, y).rotateSelf(rot * 57.3);
  const m = new Path2D(`M0,${-r} A${r},${r} 0 1 1 0,${r} A${r * 1.28},${r * 1.28} 0 0 0 0,${-r}Z`);
  p.addPath(m, q);
  return p;
};
const heartP = (x, y, r) =>
  at("M50,92 C10,62 2,40 12,22 C24,4 44,10 50,28 C56,10 76,4 88,22 C98,40 90,62 50,92Z", x - r, y + r, r * 2);
Object.assign(Scenes, {
  moon() {
    const P = Painted;
    P.sky([
      [0, "#8f9fd6"],
      [0.3, "#b7b6e2"],
      [0.55, "#e4cbe2"],
      [0.75, "#ffdccf"],
      [1, "#ffe9d2"],
    ]);
    P.wisps(H * 0.2, 5, "#ece4fb", 0.6);
    P.wisps(H * 0.4, 6, "#ffe6ea", 0.8);
    for (let i = 0; i < (port ? 110 : 230); i++) {
      const x = R() * W,
        y = Math.pow(R(), 1.2) * H * 0.5,
        s = Math.pow(R(), 4) * 2 + 0.8;
      dab(x, y, s * u, s * u, 0, "#fffaf0", rr(0.45, 1) * (1 - y / (H * 0.62)));
    }
    const mx = W * (port ? 0.78 : 0.8),
      my = H * (port ? 0.15 : 0.23),
      mr = H * (port ? 0.052 : 0.095);
    glow(mx, my, mr * 4.4, "#fff3d2", 0.6);
    const c = { shade: "#a8a3d6", mid: "#dcc6e4", lit: "#ffe9e2", hi: "#fffdf6", lx: 0.62 };
    const row = (y, n, h, a, m) => {
      for (let i = 0; i < n; i++) {
        P.cloud(
          W * ((i + 0.5) / n + rr(-0.04, 0.04)),
          H * y + rr(-0.02, 0.02) * H,
          (W * (port ? 1.5 : 1.35)) / n,
          H * h * rr(0.8, 1.2),
          { ...c, shade: mix(c.shade, "#ffdccf", m), mid: mix(c.mid, "#ffdccf", m), a, n: 6 },
        );
      }
    };
    row(0.63, port ? 2 : 4, 0.12, 0.75, 0.45);
    P.haze(H * 0.5, H * 0.8, "#ffe0d6", 0.4);
    row(0.76, port ? 2 : 4, 0.17, 0.95, 0.2);
    row(0.91, port ? 2 : 3, 0.24, 1, 0.0);
    row(1.08, port ? 2 : 4, 0.26, 1, -0.0);
    P.finish({ k: 2.6 });
    // the moon and its stars, drawn over the paint so they stay crisp
    const M = crescent(mx, my, mr, 0.35);
    X.fillStyle = "#fff1c4";
    X.fill(M);
    X.save();
    X.clip(M);
    for (let i = 0; i < 260; i++) {
      const a = rr(-1, 1),
        b = rr(-1, 1);
      dab(
        mx + a * mr,
        my + b * mr,
        mr * 0.14,
        mr * 0.05,
        rr(0, 3),
        mix("#fffbe6", "#f2c98c", cl(0.4 + b * 0.4 - a * 0.3 + rr(-0.2, 0.2))),
        0.5,
      );
    }
    X.restore();
    for (const [x, y, r] of port
      ? [
          [0.12, 0.16, 15],
          [0.24, 0.095, 10],
          [0.4, 0.06, 12],
          [0.93, 0.31, 10],
        ]
      : [
          [0.05, 0.27, 20],
          [0.115, 0.16, 14],
          [0.185, 0.33, 15],
          [0.26, 0.1, 12],
          [0.67, 0.13, 13],
          [0.93, 0.4, 17],
          [0.965, 0.2, 12],
        ]) {
      hang(W * x, 0, H * y - r * u, "#fff6dd");
      glow(W * x, H * y, r * 3.6 * u, "#fff0bb", 0.5);
      const s = starP(W * x, H * y, r * u, 0.1);
      X.fillStyle = "#ffeaa8";
      X.fill(s);
      X.save();
      X.clip(s);
      for (let i = 0; i < 30; i++)
        dab(
          W * x + rr(-1, 1) * r * u,
          H * y + rr(-1, 1) * r * u,
          r * 0.3 * u,
          r * 0.12 * u,
          R() * 3,
          pick(["#fff8da", "#f6cf80"]),
          0.5,
        );
      X.restore();
      meta.lights.push([x, y, (r * 2.4 * u) / H]);
    }
    P.after({ v: 0.08 });
  },
  ducks() {
    const hz = port ? 0.5 : 0.52,
      P = Painted;
    P.sky([
      [0, "#9fd0dc"],
      [0.25, "#cbe6e2"],
      [0.45, "#f7f0d8"],
      [0.55, "#ffeacb"],
      [1, "#ffeacb"],
    ]);
    P.wisps(H * 0.14, 4, "#ffffff", 0.6);
    P.cloud(W * (port ? 0.75 : 0.72), H * (hz - 0.08), W * (port ? 0.8 : 0.36), H * 0.15, {
      shade: "#b6c8d6",
      mid: "#e6e6e2",
      lit: "#fff6e4",
      hi: "#ffffff",
      a: 0.9,
    });
    P.cloud(W * (port ? 0.1 : 0.2), H * (hz - 0.1), W * (port ? 0.6 : 0.26), H * 0.1, {
      shade: "#b6c8d6",
      mid: "#e6e6e2",
      lit: "#fff6e4",
      hi: "#ffffff",
      a: 0.85,
    });
    glow(W * 0.45, H * (hz - 0.05), W * 0.4, "#fff4c8", 0.6);
    P.grass(ridge(H * (hz - 0.02), H * 0.05, 2.6, 5, 3), {
      y0: H * (hz - 0.05),
      y1: H * (hz + 0.1),
      pal: ["#8dbda6", "#a9ceac", "#cfe3b4", "#f0f3c6"],
      n: 5000,
      s: 2,
      k: 0.6,
    });
    P.forest(ridge(H * (hz + 0.025), H * 0.02, 3, 8, 3), {
      h: 34,
      c: "#86b398",
      lit: "#dcebb8",
      haze: "#e4f0d8",
      ha: 0.5,
      gap: 9,
      s: 4,
    });
    const b = ridge(H * (hz + 0.04), H * 0.02, 2, 15, 3);
    P.grass(b, {
      y0: H * hz,
      y1: H * (hz + 0.16),
      pal: ["#5f9f72", "#86bd6c", "#bcd97e", "#eef2a6"],
      n: 8000,
      s: 5,
      k: 0.75,
    });
    (port
      ? [
          [0.16, 0.06, 0.16],
          [0.86, 0.055, 0.13],
        ]
      : [
          [0.3, 0.055, 0.13],
          [0.63, 0.05, 0.11],
          [0.73, 0.055, 0.15],
        ]
    ).forEach(([x, y, h]) =>
      P.tree(W * x, H * (hz + y), H * h, {
        pal: ["#4c8a66", "#7fb266", "#b7d67c", "#f1f2ae"],
        trunk: "#6d5646",
        spread: 1.25,
      }),
    );
    // the pond
    const top = (x) =>
      H * (hz + 0.115) + Math.sin((x / W) * 6) * H * 0.008 + (fbm(x / (70 * u), 3, 4, 3) - 0.5) * 16 * u;
    X.save();
    X.clip(under(top));
    P.water(
      H * (hz + 0.09),
      H,
      [
        [0, "#e8eed2"],
        [0.14, "#b6dccf"],
        [0.5, "#79bdb9"],
        [1, "#4b98a2"],
      ],
      { n: 8000, lit: "#fffbe6", s: 5 },
    );
    for (let i = 0; i < 1500; i++) {
      const x = R() * W,
        z = Math.pow(R(), 2);
      dab(x, top(x) + z * H * 0.1, rr(8, 30) * u, rr(1.5, 3.4) * u, 0, "#5d9c74", 0.22 * (1 - z));
    }
    X.restore();
    for (let x = 0; x < W; x += 5 * u)
      dab(
        x,
        top(x) + rr(-4, 3) * u,
        rr(4, 9) * u,
        rr(6, 13) * u,
        rr(-0.4, 0.4),
        jit(pick(["#5f9f62", "#8ec06c", "#4b8a5c"]), 7),
        0.9,
      );
    const D = port
      ? [
          ["duck", 0.5, 0.79, 0.1],
          ["duckling", 0.34, 0.815, 0.05],
          ["duckling", 0.19, 0.8, 0.046],
          ["duckling", 0.06, 0.822, 0.048],
        ]
      : [
          ["duck", 0.29, 0.83, 0.15],
          ["duckling", 0.215, 0.852, 0.075],
          ["duckling", 0.15, 0.838, 0.068],
          ["duckling", 0.085, 0.855, 0.072],
        ];
    for (const [k, x, y, s] of D) {
      const a = W * x,
        b = H * y,
        z = H * s;
      for (let i = 0; i < 26; i++)
        dab(
          a + rr(-0.15, 1.15) * z,
          b - z * 0.12 + rr(0, 0.5) * z,
          z * rr(0.1, 0.26),
          z * 0.018,
          0,
          pick(["#eaf6ea", "#5aa3a6", "#fffbe6"]),
          0.5,
        );
      for (let i = 0; i < 3; i++) {
        X.strokeStyle = "rgba(255,252,236,.5)";
        X.lineWidth = 2 * u;
        X.beginPath();
        X.ellipse(a + z * 0.42, b - z * 0.08, z * (0.6 + i * 0.2), z * (0.1 + i * 0.045), 0, 0.15, 2.99);
        X.stroke();
      }
      paintAnimal(k, a, b, z, k === "duck" ? { a: "#fffaf0", b: "#e9e2dc" } : { a: "#ffdf7a", b: "#f7c95a" });
    }
    // lily pads and reeds
    for (const [x, y, s] of port
      ? [
          [0.78, 0.86, 30],
          [0.9, 0.9, 40],
          [0.12, 0.93, 38],
          [0.62, 0.94, 26],
        ]
      : [
          [0.5, 0.9, 38],
          [0.57, 0.94, 50],
          [0.7, 0.87, 32],
          [0.78, 0.93, 46],
          [0.4, 0.95, 34],
        ]) {
      const a = W * x,
        b = H * y,
        r = s * u;
      X.fillStyle = "#4f9a6a";
      X.beginPath();
      X.ellipse(a, b, r, r * 0.36, 0, 0.5, 6.1);
      X.lineTo(a, b);
      X.fill();
      for (let i = 0; i < 16; i++)
        dab(
          a + rr(-0.7, 0.7) * r,
          b + rr(-0.2, 0.2) * r,
          r * 0.2,
          r * 0.05,
          0,
          pick(["#7fbd72", "#a9d484", "#5aa56c"]),
          0.7,
        );
      if (s > 36)
        for (let k = 0; k < 9; k++) {
          const t = k * 0.7;
          dab(
            a + Math.cos(t) * r * 0.2,
            b - r * 0.22 + Math.sin(t) * r * 0.09,
            r * 0.17,
            r * 0.09,
            t,
            pick(["#fff3f0", "#f9c9cf", "#fbdfe0"]),
            1,
          );
        }
    }
    P.finish({ k: 2.1 });
    const reed = (x, n) => {
      for (let i = 0; i < n; i++) {
        const a = W * x + rr(-90, 90) * u,
          b = H * 1.01,
          h = rr(130, 290) * u * (port ? 0.9 : 1),
          l = rr(-34, 34) * u;
        X.strokeStyle = css(jit(pick(["#3f7d58", "#5c9c60", "#86b868", "#2f6650"]), 8));
        X.lineWidth = rr(3, 6.5) * u;
        X.lineCap = "round";
        X.beginPath();
        X.moveTo(a, b);
        X.quadraticCurveTo(a, b - h * 0.6, a + l, b - h);
        X.stroke();
        if (i % 4 === 0) {
          X.strokeStyle = "#8a5a3c";
          X.lineWidth = 11 * u;
          X.beginPath();
          X.moveTo(a + l * 0.86, b - h * 0.94);
          X.lineTo(a + l * 0.98, b - h * 1.08);
          X.stroke();
          X.strokeStyle = "#b98355";
          X.lineWidth = 4 * u;
          X.stroke();
        }
      }
    };
    (port
      ? [
          [0.02, 14],
          [0.98, 18],
        ]
      : [
          [0.015, 20],
          [0.95, 22],
          [0.99, 18],
        ]
    ).forEach((a) => reed(...a));
    P.after({ v: 0.1 });
  },
});
Object.assign(PaperScenes, {
  mobile() {
    X.fillStyle = vgrad(0, H, [
      [0, "#fdf6ea"],
      [1, "#fbe9df"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.4);
    lightbox(4, "#f6e6da", "#a9bfc9", 41, { y: 0.5 });
    const G = ["#f4c977", "#f1b7a6", "#a9cbb8", "#b9b4dc", "#ffffff"];
    const it = port
      ? [
          [0.1, 0.15, "star", 22, 0],
          [0.22, 0.075, "cloud", 34, 4],
          [0.5, 0.05, "star", 13, 1],
          [0.8, 0.13, "moon", 40, 0],
          [0.93, 0.26, "star", 17, 2],
          [0.06, 0.31, "heart", 15, 1],
          [0.65, 0.075, "heart", 12, 3],
        ]
      : [
          [0.045, 0.34, "star", 32, 0],
          [0.1, 0.17, "cloud", 50, 4],
          [0.155, 0.46, "heart", 22, 1],
          [0.205, 0.25, "star", 21, 2],
          [0.27, 0.09, "star", 15, 3],
          [0.95, 0.4, "star", 28, 2],
          [0.885, 0.2, "moon", 66, 0],
          [0.835, 0.5, "heart", 20, 3],
          [0.785, 0.28, "cloud", 42, 4],
          [0.72, 0.1, "star", 17, 1],
        ];
    for (const [x, y, k, r, c] of it) {
      const a = W * x,
        b = H * y,
        q = r * u;
      X.save();
      X.shadowColor = "rgba(40,40,80,.3)";
      X.shadowBlur = 5 * u;
      X.shadowOffsetX = 4 * u;
      hang(a, 0, b - q * 0.8, "#fffaf0");
      X.restore();
      if (k === "star") {
        sheet(starP(a, b, q, 0.08), G[c], { d: 0.6 });
        sheet(starP(a, b, q * 0.55, 0.08), mix(G[c], "#ffffff", 0.45), { d: 0.3 });
      } else if (k === "moon") {
        sheet(crescent(a, b, q, 0.35), G[0], { d: 0.7 });
        sheet(crescent(a + q * 0.06, b, q * 0.72, 0.35), mix(G[0], "#ffffff", 0.45), { d: 0.35 });
      } else if (k === "heart") sheet(heartP(a, b, q), G[c], { d: 0.55 });
      else
        sheet(pcloud(a, b + q * 0.6, q * 2.5, q * 1.5, 3), ["#ffffff", "#dfe9ef"], {
          union: 1,
          d: 0.7,
          y0: b - q,
          y1: b + q,
        });
    }
    const cl0 = (y, n, w, h, c1, c2, s0) => {
      for (let i = 0; i < n; i++)
        sheet(
          pcloud(W * ((i + 0.5) / n + ((i % 2) - 0.5) * 0.04), H * (y + (i % 2) * 0.025), W * w, H * h, s0 + i),
          [c1, c2],
          { union: 1, d: 1, y0: H * (y - h), y1: H * y },
        );
    };
    cl0(0.83, port ? 2 : 4, port ? 0.75 : 0.36, port ? 0.1 : 0.17, "#e6eef2", "#c9dae3", 2);
    cl0(0.94, port ? 2 : 4, port ? 0.8 : 0.38, port ? 0.12 : 0.2, "#fbeee8", "#eed3cb", 11);
    cl0(1.06, port ? 2 : 3, port ? 0.9 : 0.5, port ? 0.14 : 0.24, "#ffffff", "#e2e6ee", 23);
    paperAnimal("bear", W * (port ? 0.1 : 0.085), H * (port ? 0.9 : 0.85), H * (port ? 0.12 : 0.2), {
      a: "#c79a74",
      b: "#b48660",
    });
    paperAnimal(
      "bunny",
      W * (port ? 0.9 : 0.93),
      H * (port ? 0.895 : 0.88),
      H * (port ? 0.1 : 0.17),
      { a: "#e9ddd6", b: "#d6c6c0" },
      true,
    );
    const f = P2();
    f.rect(-9, H * (port ? 0.9 : 0.885), W + 18, H);
    cl0(1.04, port ? 2 : 3, port ? 0.9 : 0.48, port ? 0.13 : 0.2, "#ffffff", "#e2e6ee", 31);
  },
  woodland() {
    X.fillStyle = vgrad(0, H, [
      [0, "#fbf5e4"],
      [1, "#f3ead2"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.4);
    lightbox(4, "#eef0d6", "#8fae92", 52, { y: 0.46 });
    rs(14);
    const G = ["#a7bf92", "#7fa27f", "#5c8470", "#c6cf9f", "#d9b98a"];
    const L = port
      ? [
          [0, 0, 0.8, 0.75],
          [1, 0, 2.35, 0.75],
        ]
      : [
          [0, 0, 0.8, 1.1],
          [1, 0, 2.35, 1.1],
          [0.16, 0, 1.3, 0.6],
          [0.84, 0, 1.85, 0.6],
        ];
    for (const [x, y, a, k] of L)
      for (let i = 0; i < 8; i++)
        pspray(
          W * x + rr(-20, 20) * u,
          H * y - 10 * u,
          rr(220, 380) * u * k,
          7,
          a + rr(-0.75, 0.75),
          pick(G),
          rr(-0.6, 0.6),
          0.19,
        );
    const hl = [
      ["#cfdcb2", "#b3c898", 0.72, 0.05],
      ["#a9c392", "#8aab7e", 0.8, 0.045],
      ["#7fa27f", "#648a70", 0.88, 0.04],
    ];
    hl.forEach(([a, b, y, am], i) => {
      const f = ridge(H * y, H * am, 1.8 + i * 0.3, i * 11 + 7, 3);
      rs(40 + i);
      for (let k = 0; k < (port ? 3 : 7) - i; k++) {
        const x = ((k + rr(0.1, 0.9)) / ((port ? 3 : 7) - i)) * W;
        if (!port && ((x > W * 0.3 && x < W * 0.7) || (i < 2 && (x < W * 0.2 || x > W * 0.78)))) continue;
        firs(
          x,
          f(x) + 9 * u,
          H * (port ? 0.1 : 0.15) * (1 + i * 0.15) * rr(0.8, 1.2),
          mix("#6f9a80", "#4c7a68", i / 2),
          0,
          0.5,
        );
      }
      if (i === 1) {
        const S = port
          ? [
              ["fox", 0.04, 0.1, 0],
              ["bear", 0.72, 0.125, 0],
            ]
          : [
              ["fox", 0.1, 0.185, 0],
              ["bear", 0.79, 0.22, 0],
            ];
        for (const [k, x, s] of S)
          paperAnimal(
            k,
            W * x,
            f(W * x) + H * 0.03,
            H * s,
            k === "fox" ? { a: "#e08a52", b: "#c97541" } : { a: "#b98a66", b: "#a57753" },
          );
      }
      sheet(under(f), [a, b], { d: 1, up: 1, y0: f(W / 2) - 20 * u, y1: f(W / 2) + H * 0.14 });
    });
    const g = ridge(H * (port ? 0.94 : 0.93), H * 0.035, 1.6, 71, 3);
    (port
      ? [
          ["bunny", 0.36, 0.075, 0],
          ["bunny", 0.62, 0.06, 1],
        ]
      : [
          ["bunny", 0.2, 0.14, 0],
          ["bunny", 0.33, 0.1, 1],
          ["bunny", 0.75, 0.115, 1],
        ]
    ).forEach(([k, x, s, f]) =>
      paperAnimal(
        k,
        W * x,
        g(W * x) + H * 0.02,
        H * s,
        f ? { a: "#f3e8de", b: "#e2d2c6" } : { a: "#d9c3b0", b: "#c6ac97" },
        !!f,
      ),
    );
    sheet(under(g), ["#5c8470", "#456c5e"], { d: 1, up: 1, y0: H * 0.9, y1: H });
    rs(6);
    const cap = (x, s) => {
      const a = W * x,
        b = g(a) + 10 * u,
        q = s * u,
        t = P2();
      t.roundRect(a - q * 0.22, b - q * 0.9, q * 0.44, q, q * 0.2);
      sheet(t, "#fff4e2", { d: 0.35 });
      const c = P2();
      c.moveTo(a - q * 0.75, b - q * 0.75);
      c.bezierCurveTo(a - q * 0.7, b - q * 1.7, a + q * 0.7, b - q * 1.7, a + q * 0.75, b - q * 0.75);
      c.quadraticCurveTo(a, b - q * 0.55, a - q * 0.75, b - q * 0.75);
      sheet(c, "#d9644f", { d: 0.45 });
      for (const [m, n, r] of [
        [-0.35, -1, 0.1],
        [0.1, -1.25, 0.12],
        [0.42, -0.95, 0.09],
      ]) {
        const p = P2();
        circ(p, a + m * q, b + n * q, r * q);
        sheet(p, "#fff6ea", { d: 0.1 });
      }
    };
    (port
      ? [
          [0.1, 44],
          [0.2, 30],
          [0.9, 40],
        ]
      : [
          [0.09, 60],
          [0.135, 40],
          [0.9, 56],
          [0.6, 34],
          [0.945, 38],
        ]
    ).forEach((a) => cap(...a));
    for (const [x, a] of port
      ? [
          [0, -0.7],
          [1, -2.45],
        ]
      : [
          [0, -0.75],
          [1, -2.4],
        ])
      for (let i = 0; i < 6; i++)
        pspray(W * x, H * 1.01, rr(170, 270) * u * (port ? 0.8 : 1), 6, a + rr(-0.6, 0.6), pick(G), rr(-0.6, 0.6), 0.2);
    for (let i = 0; i < (port ? 5 : 11); i++)
      pflower(
        W * rr(0.05, 0.95),
        H * rr(0.955, 0.995),
        rr(13, 22) * u,
        pick([
          ["#fff4ea", "#ffe9dc"],
          ["#f4c977", "#ffe6b0"],
          ["#f1b7a6", "#fbd9cd"],
        ]),
        6,
        { layers: 2 },
      );
  },
});
Object.assign(PrintScenes, {
  stork() {
    const hz = port ? 0.62 : 0.64;
    prsky("#c3d6e4", "#86a9cc", "#ffe0c4", H * (hz + 0.03), { x: 0.35, k: 0.75 });
    const sx = W * (port ? 0.3 : 0.36),
      sy = H * (hz - 0.05),
      s = wob(sx, sy, H * (port ? 0.07 : 0.1), 0.01);
    flat(s, "#fff1cf");
    gr(s, "#ffcf9c", (a, b) => cl(((b - sy) / (H * 0.1)) * 0.8 + 0.2));
    for (const [x, y, w, h] of port
      ? [
          [0.16, 0.1, 0.42, 0.06],
          [0.9, 0.34, 0.5, 0.07],
          [0.1, 0.44, 0.46, 0.05],
        ]
      : [
          [0.12, 0.2, 0.22, 0.1],
          [0.6, 0.1, 0.18, 0.07],
          [0.93, 0.22, 0.22, 0.1],
          [0.22, 0.48, 0.16, 0.06],
        ])
      prcloud(W * x, H * y, W * w, H * h, "#fffaf3", "#b9cfe2");
    const C = [
      ["#c9d3cf", "#9fb3bd", "#fff0dc"],
      ["#b3cbb3", "#86a895", "#f1ecc8"],
      ["#8fb59a", "#5f8f80", "#dfe6b0"],
      ["#5f937f", "#3d6c67", "#a9cb98"],
    ];
    rs(81);
    const house = (x, y, s, w, r) => {
      const q = (a, c, d) => {
        const p = P2();
        a.forEach(([m, n], i) => p[i ? "lineTo" : "moveTo"](x + m * s, y + n * s));
        p.closePath();
        flat(p, c);
        gr(p, d, (e) => cl(((e - x) / s) * 0.9 + 0.2), { b: [x - s, y - s * 1.6, x + s, y] });
      };
      q(
        [
          [0.14, -0.8],
          [0.14, -1.15],
          [0.27, -1.15],
          [0.27, -0.8],
        ],
        mix(r, "#4a3550", 0.3),
        "#4a3550",
      );
      q(
        [
          [-0.42, 0.05],
          [-0.42, -0.6],
          [0.42, -0.6],
          [0.42, 0.05],
        ],
        w,
        mix(w, "#6a5a80", 0.45),
      );
      q(
        [
          [-0.52, -0.56],
          [0, -1.12],
          [0.52, -0.56],
        ],
        r,
        mix(r, "#4a3550", 0.5),
      );
      for (const [a, b] of [
        [-0.2, -0.36],
        [0.2, -0.36],
      ]) {
        const p = P2();
        p.roundRect(x + (a - 0.09) * s, y + (b - 0.1) * s, 0.18 * s, 0.22 * s, [0.09 * s, 0.09 * s, 0, 0]);
        flat(p, "#ffd98a");
        meta.lights.push([(x + a * s) / W, (y + b * s) / H, (s * 0.3) / H]);
      }
      const d = P2();
      d.roundRect(x - 0.08 * s, y - 0.2 * s, 0.16 * s, 0.25 * s, [0.08 * s, 0.08 * s, 0, 0]);
      flat(d, mix(r, "#4a3550", 0.35));
    };
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.02 + i * 0.09), H * 0.06, 1.8 + i * 0.2, i * 9 + 3, 3);
      const n = [port ? 5 : 12, port ? 4 : 8, port ? 2 : 5, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.1, 0.9)) / n) * W;
        prtree(
          x,
          f(x) + 6 * u,
          H * (port ? 0.055 : 0.08) * (1 + i * 0.4) * rr(0.8, 1.2),
          ...pick([
            ["#9cc0a6", "#6a9a88", "#dfe8bb"],
            ["#f0bfae", "#d1928c", "#ffe6d6"],
            ["#c5cf9c", "#92a57c", "#f0efc4"],
          ]).map((z) => mix(z, c, 0.25 - i * 0.1)),
          k % 3 === 0 ? 1 : 0,
        );
      }
      if (i === 1)
        (port
          ? [
              [0.16, 0.055, 0],
              [0.3, 0.048, 1],
              [0.8, 0.055, 2],
            ]
          : [
              [0.1, 0.085, 0],
              [0.165, 0.072, 1],
              [0.225, 0.08, 2],
              [0.82, 0.085, 1],
              [0.885, 0.075, 0],
            ]
        ).forEach(([x, s, k]) =>
          house(
            W * x,
            f(W * x) + H * 0.02,
            H * s,
            ["#fff3e2", "#f6dccb", "#e3e6ea"][k],
            ["#e08a72", "#7fa0b8", "#eebb6c"][k],
          ),
        );
      prhill(f, c, d, l, { d: H * 0.2, rows: i === 2 ? 5 : 0 });
    });
    printAnimal(
      "stork",
      // To the right of the name and below it, so a long one never meets the stork.
      W * (port ? 0.5 : 0.81),
      H * (port ? 0.21 : 0.52),
      H * (port ? 0.12 : 0.2),
      { a: "#fffaf2", b: "#e6e3ec", l: "#f8dd9c" },
      false,
    );
    prend();
  },
  elephants() {
    const hz = port ? 0.62 : 0.64;
    prsky("#fbe3c4", "#f3bf9c", "#fff6dd", H * (hz + 0.02), { k: 0.55 });
    const sx = W * (port ? 0.5 : 0.5),
      sy = H * (port ? 0.24 : 0.28),
      s = wob(sx, sy, H * (port ? 0.11 : 0.17), 0.01);
    flat(s, "#fff5d9");
    gr(s, "#ffd79a", (a, b) => cl(((b - sy) / (H * 0.17)) * 0.8 + 0.1));
    for (const [x, y, w, h] of port
      ? [
          [0.14, 0.12, 0.4, 0.05],
          [0.92, 0.36, 0.42, 0.055],
        ]
      : [
          [0.14, 0.2, 0.2, 0.08],
          [0.87, 0.14, 0.2, 0.08],
        ])
      prcloud(W * x, H * y, W * w, H * h, "#fffaf0", "#f2cdb2");
    const aca = (x, y, h, k) => {
      X.strokeStyle = "#8a5f52";
      X.lineCap = "round";
      X.lineWidth = h * 0.035;
      for (const [a, b] of [
        [-0.22, -0.7],
        [0.2, -0.74],
        [0, -0.82],
      ]) {
        X.beginPath();
        X.moveTo(x, y);
        X.quadraticCurveTo(x + (k || 0) * h * 0.04, y - h * 0.4, x + a * h, y + b * h);
        X.stroke();
      }
      for (const [a, b, r] of [
        [-0.22, -0.74, 0.26],
        [0.22, -0.78, 0.27],
        [0, -0.92, 0.3],
      ]) {
        const p = P2();
        p.ellipse(x + a * h, y + b * h, r * h, r * h * 0.3, 0, 0, 6.3);
        flat(p, "#9db38a");
        const B = [x + (a - r) * h, y + (b - 0.1) * h, x + (a + r) * h, y + (b + 0.1) * h];
        gr(p, "#5f8873", (m, n) => cl((n - (y + b * h) + h * 0.03) / (h * 0.09)), { b: B });
        gr(p, "#dfe3ae", (m, n) => cl(-(n - (y + b * h) + h * 0.01) / (h * 0.07)), { b: B });
      }
    };
    const C = [
      ["#eed2a4", "#d9ab80", "#fff1cf"],
      ["#dcc48c", "#bd9668", "#f9eab8"],
      ["#b9bd86", "#8c9a6c", "#e9e7b2"],
      ["#86a37c", "#5c8069", "#c3d19b"],
    ];
    rs(92);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.02 + i * 0.09), H * 0.05, 1.8 + i * 0.2, i * 9 + 13, 3);
      if (i === 0)
        (port
          ? [
              [0.14, 0.12],
              [0.86, 0.1],
            ]
          : [
              [0.16, 0.17],
              [0.33, 0.11],
              [0.68, 0.12],
              [0.86, 0.18],
            ]
        ).forEach(([x, h], k) => aca(W * x, f(W * x) + 6 * u, H * h, k));
      if (i === 2) {
        const y = f(W * 0.3) + H * 0.035;
        const E = port
          ? [
              [0.04, 0.16, 0],
              [0.46, 0.11, 1],
              [0.76, 0.075, 2],
            ]
          : [
              [0.06, 0.27, 0],
              [0.335, 0.18, 1],
              [0.8, 0.14, 2],
            ];
        for (const [x, s, k] of E) {
          const a = W * x,
            b = f(a + H * s * 0.6) + H * 0.008;
          printAnimal(
            "elephant",
            a,
            b,
            H * s,
            [
              { a: "#a9b4c8", b: "#8f9cb6" },
              { a: "#bcc5d6", b: "#a1adc4" },
              { a: "#c9cfdd", b: "#aeb8cd" },
            ][k],
            k === 2 && !port,
          );
        }
      }
      prhill(f, c, d, l, { d: H * 0.2, rows: i === 1 ? 6 : 0 });
    });
    for (let i = 0; i < (port ? 40 : 90); i++) {
      const x = R() * W,
        y = H * rr(0.93, 1.01),
        h = rr(26, 60) * u;
      X.strokeStyle = css(pick(["#5c8069", "#c3d19b", "#e8dba0", "#466a5a"]));
      X.lineWidth = 3 * u;
      X.lineCap = "round";
      X.beginPath();
      X.moveTo(x, y + 12 * u);
      X.quadraticCurveTo(x, y - h * 0.5, x + rr(-14, 14) * u, y - h);
      X.stroke();
    }
    for (let i = 0; i < (port ? 14 : 30); i++) {
      const x = R() * W,
        y = H * rr(0.94, 0.99),
        r = rr(6, 10) * u,
        c = pick(["#fff4e2", "#f2a08c", "#f6cf7a"]);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.2566,
          q = P2();
        q.ellipse(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, r * 0.6, r * 0.42, a, 0, 6.3);
        flat(q, c);
      }
      flat(wob(x, y, r * 0.36), "#c97a4a");
    }
    prend();
  },
});
