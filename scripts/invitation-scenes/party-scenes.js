// ---------- scenes for birthdays, weddings and parties, in all three styles.
// Things that float are drawn with `floating` (page.html), which cuts them out.
Object.assign(ANIMALS, {
  fish: [
    ["M48,34 C54,16 68,14 78,24 C68,27 62,30 58,34Z", "b"],
    ["M54,66 C56,78 64,84 74,82 C70,76 69,71 70,66Z", "b"],
    ["M30,48 L4,26 C10,42 10,56 4,72 L30,54Z", "b"],
    ["M102,50 C86,24 50,22 26,50 C50,78 86,76 102,50Z", "a"],
    ["M60,30 C52,42 52,58 60,70 L71,71 C64,58 64,42 71,29Z", "l", 1],
    ["M42,36 C38,44 38,56 42,64 L49,67 C45,57 45,43 49,33Z", "l", 1],
    [oval(85, 45, 3.6, 4.2), "ink", 1],
    [oval(86.2, 43.6, 1.2), "white", 1],
    [oval(80, 55, 4.5, 2.8), "blush", 1],
  ],
  whale: [
    ["M4,30 C-4,18 -2,8 2,4 C10,6 18,14 20,24 C26,14 36,10 44,12 C44,22 36,30 26,34 C22,40 10,40 4,30Z", "b"],
    [
      "M148,60 C148,86 118,98 86,96 C52,94 26,78 16,50 C13,42 12,36 13,30 L27,28 C28,38 36,46 48,42 C66,30 92,22 114,26 C136,30 148,44 148,60Z",
      "a",
    ],
    ["M148,62 C146,86 118,98 86,96 C66,95 50,89 38,79 C66,86 112,84 148,62Z", "l"],
    ["M92,74 C92,90 82,104 68,106 C66,92 74,80 86,72Z", "b"],
    [oval(126, 57, 2.6, 3.3), "ink", 1],
    [oval(126.9, 55.8, 0.9), "white", 1],
    [oval(118, 67, 5, 3), "blush", 1],
  ],
  turtle: [
    ["M36,66 C32,82 20,90 6,88 C10,76 18,68 30,62Z", "a"],
    ["M92,50 C104,36 124,36 130,48 C134,60 122,68 108,66 C100,66 94,62 90,60Z", "a"],
    ["M16,64 C20,34 46,20 70,26 C92,31 102,48 102,62 C80,76 38,78 16,64Z", "b"],
    ["M44,36 L60,32 L68,43 L59,54 L43,51Z", "shell", 1],
    ["M73,36 L86,42 L90,54 L75,56 L69,46Z", "shell", 1],
    ["M30,44 L38,40 L38,52 L30,60 L23,57Z", "shell", 1],
    ["M86,64 C98,80 94,98 78,104 C70,92 70,78 74,68Z", "a"],
    [oval(119, 49, 2.5, 3), "ink", 1],
    [oval(119.8, 48, 0.8), "white", 1],
    [oval(114, 57, 4, 2.4), "blush", 1],
  ],
  longneck: [
    ["M58,78 L59,100 L71,100 L74,78Z", "b"],
    ["M80,78 L82,100 L93,100 L96,76Z", "b"],
    [
      "M0,74 C20,76 30,62 44,54 C58,46 78,48 90,54 C100,46 104,28 106,12 C107,0 118,-6 129,-3 C139,0 145,6 145,12 C145,19 135,21 125,20 C122,38 121,58 113,72 C110,80 110,90 110,100 L96,100 C96,92 95,87 91,83 C80,87 66,87 57,84 C54,88 54,94 54,100 L40,100 C40,90 39,85 36,81 C24,86 8,84 0,74Z",
      "a",
    ],
    ["M57,84 C66,87 80,87 91,83 C100,78 108,64 112,46 C106,60 96,70 80,73 C66,75 54,76 44,80Z", "l"],
    [oval(52, 60, 4.5, 3.4), "b", 1],
    [oval(65, 55, 5, 3.6), "b", 1],
    [oval(78, 59, 4, 3), "b", 1],
    [oval(112, 32, 2.6, 3), "b", 1],
    [oval(110, 45, 2.4, 2.8), "b", 1],
    [oval(128, 5, 2.2, 2.7), "ink", 1],
    [oval(128.7, 4.2, 0.7), "white", 1],
    [oval(124, 12, 4, 2.4), "blush", 1],
  ],
  triceratops: [
    ["M48,80 L49,100 L61,100 L63,80Z", "b"],
    [
      "M0,74 C14,72 20,56 32,49 C48,40 74,42 86,52 L98,82 C94,88 92,94 92,100 L78,100 C78,94 77,91 75,88 C64,91 52,91 43,88 C41,92 40,95 40,100 L26,100 C26,92 25,87 22,83 C12,82 4,80 0,74Z",
      "a",
    ],
    ["M86,24 C72,26 66,42 69,58 C72,74 86,84 101,80 C108,64 108,40 101,28 C97,24 91,23 86,24Z", "b"],
    ["M106,46 C109,34 117,25 127,21 C126,32 121,42 114,50Z", "horn"],
    ["M92,44 C104,38 119,44 128,56 C136,62 141,69 138,76 C130,84 112,85 101,79 C90,72 86,52 92,44Z", "a"],
    ["M100,46 C101,34 107,24 116,18 C117,30 114,40 108,48Z", "horn"],
    ["M128,58 C131,51 136,48 141,47 C141,55 139,61 135,65Z", "horn"],
    [oval(77, 40, 3, 3.6), "l", 1],
    [oval(75, 53, 3, 3.6), "l", 1],
    [oval(79, 66, 3, 3.6), "l", 1],
    [oval(112, 57, 2.4, 2.9), "ink", 1],
    [oval(112.8, 56, 0.8), "white", 1],
    [oval(108, 67, 4.6, 2.8), "blush", 1],
  ],
  stegosaurus: [
    ["M24,62 L20,42 L38,50Z", "b"],
    ["M36,54 L36,30 L54,44Z", "b"],
    ["M52,48 L58,22 L72,44Z", "b"],
    ["M70,48 L82,28 L88,52Z", "b"],
    ["M86,56 L100,44 L99,64Z", "b"],
    ["M66,80 L67,100 L78,100 L80,80Z", "l"],
    [
      "M0,82 C14,82 22,70 34,58 C50,43 76,43 91,58 C98,65 106,68 115,68 C126,68 133,75 133,82 C133,89 120,91 109,89 C103,89 98,91 96,94 L96,100 L83,100 L82,91 C70,94 57,94 48,91 L47,100 L34,100 L33,88 C22,92 8,91 0,82Z",
      "a",
    ],
    [oval(54, 62, 4, 3), "l", 1],
    [oval(68, 58, 4.6, 3.4), "l", 1],
    [oval(81, 65, 3.6, 2.8), "l", 1],
    [oval(118, 76, 2.2, 2.7), "ink", 1],
    [oval(118.7, 75.2, 0.7), "white", 1],
    [oval(112, 82, 4, 2.4), "blush", 1],
  ],
  ghost: [
    [
      "M50,4 C76,4 84,26 84,48 C84,64 88,78 92,92 C84,87 76,88 70,97 C63,88 56,89 50,98 C44,89 37,88 30,97 C24,88 16,87 8,92 C12,78 16,64 16,48 C16,26 24,4 50,4Z",
      "a",
    ],
    [oval(39, 38, 4, 5.6), "ink", 1],
    [oval(61, 38, 4, 5.6), "ink", 1],
    [oval(50, 52, 4, 4.6), "ink", 1],
    [oval(30, 48, 5, 3), "blush", 1],
    [oval(70, 48, 5, 3), "blush", 1],
  ],
});
const BAT =
  "M47,40 C45,34 44,30 43,23 L48,30 L52,30 L57,23 C56,30 55,34 53,40 C62,28 78,23 99,28 C91,36 90,44 91,53 C82,46 74,48 70,57 C64,50 56,54 50,67 C44,54 36,50 30,57 C26,48 18,46 9,53 C10,44 9,36 1,28 C22,23 38,28 47,40Z";

// ---------- painted
/** A cloth bell tent, lit from the inside. Its feet are at y. */
const tent = (x, y, s) => {
  const q = (d, c) => {
    X.fillStyle = c;
    X.fill(at(d, x - s * 0.8, y, s, false));
  };
  glow(x, y - s * 0.3, s * 1.7, "#ffb45c", 0.5);
  const g = X.createRadialGradient(x, y - s * 0.22, s * 0.05, x, y - s * 0.3, s * 0.95);
  g.addColorStop(0, "#fff0b8");
  g.addColorStop(0.35, "#ffcd78");
  g.addColorStop(0.75, "#e08e52");
  g.addColorStop(1, "#8f5a5c");
  q("M80,0 C92,34 124,56 154,72 L150,100 L10,100 L6,72 C36,56 68,34 80,0Z", g);
  X.save();
  X.clip(at("M80,0 C92,34 124,56 154,72 L150,100 L10,100 L6,72 C36,56 68,34 80,0Z", x - s * 0.8, y, s, false));
  for (let i = 0; i < 150; i++) {
    const a = rr(-0.75, 0.75);
    dab(x + a * s, y - rr(0, 0.9) * s, s * 0.016, s * 0.09, a * 0.9, pick(["#ffe3a0", "#f0a860", "#c9774f"]), 0.22);
  }
  X.strokeStyle = "rgba(120,62,54,.5)";
  X.lineWidth = s * 0.012;
  for (const a of [-0.48, -0.24, 0.24, 0.48]) {
    X.beginPath();
    X.moveTo(x, y - s);
    X.quadraticCurveTo(x + a * s * 0.35, y - s * 0.6, x + a * s * 1.12, y);
    X.stroke();
  }
  X.restore();
  q("M6,72 C36,56 68,34 80,0 C92,34 124,56 154,72 L153,77 C122,62 92,42 80,14 C68,42 38,62 7,77Z", "#7d4f58");
  q("M80,34 C76,60 68,84 62,100 L98,100 C92,84 84,60 80,34Z", "#fff4c8");
  q("M80,34 C78,60 80,84 86,100 L98,100 C92,84 84,60 80,34Z", "#ffd98a");
  meta.lights.push([x / W, (y - s * 0.28) / H, (s * 0.75) / H]);
};
/** A paper sky lantern. x and y are its middle. */
const lantern = (x, y, s) => {
  glow(x, y + s * 0.1, s * 1.5, "#ff9a3c", 0.5, "source-over");
  const p = new Path2D(
    `M${x - s * 0.3},${y + s * 0.5} C${x - s * 0.4},${y + s * 0.1} ${x - s * 0.5},${y - s * 0.2} ${x - s * 0.42},${y - s * 0.42} C${x - s * 0.34},${y - s * 0.62} ${x + s * 0.34},${y - s * 0.62} ${x + s * 0.42},${y - s * 0.42} C${x + s * 0.5},${y - s * 0.2} ${x + s * 0.4},${y + s * 0.1} ${x + s * 0.3},${y + s * 0.5}Z`,
  );
  const g = X.createRadialGradient(x, y + s * 0.34, s * 0.04, x, y + s * 0.1, s * 0.85);
  g.addColorStop(0, "#fffbe0");
  g.addColorStop(0.3, "#ffe08c");
  g.addColorStop(0.65, "#ffa94f");
  g.addColorStop(1, "#d9643c");
  X.fillStyle = g;
  X.fill(p);
  X.save();
  X.clip(p);
  X.strokeStyle = "rgba(176,74,40,.4)";
  X.lineWidth = Math.max(0.6, s * 0.018);
  for (const a of [-0.24, 0, 0.24]) {
    X.beginPath();
    X.moveTo(x + a * s, y - s * 0.7);
    X.quadraticCurveTo(x + a * s * 1.3, y, x + a * s * 0.8, y + s * 0.5);
    X.stroke();
  }
  X.fillStyle = "rgba(255,255,235,.35)";
  X.fillRect(x - s * 0.4, y - s * 0.6, s * 0.14, s * 1.2);
  X.restore();
  X.fillStyle = "#a8502f";
  X.beginPath();
  X.ellipse(x, y + s * 0.5, s * 0.3, s * 0.045, 0, 0, 7);
  X.fill();
  X.fillStyle = "#fff6c4";
  X.beginPath();
  X.ellipse(x, y + s * 0.49, s * 0.17, s * 0.026, 0, 0, 7);
  X.fill();
};
/** Turns the picture above y over onto the water below it. */
const mirror = (y, st) => {
  const top = cv(W, H);
  top.getContext("2d").drawImage(X.canvas, 0, 0);
  X.save();
  X.beginPath();
  X.rect(0, y, W, H);
  X.clip();
  X.translate(0, 2 * y);
  X.scale(1, -1);
  X.drawImage(top, 0, 0);
  X.restore();
  X.fillStyle = vgrad(y, H, st);
  X.fillRect(0, y, W, H - y);
};
Object.assign(Scenes, {
  aurora() {
    const hz = port ? 0.62 : 0.64,
      P = Painted;
    P.sky([
      [0, "#0a1233"],
      [0.28, "#10265a"],
      [0.5, "#1c4a78"],
      [0.64, "#3f8a94"],
      [1, "#3f8a94"],
    ]);
    for (let i = 0; i < (port ? 320 : 700); i++) {
      const y = Math.pow(R(), 1.2) * H * 0.58,
        s = Math.pow(R(), 5) * 2.4 + 0.9;
      dab(R() * W, y, s * u, s * u, 0, pick(["#ffffff", "#e6f4ff", "#cfe6ff"]), rr(0.35, 1) * (1 - y / (H * 0.7)));
    }
    // each curtain is a ribbon that folds back on itself, so its folds are brighter
    const curtain = (y0, rise, tall, low, high, s, a) => {
      X.save();
      X.globalCompositeOperation = "screen";
      const n = Math.round((W * 1.3) / (1.6 * u));
      for (let i = 0; i < n; i++) {
        const t = i / n,
          x = W * (-0.15 + t * 1.3 + 0.045 * Math.sin(t * (port ? 11 : 19) + s * 2)),
          y = H * (y0 - rise * t + 0.055 * Math.sin(t * (port ? 5 : 8) + s) + (fbm(t * 5, s, s, 3) - 0.5) * 0.12),
          h = H * tall * (0.45 + fbm(t * 60, s * 3, s, 3) * 0.95),
          k = a * ss(0.28, 0.75, fbm(t * 9, s * 5, s + 4, 3)) * (0.55 + 0.9 * fbm(t * 130, 2, s, 2));
        const g = X.createLinearGradient(0, y - h, 0, y + H * 0.018);
        g.addColorStop(0, css(high, 0));
        g.addColorStop(0.4, css(high, k * 0.4));
        g.addColorStop(0.8, css(low, k * 0.8));
        g.addColorStop(0.95, css(mix(low, "#ffffff", 0.35), k));
        g.addColorStop(1, css(low, 0));
        X.fillStyle = g;
        X.fillRect(x, y - h, 4.2 * u, h + H * 0.018);
      }
      X.restore();
    };
    curtain(0.5, -0.02, 0.4, "#2fb98a", "#5a4fc0", 3, 0.28);
    curtain(port ? 0.4 : 0.42, 0.12, 0.36, "#4fe0a0", "#8a5cd6", 8, 0.36);
    curtain(port ? 0.54 : 0.56, 0.06, 0.26, "#5fe6b8", "#3f8fd0", 14, 0.3);
    const L = port
      ? [
          [0.1, 0.13, 0.45],
          [0.5, 0.08, 0.4],
          [0.92, 0.17, 0.5],
        ]
      : [
          [0.05, 0.14, 0.18],
          [0.2, 0.09, 0.16],
          [0.4, 0.06, 0.2],
          [0.68, 0.11, 0.18],
          [0.84, 0.18, 0.2],
          [1, 0.12, 0.18],
        ];
    P.mountains(peaks(H * hz, L, 8, 0.02), {
      shade: "#132a54",
      lit: "#5fa3ae",
      haze: "#2f7488",
      hazeY: H * hz,
      depth: H * 0.2,
      s: 4,
      n: 9000,
    });
    P.forest(() => H * (hz + 0.004), { h: 32, c: "#123049", gap: 7, s: 3 });
    const y0 = H * hz;
    mirror(y0, [
      [0, "#2f7f8c", 0.12],
      [0.5, "#154468", 0.6],
      [1, "#0c2247", 0.8],
    ]);
    X.save();
    X.beginPath();
    X.rect(0, y0, W, H);
    X.clip();
    for (let i = 0; i < 2400; i++) {
      const z = Math.pow(R(), 1.5);
      dab(
        R() * W,
        y0 + z * H * 0.26,
        rr(16, 60) * u * (0.4 + z),
        rr(0.8, 2.2) * u * (0.5 + z),
        0,
        pick(["#8fe8cc", "#5fb8c0", "#123a60", "#7a8fd0"]),
        0.24 * (1 - z * 0.5),
      );
    }
    X.restore();
    const f = ridge(H * (port ? 0.85 : 0.85), H * 0.045, 1.8, 41, 3);
    P.snow(f, { y0: H * 0.8, y1: H, top: "#a9d6de", bot: "#5f8fb8", shade: "#5a8ab4", lit: "#d9f6ec", s: 6 });
    const pn = {
      dark: "#0c2338",
      mid: "#1a4054",
      light: "#3f7a80",
      trunk: "#12182c",
      snow: "#dff5f0",
      snowShade: "#6fa3c0",
    };
    (port
      ? [
          [0.03, 0.91, 0.4],
          [0.18, 0.925, 0.2],
          [0.98, 0.93, 0.44],
          [0.83, 0.9, 0.2],
        ]
      : [
          [0.015, 0.94, 0.5],
          [0.085, 0.93, 0.34],
          [0.15, 0.91, 0.2],
          [0.985, 0.95, 0.54],
          [0.915, 0.94, 0.36],
          [0.855, 0.91, 0.22],
          [0.62, 0.885, 0.12],
          [0.65, 0.895, 0.16],
        ]
    ).forEach(([x, y, h]) => P.pine(W * x, H * y, H * h, pn));
    P.finish({ k: 1.8 });
    const tx = W * (port ? 0.55 : 0.205),
      ty = H * (port ? 0.925 : 0.935),
      ts = H * (port ? 0.085 : 0.135);
    for (let i = 0; i < 70; i++)
      dab(tx + rr(-1.3, 1.3) * ts, ty + rr(-0.02, 0.2) * ts, rr(0.1, 0.3) * ts, 0.025 * ts, 0, "#ffc98a", 0.14);
    tent(tx, ty, ts);
    for (let i = 0; i < (port ? 22 : 50); i++) {
      const x = R() * W,
        y = Math.pow(R(), 1.2) * H * 0.42;
      glow(x, y, rr(4, 9) * u, "#dff4ff", 0.35);
      dab(x, y, 1.6 * u, 1.6 * u, 0, "#fff", 1);
    }
    P.after({ v: 0.32 });
  },
  lavender() {
    const hz = port ? 0.55 : 0.56,
      P = Painted;
    P.sky([
      [0, "#8fb4dc"],
      [0.22, "#bccfe8"],
      [0.42, "#f3dfe2"],
      [0.56, "#ffe2c4"],
      [1, "#ffe2c4"],
    ]);
    P.wisps(H * 0.14, port ? 3 : 5, "#fff6f0", 0.6);
    P.wisps(H * 0.34, 5, "#ffe9dc", 0.8);
    glow(W * (port ? 0.3 : 0.36), H * (hz - 0.05), H * 0.6, "#fff0c0", 0.6);
    P.cloud(W * (port ? 0.95 : 0.82), H * (hz - 0.13), W * (port ? 0.8 : 0.34), H * 0.13, {
      shade: "#b4b6dc",
      mid: "#e6d3e4",
      lit: "#fff0e4",
      hi: "#ffffff",
      a: 0.85,
    });
    P.mountains(
      peaks(
        H * (hz + 0.02),
        port
          ? [
              [0.2, 0.08, 0.5],
              [0.8, 0.1, 0.5],
            ]
          : [
              [0.12, 0.09, 0.24],
              [0.4, 0.05, 0.22],
              [0.66, 0.07, 0.22],
              [0.9, 0.11, 0.24],
            ],
        12,
        0.015,
      ),
      { shade: "#9a9fd0", lit: "#f0d8e0", haze: "#f3dcda", hazeY: H * (hz + 0.02), depth: H * 0.16, s: 5, n: 7000 },
    );
    const back = ridge(H * (hz + 0.02), H * 0.035, 2.2, 6, 3);
    P.grass(back, {
      y0: H * (hz - 0.01),
      y1: H * (hz + 0.12),
      pal: ["#a89a5c", "#cdb66c", "#e8d48c", "#fbeeb6"],
      n: 6000,
      s: 3,
      k: 0.55,
    });
    P.forest(ridge(H * (hz + 0.052), H * 0.02, 3, 18, 3), {
      h: 30,
      c: "#6f9077",
      lit: "#c9d69a",
      haze: "#f0e2cc",
      ha: 0.5,
      gap: 9,
      s: 4,
    });
    // the field: rows of lavender that meet at one point on the horizon
    const top = H * (hz + 0.075),
      vy = H * (hz - 0.01),
      vx = W * (port ? 0.42 : 0.46),
      gap = W * (port ? 0.26 : 0.115),
      far = (y) => (y - vy) / (H - vy);
    X.save();
    X.beginPath();
    X.rect(0, top, W, H);
    X.clip();
    X.fillStyle = vgrad(top, H, [
      [0, "#c9b98a"],
      [0.4, "#9aa266"],
      [1, "#5c7a50"],
    ]);
    X.fillRect(0, top, W, H);
    for (let i = 0; i < 5000; i++) {
      const y = lerp(top, H, Math.pow(R(), 1.4)),
        z = far(y);
      dab(R() * W, y, rr(6, 16) * u * (0.3 + z), rr(1.5, 4) * u * (0.4 + z), 0, jit(pick(["#b5b070", "#84985a", "#d6c48c", "#5f7f52"]), 8), 0.5);
    }
    const D = [];
    for (let k = -22; k <= 22; k++) {
      let y = top - 4 * u;
      while (y < H * 1.05) {
        const z = far(y),
          x = vx + (k + 0.5) * gap * z;
        if (x > -gap && x < W + gap) D.push([x, y, z]);
        y += Math.max(1.6 * u, 15 * u * z);
      }
    }
    D.sort((a, b) => a[1] - b[1]);
    for (const [x, y, z] of D) {
      const r = gap * 0.36 * z,
        n = Math.round(5 + z * 22),
        q = fbm(x / (200 * u), y / (70 * u), 8, 3);
      dab(x, y + r * 0.22, r * 1.06, r * 0.4, 0, mix("#4c4488", "#8f7cb8", 0.7 - z * 0.7), 0.75);
      for (let i = 0; i < n; i++) {
        const a = rr(-1, 1),
          up = rr(0, 1) * Math.sqrt(1 - a * a * 0.8),
          v = cl(up * 0.7 - a * 0.28 + (q - 0.5) * 1.1 + rr(-0.12, 0.2));
        dab(
          x + a * r,
          y - up * r * 0.72,
          Math.max(1.2 * u, r * 0.075),
          Math.max(1.6 * u, r * 0.2),
          a * 0.5,
          jit(
            mix(
              ramp(
                [
                  [0, "#57489c"],
                  [0.4, "#7c68c2"],
                  [0.72, "#a892e0"],
                  [1, "#e0cdf6"],
                ],
                v,
              ),
              "#e6cfe0",
              0.35 * (1 - z),
            ),
            7,
          ),
          0.92,
        );
      }
    }
    X.restore();
    const cypress = (x, y, h) => {
      const S = [];
      for (let i = 0; i < 22; i++) {
        const t = i / 21;
        S.push([x, y - h * (0.07 + t * 0.9), h * (0.008 + 0.075 * Math.pow(Math.sin(Math.PI * Math.pow(1 - t, 0.7) * 0.8), 1.1))]);
      }
      P.leaves(S, h * 0.4, { pal: ["#2b4a44", "#40685a", "#6b8f62", "#b9c683"] });
    };
    const hx = W * (port ? 0.76 : 0.78),
      hy = H * (hz + (port ? 0.085 : 0.095)),
      hs = H * (port ? 0.068 : 0.11);
    for (const [a, h] of [
      [-0.95, 0.13],
      [-1.2, 0.17],
      [1.15, 0.19],
      [1.42, 0.14],
    ])
      cypress(hx + a * hs, hy + 4 * u, H * h * (port ? 0.75 : 1));
    P.house(hx, hy, hs, {
      wall: "#f6dfb8",
      dark: "#b98a78",
      brick: "#d9a888",
      roof: "#b5603f",
      roofL: "#d9835a",
      win: "#8fb0c0",
      door: "#5f86a8",
    });
    meta.lights.length = 0; // it's daytime, so its windows don't flicker
    P.bush(hx - hs * 0.2, hy + hs * 0.1, hs * 1.9, hs * 0.24, { pal: ["#4a6f54", "#6f9660", "#a9c078", "#f0d8c0"] });
    (port
      ? [
          [0.05, 0.1, 0.13],
          [0.13, 0.095, 0.09],
        ]
      : [
          [0.05, 0.11, 0.22],
          [0.085, 0.105, 0.16],
          [0.2, 0.09, 0.1],
        ]
    ).forEach(([x, y, h]) => cypress(W * x, H * (hz + y), H * h));
    P.finish({ k: 2 });
    // a few crisp stems close up
    for (let i = 0; i < (port ? 60 : 130); i++) {
      const x = R() * W,
        e = Math.pow(Math.abs(x / W - 0.5) * 2, 1.2),
        h = rr(50, 130) * u * (0.45 + e * 0.9),
        y = H + 12 * u,
        b = rr(-18, 18) * u;
      X.strokeStyle = css(pick(["#5f8558", "#7f9f62", "#48704f"]));
      X.lineWidth = 2.2 * u;
      X.beginPath();
      X.moveTo(x, y);
      X.quadraticCurveTo(x, y - h * 0.5, x + b, y - h);
      X.stroke();
      for (let k = 0; k < 22; k++) {
        const t = k / 22;
        dab(
          x + b * (1 - t * 0.25) + rr(-1, 1) * 5 * u * (0.4 + t * 0.7),
          y - h - 10 * u + t * 44 * u,
          3.6 * u,
          4.4 * u,
          rr(-0.5, 0.5),
          jit(pick(["#8d76d0", "#b49ee8", "#6a56b0", "#dccbf6"]), 6),
          0.96,
        );
      }
    }
    P.after({ v: 0.12 });
  },
  lanterns() {
    const hz = port ? 0.64 : 0.66,
      P = Painted;
    P.sky([
      [0, "#1c1c4c"],
      [0.25, "#3c2f70"],
      [0.45, "#7d4a86"],
      [0.58, "#d9747c"],
      [0.67, "#ffb27a"],
      [1, "#ffb27a"],
    ]);
    P.wisps(H * 0.38, 5, "#a85c92", 0.6);
    P.wisps(H * 0.54, 5, "#ffc09a", 0.7);
    for (let i = 0; i < (port ? 160 : 340); i++) {
      const y = Math.pow(R(), 1.3) * H * 0.42,
        s = Math.pow(R(), 5) * 2 + 0.8;
      dab(R() * W, y, s * u, s * u, 0, "#ffeedd", rr(0.3, 0.9) * (1 - y / (H * 0.5)));
    }
    glow(W * 0.5, H * hz, W * (port ? 0.7 : 0.4), "#ffd08c", 0.6);
    P.mountains(
      peaks(
        H * hz,
        port
          ? [
              [0.1, 0.14, 0.5],
              [0.9, 0.16, 0.5],
            ]
          : [
              [0.04, 0.17, 0.22],
              [0.2, 0.1, 0.18],
              [0.36, 0.05, 0.16],
              [0.72, 0.07, 0.18],
              [0.86, 0.13, 0.18],
              [1, 0.18, 0.2],
            ],
        21,
        0.02,
      ),
      { shade: "#54407c", lit: "#d98a94", haze: "#eb9c8c", hazeY: H * hz, depth: H * 0.2, s: 6, n: 8000 },
    );
    P.forest(() => H * (hz + 0.004), { h: 24, c: "#4a3564", gap: 7, s: 5 });
    const y0 = H * hz;
    mirror(y0, [
      [0, "#e08a80", 0.1],
      [0.5, "#5a3a78", 0.4],
      [1, "#201d4c", 0.8],
    ]);
    X.save();
    X.beginPath();
    X.rect(0, y0, W, H);
    X.clip();
    for (let i = 0; i < 2800; i++) {
      const z = Math.pow(R(), 1.5);
      dab(
        R() * W,
        y0 + z * (H - y0),
        rr(16, 60) * u * (0.4 + z),
        rr(0.8, 2.4) * u * (0.5 + z),
        0,
        pick(["#ffc09a", "#b8688c", "#3a2c68", "#f09a8c"]),
        0.26 * (1 - z * 0.55),
      );
    }
    X.restore();
    // where the lanterns go: they rise from the far shore and spread out
    const A = [];
    for (let i = 0; i < (port ? 44 : 84); i++) {
      const t = Math.pow(R(), 0.8),
        side = R() < 0.5 ? -1 : 1,
        x = 0.5 + side * (0.06 + t * rr(0.1, 0.46)),
        y = hz - 0.03 - t * rr(0.1, 0.56);
      // the middle is where the event's name goes, so only small ones there
      const mid = Math.abs(x - 0.5) < (port ? 0.3 : 0.24) && y < hz - 0.12;
      A.push([x, y, (mid ? rr(6, 10) : 9 + t * rr(6, 26)) * u]);
    }
    A.sort((a, b) => a[2] - b[2]);
    for (const [x, y, s] of A) {
      const b = 2 * y0 - H * y;
      if (b < H * 0.97)
        for (let k = 0; k < 8; k++)
          dab(W * x + rr(-0.5, 0.5) * s, b + (k - 4) * s * 0.42, s * rr(0.5, 1.1), s * 0.11, 0, "#ffc46c", 0.4);
    }
    const big = port
      ? [
          [0.13, 0.14, 62],
          [0.88, 0.22, 78],
          [0.07, 0.42, 52],
          [0.9, 0.47, 46],
          [0.86, 0.045, 36],
        ]
      : [
          [0.07, 0.26, 92],
          [0.17, 0.1, 58],
          [0.2, 0.45, 48],
          [0.93, 0.17, 100],
          [0.83, 0.36, 62],
          [0.965, 0.5, 50],
          [0.75, 0.09, 44],
        ];
    for (const [x, , s] of big)
      for (let k = 0; k < 26; k++) {
        const t = k / 26;
        dab(
          W * x + rr(-0.5, 0.5) * s * u * (0.6 + t * 0.6),
          y0 + H * (0.04 + t * 0.24),
          s * u * rr(0.2, 0.6),
          3 * u * (0.5 + t),
          0,
          pick(["#ffb45c", "#ffd98c"]),
          0.26 * (1 - t * 0.5),
        );
      }
    // the near bank and a small wooden dock
    const g = ridge(H * 0.945, H * 0.04, 1.8, 33, 3);
    P.grass((x) => g(x) + Math.sin((x / W) * Math.PI) * H * 0.05, {
      y0: H * 0.9,
      y1: H,
      pal: ["#141238", "#231c4c", "#3f2f64", "#8c5a78"],
      n: 6000,
      s: 4,
    });
    const reeds = (x0, n, w) => {
      for (let i = 0; i < n; i++) {
        const x = W * x0 + rr(-1, 1) * w * u,
          h = rr(90, 230) * u * (port ? 0.8 : 1),
          b = rr(-26, 26) * u;
        X.strokeStyle = css(pick(["#1a1640", "#2a2150", "#3c2c5c"]));
        X.lineWidth = rr(2.4, 5) * u;
        X.lineCap = "round";
        X.beginPath();
        X.moveTo(x, H + 8);
        X.quadraticCurveTo(x, H - h * 0.6, x + b, H - h);
        X.stroke();
        if (R() < 0.3) dab(x + b, H - h, 5 * u, 17 * u, b / (140 * u), "#4a2f4c", 1);
      }
    };
    reeds(0.02, port ? 16 : 26, port ? 80 : 120);
    reeds(0.98, port ? 18 : 30, port ? 90 : 140);
    P.finish({ k: 2 });
    for (const [x, y, s] of A) {
      lantern(W * x, H * y, s);
      if (R() < 0.45) meta.lights.push([x, y, (s * 1.3) / H]);
    }
    for (const [x, y, s] of big) floating(W * x, H * y, s * u * 2.9, s * u * 2.9, (a, b) => lantern(a, b, s * u));
    P.after({ v: 0.3 });
  },
});

// ---------- cut paper
/** Tries random x, y until one is clear of the middle, where the words go. */
const edgeSpot = (y0, y1, w) => {
  for (let i = 0; i < 60; i++) {
    const x = R(),
      y = rr(y0, y1);
    if (Math.abs(x - 0.5) > w) return [x, y];
  }
  return [R() < 0.5 ? 0.06 : 0.94, rr(y0, y1)];
};
const rectP = (x, y, w, h, r = 0) => {
  const p = P2();
  p.roundRect(x, y, w, h, r);
  return p;
};
const ellP = (x, y, a, b) => {
  const p = P2();
  p.ellipse(x, y, a, b, 0, 0, 6.2832);
  return p;
};
const gift = (x, y, w, h, c, rb) => {
  sheet(rectP(x - w / 2, y - h, w, h, w * 0.03), c, { d: 0.7 });
  sheet(rectP(x - w * 0.08, y - h, w * 0.16, h), rb, { d: 0.25 });
  sheet(rectP(x - w * 0.55, y - h * 1.02, w * 1.1, h * 0.24, w * 0.03), mix(c, "#ffffff", 0.18), { d: 0.5 });
  sheet(rectP(x - w * 0.085, y - h * 1.02, w * 0.17, h * 0.24), rb, { d: 0.2 });
  for (const s of [-1, 1]) {
    const p = P2(),
      q = (a, b) => [x + s * a * w, y - h * 1.02 - b * w];
    p.moveTo(...q(0, 0));
    p.bezierCurveTo(...q(0.08, 0.32), ...q(0.4, 0.36), ...q(0.36, 0.14));
    p.bezierCurveTo(...q(0.33, 0.0), ...q(0.12, -0.02), ...q(0, 0));
    sheet(p, rb, { d: 0.4 });
    const k = P2();
    k.moveTo(...q(0.08, 0.05));
    k.bezierCurveTo(...q(0.12, 0.2), ...q(0.29, 0.25), ...q(0.28, 0.14));
    k.bezierCurveTo(...q(0.26, 0.06), ...q(0.14, 0.04), ...q(0.08, 0.05));
    X.fillStyle = css(mix(rb, "#3a2048", 0.28));
    X.fill(k);
  }
  sheet(rectP(x - w * 0.06, y - h * 1.02 - w * 0.09, w * 0.12, w * 0.11, w * 0.04), rb, { d: 0.3 });
};
/** A round party balloon on a string. */
const partyBalloon = (x, y, r, c) => {
  X.strokeStyle = "rgba(120,96,110,.7)";
  X.lineWidth = 1.8 * u;
  X.beginPath();
  X.moveTo(x, y + r * 1.2);
  X.bezierCurveTo(x - r * 0.35, y + r * 1.9, x + r * 0.35, y + r * 2.4, x, y + r * 3.1);
  X.stroke();
  const t = P2();
  t.moveTo(x, y + r * 1.1);
  t.lineTo(x + r * 0.16, y + r * 1.32);
  t.lineTo(x - r * 0.16, y + r * 1.32);
  t.closePath();
  sheet(t, mix(c, "#5a2048", 0.2), { d: 0.25 });
  const p = P2();
  p.moveTo(x, y + r * 1.18);
  p.bezierCurveTo(x - r * 0.6, y + r * 0.95, x - r, y + r * 0.4, x - r, y - r * 0.1);
  p.bezierCurveTo(x - r, y - r * 1.36, x + r, y - r * 1.36, x + r, y - r * 0.1);
  p.bezierCurveTo(x + r, y + r * 0.4, x + r * 0.6, y + r * 0.95, x, y + r * 1.18);
  p.closePath();
  sheet(p, [mix(c, "#ffffff", 0.16), mix(c, "#5a2048", 0.16)], { d: 0.6, y0: y - r, y1: y + r * 1.2 });
  const s = P2();
  s.ellipse(x - r * 0.48, y - r * 0.42, r * 0.13, r * 0.28, 0.45, 0, 7);
  X.fillStyle = "rgba(255,255,255,.55)";
  X.fill(s);
};
const balloonFloat = (x, y, r, c) => floating(x, y + r * 0.95, r * 2.7, r * 4.7, (a, b) => partyBalloon(a, b - r * 0.95, r, c));
/** Flags along a string from one point to another, in fractions of the picture. */
const bunting = (x0, y0, x1, y1, sag, n, cs, size) => {
  const P = (t) => [
    W * lerp(x0, x1, t),
    H * ((1 - t) ** 2 * y0 + 2 * t * (1 - t) * ((y0 + y1) / 2 + sag) + t * t * y1),
  ];
  for (let i = 0; i < n; i++) {
    const [a, b] = P((i + 0.06) / n),
      [c, d] = P((i + 0.94) / n),
      m = Math.atan2(d - b, c - a),
      p = P2();
    p.moveTo(a, b);
    p.lineTo(c, d);
    p.lineTo((a + c) / 2 - Math.sin(m) * size, (b + d) / 2 + Math.cos(m) * size);
    p.closePath();
    sheet(p, cs[i % cs.length], { d: 0.5 });
    X.save();
    X.clip(p);
    if (i % 3 === 1)
      for (let k = 0; k < 9; k++) {
        X.fillStyle = "rgba(255,255,255,.75)";
        X.beginPath();
        X.arc(a + (c - a) * rr(0.15, 0.85), b + size * rr(0.08, 0.7), size * 0.045, 0, 7);
        X.fill();
      }
    else if (i % 3 === 2) {
      X.strokeStyle = "rgba(255,255,255,.6)";
      X.lineWidth = size * 0.06;
      for (let k = 1; k < 5; k++) {
        X.beginPath();
        X.moveTo(a, b + size * 0.2 * k);
        X.lineTo(c, d + size * 0.2 * k);
        X.stroke();
      }
    }
    X.restore();
  }
  X.strokeStyle = "#fffaf0";
  X.lineWidth = 4 * u;
  X.beginPath();
  for (let i = 0; i <= 40; i++) X[i ? "lineTo" : "moveTo"](...P(i / 40));
  X.stroke();
};
const cake = (x, y, s) => {
  sheet(ellP(x, y - s * 0.02, s * 0.66, s * 0.055), "#fffaf2", { d: 0.7 });
  const tiers = [
    [1, 0.34, "#f7a9a8", "#fff6ea"],
    [0.72, 0.3, "#fbe0a8", "#f2818c"],
    [0.46, 0.26, "#a9dccf", "#fff6ea"],
  ];
  let b = y - s * 0.03;
  tiers.forEach(([w, h, c, ice], k) => {
    const L = x - (w * s) / 2,
      T = b - h * s;
    sheet(rectP(L, T, w * s, h * s, s * 0.025), [mix(c, "#ffffff", 0.12), mix(c, "#a04060", 0.12)], {
      d: 0.7,
      y0: T,
      y1: b,
    });
    // icing runs down from the top edge
    const p = P2(),
      n = 9 - k * 2,
      e = (w * s + s * 0.04) / n;
    p.moveTo(L - s * 0.02, T - s * 0.025);
    p.lineTo(L + w * s + s * 0.02, T - s * 0.025);
    for (let i = n; i > 0; i--) {
      const xx = L - s * 0.02 + e * i,
        dr = s * (0.06 + ((i * 7) % 5) * 0.016);
      p.lineTo(xx, T + s * 0.02);
      p.bezierCurveTo(xx, T + dr * 1.5, xx - e, T + dr * 1.5, xx - e, T + s * 0.02);
    }
    p.closePath();
    sheet(p, ice, { d: 0.4 });
    for (let i = 0; i < 8 - k * 2; i++) {
      const q = P2();
      circ(q, L + ((i + 0.5) / (8 - k * 2)) * w * s, b - s * 0.035, s * 0.026);
      sheet(q, ["#fff6ea", "#f2818c", "#f7c65c"][k], { d: 0.25 });
    }
    b = T - s * 0.02;
  });
  for (let i = 0; i < 5; i++) {
    const a = x + (i - 2) * s * 0.088,
      h = s * (i % 2 ? 0.2 : 0.16),
      f = b - h;
    sheet(rectP(a - s * 0.014, f, s * 0.028, h, s * 0.01), ["#8d7fc4", "#f2818c", "#f7c65c", "#58b0a8", "#f39a6e"][i], {
      d: 0.25,
    });
    const p = P2();
    p.moveTo(a, f - s * 0.1);
    p.bezierCurveTo(a + s * 0.05, f - s * 0.03, a + s * 0.02, f, a, f);
    p.bezierCurveTo(a - s * 0.02, f, a - s * 0.05, f - s * 0.03, a, f - s * 0.1);
    glow(a, f - s * 0.04, s * 0.16, "#ffc860", 0.5, "source-over");
    sheet(p, "#ffb83f", { d: 0.15 });
    meta.lights.push([a / W, (f - s * 0.04) / H, (s * 0.15) / H]);
  }
};
const cupcake = (x, y, s, c, ice) => {
  const p = P2();
  p.moveTo(x - s * 0.42, y - s * 0.5);
  p.lineTo(x + s * 0.42, y - s * 0.5);
  p.lineTo(x + s * 0.3, y);
  p.lineTo(x - s * 0.3, y);
  p.closePath();
  sheet(p, c, { d: 0.5 });
  [
    [0.5, 0.52],
    [0.37, 0.72],
    [0.22, 0.9],
  ].forEach(([w, h], i) =>
    sheet(rectP(x - w * s, y - s * h - s * 0.13, 2 * w * s, s * 0.26, s * 0.13), mix(ice, "#ffffff", i * 0.18), { d: 0.35 }),
  );
  const q = P2();
  circ(q, x, y - s * 1.1, s * 0.1);
  sheet(q, "#e0525f", { d: 0.3 });
};
const planet = (x, y, r, c, o = {}) => {
  const ring = (front) => {
    if (!o.ring) return;
    const p = P2();
    const m = new DOMMatrix().translateSelf(x, y).rotateSelf(o.tilt ?? -18);
    const d = front
      ? `M${-r * 1.75},0 A${r * 1.75},${r * 0.5} 0 0 0 ${r * 1.75},0 L${r * 1.3},0 A${r * 1.3},${r * 0.3} 0 0 1 ${-r * 1.3},0Z`
      : `M${-r * 1.75},0 A${r * 1.75},${r * 0.5} 0 0 1 ${r * 1.75},0 L${r * 1.3},0 A${r * 1.3},${r * 0.3} 0 0 0 ${-r * 1.3},0Z`;
    p.addPath(new Path2D(d), m);
    sheet(p, o.ring, { d: front ? 0.6 : 0.3 });
  };
  ring(false);
  const p = P2();
  circ(p, x, y, r);
  sheet(p, c[0], { d: 0.9 });
  X.save();
  X.clip(p);
  if (o.craters)
    for (const [a, b, k] of o.craters) {
      const q = P2();
      circ(q, x + a * r, y + b * r, k * r);
      sheet(q, c[1], { d: 0.25 });
    }
  else
    for (const [b, h, k, s] of [
      [-0.62, 0.16, 1, 1],
      [-0.2, 0.26, 2, 4],
      [0.34, 0.18, 1, 7],
      [0.68, 0.2, 2, 9],
    ]) {
      const q = P2(),
        f = (a, d) => y + (b + d) * r + Math.sin((a / r) * 2.2 + s) * r * 0.05;
      q.moveTo(x - r * 1.1, f(-r * 1.1, 0));
      for (let a = -r * 1.1; a <= r * 1.1; a += r * 0.08) q.lineTo(x + a, f(a, 0));
      for (let a = r * 1.1; a >= -r * 1.1; a -= r * 0.08) q.lineTo(x + a, f(a * 1.4, h));
      q.closePath();
      sheet(q, c[k] || c[1], { d: 0.25 });
    }
  const g = X.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.3, x, y, r * 1.05);
  g.addColorStop(0, "rgba(255,255,255,.16)");
  g.addColorStop(0.6, "rgba(20,14,60,0)");
  g.addColorStop(1, "rgba(20,14,60,.34)");
  X.fillStyle = g;
  X.fillRect(x - r, y - r, 2 * r, 2 * r);
  X.restore();
  ring(true);
};
const rocket = (x, y, s) => {
  // drawn pointing up in a 100-unit box, then turned
  const m = new DOMMatrix().translateSelf(x, y).rotateSelf(32).scaleSelf(s / 100).translateSelf(-50, -52);
  const q = (d, c, k = 0.45) => {
    const p = P2();
    p.addPath(new Path2D(d), m);
    sheet(p, c, { d: k });
  };
  q("M36,84 C34,98 42,104 50,122 C58,104 66,98 64,84Z", "#f39a4e", 0.3);
  q("M42,84 C41,94 46,98 50,109 C54,98 59,94 58,84Z", "#ffe08a", 0.2);
  q("M32,52 C18,60 14,74 16,90 C22,82 28,80 36,80Z", "#e2596a");
  q("M68,52 C82,60 86,74 84,90 C78,82 72,80 64,80Z", "#e2596a");
  q("M50,-4 C70,14 76,50 66,84 L34,84 C24,50 30,14 50,-4Z", "#fff8ee", 0.6);
  q("M50,-4 C59,4 65,14 68,27 L32,27 C35,14 41,4 50,-4Z", "#e2596a", 0.3);
  q(oval(50, 45, 11), "#f7c65c", 0.35);
  q(oval(50, 45, 7.4), "#7fd0dc", 0.2);
  q("M46,66 C46,62 54,62 54,66 L54,90 L46,90Z", "#c9455a", 0.35);
};
Object.assign(PaperScenes, {
  party() {
    X.fillStyle = vgrad(0, H, [
      [0, "#fdf6e6"],
      [1, "#fbeede"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.45);
    lightbox(4, "#e4f1ea", "#86c5bd", 61, { y: 0.44 });
    const C = ["#f2818c", "#f7c65c", "#58b0a8", "#fff6ea", "#8d7fc4", "#f39a6e"];
    rs(17);
    for (let i = 0; i < (port ? 46 : 100); i++) {
      const [x, y] = edgeSpot(0.02, 0.84, port ? 0.36 : 0.3);
      X.save();
      X.translate(W * x, H * y);
      X.rotate(R() * 6);
      const s = rr(6, 13) * u,
        p = P2();
      if (R() < 0.5) circ(p, 0, 0, s * 0.6);
      else p.roundRect(-s, -s * 0.3, 2 * s, s * 0.6, s * 0.1);
      sheet(p, pick(C), { d: 0.2, sa: 0.3 });
      X.restore();
    }
    // up out of the picture in the middle, so a list's title stays clear
    if (port) {
      bunting(-0.02, 0.045, 0.5, -0.09, 0.03, 5, C, 64 * u);
      bunting(0.5, -0.09, 1.02, 0.045, 0.03, 5, [...C].reverse(), 64 * u);
    } else {
      bunting(-0.02, 0.06, 0.5, -0.16, 0.09, 9, C, 88 * u);
      bunting(0.5, -0.16, 1.02, 0.06, 0.09, 9, [...C].reverse(), 88 * u);
    }
    // the table, with a cloth that hangs in scallops
    const ty = H * (port ? 0.885 : 0.86);
    sheet(rectP(-30, ty, W + 60, H), ["#f3a08f", "#dd7f7c"], { d: 1.1, up: 1, y0: ty, y1: H });
    const cloth = (y, dr, n, c) => {
      const p = P2(),
        e = (W + 40) / n;
      p.moveTo(-20, ty - 4 * u);
      p.lineTo(W + 20, ty - 4 * u);
      for (let i = n; i > 0; i--) {
        const x = -20 + e * i;
        p.lineTo(x, y);
        p.bezierCurveTo(x - e * 0.1, y + dr, x - e * 0.9, y + dr, x - e, y);
      }
      p.closePath();
      sheet(p, c, { d: 0.6 });
    };
    cloth(ty + H * 0.052, H * 0.04, port ? 7 : 15, "#fff6ea");
    cloth(ty + H * 0.026, H * 0.03, port ? 9 : 21, "#f7c65c");
    cloth(ty + H * 0.004, H * 0.02, port ? 11 : 27, "#fffaf2");
    const b = ty + H * 0.012;
    if (port) {
      cake(W * 0.32, b, H * 0.145);
      gift(W * 0.68, b, 120 * u, 110 * u, "#8d7fc4", "#f7c65c");
      gift(W * 0.89, b, 132 * u, 160 * u, "#58b0a8", "#fff6ea");
      gift(W * 0.775, b + 8 * u, 84 * u, 62 * u, "#f2818c", "#fff6ea");
    } else {
      cake(W * 0.17, b, H * 0.28);
      cupcake(W * 0.315, b, 74 * u, "#8d7fc4", "#fbd0cf");
      cupcake(W * 0.365, b, 62 * u, "#58b0a8", "#fff1cf");
      gift(W * 0.745, b, 150 * u, 130 * u, "#f2818c", "#fff6ea");
      gift(W * 0.925, b, 190 * u, 240 * u, "#58b0a8", "#f7c65c");
      gift(W * 0.835, b, 160 * u, 180 * u, "#8d7fc4", "#fbd0cf");
      gift(W * 0.8, b + 10 * u, 104 * u, 78 * u, "#f7c65c", "#f2818c");
      cupcake(W * 0.665, b, 66 * u, "#f39a6e", "#d8eee6");
    }
    (port
      ? [
          [0.1, 0.5, 46, 2],
          [0.2, 0.43, 40, 0],
          [0.92, 0.44, 50, 1],
          [0.82, 0.53, 40, 4],
        ]
      : [
          [0.045, 0.36, 66, 4],
          [0.115, 0.28, 56, 1],
          [0.885, 0.3, 60, 0],
          [0.955, 0.38, 68, 5],
          [0.825, 0.42, 46, 2],
        ]
    ).forEach(([x, y, r, c]) => balloonFloat(W * x, H * y, r * u, C[c]));
  },
  space() {
    X.fillStyle = vgrad(0, H, [
      [0, "#171c4a"],
      [0.6, "#2c2f6e"],
      [1, "#4a3f88"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.4);
    glow(W * 0.5, H * 0.46, H * 0.6, "#5a54b0", 0.45);
    rs(23);
    for (let i = 0; i < (port ? 46 : 90); i++) {
      const p = P2();
      circ(p, R() * W, R() * H * 0.8, rr(1.6, 4) * u);
      sheet(p, pick(["#fff6dc", "#d9d4ff", "#ffffff"]), { d: 0.15, sa: 0.3 });
    }
    lightbox(4, "#2f2f74", "#6f5cb0", 71, { y: 0.45 });
    for (const [x, y, r] of port
      ? [
          [0.12, 0.07, 15],
          [0.36, 0.035, 10],
          [0.93, 0.34, 13],
          [0.06, 0.36, 11],
          [0.62, 0.03, 12],
          [0.95, 0.07, 10],
        ]
      : [
          [0.27, 0.07, 17],
          [0.04, 0.46, 15],
          [0.73, 0.05, 14],
          [0.965, 0.56, 17],
          [0.21, 0.4, 11],
          [0.8, 0.44, 12],
          [0.5, 0.035, 12],
          [0.02, 0.06, 13],
        ]) {
      sheet(starP(W * x, H * y, r * u, 0.1), "#ffdf87", { d: 0.4 });
      glow(W * x, H * y, r * 3 * u, "#ffe39a", 0.3);
      meta.lights.push([x, y, (r * 2.2 * u) / H]);
    }
    if (port) {
      planet(W * 0.85, H * 0.205, H * 0.052, ["#f39a6e", "#f7bd84", "#e2745e"], { ring: "#ffe3b0" });
      planet(W * 0.1, H * 0.22, H * 0.036, ["#6fc6c0", "#93ddd0", "#4fa8ac"]);
      planet(W * 0.93, H * 0.5, H * 0.03, ["#f2a0b4", "#dd7f9c"], {
        craters: [
          [-0.3, -0.2, 0.24],
          [0.35, 0.3, 0.18],
          [0.2, -0.5, 0.14],
        ],
      });
    } else {
      planet(W * 0.89, H * 0.22, H * 0.11, ["#f39a6e", "#f7bd84", "#e2745e"], { ring: "#ffe3b0" });
      planet(W * 0.14, H * 0.17, H * 0.075, ["#6fc6c0", "#93ddd0", "#4fa8ac"]);
      planet(W * 0.9, H * 0.58, H * 0.05, ["#f2a0b4", "#dd7f9c"], {
        craters: [
          [-0.3, -0.2, 0.24],
          [0.35, 0.3, 0.18],
          [0.2, -0.5, 0.14],
        ],
      });
    }
    // the moon's ground, with a bear in a space helmet
    const hl = [
      ["#a79bd8", "#8577c0", port ? 0.81 : 0.78, 0.04],
      ["#c9c0ea", "#a599d4", port ? 0.86 : 0.85, 0.035],
      ["#ece6f8", "#c8bee6", port ? 0.925 : 0.925, 0.03],
    ];
    hl.forEach(([a, b, y, am], i) => {
      const f = ridge(H * y, H * am, 1.7 + i * 0.3, i * 11 + 4, 3);
      if (i === 2) {
        const s = H * (port ? 0.125 : 0.2),
          x = W * (port ? 0.13 : 0.1),
          y = f(x + s / 2) + H * 0.025;
        paperAnimal("bear", x, y, s, { a: "#fff6ea", b: "#e6dcf0", l: "#ffe9d0" });
        // its fur shows through the glass of the helmet
        const h = P2();
        circ(h, x + s * 0.5, y - s * 0.72, s * 0.4);
        X.save();
        X.fillStyle = "rgba(190,230,255,.28)";
        X.fill(h);
        X.strokeStyle = "#fffaf2";
        X.lineWidth = s * 0.035;
        X.stroke(h);
        X.strokeStyle = "rgba(255,255,255,.85)";
        X.lineCap = "round";
        X.lineWidth = s * 0.03;
        X.beginPath();
        X.arc(x + s * 0.5, y - s * 0.72, s * 0.32, 3.5, 4.3);
        X.stroke();
        X.restore();
        sheet(rectP(x + s * 0.22, y - s * 0.4, s * 0.56, s * 0.09, s * 0.045), "#f39a6e", { d: 0.35 });
        const p = starP(x + s * 0.5, y - s * 0.18, s * 0.085, 0.1);
        sheet(p, "#f7c65c", { d: 0.2 });
        // and a flag it planted
        const fx = W * (port ? 0.42 : 0.025),
          fy = f(fx) + H * 0.02,
          fh = H * (port ? 0.085 : 0.15);
        sheet(rectP(fx - 3 * u, fy - fh, 6 * u, fh, 3 * u), "#fffaf2", { d: 0.4 });
        const g = P2();
        g.moveTo(fx, fy - fh);
        g.quadraticCurveTo(fx + fh * 0.3, fy - fh * 1.08, fx + fh * 0.66, fy - fh * 0.95);
        g.lineTo(fx + fh * 0.66, fy - fh * 0.56);
        g.quadraticCurveTo(fx + fh * 0.3, fy - fh * 0.68, fx, fy - fh * 0.58);
        g.closePath();
        sheet(g, "#e2596a", { d: 0.5 });
        sheet(heartP(fx + fh * 0.33, fy - fh * 0.8, fh * 0.1), "#fff6ea", { d: 0.15 });
      }
      sheet(under(f), [a, b], { d: 1, up: 1, y0: f(W / 2) - 20 * u, y1: f(W / 2) + H * 0.14 });
      rs(60 + i);
      for (let k = 0; k < (port ? 4 : 9); k++) {
        const x = ((k + rr(0.15, 0.85)) / (port ? 4 : 9)) * W,
          r = rr(22, 46) * u * (0.7 + i * 0.25),
          y = f(x) + rr(30, 70) * u;
        sheet(ellP(x, y, r, r * 0.32), mix(b, "#6a5cae", 0.28), { d: 0.2 });
        X.fillStyle = css(mix(b, "#4a3f88", 0.45), 0.5);
        X.fill(ellP(x, y + r * 0.06, r * 0.8, r * 0.2));
      }
    });
    const s = H * (port ? 0.13 : 0.21);
    floating(W * (port ? 0.8 : 0.76), H * (port ? 0.665 : 0.6), s * 1.6, s * 1.6, (x, y) => rocket(x, y, s));
  },
  ocean() {
    X.fillStyle = vgrad(0, H, [
      [0, "#e2f6ee"],
      [0.5, "#b4e4e2"],
      [1, "#7cc8d4"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.4);
    // light coming down through the water
    X.save();
    X.globalCompositeOperation = "soft-light";
    for (const [a, w, k] of [
      [0.2, 0.1, 0.5],
      [0.38, 0.14, 0.7],
      [0.58, 0.1, 0.6],
      [0.76, 0.13, 0.5],
    ]) {
      const p = P2();
      p.moveTo(W * (0.5 + (a - 0.5) * 0.5), -10);
      p.lineTo(W * (0.5 + (a + w - 0.5) * 0.5), -10);
      p.lineTo(W * (a + w + (a - 0.5) * 0.4), H);
      p.lineTo(W * (a + (a - 0.5) * 0.4), H);
      p.closePath();
      X.fillStyle = vgrad(0, H * 0.8, [
        [0, "#ffffff", k],
        [1, "#ffffff", 0],
      ]);
      X.fill(p);
    }
    X.restore();
    lightbox(4, "#a3dcdc", "#2a7f9c", 83, { y: 0.45 });
    rs(37);
    const weed = (x, y, h, c, b) => {
      // a ribbon of seaweed that gets narrower as it sways up
      const p = P2(),
        w = h * 0.07,
        f = (t) => x + Math.sin(t * 5.2 + b) * h * 0.075 * (0.3 + t);
      p.moveTo(x - w, y);
      for (let t = 0; t <= 1.001; t += 0.04) p.lineTo(f(t) - w * (1 - t * t), y - h * t);
      for (let t = 1; t >= 0; t -= 0.04) p.lineTo(f(t) + w * (1 - t * t), y - h * t);
      p.closePath();
      sheet(p, c, { d: 0.5 });
    };
    const coral = (x, y, h, c) => {
      // branches that fork, cut from one sheet
      const p = P2();
      const limb = (a, b, t, l, w, d) => {
        const e = a + Math.cos(t) * l,
          g = b + Math.sin(t) * l,
          m = t + 1.5708;
        p.moveTo(a + Math.cos(m) * w, b + Math.sin(m) * w);
        p.lineTo(e + Math.cos(m) * w * 0.8, g + Math.sin(m) * w * 0.8);
        p.arc(e, g, w * 0.8, m, m - 3.1416, true);
        p.lineTo(a - Math.cos(m) * w, b - Math.sin(m) * w);
        p.closePath();
        if (d)
          for (const s of [-1, 0.15, 1.1]) limb(e, g, t + s * rr(0.35, 0.6), l * rr(0.62, 0.85), w * 0.78, d - 1);
      };
      limb(x, y, -1.5708 + rr(-0.15, 0.15), h * 0.34, h * 0.052, 2);
      sheet(p, c, { union: 1, d: 0.6 });
    };
    const fan = (x, y, r, c) => {
      const p = P2();
      for (let i = 0; i <= 24; i++) {
        const a = 3.1416 + (i / 24) * 3.1416,
          m = r * (i % 4 === 0 ? 0.92 : 1.02);
        p[i ? "lineTo" : "moveTo"](x + Math.cos(a) * m, y + Math.sin(a) * m);
      }
      p.quadraticCurveTo(x + r * 0.3, y + r * 0.2, x, y + r * 0.25);
      p.quadraticCurveTo(x - r * 0.3, y + r * 0.2, x - r, y);
      p.closePath();
      sheet(p, c, { d: 0.6 });
      X.strokeStyle = "rgba(255,255,255,.45)";
      X.lineWidth = 2.2 * u;
      for (let i = 1; i < 8; i++) {
        const a = 3.1416 + (i / 8) * 3.1416;
        X.beginPath();
        X.moveTo(x, y + r * 0.1);
        X.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
        X.stroke();
      }
    };
    for (let i = 0; i < (port ? 22 : 46); i++) {
      const [x, y] = edgeSpot(0.04, 0.76, port ? 0.34 : 0.28),
        r = rr(4, 15) * u,
        p = P2();
      circ(p, W * x, H * y, r);
      X.fillStyle = "rgba(255,255,255,.26)";
      X.fill(p);
      X.strokeStyle = "rgba(255,255,255,.8)";
      X.lineWidth = 1.8 * u;
      X.stroke(p);
      X.fillStyle = "rgba(255,255,255,.9)";
      X.fill(ellP(W * x - r * 0.35, H * y - r * 0.38, r * 0.2, r * 0.14));
    }
    const wx = W * (port ? 0.43 : 0.68),
      ws = H * (port ? 0.14 : 0.26);
    paperAnimal("whale", wx, H * (port ? 0.735 : 0.69), ws, { a: "#5a86b8", b: "#44709f", l: "#eaf3f4" });
    const K = ["#f2818c", "#f7a978", "#f7c65c", "#b78fd0", "#ff9f92"],
      G = ["#3f9a86", "#63b592", "#2c7f80", "#8fcb9a"];
    const beds = [
      ["#79bfc4", "#5aa6b4", port ? 0.8 : 0.79, 0.05],
      ["#f3dcb0", "#e4c08c", port ? 0.87 : 0.87, 0.04],
      ["#fbeac6", "#eccb98", port ? 0.94 : 0.94, 0.03],
    ];
    beds.forEach(([a, b, y, am], i) => {
      const f = ridge(H * y, H * am, 1.8 + i * 0.3, i * 13 + 9, 3);
      rs(90 + i);
      const n = port ? [6, 8, 6][i] : [11, 14, 9][i];
      for (let k = 0; k < n; k++) {
        const t = (k + rr(0.1, 0.9)) / n,
          x = W * t,
          e = Math.abs(t - 0.5) * 2,
          s = H * (port ? 0.07 : 0.1) * (0.45 + e * 1.15) * (0.75 + i * 0.22),
          yy = f(x) + 12 * u;
        if (i === 0) weed(x, yy, s * 1.5, mix(pick(G), "#5aa6b4", 0.45), k);
        else if (k % 3 === 0) weed(x, yy, s * 1.7, pick(G), k * 2);
        else if (k % 3 === 1) coral(x, yy, s * 1.1, pick(K));
        else fan(x, yy - s * 0.12, s * 0.42, pick(K));
      }
      sheet(under(f), [a, b], { d: 1, up: 1, y0: f(W / 2) - 20 * u, y1: f(W / 2) + H * 0.12 });
    });
    // tall weeds at the edges
    for (const [x, h, c] of port
      ? [
          [0.02, 0.32, 0],
          [0.1, 0.23, 1],
          [0.98, 0.36, 2],
          [0.9, 0.25, 0],
        ]
      : [
          [0.012, 0.58, 0],
          [0.045, 0.44, 1],
          [0.08, 0.3, 3],
          [0.99, 0.6, 2],
          [0.957, 0.46, 0],
          [0.922, 0.32, 1],
        ])
      weed(W * x, H * 1.02, H * h, G[c], x * 30);
    for (const [x, y, r, c] of port
      ? [
          [0.28, 0.965, 26, "#f08a5f"],
          [0.72, 0.975, 20, "#f7c65c"],
        ]
      : [
          [0.22, 0.965, 30, "#f08a5f"],
          [0.7, 0.972, 26, "#f2818c"],
          [0.52, 0.985, 20, "#f7c65c"],
        ])
      sheet(starP(W * x, H * y, r * u, rr(0, 1), 0.55), c, { d: 0.35 });
    // the swimmers, cut out so they bob
    const swim = (kind, x, y, s, c, flip, w = 1.06) =>
      floating(W * x, H * y, s * (w + 0.3), s * 1.4, (a, b) =>
        paperAnimal(kind, a + (flip ? 1 : -1) * s * w * 0.5, b + s * 0.5, s, c, flip),
      );
    const O = { a: "#f4915c", b: "#e2743f", l: "#fff6ea" },
      Y = { a: "#f7cf62", b: "#e8a940", l: "#fff8e2" },
      V = { a: "#a78ed6", b: "#8a70bf", l: "#ece2fa" },
      T = { a: "#8fcb9a", b: "#4f9a80", shell: "#79b88f" };
    if (port) {
      swim("fish", 0.15, 0.2, H * 0.062, O, false);
      swim("fish", 0.2, 0.04, H * 0.04, Y, false);
      swim("turtle", 0.82, 0.195, H * 0.075, T, true, 1.34);
      swim("fish", 0.9, 0.46, H * 0.05, V, true);
      swim("fish", 0.12, 0.56, H * 0.046, Y, false);
    } else {
      swim("fish", 0.1, 0.22, H * 0.125, O, false);
      swim("fish", 0.195, 0.11, H * 0.075, Y, false);
      swim("fish", 0.2, 0.37, H * 0.062, V, false);
      swim("turtle", 0.86, 0.2, H * 0.155, T, true, 1.34);
      swim("fish", 0.93, 0.47, H * 0.08, V, true);
      swim("fish", 0.75, 0.1, H * 0.06, Y, true);
    }
  },
  city() {
    X.fillStyle = vgrad(0, H * 0.85, [
      [0, "#262a62"],
      [0.35, "#4e3f86"],
      [0.62, "#a85c90"],
      [0.82, "#f0907e"],
      [1, "#ffc78e"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.45);
    rs(44);
    for (let i = 0; i < (port ? 40 : 84); i++) {
      const y = Math.pow(R(), 1.3) * 0.42,
        p = P2();
      circ(p, R() * W, y * H, rr(1.4, 3.4) * u);
      sheet(p, "#fff2dc", { d: 0.12, sa: 0.3 });
    }
    const mx = W * (port ? 0.82 : 0.79),
      my = H * (port ? 0.205 : 0.22);
    glow(mx, my, H * 0.3, "#ffdcae", 0.5);
    for (const [k, c] of [
      [1.5, "#6a5098"],
      [1.22, "#a878ac"],
      [1, "#fff0cf"],
    ]) {
      const m = P2();
      circ(m, mx, my, H * (port ? 0.044 : 0.085) * k);
      sheet(m, c, { d: 0.6 });
    }
    for (const [x, y, w, h, s, c] of port
      ? [
          [0.12, 0.27, 0.5, 0.055, 3, "#7a5a9c"],
          [1.02, 0.46, 0.5, 0.055, 4, "#b56a94"],
        ]
      : [
          [0.12, 0.24, 0.24, 0.1, 3, "#6d5498"],
          [0.95, 0.42, 0.22, 0.09, 4, "#a8628f"],
          [0.3, 0.46, 0.16, 0.06, 9, "#b86c92"],
        ])
      sheet(pcloud(W * x, H * y, W * w, H * h, s), [mix(c, "#ffffff", 0.12), c], {
        union: 1,
        d: 0.8,
        y0: H * (y - h),
        y1: H * y,
      });
    const lit = [];
    const row = (base, h0, h1, w0, w1, c, win, seed, dens) => {
      rs(seed);
      let x = -rr(10, 60) * u;
      while (x < W + 20) {
        const w = rr(w0, w1) * u,
          m = (x + w / 2) / W,
          // lower in the middle, so the buildings frame the words
          h = H * lerp(h0, h1, cl(Math.pow(Math.abs(m - 0.5) * 2, 1.3) * 0.75 + R() * 0.4)),
          y = H * base - h,
          p = P2(),
          k = (R() * 6) | 0;
        p.rect(x, y, w, H);
        if (k === 1) {
          p.rect(x + w * 0.18, y - h * 0.09, w * 0.64, h * 0.1);
          p.rect(x + w * 0.34, y - h * 0.17, w * 0.32, h * 0.1);
        } else if (k === 2) {
          p.moveTo(x, y + 1);
          p.lineTo(x + w / 2, y - w * 0.55);
          p.lineTo(x + w, y + 1);
          p.closePath();
        } else if (k === 3) {
          p.moveTo(x + w * 0.9, y + 1);
          p.arc(x + w / 2, y + 1, w * 0.4, 0, 3.1416, true);
          p.closePath();
        } else if (k === 4) {
          p.rect(x + w * 0.3, y - h * 0.05, w * 0.4, h * 0.06);
          p.rect(x + w * 0.47, y - h * 0.24, w * 0.06, h * 0.24);
        } else if (k === 5) {
          p.moveTo(x, y + 1);
          p.lineTo(x, y - w * 0.32);
          p.lineTo(x + w, y + 1);
          p.closePath();
        }
        const col = jit(c, 5);
        sheet(p, [mix(col, "#ffffff", 0.06), mix(col, "#14153c", 0.22)], { union: 1, d: 0.7, y0: y, y1: H * base });
        const cw = Math.max(9 * u, w / Math.max(3, Math.round(w / (24 * u)))),
          rows = Math.floor((H * base - y) / (30 * u)),
          cols = Math.floor((w - 8 * u) / cw);
        for (let i = 0; i < cols; i++)
          for (let j = 0; j < rows; j++) {
            const on = R() < dens,
              a = x + (w - cols * cw) / 2 + i * cw + cw * 0.22,
              b = y + (14 + j * 30) * u;
            X.fillStyle = css(on ? pick(win) : mix(col, "#14153c", 0.35), on ? 1 : 0.7);
            X.fillRect(a, b, cw * 0.56, 15 * u);
            if (on && b < H * 0.86) lit.push([a + cw * 0.28, b + 7 * u]);
          }
        x += w + rr(-2, 5) * u;
      }
    };
    row(0.84, 0.12, 0.34, 60, 120, "#b0658f", ["#ffd49a", "#f5b58c"], 5, 0.22);
    row(0.9, 0.12, port ? 0.32 : 0.38, 70, 140, "#754a86", ["#ffd98c", "#ffc073"], 12, 0.36);
    row(0.97, 0.12, port ? 0.3 : 0.4, 90, 170, "#443a78", ["#ffe29a", "#ffcf78", "#ffe9bd"], 26, 0.44);
    rs(8);
    for (let i = 0; i < 24; i++) {
      const [x, y] = pick(lit);
      glow(x, y, 34 * u, "#ffc66c", 0.5);
      meta.lights.push([x / W, y / H, (32 * u) / H]);
    }
    // the roof in front, set for a party
    const ry = H * (port ? 0.915 : 0.895);
    const post = (x, h) => sheet(rectP(W * x - 5 * u, ry - h * H, 10 * u, h * H + 20 * u, 4 * u), "#1c1d4a", { d: 0.5 });
    const ph = port ? 0.16 : 0.22;
    const ps = port ? [0.03, 0.5, 0.97] : [0.02, 0.26, 0.5, 0.74, 0.98];
    ps.forEach((x) => post(x, ph));
    const py = ry / H - ph + 0.008;
    Painted.lamp(
      ps.slice(1).map((x, i) => [ps[i], py, x, py, port ? 0.07 : 0.1]),
      { wire: "#1c1d4a" },
    );
    sheet(rectP(-30, ry, W + 60, H), ["#2a2a60", "#191a44"], { d: 1.2, up: 1, y0: ry, y1: H });
    sheet(rectP(-30, ry - 10 * u, W + 60, 24 * u, 4 * u), "#3d3a78", { d: 0.6 });
    const G = ["#4f9a80", "#3a7f78", "#79b88f"];
    const pot = (x, s, c) => {
      const a = W * x;
      for (let i = 0; i < 7; i++)
        pspray(a + rr(-8, 8) * u, ry - s * 0.5, s * rr(1, 1.6), 6, -1.57 + rr(-0.9, 0.9), pick(G), rr(-0.6, 0.6), 0.2);
      const p = P2();
      p.moveTo(a - s * 0.5, ry - s * 0.62);
      p.lineTo(a + s * 0.5, ry - s * 0.62);
      p.lineTo(a + s * 0.36, ry + s * 0.16);
      p.lineTo(a - s * 0.36, ry + s * 0.16);
      p.closePath();
      sheet(p, c, { d: 0.6 });
    };
    (port
      ? [
          [0.13, 78, "#e2745e"],
          [0.3, 54, "#f7c65c"],
          [0.86, 84, "#58b0a8"],
        ]
      : [
          [0.075, 108, "#e2745e"],
          [0.145, 76, "#f7c65c"],
          [0.925, 112, "#58b0a8"],
          [0.85, 78, "#f2818c"],
        ]
    ).forEach(([x, s, c]) => pot(x, s * u, c));
  },
});

// ---------- storybook print
const poly = (pts, x, y, s, c, dk, o = {}) => {
  const p = P2();
  pts.forEach(([a, b], i) => p[i ? "lineTo" : "moveTo"](x + a * s, y + b * s));
  p.closePath();
  flat(p, c);
  if (dk) gr(p, dk, (a) => cl(((a - x) / s) * (o.k ?? 0.8) + (o.o ?? 0.3)), { b: [x - s * 1.5, y - s * 2, x + s * 1.5, y + s * 0.3] });
  return p;
};
/** A saguaro. Each arm is [side, where it leaves the trunk, how far out, how tall], in shares of the height. */
const saguaro = (x, y, h, arms, c = ["#4f8a72", "#2a5a5c", "#b5d39a"]) => {
  const p = P2(),
    w = h * 0.085;
  p.roundRect(x - w, y - h, 2 * w, h + w, w);
  for (const [s, at, out, up] of arms) {
    const a = h * out * s,
      k = w * 0.72,
      b = y - h * at;
    p.roundRect(Math.min(x, x + a) - k * 0.2, b - k, Math.abs(a) + k * 0.4, 2 * k, k);
    p.roundRect(x + a - k, b - h * up, 2 * k, h * up + k, k);
  }
  flat(p, c[0]);
  const b = [x - h * 0.5, y - h * 1.05, x + h * 0.5, y + w];
  // the ribs: each column is dark on its right side and light on its left
  const side = (a, d) => {
    let m = x,
      r = w;
    for (const [s, at, out, up] of arms)
      if (d < y - h * at + w * 0.7 && d > y - h * (at + up) - w && Math.abs(a - x - h * out * s) < w * 0.75) {
        m = x + h * out * s;
        r = w * 0.72;
      }
    return (a - m) / r;
  };
  gr(p, c[1], (a, d) => cl(side(a, d) * 0.75 + 0.2), { b });
  gr(p, c[2], (a, d) => cl(-side(a, d) * 0.95 - 0.22), { b });
  X.save();
  X.clip(p);
  X.strokeStyle = css(c[1], 0.55);
  X.lineWidth = Math.max(1, w * 0.07);
  for (const q of [-0.4, 0.05, 0.5]) {
    X.beginPath();
    X.moveTo(x + q * w, y);
    X.lineTo(x + q * w, y - h * 0.97);
    X.stroke();
  }
  X.restore();
};
const bloom = (x, y, r, c) => {
  for (let k = 0; k < 6; k++) {
    const a = -3.1416 + (k / 5) * 3.1416,
      q = P2();
    q.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.6, r * 0.32, a, 0, 6.3);
    flat(q, c);
  }
  flat(wob(x, y - r * 0.1, r * 0.3), "#ffe08a");
};
const barrel = (x, y, r, c) => {
  const p = ellP(x, y - r * 0.8, r, r * 0.95);
  flat(p, "#5f9a78");
  const b = [x - r, y - r * 2, x + r, y + r];
  gr(p, "#2f6460", (a, d) => cl(((a - x) / r) * 0.8 + ((d - y + r) / r) * 0.35 + 0.1), { b });
  gr(p, "#c3dca0", (a, d) => cl(-((a - x) / r) * 0.9 - ((d - y + r) / r) * 0.5 - 0.3), { b });
  X.save();
  X.clip(p);
  X.strokeStyle = css("#2f6460", 0.6);
  X.lineWidth = r * 0.05;
  for (const q of [-0.7, -0.36, 0, 0.36, 0.7]) {
    X.beginPath();
    X.moveTo(x, y - r * 1.8);
    X.quadraticCurveTo(x + q * r * 1.5, y - r * 0.8, x + q * r * 0.7, y + r * 0.2);
    X.stroke();
  }
  X.restore();
  bloom(x, y - r * 1.68, r * 0.34, c);
};
const agave = (x, y, r, c = ["#8fb5a0", "#4f8580"]) => {
  for (let i = 0; i < 11; i++) {
    const t = i % 2 ? (10 - i) / 10 : i / 10,
      a = -3.02 + t * 2.9,
      [p] = leafP(x, y, r * (0.8 + 0.25 * Math.sin(t * 3.14)), r * 0.16, a);
    flat(p, c[0]);
    gr(p, c[1], (m, n) => cl(0.75 - Math.hypot(m - x, n - y) / (r * 0.9)), { b: [x - r * 1.2, y - r * 1.2, x + r * 1.2, y + r * 0.3] });
  }
};
const palm = (x, y, h, lean, c = ["#5f9a6a", "#2c6458", "#c9dc8c"]) => {
  const tx = x + lean * h,
    ty = y - h,
    p = P2(),
    w = h * 0.035;
  p.moveTo(x - w * 1.5, y + 6 * u);
  p.quadraticCurveTo(x + lean * h * 0.15 - w, y - h * 0.6, tx - w * 0.7, ty);
  p.lineTo(tx + w * 0.7, ty);
  p.quadraticCurveTo(x + lean * h * 0.15 + w * 1.4, y - h * 0.6, x + w * 1.5, y + 6 * u);
  p.closePath();
  flat(p, "#b07a56");
  gr(p, "#6f4548", (a, d) => ((y - d) / (h * 0.055)) % 1 > 0.62 ? 0.85 : 0.2, { b: [x - h * 0.4, ty, x + h * 0.5, y + 8 * u] });
  for (const [a, l] of [
    [-2.75, 0.4],
    [-0.4, 0.4],
    [-2.2, 0.36],
    [-0.95, 0.36],
    [-1.57, 0.28],
    [2.75, 0.36],
    [0.4, 0.36],
  ]) {
    // a frond arches out and droops, with a notched lower edge
    const q = P2(),
      dx = Math.cos(a) * l * h,
      dy = Math.sin(a) * l * h * 0.75,
      E = [tx + dx, ty + dy + l * h * 0.42],
      M = [tx + dx * 0.55, ty + dy - l * h * 0.14];
    q.moveTo(tx, ty);
    q.quadraticCurveTo(...M, ...E);
    const n = 7;
    for (let i = n - 1; i >= 0; i--) {
      const t = i / n,
        bx = (1 - t) ** 2 * tx + 2 * t * (1 - t) * M[0] + t * t * E[0],
        by = (1 - t) ** 2 * ty + 2 * t * (1 - t) * M[1] + t * t * E[1],
        d = l * h * 0.3 * Math.sin(Math.PI * (t * 0.85 + 0.12));
      q.lineTo(bx + dx * 0.06, by + d);
      q.lineTo(bx + dx * 0.02, by + d * 0.45);
    }
    q.closePath();
    flat(q, c[0]);
    const B = [tx - h * 0.5, ty - h * 0.5, tx + h * 0.5, ty + h * 0.5];
    gr(q, c[1], (m, o) => cl(0.85 - Math.hypot(m - tx, o - ty) / (l * h * 0.85)), { b: B });
    gr(q, c[2], (m, o) => cl(Math.hypot(m - tx, o - ty) / (l * h) - 0.62) * 0.8, { b: B });
  }
};
const pumpkin = (x, y, r, face) => {
  const b = [x - r * 1.3, y - r * 2, x + r * 1.3, y + r * 0.2];
  for (const [a, w] of [
    [-0.62, 0.5],
    [0.62, 0.5],
    [-0.32, 0.52],
    [0.32, 0.52],
    [0, 0.5],
  ]) {
    const p = ellP(x + a * r, y - r * 0.78, w * r, r * 0.8);
    flat(p, "#f08a3c");
    gr(p, "#a8402f", (m, n) => cl(Math.abs((m - x - a * r) / (w * r)) * 0.8 - 0.25 + (n - y + r * 0.7) / (r * 1.6)), { b });
    gr(p, "#ffc46c", (m, n) => cl(0.55 - Math.hypot((m - x - a * r + r * 0.12) / (w * r), (n - y + r * 1.15) / (r * 0.6))), { b });
  }
  const s = P2();
  s.moveTo(x - r * 0.12, y - r * 1.46);
  s.quadraticCurveTo(x - r * 0.06, y - r * 1.75, x + r * 0.14, y - r * 1.9);
  s.lineTo(x + r * 0.28, y - r * 1.8);
  s.quadraticCurveTo(x + r * 0.12, y - r * 1.66, x + r * 0.14, y - r * 1.46);
  s.closePath();
  flat(s, "#5f7a4c");
  if (!face) return;
  glow(x, y - r * 0.75, r * 1.9, "#ffae48", 0.5);
  X.fillStyle = "#ffe48a";
  const tri = (a, n, w) => {
    X.beginPath();
    X.moveTo(x + (a - w) * r, y - n * r);
    X.lineTo(x + a * r, y - (n + w * 1.7) * r);
    X.lineTo(x + (a + w) * r, y - n * r);
    X.closePath();
    X.fill();
  };
  tri(-0.36, 0.86, 0.17);
  tri(0.36, 0.86, 0.17);
  tri(0, 0.72, 0.08);
  X.beginPath();
  X.moveTo(x - r * 0.6, y - r * 0.62);
  X.quadraticCurveTo(x, y - r * 0.36, x + r * 0.6, y - r * 0.62);
  X.quadraticCurveTo(x + r * 0.4, y - r * 0.14, x, y - r * 0.14);
  X.quadraticCurveTo(x - r * 0.4, y - r * 0.14, x - r * 0.6, y - r * 0.62);
  X.fill();
  X.fillStyle = "#e0743a";
  X.fillRect(x - r * 0.2, y - r * 0.52, r * 0.14, r * 0.14);
  X.fillRect(x + r * 0.1, y - r * 0.27, r * 0.14, r * 0.14);
  meta.lights.push([x / W, (y - r * 0.7) / H, (r * 1.35) / H]);
};
const bareTree = (x, y, h, c, lean = 0) => {
  X.strokeStyle = css(c);
  X.lineCap = "round";
  X.lineJoin = "round";
  const limb = (a, b, t, l, w, d) => {
    const e = a + Math.cos(t) * l,
      f = b + Math.sin(t) * l,
      k = rr(-0.14, 0.14) * l;
    X.lineWidth = w;
    X.beginPath();
    X.moveTo(a, b);
    X.quadraticCurveTo((a + e) / 2 + k, (b + f) / 2 + k, e, f);
    X.stroke();
    if (!d) return;
    const n = d > 3 ? 3 : 2;
    for (let i = 0; i < n; i++)
      limb(e, f, t + ((i / (n - 1)) * 2 - 1) * rr(0.36, 0.72) + rr(-0.12, 0.12), l * rr(0.62, 0.8), w * 0.62, d - 1);
  };
  limb(x, y + 10 * u, -1.5708 + lean, h * 0.33, h * 0.062, 5);
};
const hauntedHouse = (x, y, s) => {
  const wall = ["#4c3a72", "#231a48"],
    roof = ["#2a2050", "#150f34"];
  const q = (a, c) => poly(a, x, y, s, c[0], c[1]);
  // the tower leans, the chimney leans the other way
  q([[0.42, -0.7], [0.45, -1.16], [0.57, -1.15], [0.56, -0.7]], ["#5a4480", "#231a48"]);
  q([[-0.5, 0.03], [-0.48, -0.62], [0.66, -0.6], [0.68, 0.03]], wall);
  q([[-0.6, -0.56], [-0.3, -0.96], [0.5, -0.98], [0.8, -0.55]], roof);
  q([[-0.62, 0.03], [-0.68, -1.06], [-0.2, -1.08], [-0.18, 0.03]], wall);
  q([[-0.8, -1.02], [-0.5, -1.72], [-0.1, -1.04]], roof);
  q([[0.12, -0.72], [0.14, -0.94], [0.36, -1.1], [0.52, -0.92], [0.52, -0.72]], wall);
  q([[0.05, -0.9], [0.35, -1.22], [0.62, -0.88], [0.34, -1.06]], roof);
  X.strokeStyle = css(roof[0]);
  X.lineWidth = s * 0.02;
  X.beginPath();
  X.moveTo(x - 0.5 * s, y - 1.7 * s);
  X.lineTo(x - 0.5 * s, y - 1.92 * s);
  X.stroke();
  const win = (a, b, w, h) => {
    const p = P2();
    p.moveTo(x + (a - w) * s, y + (b + h) * s);
    p.lineTo(x + (a - w) * s, y + (b - h * 0.4) * s);
    p.quadraticCurveTo(x + a * s, y + (b - h * 1.6) * s, x + (a + w) * s, y + (b - h * 0.4) * s);
    p.lineTo(x + (a + w) * s, y + (b + h) * s);
    p.closePath();
    flat(p, "#ffcf6a");
    X.strokeStyle = css(roof[1]);
    X.lineWidth = s * 0.018;
    X.stroke(p);
    X.beginPath();
    X.moveTo(x + a * s, y + (b - h) * s);
    X.lineTo(x + a * s, y + (b + h) * s);
    X.moveTo(x + (a - w) * s, y + b * s);
    X.lineTo(x + (a + w) * s, y + b * s);
    X.stroke();
    glow(x + a * s, y + b * s, s * 0.3, "#ffb04a", 0.5);
    meta.lights.push([(x + a * s) / W, (y + b * s) / H, (s * 0.26) / H]);
  };
  win(-0.43, -0.8, 0.07, 0.1);
  win(-0.42, -0.36, 0.07, 0.1);
  win(0.33, -0.85, 0.05, 0.06);
  win(0.02, -0.38, 0.07, 0.09);
  win(0.48, -0.36, 0.07, 0.09);
  const d = P2();
  d.moveTo(x + 0.16 * s, y + 0.03 * s);
  d.lineTo(x + 0.16 * s, y - 0.22 * s);
  d.quadraticCurveTo(x + 0.25 * s, y - 0.38 * s, x + 0.34 * s, y - 0.22 * s);
  d.lineTo(x + 0.34 * s, y + 0.03 * s);
  d.closePath();
  flat(d, "#150f34");
};
Object.assign(PrintScenes, {
  desert() {
    const hz = port ? 0.6 : 0.62;
    prsky("#a0587c", "#1a3a68", "#ffb486", H * (hz + 0.03), { x: 0.52, k: 1.1 });
    const sx = W * (port ? 0.5 : 0.52),
      sy = H * (hz - 0.06),
      sr = H * (port ? 0.1 : 0.155),
      sun = wob(sx, sy, sr, 0.01);
    flat(sun, "#ffe3a2");
    gr(sun, "#ff9a6a", (a, b) => cl((b - sy) / (sr * 1.15) + 0.28));
    for (const [x, y, w] of port
      ? [
          [0.1, 0.17, 190],
          [0.92, 0.22, 200],
          [0.16, 0.485, 170],
          [0.9, 0.46, 190],
        ]
      : [
          [0.14, 0.35, 260],
          [0.22, 0.42, 160],
          [0.84, 0.3, 300],
          [0.76, 0.4, 170],
          [0.33, 0.5, 190],
        ]) {
      // long flat clouds
      const p = P2();
      p.roundRect(W * x - w * u, H * y, 2 * w * u, 15 * u, 8 * u);
      p.roundRect(W * x - w * 0.55 * u, H * y - 11 * u, w * 1.3 * u, 15 * u, 8 * u);
      flat(p, "#ffd2b0");
      gr(p, "#e88f82", (a, b) => cl((b - H * y) / (16 * u)), { b: [W * x - w * u, H * y - 20 * u, W * x + w * u, H * y + 20 * u] });
    }
    for (let i = 0; i < (port ? 26 : 60); i++)
      flat(wob(R() * W, Math.pow(R(), 1.3) * H * 0.26, rr(1, 2.4) * u), "#fff0d8");
    const mesa = (y, L, c, dk, lt, s) => {
      const f = (x) => {
          let m = 0;
          for (const [a, h, w] of L) {
            const d = Math.abs(x / W - a) / w;
            m = Math.max(m, d < 1 ? h * (0.92 + (fbm(x / (34 * u), a * 9, s, 3) - 0.5) * 0.12) : h * 0.5 * cl(1 - (d - 1) / 0.7));
          }
          return y - H * m;
        },
        p = under(f, 2);
      flat(p, c);
      // bands of rock, and shade down the right side
      gr(p, dk, (a, b) => {
        const t = b - f(a);
        return (
          (((b / (H * 0.021) + Math.sin(a / (90 * u)) * 0.25) % 1) > 0.66 ? 0.55 : 0.08) +
          cl((f(a + 26 * u) - f(a)) / (H * 0.05)) * 0.7 +
          cl(t / (H * 0.24)) * 0.35
        );
      });
      gr(p, lt, (a, b) => cl(0.9 - (b - f(a)) / (H * 0.026)) * 0.9 + cl((f(a - 22 * u) - f(a)) / (H * 0.06)) * 0.5);
    };
    mesa(
      H * (hz + 0.03),
      port
        ? [
            [0.1, 0.12, 0.16],
            [0.92, 0.15, 0.14],
            [0.66, 0.05, 0.1],
          ]
        : [
            [0.16, 0.13, 0.07],
            [0.31, 0.06, 0.05],
            [0.69, 0.07, 0.035],
            [0.79, 0.16, 0.05],
            [0.95, 0.11, 0.07],
          ],
      "#e08a70",
      "#a8557a",
      "#ffd09c",
      5,
    );
    mesa(
      H * (hz + 0.07),
      port
        ? [
            [-0.02, 0.1, 0.2],
            [1.02, 0.07, 0.2],
          ]
        : [
            [0.02, 0.15, 0.08],
            [0.42, 0.03, 0.05],
            [0.88, 0.07, 0.04],
          ],
      "#c9604f",
      "#7f3558",
      "#ffb27a",
      9,
    );
    const C = [
      ["#eba071", "#c06a5c", "#ffd9a2"],
      ["#e08a5c", "#a8525a", "#ffc88c"],
      ["#c96c50", "#863c54", "#f6a873"],
      ["#9a4a50", "#5a2a4c", "#d9805f"],
    ];
    rs(71);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.065 + i * (port ? 0.085 : 0.08)), H * 0.05, 1.8 + i * 0.2, i * 9 + 21, 3);
      const n = [port ? 5 : 12, port ? 3 : 7, 0, 0][i];
      for (let k = 0; k < n; k++) {
        const x = ((k + rr(0.1, 0.9)) / n) * W,
          h = H * (port ? 0.045 : 0.07) * (1 + i * 0.6) * rr(0.75, 1.2);
        saguaro(x, f(x) + 8 * u, h, R() < 0.5 ? [[1, 0.4, 0.2, 0.3]] : [[-1, 0.45, 0.2, 0.28], [1, 0.34, 0.2, 0.36]], [
          mix("#4f8a72", c, 0.3 - i * 0.1),
          "#2f5a5c",
          "#a8c890",
        ]);
      }
      prhill(f, c, d, l, { d: H * 0.2, rows: i === 1 ? 4 : 0 });
    });
    if (port) {
      saguaro(W * 0.08, H * 0.95, H * 0.3, [[1, 0.4, 0.17, 0.3]]);
      saguaro(W * 0.93, H * 0.97, H * 0.36, [
        [-1, 0.36, 0.18, 0.34],
        [1, 0.5, 0.16, 0.22],
      ]);
      agave(W * 0.3, H * 0.955, 74 * u);
      barrel(W * 0.2, H * 0.975, 38 * u, "#f2818c");
      barrel(W * 0.75, H * 0.97, 46 * u, "#ffb7a0");
      agave(W * 0.6, H * 0.985, 54 * u);
    } else {
      saguaro(W * 0.07, H * 0.95, H * 0.46, [
        [1, 0.38, 0.18, 0.34],
        [-1, 0.5, 0.16, 0.24],
      ]);
      saguaro(W * 0.165, H * 0.93, H * 0.22, [[1, 0.42, 0.18, 0.28]]);
      saguaro(W * 0.93, H * 0.96, H * 0.54, [
        [-1, 0.36, 0.17, 0.32],
        [1, 0.48, 0.15, 0.24],
      ]);
      saguaro(W * 0.835, H * 0.93, H * 0.26, [[-1, 0.4, 0.18, 0.3]]);
      agave(W * 0.235, H * 0.955, 92 * u);
      barrel(W * 0.125, H * 0.975, 46 * u, "#f2818c");
      barrel(W * 0.3, H * 0.985, 36 * u, "#ffe0a0");
      barrel(W * 0.775, H * 0.97, 54 * u, "#ffb7a0");
      agave(W * 0.69, H * 0.975, 72 * u);
      agave(W * 0.99, H * 0.985, 84 * u);
    }
    prend();
  },
  dinosaurs() {
    const hz = port ? 0.6 : 0.6;
    prsky("#d3ead6", "#8cc4b8", "#fff4d0", H * (hz + 0.02), { k: 0.6 });
    for (const [x, y, w, h] of port
      ? [
          [0.14, 0.13, 0.42, 0.05],
          [0.9, 0.27, 0.42, 0.055],
        ]
      : [
          [0.13, 0.17, 0.2, 0.085],
          [0.5, 0.1, 0.14, 0.05],
          [0.71, 0.24, 0.15, 0.055],
        ])
      prcloud(W * x, H * y, W * w, H * h, "#fffcf0", "#b8dcd0");
    // the volcano, with a puff of steam
    const vx = W * (port ? 0.76 : 0.83),
      vy = H * (hz + 0.07),
      vh = H * (port ? 0.2 : 0.3),
      v = P2();
    for (const [a, b, r] of [
      [0.02, 1.1, 0.1],
      [0.1, 1.24, 0.13],
      [0.02, 1.38, 0.1],
      [0.18, 1.42, 0.15],
    ]) {
      const p = wob(vx + a * vh, vy - b * vh, r * vh, 0.04);
      flat(p, "#fff3e2");
      gr(p, "#f0b8a4", (m, n) => cl((n - vy + b * vh) / (r * vh) + 0.1) * 0.8, { b: [vx - vh, vy - 2 * vh, vx + vh, vy] });
    }
    v.moveTo(vx - vh * 1.15, vy);
    v.quadraticCurveTo(vx - vh * 0.36, vy - vh * 0.3, vx - vh * 0.2, vy - vh);
    v.quadraticCurveTo(vx, vy - vh * 0.92, vx + vh * 0.2, vy - vh);
    v.quadraticCurveTo(vx + vh * 0.36, vy - vh * 0.3, vx + vh * 1.15, vy);
    v.closePath();
    const VB = [vx - vh * 1.2, vy - vh * 1.1, vx + vh * 1.2, vy + 4];
    flat(v, "#b58fa8");
    gr(v, "#6f5a8c", (a, b) => cl(((a - vx) / vh) * 1.3 + 0.28 + (vn(a / (24 * u), b / (80 * u)) - 0.5) * 0.7), { b: VB });
    gr(v, "#f3d0c0", (a, b) => cl(-((a - vx) / vh) * 1.5 - 0.12 - (b - vy + vh) / (vh * 3)), { b: VB });
    X.save();
    X.clip(v);
    const lv = P2();
    lv.moveTo(vx - vh * 0.24, vy - vh * 1.02);
    lv.lineTo(vx + vh * 0.24, vy - vh * 1.02);
    for (const [a, b] of [
      [0.22, 0.72],
      [0.14, 0.86],
      [0.07, 0.56],
      [0, 0.84],
      [-0.1, 0.64],
      [-0.16, 0.86],
      [-0.25, 0.76],
    ])
      lv.lineTo(vx + a * vh, vy - b * vh);
    lv.closePath();
    flat(lv, "#f2805c");
    gr(lv, "#ffc46c", (a, b) => cl(1 - (b - vy + vh) / (vh * 0.22)), { b: VB });
    X.restore();
    const C = [
      ["#b5d6a8", "#80b294", "#f0f2c0"],
      ["#92c490", "#5a9a80", "#e0ecaa"],
      ["#68a67c", "#377868", "#bfdc90"],
      ["#3f7f68", "#215454", "#8fc080"],
    ];
    rs(83);
    C.forEach(([c, d, l], i) => {
      const f = ridge(H * (hz + 0.045 + i * 0.09), H * 0.05, 1.8 + i * 0.2, i * 9 + 17, 3);
      if (i === 0)
        (port
          ? [
              [0.16, 0.1, 0.1],
              [0.42, 0.075, -0.1],
            ]
          : [
              [0.36, 0.11, 0.1],
              [0.45, 0.085, -0.12],
              [0.6, 0.1, 0.1],
              [0.96, 0.12, -0.1],
            ]
        ).forEach(([x, h, k]) => palm(W * x, f(W * x), H * h, k, ["#8fbc8a", "#5a9078", "#d9e6a4"]));
      prhill(f, c, d, l, { d: H * 0.2, rows: i === 1 ? 5 : 0 });
      const stand = (kind, x, s, w, c, flip) => {
        const a = flip ? x - s * w : x,
          y = Math.max(...[0.2, 0.5, 0.8].map((t) => f(a + s * w * t))) + H * 0.012;
        gr(ellP(a + s * w * 0.47, y, s * w * 0.42, s * 0.055), d, () => 0.6);
        printAnimal(kind, x, y, s, c, flip);
      };
      if (i === 1) {
        const s = H * (port ? 0.1 : 0.15),
          x = W * (port ? 0.6 : 0.56);
        stand("stegosaurus", x, s, 1.33, { a: "#f0a878", b: "#e2745e", l: "#f8cfa0" }, false);
      }
      if (i === 2) {
        const s = H * (port ? 0.2 : 0.32),
          x = W * (port ? 0.02 : 0.055);
        stand("longneck", x, s, 1.2, { a: "#7fb5c4", b: "#5f94ae", l: "#cfe6dc" }, false);
        const t = H * (port ? 0.115 : 0.185),
          a = W * (port ? 0.96 : 0.9);
        stand("triceratops", a, t, 1.1, { a: "#b5a0d0", b: "#9078b8", l: "#e8d8ee", horn: "#fff2d8" }, true);
      }
    });
    if (port) palm(W * 0.985, H * 0.965, H * 0.3, -0.12);
    else {
      palm(W * 0.015, H * 0.98, H * 0.62, 0.05);
      palm(W * 0.985, H * 0.98, H * 0.56, -0.08);
    }
    // a nest of eggs, one of them hatching
    const nx = W * (port ? 0.42 : 0.4),
      ny = H * 0.965,
      ns = H * (port ? 0.045 : 0.07);
    const egg = (x, y, r, c, sp) => {
      const p = P2();
      p.moveTo(x, y - r * 1.3);
      p.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.1, y + r * 0.7, x, y + r * 0.7);
      p.bezierCurveTo(x - r * 1.1, y + r * 0.7, x - r * 0.8, y - r * 1.3, x, y - r * 1.3);
      flat(p, c);
      const b = [x - r * 1.2, y - r * 1.5, x + r * 1.2, y + r];
      gr(p, mix(c, "#6a4a7c", 0.45), (a, d) => cl(((a - x) / r) * 0.6 + ((d - y) / r) * 0.4), { b });
      X.save();
      X.clip(p);
      for (const [a, d, k] of [
        [-0.35, -0.5, 0.16],
        [0.25, -0.15, 0.2],
        [-0.2, 0.2, 0.15],
        [0.3, -0.8, 0.12],
      ])
        flat(wob(x + a * r, y + d * r, k * r), sp);
      X.restore();
    };
    egg(nx - ns * 0.72, ny - ns * 0.25, ns * 0.52, "#fff4dc", "#f2a08c");
    egg(nx + ns * 0.72, ny - ns * 0.25, ns * 0.5, "#fbe3b0", "#7fb5c4");
    egg(nx, ny - ns * 0.32, ns * 0.58, "#f8d8cc", "#b5a0d0");
    const nest = P2();
    nest.moveTo(nx - ns * 1.5, ny - ns * 0.2);
    nest.quadraticCurveTo(nx, ny + ns * 0.2, nx + ns * 1.5, ny - ns * 0.2);
    nest.quadraticCurveTo(nx + ns * 1.1, ny + ns * 0.62, nx, ny + ns * 0.62);
    nest.quadraticCurveTo(nx - ns * 1.1, ny + ns * 0.62, nx - ns * 1.5, ny - ns * 0.2);
    flat(nest, "#c99a62");
    X.save();
    X.lineCap = "round";
    for (let i = 0; i < 70; i++) {
      const a = rr(-1.4, 1.4),
        b = rr(-0.08, 0.5) * (1 - Math.abs(a) * 0.35) - Math.abs(a) * 0.08;
      X.strokeStyle = css(pick(["#8f6444", "#e3bd80", "#a87a50", "#f0d49c"]));
      X.lineWidth = rr(1.6, 3.4) * u;
      X.beginPath();
      X.moveTo(nx + (a - 0.22) * ns, ny + (b + rr(-0.06, 0.06)) * ns);
      X.lineTo(nx + (a + 0.22) * ns, ny + (b + rr(-0.06, 0.06)) * ns);
      X.stroke();
    }
    X.restore();
    for (const [x, r] of port
      ? [
          [0.06, 100],
          [0.72, 70],
          [0.94, 90],
        ]
      : [
          [0.05, 130],
          [0.3, 70],
          [0.53, 60],
          [0.7, 84],
          [0.94, 120],
        ])
      agave(W * x, H * 1.0, r * u, ["#6fae78", "#2c6458"]);
    prend();
  },
  haunted() {
    const hz = port ? 0.62 : 0.64;
    prsky("#5c4590", "#1d1742", "#ff9a66", H * (hz + 0.05), { x: 0.5, k: 1.05 });
    const mx = W * (port ? 0.8 : 0.1),
      my = H * (port ? 0.2 : 0.28),
      mr = H * (port ? 0.058 : 0.115),
      m = wob(mx, my, mr, 0.01);
    glow(mx, my, mr * 2.6, "#ffd9a0", 0.5);
    flat(m, "#ffeab8");
    gr(m, "#f0ae72", (a, b) => cl(Math.hypot(a - mx + mr * 0.4, b - my + mr * 0.4) / mr - 0.75));
    for (const [a, b, r] of [
      [-0.3, -0.2, 0.2],
      [0.35, 0.25, 0.16],
      [0.1, -0.55, 0.1],
      [-0.2, 0.45, 0.12],
    ])
      gr(wob(mx + a * mr, my + b * mr, r * mr), "#e8a468", () => 0.4, { b: [mx - mr, my - mr, mx + mr, my + mr] });
    for (let i = 0; i < (port ? 45 : 90); i++) flat(wob(R() * W, Math.pow(R(), 1.3) * H * 0.4, rr(1, 2.5) * u), "#ffeccb");
    const C = [
      ["#7a4f8c", "#4c3272", "#f09a80"],
      ["#55407e", "#31265e", "#b8708a"],
      ["#352c62", "#1c173f", "#7a5a8c"],
      ["#1f1a42", "#0f0c28", "#4c3d70"],
    ];
    rs(37);
    C.forEach(([c, d, l], i) => {
      const hx = port ? 0.72 : 0.73;
      const r = ridge(H * (hz + 0.035 + i * 0.085), H * 0.05, 1.8 + i * 0.2, i * 9 + 11, 3);
      // the second hill rises under the house
      const f = i === 1 ? (x) => r(x) - H * (port ? 0.06 : 0.1) * Math.exp(-(((x / W - hx) / (port ? 0.24 : 0.12)) ** 2)) : r;
      if (i === 0)
        for (let k = 0; k < (port ? 6 : 13); k++) {
          const x = ((k + rr(0.1, 0.9)) / (port ? 6 : 13)) * W;
          prfir(x, f(x) + 6 * u, H * rr(0.05, 0.085), "#5f4080", "#3a2862", "#a86a8c");
        }
      if (i === 1) hauntedHouse(W * hx, f(W * hx) + H * 0.012, H * (port ? 0.1 : 0.17));
      prhill(f, c, d, l, { d: H * 0.2, rows: i === 2 ? 4 : 0 });
      if (i === 1) {
        // a path winds down from the door
        const p = P2(),
          x0 = W * hx + H * (port ? 0.025 : 0.042),
          y0 = f(x0) + 6 * u;
        const q = (t) => [x0 + Math.sin(t * 5) * 34 * u * t - t * 50 * u, y0 + t * H * 0.3, (7 + t * 40) * u];
        for (let k = 0; k <= 20; k++) {
          const [a, b, w] = q(k / 20);
          p[k ? "lineTo" : "moveTo"](a - w, b);
        }
        for (let k = 20; k >= 0; k--) {
          const [a, b, w] = q(k / 20);
          p.lineTo(a + w, b);
        }
        p.closePath();
        flat(p, "#b8809a");
        gr(p, "#5f4080", () => 0.35);
      }
    });
    rs(11);
    if (port) {
      bareTree(W * 0.02, H * 0.95, H * 0.46, "#120e2c", 0.1);
      bareTree(W * 1.0, H * 0.97, H * 0.3, "#120e2c", -0.14);
    } else {
      bareTree(W * 0.045, H * 0.96, H * 0.72, "#120e2c", 0.08);
      bareTree(W * 0.99, H * 0.97, H * 0.5, "#120e2c", -0.04);
    }
    // a crooked fence along the front
    const fy = (x) => H * 0.955 + Math.sin(x / (200 * u)) * 8 * u;
    for (let x = -10; x < W + 20; x += 46 * u) {
      const h = rr(54, 84) * u,
        t = rr(-0.09, 0.09);
      X.save();
      X.translate(x, fy(x) + 30 * u);
      X.rotate(t);
      const p = P2();
      p.moveTo(-8 * u, 0);
      p.lineTo(-8 * u, -h);
      p.lineTo(0, -h - 14 * u);
      p.lineTo(8 * u, -h);
      p.lineTo(8 * u, 0);
      p.closePath();
      flat(p, "#4a3a70");
      X.restore();
    }
    X.strokeStyle = "#3a2d5e";
    X.lineWidth = 9 * u;
    for (const d of [0, 32]) {
      X.beginPath();
      for (let x = -10; x < W + 20; x += 20 * u) X.lineTo(x, fy(x) - (14 - d) * u);
      X.stroke();
    }
    (port
      ? [
          [0.2, 0.975, 58, 1],
          [0.38, 0.985, 38, 0],
          [0.79, 0.98, 50, 1],
          [0.64, 0.99, 32, 0],
        ]
      : [
          [0.145, 0.975, 84, 1],
          [0.225, 0.985, 54, 1],
          [0.29, 0.99, 38, 0],
          [0.855, 0.98, 78, 1],
          [0.775, 0.99, 46, 0],
          [0.92, 0.995, 44, 0],
          [0.7, 0.995, 32, 0],
        ]
    ).forEach(([x, y, r, f]) => pumpkin(W * x, H * y, r * u, f));
    const bat = (x, y, s, rot) => {
      const p = P2();
      p.addPath(new Path2D(BAT), new DOMMatrix().translateSelf(x, y).rotateSelf(rot).scaleSelf(s / 100).translateSelf(-50, -45));
      flat(p, "#1a1438");
    };
    for (const [x, y, s, t] of port
      ? [
          [0.83, 0.215, 40, -10],
          [0.3, 0.53, 34, 12],
        ]
      : [
          [0.12, 0.235, 54, -12],
          [0.22, 0.33, 42, 10],
          [0.3, 0.47, 36, 0],
          [0.62, 0.4, 40, 8],
        ])
      bat(W * x, H * y, s * u, t);
    prend();
    for (const [x, y, s, t] of port
      ? [
          [0.86, 0.045, 84, -8],
          [0.15, 0.2, 100, 10],
        ]
      : [
          [0.83, 0.13, 150, -8],
          [0.07, 0.12, 100, 10],
          [0.92, 0.3, 90, 6],
        ])
      floating(W * x, H * y, s * u * 1.15, s * u * 0.75, (a, b) => bat(a, b, s * u, t));
    const gs = H * (port ? 0.07 : 0.11);
    floating(W * (port ? 0.5 : 0.225), H * (port ? 0.8 : 0.76), gs * 1.3, gs * 1.3, (a, b) =>
      printAnimal("ghost", a - gs * 0.5, b + gs * 0.5, gs, { a: "#fdf6ff" }, false),
    );
  },
});
