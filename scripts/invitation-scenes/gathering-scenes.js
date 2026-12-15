// ---------- scenes for get-togethers: sports, games, food and nights out, in
// all three styles. Things that float are drawn with `floating` (page.html).

/**
 * Draws in a 100-unit box: x is its middle, y its bottom edge, s its size, and
 * rot a turn in degrees around its middle. Hands back a function that takes a
 * path and what `draw` needs.
 */
const boxed =
  (draw) =>
  (x, y, s, rot = 0, flip = false) => {
    const m = new DOMMatrix()
      .translateSelf(x, y - s / 2)
      .rotateSelf(rot)
      .scaleSelf(flip ? -s / 100 : s / 100, s / 100)
      .translateSelf(-50, -50);
    return (d, ...rest) => {
      const p = P2();
      p.addPath(typeof d === "string" ? new Path2D(d) : d, m);
      draw(p, [x - s, y - s * 1.3, x + s, y + s * 0.3], ...rest);
      return p;
    };
  };
const cutBox = boxed((p, b, c, d = 0.45, o = {}) => sheet(p, c, { d, ...o }));
/** Draws only inside a path. */
const inside = (p, fn) => {
  X.save();
  X.clip(p);
  fn();
  X.restore();
};
const line = (pts, c, w, a = 1) => {
  X.save();
  X.strokeStyle = css(c, a);
  X.lineWidth = w;
  X.lineCap = X.lineJoin = "round";
  X.beginPath();
  pts.forEach(([x, y], i) => X[i ? "lineTo" : "moveTo"](x, y));
  X.stroke();
  X.restore();
};
const shape = (pts) => {
  const p = P2();
  pts.forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"](x, y));
  p.closePath();
  return p;
};
const circP = (x, y, r) => {
  const p = P2();
  circ(p, x, y, r);
  return p;
};
/** Light on the upper left of a round thing, and shade on its lower right. */
const roundLight = (p, x, y, r) =>
  inside(p, () => {
    const g = X.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.2, x, y, r * 1.05);
    g.addColorStop(0, "rgba(255,255,255,.28)");
    g.addColorStop(0.55, "rgba(40,20,60,0)");
    g.addColorStop(1, "rgba(40,20,60,.3)");
    X.fillStyle = g;
    X.fillRect(x - r, y - r, 2 * r, 2 * r);
  });

// Balls, for the paper style. x and y are the middle.
const BALLS = {
  basketball(x, y, r) {
    const p = circP(x, y, r);
    sheet(p, "#ee8a4a", { d: 0.6 });
    inside(p, () => {
      const c = "#7a3a34",
        w = r * 0.07;
      line([[x - r, y + r * 0.1], [x + r, y - r * 0.1]], c, w);
      line([[x - r * 0.1, y - r], [x + r * 0.1, y + r]], c, w);
      X.strokeStyle = c;
      X.lineWidth = w;
      for (const s of [-1, 1]) {
        X.beginPath();
        X.arc(x + s * r * 1.25, y, r * 0.86, 0, 7);
        X.stroke();
      }
    });
    roundLight(p, x, y, r);
  },
  pickleball(x, y, r) {
    const p = circP(x, y, r);
    sheet(p, "#f4d94e", { d: 0.6 });
    for (const [a, b] of [[0, 0], [-0.46, -0.3], [0.42, -0.4], [-0.5, 0.34], [0.5, 0.26], [0.02, 0.6], [-0.06, -0.64]]) {
      const k = 1 - Math.hypot(a, b) * 0.3;
      X.fillStyle = "#b5902c";
      X.beginPath();
      X.ellipse(x + a * r, y + b * r, r * 0.15 * k, r * 0.15, Math.atan2(b, a), 0, 7);
      X.fill();
    }
    roundLight(p, x, y, r);
  },
  tennis(x, y, r) {
    const p = circP(x, y, r);
    sheet(p, "#c3dc55", { d: 0.6 });
    inside(p, () => {
      X.strokeStyle = "#fffdf0";
      X.lineWidth = r * 0.12;
      for (const s of [-1, 1]) {
        X.beginPath();
        X.arc(x + s * r * 1.12, y + s * r * 0.35, r * 0.9, 0, 7);
        X.stroke();
      }
    });
    roundLight(p, x, y, r);
  },
  soccer(x, y, r) {
    const p = circP(x, y, r);
    sheet(p, "#fffaf2", { d: 0.6 });
    const five = (a, b, k, t) => shape([0, 1, 2, 3, 4].map((i) => [a + Math.cos(t + i * 1.2566) * k, b + Math.sin(t + i * 1.2566) * k]));
    inside(p, () => {
      for (let i = 0; i < 5; i++) {
        const t = -1.5708 + i * 1.2566;
        line([[x + Math.cos(t) * r * 0.36, y + Math.sin(t) * r * 0.36], [x + Math.cos(t) * r * 0.74, y + Math.sin(t) * r * 0.74]], "#3b3f5c", r * 0.06);
        X.fillStyle = "#3b3f5c";
        X.fill(five(x + Math.cos(t) * r * 0.98, y + Math.sin(t) * r * 0.98, r * 0.34, t + 3.1416));
      }
      X.fill(five(x, y, r * 0.36, -1.5708));
    });
    roundLight(p, x, y, r);
  },
  beach(x, y, r) {
    const p = circP(x, y, r);
    sheet(p, "#fffaf2", { d: 0.6 });
    inside(p, () => {
      ["#f2707c", "#fffaf2", "#f7c65c", "#fffaf2", "#3f9fc4", "#fffaf2"].forEach((c, i) => {
        const a = i * 1.0472 + 0.3,
          cx = x - r * 0.2,
          cy = y - r * 0.28,
          q = P2();
        q.moveTo(cx, cy);
        q.quadraticCurveTo(cx + Math.cos(a - 0.25) * r, cy + Math.sin(a - 0.25) * r, cx + Math.cos(a) * r * 2, cy + Math.sin(a) * r * 2);
        q.lineTo(cx + Math.cos(a + 1.0472) * r * 2, cy + Math.sin(a + 1.0472) * r * 2);
        q.quadraticCurveTo(cx + Math.cos(a + 0.8) * r, cy + Math.sin(a + 0.8) * r, cx, cy);
        X.fillStyle = c;
        X.fill(q);
      });
    });
    roundLight(p, x, y, r);
    sheet(circP(x - r * 0.2, y - r * 0.28, r * 0.12), "#fffaf2", { d: 0.15 });
  },
};
const ballFloat = (kind, x, y, r) => floating(x, y, r * 2.7, r * 2.8, (a, b) => BALLS[kind](a, b, r));

/** A round paper tree. */
const ptree = (x, y, h, c, trunk = "#8a5f52") => {
  sheet(rectP(x - h * 0.03, y - h * 0.5, h * 0.06, h * 0.52), trunk, { d: 0.4 });
  [
    [0, -0.66, 0.34, 0],
    [-0.04, -0.71, 0.25, 0.1],
    [-0.07, -0.76, 0.15, 0.22],
  ].forEach(([a, b, r, t]) => {
    const p = P2(),
      o = x * 0.013 + r * 9;
    for (let i = 0; i <= 60; i++) {
      const q = (i / 60) * 6.2832,
        m = r * h * (1 + (vn(Math.cos(q) * 2.2 + o, Math.sin(q) * 2.2 + o) - 0.5) * 0.28);
      p[i ? "lineTo" : "moveTo"](x + a * h + Math.cos(q) * m, y + b * h + Math.sin(q) * m * 1.06);
    }
    p.closePath();
    sheet(p, mix(c, "#f6f2b8", t * 1.4), { d: 0.5 });
  });
};

// ---------- cut paper: a court, a board game, pizza, a stage and a pool
const paddle = (x, y, s, rot, c, grip = "#4a3b52") => {
  const q = cutBox(x, y, s, rot);
  q("M44,62 L56,62 L55.500,98 C55,101 45,101 44.500,98Z", grip, 0.5);
  for (const k of [72, 79, 86, 93]) q(`M44.200,${k} L55.800,${k - 3} L55.800,${k - 1.6} L44.200,${k + 1.4}Z`, mix(grip, "#ffffff", 0.25), 0.05, { e: 0, sa: 0 });
  q("M33,0 L67,0 C75,0 79,5 79,12 L79,40 C79,54 66,60 59,66 L41,66 C34,60 21,54 21,40 L21,12 C21,5 25,0 33,0Z", mix(c, "#3a2048", 0.25), 0.6);
  q("M35,4 L65,4 C72,4 75,8 75,14 L75,39 C75,51 63,56 57,61 L43,61 C37,56 25,51 25,39 L25,14 C25,8 28,4 35,4Z", c, 0.2);
  q("M25,22 L75,10 L75,20 L25,32Z", "#fff6ea", 0.12, { e: 0 });
  q("M25,36 L75,24 L75,28 L25,40Z", "#fff6ea", 0.08, { e: 0 });
};
const hoop = (x, y, h, flip) => {
  const s = flip ? -1 : 1,
    q = (pts, c, d = 0.5) => sheet(shape(pts.map(([a, b]) => [x + s * a * h, y - b * h])), c, { d });
  q([[0.2, 0], [0.235, 0], [0.235, 0.74], [0.2, 0.74]], "#5d5a78");
  q([[0.16, -0.01], [0.28, -0.01], [0.265, 0.035], [0.175, 0.035]], "#494766");
  q([[0.21, 0.7], [0.235, 0.74], [0.06, 0.87], [0.04, 0.83]], "#6d6a8a");
  q([[-0.2, 0.7], [0.14, 0.73], [0.14, 1.0], [-0.2, 1.0]], "#fffaf2", 0.8);
  inside(shape([[-0.2, 0.7], [0.14, 0.73], [0.14, 1.0], [-0.2, 1.0]].map(([a, b]) => [x + s * a * h, y - b * h])), () => {
    line([[-0.19, 0.711], [0.13, 0.739], [0.13, 0.99], [-0.19, 0.99], [-0.19, 0.711]].map(([a, b]) => [x + s * a * h, y - b * h]), "#e2745e", h * 0.018);
    line([[-0.1, 0.755], [0.03, 0.765], [0.03, 0.87], [-0.1, 0.865], [-0.1, 0.755]].map(([a, b]) => [x + s * a * h, y - b * h]), "#e2745e", h * 0.012);
  });
  const rx = x + s * -0.045 * h,
    ry = y - h * 0.715,
    r = h * 0.085;
  // the net, then the rim over it
  const net = (i, t) => [rx + (i / 6) * r * lerp(1, 0.58, t), ry + t * h * 0.13];
  for (let i = -6; i < 6; i += 2)
    for (const k of [0, 1]) {
      const pts = [];
      for (let j = 0; j <= 4; j++) pts.push(net(i + ((j + k) % 2) * 2, j / 4));
      line(pts, "#fffaf2", h * 0.006);
    }
  X.save();
  X.shadowColor = "rgba(20,22,52,.4)";
  X.shadowBlur = 8 * u;
  X.shadowOffsetY = 4 * u;
  X.strokeStyle = "#e2603f";
  X.lineWidth = h * 0.015;
  X.beginPath();
  X.ellipse(rx, ry, r, r * 0.24, 0, 0, 7);
  X.stroke();
  X.restore();
};

/** A die seen from a corner. x and y are its middle, and `n` the spots on its top, left and right. */
const die = (x, y, s, c, n, rot = 0, spot = "#fffaf2") => {
  const SPOTS = {
      1: [[0, 0]],
      2: [[-1, -1], [1, 1]],
      3: [[-1, -1], [0, 0], [1, 1]],
      4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
      6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
    },
    k = s * 0.5;
  // each face: its middle and its two directions
  [
    [[0, -0.5], [0.866, 0.5], [-0.866, 0.5], mix(c, "#ffffff", 0.24)],
    [[-0.433, 0.25], [0.866, 0.5], [0, 1], c],
    [[0.433, 0.25], [0.866, -0.5], [0, 1], mix(c, "#3a1a48", 0.24)],
  ].forEach(([o, a, b, col], i) => {
    const m = new DOMMatrix()
      .translateSelf(x, y)
      .rotateSelf(rot)
      .multiplySelf(new DOMMatrix([a[0] * k, a[1] * k, b[0] * k, b[1] * k, o[0] * k, o[1] * k]));
    const f = P2(),
      r = P2();
    r.roundRect(-0.5, -0.5, 1, 1, 0.1);
    f.addPath(r, m);
    sheet(f, col, { d: 0.3 });
    for (const [p, q] of SPOTS[n[i]]) {
      const d = P2(),
        e = P2();
      circ(e, p * 0.27, q * 0.27, 0.095);
      d.addPath(e, m);
      X.fillStyle = css(spot);
      X.fill(d);
    }
  });
};
const SUITS = {
  heart: "M50,92 C10,62 2,40 12,22 C24,4 44,10 50,28 C56,10 76,4 88,22 C98,40 90,62 50,92Z",
  diamond: "M50,2 L86,50 L50,98 L14,50Z",
  spade: "M50,4 C56,24 94,40 92,64 C90,82 66,84 56,70 C57,84 62,92 68,97 L32,97 C38,92 43,84 44,70 C34,84 10,82 8,64 C6,40 44,24 50,4Z",
  club: "M50,4 C66,4 75,18 70,31 C67,38 64,40 62,42 C76,36 94,44 94,61 C94,78 70,84 56,68 C57,82 62,91 68,97 L32,97 C38,91 43,82 44,68 C30,84 6,78 6,61 C6,44 24,36 38,42 C36,40 33,38 30,31 C25,18 34,4 50,4Z",
};
/** A playing card, as tall as s. x and y are its middle. */
const card = (x, y, s, rot, suit, back) => {
  const m = new DOMMatrix().translateSelf(x, y).rotateSelf(rot).scaleSelf(s / 100),
    q = (p0, c, d, o = {}) => {
      const p = P2();
      p.addPath(typeof p0 === "string" ? new Path2D(p0) : p0, m);
      sheet(p, c, { d, ...o });
      return p;
    };
  q(rectP(-35, -50, 70, 100, 7), "#fffaf2", 0.5);
  if (back) {
    const p = q(rectP(-30, -45, 60, 90, 4), back, 0.1, { e: 0 });
    inside(p, () => {
      X.setTransform(m);
      X.strokeStyle = "rgba(255,255,255,.55)";
      X.lineWidth = 2;
      for (let i = -12; i < 13; i++)
        for (const k of [-1, 1]) {
          X.beginPath();
          X.moveTo(i * 11 - 60 * k, -60);
          X.lineTo(i * 11 + 60 * k, 60);
          X.stroke();
        }
    });
    return;
  }
  const c = suit === "heart" || suit === "diamond" ? "#dd5560" : "#3b3f5c",
    pip = (a, b, k, turn) => {
      const p = P2();
      p.addPath(new Path2D(SUITS[suit]), new DOMMatrix([turn ? -k : k, 0, 0, turn ? -k : k, a + (turn ? 50 * k : -50 * k), b + (turn ? 50 * k : -50 * k)]));
      return p;
    };
  q(pip(0, 0, 0.42), c, 0.15);
  q(pip(-25, -38, 0.12), c, 0.02, { e: 0 });
  q(pip(25, 38, 0.12, true), c, 0.02, { e: 0 });
};
const MEEPLE =
  "M50,2 C62,2 69,11 67,22 C66,28 63,31 61,34 C74,37 92,43 97,51 C100,57 96,63 88,63 L70,62 C74,73 82,84 88,94 C90,98 88,100 84,100 L61,100 C59,92 55,86 50,86 C45,86 41,92 39,100 L16,100 C12,100 10,98 12,94 C18,84 26,73 30,62 L12,63 C4,63 0,57 3,51 C8,43 26,37 39,34 C37,31 34,28 33,22 C31,11 38,2 50,2Z";
const meeple = (x, y, s, c, rot = 0) => {
  cutBox(x + s * 0.045, y - s * 0.01, s, rot)(MEEPLE, mix(c, "#3a1a48", 0.32), 0.7);
  cutBox(x, y, s, rot)(MEEPLE, c, 0.15);
};
const hourglass = (x, y, s) => {
  const q = cutBox(x, y, s);
  for (const a of [21, 74]) q(`M${a},8 L${a + 5},8 L${a + 5},92 L${a},92Z`, "#a96a48", 0.3);
  q("M28,9 L72,9 C72,32 62,42 54,50 C62,58 72,68 72,91 L28,91 C28,68 38,58 46,50 C38,42 28,32 28,9Z", "#e3f3f2", 0.4);
  q("M33,24 L67,24 C65,36 58,43 51,50 L49,50 C42,43 35,36 33,24Z", "#f2818c", 0.1, { e: 0 });
  q("M49,50 L51,50 L51,78 L49,78Z", "#f2818c", 0.05, { e: 0, sa: 0 });
  q("M31,91 C32,80 42,74 50,70 C58,74 68,80 69,91Z", "#f2818c", 0.1, { e: 0 });
  q("M35,14 L40,14 C40,28 43,36 47,42 C40,36 35,28 35,14Z", "#ffffff", 0.02, { e: 0, sa: 0 });
  q("M14,0 L86,0 C88,0 89,2 89,4 L89,7 C89,9 88,10 86,10 L14,10 C12,10 11,9 11,7 L11,4 C11,2 12,0 14,0Z", "#c98458", 0.4);
  q("M14,90 L86,90 C88,90 89,92 89,94 L89,97 C89,99 88,100 86,100 L14,100 C12,100 11,99 11,97 L11,94 C11,92 12,90 14,90Z", "#c98458", 0.4);
};
/** Squares along a winding path, as on a board. `f` gives the path's middle at t, 0 to 1. */
const boardPath = (f, n, w, cs) => {
  const edge = (t) => {
    const [x, y, k] = f(t),
      [a, b] = f(t + 0.002),
      m = Math.atan2(b - y, a - x),
      d = (w * k) / 2;
    return [
      [x + Math.sin(m) * d, y - Math.cos(m) * d * 0.62],
      [x - Math.sin(m) * d, y + Math.cos(m) * d * 0.62],
    ];
  };
  const strip = (a, b, grow) => {
    const top = [],
      low = [];
    for (let i = 0; i <= 10; i++) {
      const [p, q] = edge(lerp(a, b, i / 10)),
        dx = (p[0] - q[0]) * grow,
        dy = (p[1] - q[1]) * grow;
      top.push([p[0] + dx, p[1] + dy]);
      low.unshift([q[0] - dx, q[1] - dy]);
    }
    return shape([...top, ...low]);
  };
  const all = P2();
  for (let i = 0; i < n; i++) all.addPath(strip(i / n, (i + 1) / n + 0.002, 0.1));
  sheet(all, "#fffaf2", { d: 0.7, union: 1 });
  for (let i = 0; i < n; i++) sheet(strip((i + 0.05) / n, (i + 0.95) / n, 0), cs[i % cs.length], { d: 0.15 });
};

// Toppings. x and y are the middle.
const pepperoni = (x, y, r, k = 1) => {
  const p = ellP(x, y, r, r * k);
  sheet(p, "#cf4a3a", { d: 0.35 });
  inside(p, () => {
    for (let i = 0; i < 9; i++) {
      X.fillStyle = i % 3 ? "rgba(255,190,160,.5)" : "rgba(120,24,36,.4)";
      X.beginPath();
      X.arc(x + rr(-0.75, 0.75) * r, y + rr(-0.75, 0.75) * r * k, r * rr(0.04, 0.1), 0, 7);
      X.fill();
    }
  });
};
const oliveRing = (x, y, r, k = 1, c = "#4d4358") => {
  const p = ellP(x, y, r, r * k);
  p.ellipse(x, y, r * 0.42, r * 0.42 * k, 0, 0, 6.2832);
  sheet(p, c, { d: 0.3, rule: "evenodd" });
};
const mushroom = (x, y, s, rot) => {
  const q = cutBox(x, y + s / 2, s, rot);
  q("M6,50 C4,22 26,6 50,6 C74,6 96,22 94,50 C93,60 80,62 70,58 C64,56 62,60 62,66 L64,86 C64,96 36,96 36,86 L38,66 C38,60 36,56 30,58 C20,62 7,60 6,50Z", "#fff1dc", 0.45);
  q("M16,48 C16,30 32,16 50,16 C68,16 84,30 84,48 C74,44 66,44 60,50 C55,55 45,55 40,50 C34,44 26,44 16,48Z", "#d9b594", 0.1, { e: 0 });
};
const tomatoSlice = (x, y, r) => {
  sheet(circP(x, y, r), "#d9483a", { d: 0.5 });
  sheet(circP(x, y, r * 0.86), "#f07a60", { d: 0.1 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 - 1.2,
      p = P2();
    p.ellipse(x + Math.cos(a) * r * 0.48, y + Math.sin(a) * r * 0.48, r * 0.27, r * 0.19, a, 0, 6.2832);
    sheet(p, "#d9483a", { d: 0.08 });
    for (const [m, n] of [[0.4, 0.06], [0.54, -0.07], [0.58, 0.09]]) {
      X.fillStyle = "#ffe0a0";
      X.beginPath();
      X.ellipse(x + (Math.cos(a) * m - Math.sin(a) * n) * r, y + (Math.sin(a) * m + Math.cos(a) * n) * r, r * 0.05, r * 0.028, a, 0, 7);
      X.fill();
    }
  }
};
const basil = (x, y, s, a) => {
  pleaf(x, y, s, s * 0.62, a, "#4f9a5c", 0.45);
  pleaf(x, y, s * 0.8, s * 0.5, a + 1.3, "#6bb06a", 0.45);
};
/** A slice of pizza pointing down, as tall as s. x is its middle and y its tip. */
const pizzaSlice = (x, y, s, rot) => {
  const q = cutBox(x, y, s, rot);
  q("M6,14 C30,4 70,4 94,14 L53,97 C52,100 48,100 47,97Z", "#e9ad5a", 0.8);
  q("M11,17 C32,9 68,9 89,17 L53,92 C52,95 48,95 47,92Z", "#d6543c", 0.15);
  // the cheese drips past the edge
  q("M13,18 C32,10 68,10 87,18 L75,42 C75,50 71,50 70,52 L64,64 C64,74 60,73 59,74 L53,88 C52,92 48,92 47,88 L38,70 C36,76 32,72 33,64 L25,44 C22,46 20,40 20,34Z", "#ffd977", 0.3);
  q("M3,14 C2,4 10,2 16,3 C38,-4 62,-4 84,3 C90,2 98,4 97,14 C96,21 90,21 86,19 C64,11 36,11 14,19 C10,21 4,21 3,14Z", "#d98f46", 0.45);
  for (const [a, b, r] of [[34, 5, 5], [58, 4, 6], [78, 8, 4], [17, 9, 3.5]]) q(oval(a, b, r, r * 0.45), "#b9692f", 0.02, { e: 0, sa: 0 });
  const t = (a, b) => {
    const d = new DOMMatrix().translateSelf(x, y - s / 2).rotateSelf(rot).scaleSelf(s / 100).translateSelf(-50, -50).transformPoint({ x: a, y: b });
    return [d.x, d.y];
  };
  pepperoni(...t(35, 29), s * 0.1);
  pepperoni(...t(63, 27), s * 0.105);
  pepperoni(...t(50, 54), s * 0.095);
  oliveRing(...t(49, 37), s * 0.045);
  oliveRing(...t(53, 73), s * 0.04);
  pleaf(...t(60, 43), s * 0.13, s * 0.08, 0.4 + (rot * Math.PI) / 180, "#4f9a5c", 0.3);
};

/** A hanging curtain from x0 to x1, in fractions of the width, gathered at the outer edge. */
const curtain = (x0, x1, y1, n, c, dk) => {
  const left = x0 < 0.5,
    w = ((x1 - x0) * W) / n;
  for (let j = 0; j < n; j++) {
    const i = left ? n - 1 - j : j,
      a = x0 * W + i * w,
      t = left ? i / (n - 1) : 1 - i / (n - 1), // 1 at the edge nearest the middle
      tie = H * 0.6,
      pull = (left ? -1 : 1) * W * (port ? 0.1 : 0.075) * t,
      p = P2();
    p.moveTo(a - w * 0.1, -10);
    p.lineTo(a + w * 1.15, -10);
    p.bezierCurveTo(a + w * 1.2, H * 0.3, a + w + pull * 0.4, H * 0.45, a + w * 1.02 + pull, tie);
    p.bezierCurveTo(a + w * 1.2 + pull * 0.7, tie + H * 0.08, a + w * 1.2 + pull * 0.3, y1 - H * 0.1, a + w * 1.15 + pull * 0.25, y1);
    p.quadraticCurveTo(a + w * 0.5 + pull * 0.25, y1 + H * 0.016, a - w * 0.1 + pull * 0.25, y1);
    p.bezierCurveTo(a - w * 0.1 + pull * 0.3, y1 - H * 0.1, a + pull * 0.7, tie + H * 0.08, a + pull, tie);
    p.bezierCurveTo(a + pull * 0.4, H * 0.45, a - w * 0.1, H * 0.3, a - w * 0.1, -10);
    p.closePath();
    sheet(p, mix(c, dk, i % 2 ? 0.42 : 0.06), { d: 0.7 });
  }
};
const discoBall = (x, y, r) => {
  const p = circP(x, y, r);
  glow(x, y, r * 2.6, "#e6c8ff", 0.45);
  sheet(p, "#a9a6d6", { d: 0.8 });
  inside(p, () => {
    const n = 9;
    for (let j = 0; j < n; j++) {
      const a0 = -1.5708 + (j / n) * 3.1416,
        a1 = -1.5708 + ((j + 1) / n) * 3.1416,
        y0 = y + Math.sin(a0) * r,
        y1 = y + Math.sin(a1) * r,
        ww = r * Math.cos((a0 + a1) / 2);
      for (let i = 0; i < 12; i++) {
        const b0 = Math.sin(-1.5708 + (i / 12) * 3.1416) * ww,
          b1 = Math.sin(-1.5708 + ((i + 1) / 12) * 3.1416) * ww;
        X.fillStyle = css(
          R() < 0.2
            ? pick(["#ffffff", "#ffd7ec", "#fff0b8", "#c8f2ff"])
            : mix("#e9e6ff", "#5c5696", cl((i / 12) * 0.6 + (j / n) * 0.55 - 0.1 + rr(-0.15, 0.15))),
        );
        X.fillRect(x + b0 + r * 0.012, y0 + r * 0.012, Math.max(0.5, b1 - b0 - r * 0.024), y1 - y0 - r * 0.024);
      }
    }
  });
  roundLight(p, x, y, r);
};
const microphone = (x, y, h) => {
  // on a stand, its feet at y
  sheet(ellP(x, y, h * 0.13, h * 0.026), "#2c2350", { d: 0.5 });
  sheet(rectP(x - h * 0.011, y - h * 0.78, h * 0.022, h * 0.78), "#4a3f7a", { d: 0.4 });
  sheet(rectP(x - h * 0.02, y - h * 0.45, h * 0.04, h * 0.05, h * 0.01), "#2c2350", { d: 0.2 });
  const q = cutBox(x + h * 0.045, y - h * 0.72, h * 0.34, 26);
  q("M41,46 L59,46 L55,98 C55,101 45,101 45,98Z", "#3a3160", 0.5);
  q("M40.500,50 L59.500,50 L59,56 L41,56Z", "#f7c65c", 0.1);
  const head = q("M50,2 C66,2 74,14 73,28 C72,40 66,46 62,48 L38,48 C34,46 28,40 27,28 C26,14 34,2 50,2Z", "#d8d5ee", 0.5);
  inside(head, () => {
    X.strokeStyle = "rgba(70,60,120,.5)";
    X.lineWidth = h * 0.0035;
    for (let i = -16; i < 17; i++)
      for (const k of [-1, 1]) {
        X.beginPath();
        X.moveTo(x + i * h * 0.018 - k * h * 0.2, y - h * 1.2);
        X.lineTo(x + i * h * 0.018 + k * h * 0.2, y - h * 0.8);
        X.stroke();
      }
  });
  q("M30,36 L70,36 L67,42 L33,42Z", "#f7c65c", 0.15);
};
const guitar = (x, y, s, rot) => {
  const q = cutBox(x, y, s, rot);
  q("M47,-2 L53,-2 L53,52 L47,52Z", "#8a5a4a", 0.5);
  q("M44.500,-16 L55.500,-16 L54,0 L46,0Z", "#4a2f48", 0.5);
  for (const b of [-13, -9, -5]) for (const a of [43, 57]) q(oval(a, b, 1.4), "#f7e2b0", 0.15);
  q("M50,40 C60,38 69,43 68,52 C67,59 64,61 66,66 C68,71 76,74 75,85 C74,97 62,101 50,101 C38,101 26,97 25,85 C24,74 32,71 34,66 C36,61 33,59 32,52 C31,43 40,38 50,40Z", "#8f3f3c", 0.8);
  q("M50,43 C59,41 65,45 64.500,52 C64,58 61,61 63,67 C65,73 72,76 71,85 C70,94 60,98 50,98 C40,98 30,94 29,85 C28,76 35,73 37,67 C39,61 36,58 35.500,52 C35,45 41,41 50,43Z", "#f0a04e", 0.15);
  q(oval(50, 64, 8), "#5a2f3e", 0.1);
  q("M47.500,40 L52.500,40 L52.500,64 L47.500,64Z", "#5a3a44", 0.2);
  q("M40,82 L60,82 L60,86 L40,86Z", "#5a2f3e", 0.2);
  for (const a of [48, 49.4, 50.700, 52]) q(`M${a - 0.2},-12 L${a + 0.2},-12 L${a + 0.2},84 L${a - 0.2},84Z`, "#fff3d8", 0, { e: 0, sa: 0, t: 0 });
};
const amp = (x, y, w, h) => {
  sheet(rectP(x - w / 2, y - h, w, h, w * 0.06), "#3a2c5e", { d: 0.8 });
  const p = rectP(x - w * 0.43, y - h * 0.8, w * 0.86, h * 0.72, w * 0.04);
  sheet(p, "#5b4a86", { d: 0.1 });
  for (const b of h > w * 1.2 ? [0.63, 0.27] : [0.44]) {
    const r = Math.min(w * 0.36, h * (h > w * 1.2 ? 0.165 : 0.32));
    sheet(circP(x, y - h * b, r), "#2c2350", { d: 0.3 });
    sheet(circP(x, y - h * b, r * 0.72), "#443571", { d: 0.2 });
    sheet(circP(x, y - h * b, r * 0.3), "#8573b8", { d: 0.2 });
  }
  for (let i = 0; i < 4; i++) sheet(circP(x - w * 0.3 + i * w * 0.2, y - h * 0.9, w * 0.035), ["#f7c65c", "#f2818c", "#7fd0dc", "#f7c65c"][i], { d: 0.15 });
};
const NOTES = [
  "M36,74 C36,84 26,92 16,90 C6,88 4,78 12,71 C18,66 26,65 30,67 L30,14 L84,4 L84,62 C84,72 74,80 64,78 C54,76 52,66 60,59 C66,54 74,53 78,55 L78,26 L36,34Z",
  "M44,76 C44,87 33,95 22,93 C11,91 9,80 17,73 C24,67 33,66 38,69 L38,6 L44,6 C46,20 72,26 70,50 C69,58 65,62 62,66 C66,48 56,40 44,36Z",
];
const note = (x, y, s, k, c) => floating(x, y, s * 1.5, s * 1.5, (a, b) => cutBox(a, b + s / 2, s, k ? 10 : -10)(NOTES[k], c, 0.5));

const flamingoRing = (x, y, s) => {
  // the water in front covers the bottom of the ring
  const back = ellP(x, y - s * 0.14, s * 0.56, s * 0.2);
  sheet(back, "#f2879e", { d: 0.7 });
  sheet(ellP(x, y - s * 0.17, s * 0.34, s * 0.09), "#3a9fb4", { d: 0.1 });
  const t = cutBox(x + s * 0.46, y - s * 0.1, s * 0.5, 14);
  t("M20,90 C-6,70 -2,44 18,40 C16,60 30,74 52,76 C54,88 38,98 20,90Z", "#f9a8b6", 0.5);
  const front = P2();
  front.ellipse(x, y - s * 0.14, s * 0.56, s * 0.2, 0, 0, 3.1416);
  front.ellipse(x, y - s * 0.17, s * 0.34, s * 0.09, 0, 3.1416, 0, true);
  front.closePath();
  sheet(front, "#fba3b4", { d: 0.5 });
  const q = cutBox(x - s * 0.4, y - s * 0.1, s * 1.05);
  q("M40,100 C30,86 34,68 46,56 C56,46 58,36 52,30 C46,25 38,28 36,36 L24,36 C22,18 36,8 50,12 C68,17 72,38 62,54 C54,66 52,78 58,96Z", "#f98da3", 0.8);
  q("M23,31 C27,28 34,29 37,32 C38,40 35,47 29,52 C25,55 21,53 21,49 C21,43 22,37 23,31Z", "#fff3e6", 0.4);
  q("M21.500,43 C25,45 31,45 35.500,42 C34,46 32,49.500 29,52 C25,55 21,53 21,49Z", "#4a3550", 0.1, { e: 0 });
  q(oval(43, 25, 2.700, 3), "#3a2e33", 0.05, { e: 0 });
  q(oval(43.900, 24, 1), "#ffffff", 0, { e: 0, sa: 0 });
};
const donutRing = (x, y, s) => {
  const p = ellP(x, y - s * 0.2, s * 0.58, s * 0.26);
  sheet(p, "#e8b06a", { d: 0.8 });
  const ice = P2();
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 6.2832,
      m = 1 + Math.sin(a * 7) * 0.05 + Math.sin(a * 11 + 1) * 0.03;
    ice[i ? "lineTo" : "moveTo"](x + Math.cos(a) * s * 0.51 * m, y - s * 0.235 + Math.sin(a) * s * 0.205 * m);
  }
  ice.closePath();
  sheet(ice, "#f7a1bd", { d: 0.3 });
  for (let i = 0; i < 34; i++) {
    const a = R() * 6.2832,
      m = rr(0.26, 0.45);
    X.save();
    X.translate(x + Math.cos(a) * s * m, y - s * 0.235 + Math.sin(a) * s * m * 0.4);
    X.rotate(R() * 3);
    X.fillStyle = pick(["#fffaf2", "#f7d65c", "#5cc0c4", "#8d7fc4", "#f2575f"]);
    X.beginPath();
    X.roundRect(-s * 0.02, -s * 0.006, s * 0.04, s * 0.012, s * 0.006);
    X.fill();
    X.restore();
  }
  sheet(ellP(x, y - s * 0.22, s * 0.2, s * 0.075), "#c98a48", { d: 0.1 });
  sheet(ellP(x, y - s * 0.2, s * 0.185, s * 0.058), "#3a9fb4", { d: 0.05, e: 0 });
};
/** A striped umbrella, open. x and y are the foot of its pole. */
const parasol = (x, y, s, cs) => {
  sheet(rectP(x - s * 0.018, y - s * 0.9, s * 0.036, s * 0.9), "#fff3e0", { d: 0.4 });
  const n = 6,
    top = y - s;
  const P = (t) => [x + (t * 2 - 1) * s * 0.62, y - s * 0.62 + Math.sin(t * 3.1416) * s * 0.05];
  for (let i = 0; i < n; i++) {
    const [a, b] = P(i / n),
      [c, d] = P((i + 1) / n),
      k = (v) => (v - x) * 0.78 + x,
      p = P2();
    p.moveTo(x, top);
    p.quadraticCurveTo(k(a), top + s * 0.08, a, b);
    p.quadraticCurveTo((a + c) / 2, (b + d) / 2 + s * 0.09, c, d);
    p.quadraticCurveTo(k(c), top + s * 0.08, x, top);
    p.closePath();
    sheet(p, cs[i % cs.length], { d: 0.45 });
  }
  sheet(circP(x, top, s * 0.025), "#f7c65c", { d: 0.3 });
};
const lounger = (x, y, s, c, flip) => {
  const q = cutBox(x, y, s, 0, flip);
  for (const a of [16, 58, 84]) q(`M${a},80 L${a + 4},80 L${a + 4},100 L${a},100Z`, "#b98561", 0.3);
  q("M2,76 L98,76 L98,83 L2,83Z", "#d9a679", 0.4);
  q("M60,77 L90,42 C93,39 98,42 96,46 L72,77Z", "#d9a679", 0.4);
  q("M3,66 L62,66 L86,38 C90,34 98,38 95,43 L69,76 L3,76 C0,74 0,68 3,66Z", c, 0.5);
  q("M78,48 L86,38 C90,34 98,38 95,43 L87,53Z", "#fffaf2", 0.2);
};
const palmFrond = (x, y, l, a, c, n = 13) => {
  // leaflets on a drooping stem
  let px = x,
    py = y,
    t = a;
  const s = Math.cos(a) < 0 ? -1 : 1,
    A = [];
  for (let i = 0; i < n; i++) {
    t += (s * 1.15) / n;
    px += (Math.cos(t) * l) / n;
    py += (Math.sin(t) * l) / n;
    A.push([px, py, t, i / n]);
  }
  for (const [b, d, e, k] of A)
    for (const q of [-1, 1]) {
      const L = l * 0.36 * Math.sin(0.5 + k * 2.3);
      pleaf(b, d, L, L * 0.24, e + q * (1.05 - k * 0.55), mix(c, "#ffffff", k * 0.22), 0.35);
    }
  line([[x, y], ...A.map(([b, d]) => [b, d])], mix(c, "#20304a", 0.25), 4 * u);
};

Object.assign(PaperScenes, {
  court() {
    X.fillStyle = vgrad(0, H * 0.8, [
      [0, "#bfe3ea"],
      [0.6, "#e6f3ee"],
      [1, "#fdf2dc"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.45);
    const hz = port ? 0.77 : 0.74;
    for (const [k, c] of [[1.6, "#fdf0cf"], [1.28, "#fde3a4"], [1, "#fbcf6a"]])
      sheet(circP(W * (port ? 0.2 : 0.24), H * (port ? 0.15 : 0.2), H * (port ? 0.036 : 0.07) * k), c, { d: 0.5 });
    for (const [x, y, w, h, s] of port
      ? [[0.86, 0.1, 0.44, 0.05, 3], [0.04, 0.3, 0.4, 0.045, 7], [0.98, 0.42, 0.36, 0.04, 9]]
      : [[0.07, 0.3, 0.2, 0.09, 3], [0.72, 0.1, 0.22, 0.09, 7], [0.36, 0.07, 0.15, 0.055, 9]])
      sheet(pcloud(W * x, H * y, W * w, H * h, s), "#ffffff", { union: 1, d: 0.8 });
    // the park behind
    sheet(under(ridge(H * (hz - 0.08), H * 0.03, 2.2, 5, 3)), "#b7d8bf", { d: 0.8, up: 1 });
    rs(31);
    const n = port ? 8 : 17;
    for (let i = 0; i < n; i++) {
      const t = (i + rr(0.2, 0.8)) / n;
      ptree(W * t, H * (hz + 0.005), H * (port ? 0.085 : 0.15) * rr(0.8, 1.25), pick(["#8cc09a", "#6fae8c", "#a5cc98"]));
    }
    sheet(under(ridge(H * (hz - 0.012), H * 0.018, 3, 9, 3)), "#5f9f80", { d: 0.8, up: 1 });
    // the court
    const g = H * (hz + 0.018);
    sheet(rectP(-30, g, W + 60, H), ["#e58a68", "#d8694f"], { d: 1, up: 1, y0: g, y1: H });
    const T = (x, z) => [W * (0.5 + (x - 0.5) * lerp(port ? 1.02 : 0.74, port ? 1.7 : 1.16, z)), lerp(g + H * 0.014, H * 1.03, z)],
      quad = (a, b, c, d) => shape([T(a, b), T(c, b), T(c, d), T(a, d)]);
    sheet(quad(0.02, 0, 0.98, 1.1), ["#4f9fb4", "#2f7d98"], { d: 0.4, y0: g, y1: H });
    const L = (a, b, c, d, w = 6) => line([T(a, b), T(c, d)], "#fffaf2", w * u);
    L(0.06, 0.07, 0.94, 0.07, 4);
    L(0.06, 0.07, 0.06, 1.1);
    L(0.94, 0.07, 0.94, 1.1);
    L(0.06, 0.24, 0.94, 0.24, 4);
    L(0.06, 0.78, 0.94, 0.78, 7);
    L(0.5, 0.07, 0.5, 0.24, 4);
    L(0.5, 0.78, 0.5, 1.1, 7);
    // the net
    const [nx0, ny] = T(-0.015, 0.4),
      [nx1] = T(1.015, 0.4),
      nh = H * (port ? 0.046 : 0.082),
      sag = (x) => ny - nh + Math.sin(((x - nx0) / (nx1 - nx0)) * 3.1416) * nh * 0.09;
    const net = P2();
    net.moveTo(nx0, ny);
    for (let i = 0; i <= 40; i++) net.lineTo(lerp(nx0, nx1, i / 40), sag(lerp(nx0, nx1, i / 40)));
    net.lineTo(nx1, ny);
    net.closePath();
    X.fillStyle = "rgba(30,50,80,.2)";
    X.fill(net);
    inside(net, () => {
      const e = 11 * u;
      for (let x = nx0; x < nx1; x += e) line([[x, ny], [x, ny - nh * 1.1]], "#f2f6f8", 1.1 * u, 0.75);
      for (let y = ny; y > ny - nh * 1.1; y -= e) line([[nx0, y], [nx1, y]], "#f2f6f8", 1.1 * u, 0.75);
    });
    const band = P2();
    for (let i = 0; i <= 40; i++) band[i ? "lineTo" : "moveTo"](lerp(nx0, nx1, i / 40), sag(lerp(nx0, nx1, i / 40)) - 5 * u);
    for (let i = 40; i >= 0; i--) band.lineTo(lerp(nx0, nx1, i / 40), sag(lerp(nx0, nx1, i / 40)) + 8 * u);
    band.closePath();
    sheet(band, "#fffaf2", { d: 0.4 });
    for (const x of [nx0, nx1]) sheet(rectP(x - 7 * u, ny - nh * 1.2, 14 * u, nh * 1.3, 5 * u), "#3f4a6a", { d: 0.5 });
    if (port) {
      hoop(W * 0.83, H * 0.865, H * 0.34);
      paddle(W * 0.14, H * 0.965, H * 0.155, -16, "#f2707c");
      paddle(W * 0.32, H * 0.975, H * 0.145, 14, "#f7c65c");
      BALLS.pickleball(W * 0.5, H * 0.955, 34 * u);
      BALLS.soccer(W * 0.83, H * 0.945, 54 * u);
      ballFloat("basketball", W * 0.62, H * 0.43, 46 * u);
      ballFloat("tennis", W * 0.08, H * 0.48, 28 * u);
    } else {
      hoop(W * 0.885, H * 0.93, H * 0.66);
      paddle(W * 0.085, H * 0.955, H * 0.33, -15, "#f2707c");
      paddle(W * 0.185, H * 0.965, H * 0.31, 13, "#f7c65c");
      BALLS.pickleball(W * 0.262, H * 0.94, 38 * u);
      BALLS.soccer(W * 0.79, H * 0.93, 56 * u);
      ballFloat("basketball", W * 0.745, H * 0.31, 54 * u);
      ballFloat("tennis", W * 0.055, H * 0.52, 34 * u);
      ballFloat("pickleball", W * 0.2, H * 0.47, 30 * u);
    }
  },
  games() {
    X.fillStyle = vgrad(0, H, [
      [0, "#fffaf0"],
      [1, "#fdf1da"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.45);
    lightbox(4, "#fdeabb", "#eeab47", 83, { y: 0.44 });
    const ty = H * (port ? 0.83 : 0.8),
      C = ["#e2596a", "#3f9f9c", "#f7c65c", "#8d7fc4", "#f39a6e"];
    sheet(rectP(-30, ty, W + 60, H), ["#3c8f8d", "#256a72"], { d: 1.2, up: 1, y0: ty, y1: H });
    sheet(rectP(-30, ty - 4 * u, W + 60, 16 * u), "#62b0a6", { d: 0.4 });
    if (port) {
      boardPath((t) => [W * (-0.06 + t * 1.12), H * (0.925 + Math.sin(t * 6.6 + 0.4) * 0.03), 0.9 + Math.sin(t * 6.6 + 0.4) * 0.2], 11, 92 * u, C);
    } else {
      boardPath((t) => [W * (-0.03 + t * 1.06), H * (0.915 + Math.sin(t * 9.6 + 0.6) * 0.035), 0.9 + Math.sin(t * 9.6 + 0.6) * 0.22], 21, 96 * u, C);
    }
    const boxes = (x, y, w, L) => {
      for (const [k, h, c, dx] of L) {
        sheet(rectP(x - (w * k) / 2 + dx * w, y - h * w, w * k, h * w, 5 * u), c, { d: 0.7 });
        sheet(rectP(x - (w * k) / 2 + dx * w, y - h * w, w * k, h * w * 0.3, 5 * u), mix(c, "#ffffff", 0.22), { d: 0.15 });
        sheet(circP(x + dx * w - w * k * 0.32, y - h * w * 0.35, h * w * 0.2), "#fff6ea", { d: 0.15 });
        sheet(rectP(x + dx * w - w * k * 0.16, y - h * w * 0.46, w * k * 0.5, h * w * 0.2, 4 * u), "#fff6ea", { d: 0.1 });
        y -= h * w;
      }
    };
    const fan = (x, y, s, cards) =>
      cards.forEach(([suit, back], i) => {
        const a = (i - (cards.length - 1) / 2) * 15,
          t = (a * Math.PI) / 180;
        card(x + Math.sin(t) * s * 0.95, y - Math.cos(t) * s * 0.95, s, a, suit, back);
      });
    if (port) {
      boxes(W * 0.82, H * 0.862, 220 * u, [[1, 0.26, "#e2596a", 0], [0.94, 0.2, "#8d7fc4", -0.02], [0.84, 0.22, "#f7c65c", 0.02]]);
      hourglass(W * 0.8, H * 0.862 - 220 * 0.68 * u, 96 * u);
      fan(W * 0.23, H * 0.885, 165 * u, [["diamond"], ["spade"], ["heart"], ["club"]]);
      meeple(W * 0.5, H * 0.875, 92 * u, "#3f9f9c");
      meeple(W * 0.6, H * 0.895, 100 * u, "#e2596a");
      die(W * 0.12, H * 0.885, 84 * u, "#e2596a", [5, 3, 6]);
      floating(W * 0.1, H * 0.5, 120 * u, 120 * u, (a, b) => die(a, b, 76 * u, "#3f9f9c", [2, 4, 1], 18));
      floating(W * 0.9, H * 0.46, 130 * u, 150 * u, (a, b) => card(a, b, 110 * u, 16, "heart"));
    } else {
      boxes(W * 0.895, H * 0.868, 330 * u, [[1, 0.24, "#e2596a", 0], [0.95, 0.19, "#8d7fc4", -0.02], [0.86, 0.22, "#f7c65c", 0.03], [0.76, 0.17, "#3f9f9c", -0.01]]);
      hourglass(W * 0.775, H * 0.875, 190 * u);
      fan(W * 0.145, H * 0.9, 220 * u, [["diamond"], ["spade"], ["heart"], ["club"], ["diamond"]]);
      die(W * 0.245, H * 0.885, 100 * u, "#e2596a", [5, 3, 6]);
      die(W * 0.303, H * 0.914, 82 * u, "#8d7fc4", [2, 4, 1], 8);
      meeple(W * 0.655, H * 0.872, 118 * u, "#f39a6e");
      meeple(W * 0.71, H * 0.905, 130 * u, "#3f9f9c");
      meeple(W * 0.365, H * 0.868, 96 * u, "#f7c65c");
      floating(W * 0.065, H * 0.28, 160 * u, 160 * u, (a, b) => die(a, b, 104 * u, "#3f9f9c", [3, 6, 2], 16));
      floating(W * 0.165, H * 0.16, 130 * u, 130 * u, (a, b) => meeple(a, b + 40 * u, 80 * u, "#e2596a", -18));
      floating(W * 0.935, H * 0.3, 180 * u, 200 * u, (a, b) => card(a, b, 140 * u, 16, "heart"));
      floating(W * 0.85, H * 0.17, 150 * u, 170 * u, (a, b) => card(a, b, 112 * u, -14, "", "#3f9f9c"));
    }
  },
  pizza() {
    X.fillStyle = vgrad(0, H, [
      [0, "#fffaf0"],
      [1, "#fdf0dc"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.45);
    lightbox(4, "#fbe0cb", "#d95a48", 97, { y: 0.45 });
    // the whole pizza, rising from the bottom
    const cx = W * 0.5,
      cy = H * (port ? 1.1 : 1.17),
      a = W * (port ? 0.72 : 0.53),
      b = H * (port ? 0.25 : 0.4);
    const disc = (k, w, o, c, d) => {
      const p = P2();
      for (let i = 0; i <= 160; i++) {
        const t = (i / 160) * 6.2832,
          m = k * (1 + (fbm(Math.cos(t) * 5 + o, Math.sin(t) * 5 + o, o, 3) - 0.5) * w);
        p[i ? "lineTo" : "moveTo"](cx + Math.cos(t) * a * m, cy + Math.sin(t) * b * m);
      }
      p.closePath();
      sheet(p, c, { d, y0: cy - b, y1: H });
      return p;
    };
    const crust = disc(1, 0.04, 3, ["#e9ad5a", "#d08a42"], 1.1);
    rs(71);
    inside(crust, () => {
      for (let i = 0; i < 60; i++) {
        const t = -rr(0.05, 3.09);
        X.fillStyle = css(pick(["#b8662e", "#f7cf86", "#a85a2a"]), 0.35);
        X.beginPath();
        X.ellipse(cx + Math.cos(t) * a * rr(0.93, 0.99), cy + Math.sin(t) * b * rr(0.93, 0.99), rr(8, 26) * u, rr(4, 9) * u, t + 1.57, 0, 7);
        X.fill();
      }
    });
    disc(0.9, 0.05, 8, "#cf4a35", 0.35);
    disc(0.865, 0.12, 14, ["#ffdf86", "#fbc65c"], 0.35);
    const k = port ? 0.5 : 0.58;
    const on = [];
    for (let i = 0; i < (port ? 26 : 46); i++) {
      for (let tries = 0; tries < 40; tries++) {
        const t = -rr(0.06, 3.08),
          m = Math.sqrt(rr(0.12, 0.62)),
          x = cx + Math.cos(t) * a * m,
          y = cy + Math.sin(t) * b * m;
        if (on.some(([p, q]) => Math.hypot(p - x, (q - y) / k) < (port ? 96 : 118) * u)) continue;
        on.push([x, y]);
        break;
      }
    }
    on.sort((p, q) => p[1] - q[1]).forEach(([x, y], i) => {
      if (i % 5 < 2) pepperoni(x, y, 46 * u, k);
      else if (i % 5 === 2) oliveRing(x, y, 22 * u, k);
      else if (i % 5 === 3) pleaf(x - 24 * u, y, 56 * u, 30 * u, rr(-0.5, 0.5), pick(["#4f9a5c", "#6bb06a"]), 0.35);
      else mushroom(x, y, 60 * u, rr(-60, 60));
    });
    const leaf = (x, y, s, t, two) => floating(x, y, s * 2.4, s * 2.4, (p, q) => (two ? basil(p - s * 0.3, q - s * 0.3, s, t) : pleaf(p - Math.cos(t) * s * 0.5, q - Math.sin(t) * s * 0.5, s, s * 0.6, t, "#4f9a5c", 0.45)));
    const soft = (x, y, s, draw) => floating(x, y, s * 1.5, s * 1.5, draw);
    if (port) {
      pizzaSlice(W * 0.2, H * 0.835, H * 0.2, -13);
      soft(W * 0.9, H * 0.63, 110 * u, (p, q) => tomatoSlice(p, q, 52 * u));
      soft(W * 0.83, H * 0.75, 100 * u, (p, q) => mushroom(p, q, 84 * u, 22));
      leaf(W * 0.1, H * 0.5, 66 * u, 0.6, true);
      soft(W * 0.93, H * 0.45, 60 * u, (p, q) => oliveRing(p, q, 26 * u));
      leaf(W * 0.9, H * 0.07, 60 * u, 2.5);
      soft(W * 0.08, H * 0.08, 80 * u, (p, q) => pepperoni(p, q, 34 * u));
    } else {
      pizzaSlice(W * 0.15, H * 0.79, H * 0.42, -14);
      soft(W * 0.9, H * 0.56, 190 * u, (p, q) => tomatoSlice(p, q, 84 * u));
      soft(W * 0.815, H * 0.68, 150 * u, (p, q) => mushroom(p, q, 126 * u, 24));
      soft(W * 0.945, H * 0.28, 130 * u, (p, q) => mushroom(p, q, 104 * u, -28));
      leaf(W * 0.87, H * 0.4, 84 * u, 0.5, true);
      leaf(W * 0.2, H * 0.2, 80 * u, 2.6);
      soft(W * 0.06, H * 0.2, 130 * u, (p, q) => tomatoSlice(p, q, 56 * u));
      soft(W * 0.255, H * 0.64, 80 * u, (p, q) => oliveRing(p, q, 30 * u));
      soft(W * 0.83, H * 0.14, 80 * u, (p, q) => oliveRing(p, q, 28 * u, 1, "#6f8f4a"));
      soft(W * 0.13, H * 0.08, 90 * u, (p, q) => pepperoni(p, q, 40 * u));
    }
  },
  stage() {
    X.fillStyle = vgrad(0, H, [
      [0, "#2c1f5c"],
      [0.6, "#4f2a74"],
      [1, "#7a3580"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.42);
    const fy = H * (port ? 0.86 : 0.83);
    // spotlights
    const beam = (x0, x1, w, c) => {
      const p = shape([[W * x0 - 14 * u, -20], [W * x0 + 14 * u, -20], [W * x1 + w * W, fy + H * 0.03], [W * x1 - w * W, fy + H * 0.03]]);
      X.save();
      X.globalCompositeOperation = "screen";
      X.fillStyle = vgrad(0, fy, [[0, c, 0.42], [1, c, 0.12]]);
      X.fill(p);
      X.restore();
    };
    const mx = port ? 0.3 : 0.23,
      gx = port ? 0.76 : 0.785;
    beam(0.38, mx, port ? 0.2 : 0.11, "#ffd9a0");
    beam(0.62, gx, port ? 0.2 : 0.11, "#ffb0d8");
    beam(0.5, 0.5, port ? 0.26 : 0.16, "#b9a8ff");
    rs(19);
    for (let i = 0; i < (port ? 50 : 110); i++) {
      const x = R(),
        y = rr(0.06, 0.78);
      X.save();
      X.translate(W * x, H * y);
      X.rotate(-0.35 + (x - 0.65) * 0.9);
      X.fillStyle = css(pick(["#ffe9b0", "#ffc4e2", "#cfd8ff", "#ffffff"]), rr(0.12, 0.42));
      X.fillRect(-7 * u, -4 * u, rr(8, 15) * u, rr(6, 10) * u);
      X.restore();
    }
    // the floor
    sheet(rectP(-30, fy, W + 60, H), ["#e39a62", "#b8603f"], { d: 1.1, up: 1, y0: fy, y1: H });
    inside(rectP(0, fy, W, H), () => {
      for (let i = -24; i <= 24; i++) line([[W * 0.5 + i * W * 0.045, fy], [W * 0.5 + i * W * 0.085, H]], "#8a3f34", 2 * u, 0.4);
      for (const [x, c] of [[mx, "#ffe0a0"], [gx, "#ffc0d8"]]) {
        X.fillStyle = css(c, 0.35);
        X.beginPath();
        X.ellipse(W * x, fy + H * 0.035, W * (port ? 0.22 : 0.13), H * 0.026, 0, 0, 7);
        X.fill();
      }
    });
    const CURT = ["#d23c66", "#7a1a4c"];
    const cw = port ? 0.19 : 0.17;
    curtain(-0.03, cw, fy + H * 0.02, port ? 4 : 6, ...CURT);
    curtain(1 - cw, 1.03, fy + H * 0.02, port ? 4 : 6, ...CURT);
    for (const s of [0, 1]) {
      const x = s ? W * 1.02 : W * -0.02,
        p = P2();
      p.ellipse(x, H * 0.6, W * (port ? 0.125 : 0.122), H * (port ? 0.009 : 0.015), s ? 0.1 : -0.1, 0, 7);
      sheet(p, "#f7c65c", { d: 0.5 });
    }
    // the valance is highest in the middle, over a list's title
    const V = (t) => H * ((port ? 0.004 : -0.02) + (port ? 0.05 : 0.14) * Math.pow(Math.abs(t - 0.5) * 2, 1.6));
    const n = port ? 8 : 14;
    const swag = (dy, c, d) => {
      for (let i = 0; i < n; i++) {
        const x0 = (i / n) * W,
          x1 = ((i + 1) / n) * W,
          y0 = V(i / n),
          y1 = V((i + 1) / n),
          p = P2();
        p.moveTo(x0 - 2, -20);
        p.lineTo(x1 + 2, -20);
        p.lineTo(x1 + 2, y1 + dy);
        p.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + dy + H * (port ? 0.028 : 0.06), x0 - 2, y0 + dy);
        p.closePath();
        sheet(p, i % 2 ? c : mix(c, CURT[1], 0.22), { d });
      }
    };
    swag(H * 0.012, "#f7c65c", 0.7);
    swag(0, CURT[0], 0.3);
    const dx = W * (port ? 0.84 : 0.745),
      dy = H * (port ? 0.095 : 0.2),
      dr = H * (port ? 0.042 : 0.075);
    line([[dx, 0], [dx, dy - dr]], "#d8d0f0", 2.4 * u, 0.8);
    discoBall(dx, dy, dr);
    meta.lights.push([dx / W, dy / H, (dr * 1.6) / H]);
    if (port) {
      amp(W * 0.885, fy + H * 0.03, 190 * u, 160 * u);
      guitar(W * 0.69, fy + H * 0.045, H * 0.17, 9);
      microphone(W * mx, fy + H * 0.045, H * 0.21);
      note(W * 0.56, H * 0.6, 62 * u, 0, "#ffd772");
      note(W * 0.16, H * 0.46, 54 * u, 1, "#ff9fc4");
      note(W * 0.84, H * 0.5, 50 * u, 1, "#8fe0e6");
    } else {
      amp(W * 0.105, fy + H * 0.035, 210 * u, 300 * u);
      amp(W * 0.895, fy + H * 0.035, 230 * u, 200 * u);
      guitar(W * gx, fy + H * 0.055, H * 0.36, 10);
      microphone(W * mx, fy + H * 0.06, H * 0.39);
      note(W * 0.285, H * 0.45, 78 * u, 0, "#ffd772");
      note(W * 0.17, H * 0.38, 64 * u, 1, "#ff9fc4");
      note(W * 0.845, H * 0.42, 74 * u, 0, "#8fe0e6");
      note(W * 0.7, H * 0.52, 56 * u, 1, "#ffd772");
    }
    // footlights
    const m = port ? 7 : 15;
    for (let i = 0; i < m; i++) {
      const x = ((i + 0.5) / m) * W,
        y = H * (port ? 0.975 : 0.97);
      glow(x, y, 80 * u, "#ffc76a", 0.5);
      const p = P2();
      p.arc(x, y, 22 * u, 3.1416, 0);
      p.closePath();
      sheet(p, "#fff1c0", { d: 0.3 });
      meta.lights.push([x / W, y / H, (60 * u) / H]);
    }
    sheet(rectP(-30, H * (port ? 0.975 : 0.97), W + 60, H * 0.06), "#8a2350", { d: 0.6, up: 1 });
  },
  pool() {
    X.fillStyle = vgrad(0, H * 0.75, [
      [0, "#ffd9c4"],
      [0.5, "#ffeedb"],
      [1, "#fff8ea"],
    ]);
    X.fillRect(0, 0, W, H);
    tooth("paper", 0.45);
    const sx = W * (port ? 0.5 : 0.5),
      sy = H * (port ? 0.56 : 0.44);
    for (const [k, c] of [[1.75, "#ffeacb"], [1.36, "#ffdfa8"], [1, "#ffcd78"]]) sheet(circP(sx, sy, H * (port ? 0.085 : 0.17) * k), c, { d: 0.5 });
    for (const [x, y, w, h, s] of port
      ? [[0.9, 0.4, 0.4, 0.045, 3], [0.1, 0.46, 0.36, 0.04, 7]]
      : [[0.3, 0.3, 0.16, 0.065, 3], [0.71, 0.36, 0.18, 0.07, 7]])
      sheet(pcloud(W * x, H * y, W * w, H * h, s), "#fffdf8", { union: 1, d: 0.8 });
    const dk = H * (port ? 0.72 : 0.68),
      wy = H * (port ? 0.775 : 0.76);
    // the hedge, the deck and the pool's tiles
    rs(41);
    const hedge = P2();
    hedge.rect(-20, dk - H * 0.04, W + 40, H * 0.1);
    for (let x = -10; x < W + 40; x += 46 * u) circ(hedge, x, dk - H * 0.045 + rr(-8, 8) * u, rr(34, 52) * u);
    sheet(hedge, "#6fb394", { union: 1, d: 0.9 });
    sheet(rectP(-30, dk, W + 60, H), ["#fbe3cb", "#f3c9ac"], { d: 0.8, up: 1, y0: dk, y1: wy });
    if (port) {
      parasol(W * 0.2, H * 0.752, H * 0.2, ["#f2707c", "#fffaf2"]);
      lounger(W * 0.27, H * 0.764, 150 * u, "#5cc0c4");
      lounger(W * 0.83, H * 0.764, 150 * u, "#f7c65c", true);
    } else {
      parasol(W * 0.16, H * 0.742, H * 0.36, ["#f2707c", "#fffaf2"]);
      lounger(W * 0.09, H * 0.752, 190 * u, "#5cc0c4", true);
      lounger(W * 0.235, H * 0.752, 190 * u, "#f7c65c");
      parasol(W * 0.86, H * 0.738, H * 0.32, ["#3f9fc4", "#fffaf2"]);
      lounger(W * 0.79, H * 0.752, 180 * u, "#f2818c", true);
    }
    sheet(rectP(-30, wy - 22 * u, W + 60, 40 * u), "#fffaf2", { d: 0.6 });
    const tw = 34 * u;
    for (let x = 0, i = 0; x < W; x += tw, i++) sheet(rectP(x + 2 * u, wy - 4 * u, tw - 4 * u, 22 * u, 3 * u), i % 2 ? "#3f9fc4" : "#a5dde0", { d: 0.12 });
    const y = (k) => H * lerp(wy / H, 1, k);
    pwave(y(0.07), 5, 120, 1, ["#8fdde0", "#5cc4cf"], { d: 0.6 });
    pwave(y(0.24), 7, 150, 3, ["#6fd0d8", "#46b4c6"], { d: 0.6 });
    rs(9);
    const ripples = (y0, y1, n) => {
      for (let i = 0; i < n; i++) {
        const x = R() * W,
          q = y(rr(y0, y1)),
          w = rr(26, 70) * u;
        X.strokeStyle = "rgba(255,255,255,.5)";
        X.lineWidth = 3 * u;
        X.lineCap = "round";
        X.beginPath();
        X.moveTo(x, q);
        X.quadraticCurveTo(x + w * 0.25, q - 7 * u, x + w * 0.5, q);
        X.quadraticCurveTo(x + w * 0.75, q + 7 * u, x + w, q);
        X.stroke();
      }
    };
    ripples(0.1, 0.55, port ? 8 : 18);
    if (port) {
      flamingoRing(W * 0.32, y(0.5), 300 * u);
      donutRing(W * 0.79, y(0.62), 240 * u);
    } else {
      flamingoRing(W * 0.245, y(0.56), 400 * u);
      donutRing(W * 0.83, y(0.6), 360 * u);
    }
    pwave(y(0.6), 8, 170, 6, ["#4fbccb", "#2f9fb8"], { d: 0.6 });
    pwave(y(0.84), 8, 190, 2, ["#3aa8be", "#2a8fac"], { d: 0.6 });
    ripples(0.68, 0.97, port ? 6 : 12);
    // palms lean in from both sides
    const G = ["#3f8f78", "#57a884", "#2f7a6c"];
    const crown = (x, yy, l, left) =>
      [0.9, 0.35, -0.15, -0.65, -1.15].forEach((a, i) => palmFrond(W * x, H * yy, l * (i % 2 ? 0.88 : 1) * u, left ? a : 3.1416 - a, G[i % 3]));
    if (port) {
      crown(-0.05, 0.03, 330, true);
      crown(1.05, 0.1, 300, false);
      ballFloat("beach", W * 0.56, H * 0.83, 46 * u);
    } else {
      crown(-0.025, 0.05, 370, true);
      crown(1.025, 0.02, 390, false);
      ballFloat("beach", W * 0.685, H * 0.8, 58 * u);
    }
  },
});

// ---------- storybook print: a stadium, a cookout, a movie and a bar
/** Fills a path and shades it with grain: dark at the lower right, light at the upper left. `b` is its box. */
const ink = (p, b, c, dk, lt, k = 1) => {
  flat(p, c);
  const w = b[2] - b[0],
    h = b[3] - b[1];
  if (dk) gr(p, dk, (x, y) => cl(((x - b[0]) / w) * 0.75 + ((y - b[1]) / h) * 0.5 - 0.42) * k, { b });
  if (lt) gr(p, lt, (x, y) => cl(0.5 - ((x - b[0]) / w) * 0.75 - ((y - b[1]) / h) * 0.4) * 1.1 * k, { b });
  return p;
};
/** The same in a 100-unit box (boxed). `z` is the path's own box in it, for the shading. */
const inkBox = (x, y, s, rot = 0, flip = false) => {
  const q = boxed((p, b, c, dk, lt, z, k) => {
    const e = z ? [x - s / 2 + (z[0] * s) / 100, y - s + (z[1] * s) / 100, x - s / 2 + (z[2] * s) / 100, y - s + (z[3] * s) / 100] : [x - s / 2, y - s, x + s / 2, y];
    ink(p, e, c, dk, lt, k);
  });
  return q(x, y, s, rot, flip);
};
const inkRect = (x, y, w, h, r, c, dk, lt, k) => ink(rectP(x, y, w, h, r), [x, y, x + w, y + h], c, dk, lt, k);
const inkOval = (x, y, a, b, c, dk, lt, k) => ink(ellP(x, y, a, b), [x - a, y - b, x + a, y + b], c, dk, lt, k);
/** Soft shade on the ground under something. */
const footing = (x, y, w, h, c, a = 0.5) => {
  const p = ellP(x, y, w, h);
  gr(p, c, (m, n) => cl(1 - Math.hypot((m - x) / w, (n - y) / h)) * 1.4 * a, { b: [x - w, y - h, x + w, y + h] });
};

const football = (x, y, s, rot) => {
  const q = inkBox(x, y, s, rot);
  const p = q("M0,50 C12,26 32,17 50,17 C68,17 88,26 100,50 C88,74 68,83 50,83 C32,83 12,74 0,50Z", "#a8583a", "#5c2a34", "#e08f5c", [0, 17, 100, 83]);
  inside(p, () => {
    q("M15,10 C21,34 21,66 15,90 L22,90 C28,66 28,34 22,10Z", "#fff3dc");
    q("M85,10 C79,34 79,66 85,90 L78,90 C72,66 72,34 78,10Z", "#fff3dc");
    gr(p, "#5c2a34", (a, b) => cl((b - (y - s * 0.45)) / (s * 0.5)) * 0.6, { b: [x - s, y - s, x + s, y] });
  });
  q("M33,31 L67,31 C68,31 68,34 67,34 L33,34 C32,34 32,31 33,31Z", "#fff3dc");
  for (const a of [37, 44, 51, 58]) q(`M${a},26 L${a + 3},26 L${a + 3},39 L${a},39Z`, "#fff3dc");
};
const helmet = (x, y, s, c, flip) => {
  const q = inkBox(x, y, s, 0, flip);
  const [a, dk, lt] = c;
  q("M66,60 L99,66 C101,66 101,70 99,70 L96,90 C95,93 91,93 91,90 L93,71 L66,66Z", "#e9e6ee", "#8d88ab", null, [60, 60, 100, 92]);
  q("M66,78 L95,81 L94.500,85 L66,83Z", "#e9e6ee", "#8d88ab", null, [60, 60, 100, 92]);
  const p = q("M9,58 C5,26 28,6 55,6 C82,6 96,26 95,48 C95,53 92,55 88,55 L70,56 C66,57 65,60 65,64 L66,86 C66,91 62,93 57,92 L34,90 C18,86 11,74 9,58Z", a, dk, lt, [5, 6, 95, 92]);
  inside(p, () => {
    q("M8,44 C14,18 36,2 60,2 L72,6 C44,6 22,24 17,52Z", "#fff3dc");
    q("M12,46 C18,24 36,9 60,5 L64,7 C42,12 24,28 19,50Z", "#f4c04c");
  });
  q(oval(51, 62, 7), dk);
  q("M65,64 L66,86 C66,91 62,93 57,92 L53,91.700 C58,86 60,76 58,66Z", mix(a, "#1a1440", 0.45));
};
/** A tower of floodlights. y is its foot and h its height. */
const floodlight = (x, y, h, w, lean) => {
  line([[x, y], [x, y - h]], "#16264a", w * 0.07);
  for (let i = 0; i < 7; i++) {
    const a = y - (h * i) / 7,
      b = y - (h * (i + 1)) / 7;
    line([[x - w * 0.1, a], [x + w * 0.1, b]], "#16264a", w * 0.025);
    line([[x + w * 0.1, a], [x - w * 0.1, b]], "#16264a", w * 0.025);
  }
  line([[x - w * 0.1, y], [x - w * 0.1, y - h]], "#16264a", w * 0.035);
  line([[x + w * 0.1, y], [x + w * 0.1, y - h]], "#16264a", w * 0.035);
  X.save();
  X.translate(x, y - h);
  X.transform(1, lean * 0.12, 0, 1, 0, 0);
  flat(rectP(-w / 2, -w * 0.52, w, w * 0.62, w * 0.04), "#1c2f58");
  X.restore();
  const L = [];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 5; i++) {
      const a = x + (i - 2) * w * 0.185,
        b = y - h + (j - 2) * w * 0.185 + w * 0.16 + (a - x) * lean * 0.12;
      L.push([a, b]);
    }
  glow(x, y - h - w * 0.2, w * 2.3, "#d8ecff", 0.5);
  for (const [a, b] of L) {
    flat(wob(a, b, w * 0.07, 0.02), "#fffbe6");
    glow(a, b, w * 0.2, "#ffffff", 0.5);
  }
  meta.lights.push([x / W, (y - h - w * 0.2) / H, (w * 1.1) / H]);
};

const smokeUp = (x, y, s, c) => {
  for (let i = 0; i < 9; i++) {
    const t = i / 8,
      r = s * (0.05 + t * 0.12),
      a = x + Math.sin(t * 5.2) * s * 0.11 + t * s * 0.16,
      b = y - t * s;
    const p = wob(a, b, r, 0.12);
    X.save();
    X.globalAlpha = 0.34 * (1 - t * 0.75);
    flat(p, c);
    X.restore();
    gr(p, "#ffffff", (m, n) => cl(0.8 - Math.hypot(m - a + r * 0.3, n - b + r * 0.3) / r) * (1 - t * 0.7), { b: [a - r * 1.2, b - r * 1.2, a + r * 1.2, b + r * 1.2], a: 0.8 });
  }
};
const burger = (x, y, s) => {
  const q = inkBox(x, y, s);
  q("M8,80 L92,80 C92,94 84,100 74,100 L26,100 C16,100 8,94 8,80Z", "#e3a24e", "#a8622e", null, [8, 78, 92, 100]);
  q("M4,70 L96,70 C100,70 100,82 96,82 L4,82 C0,82 0,70 4,70Z", "#7c4032", "#43202a", null, [0, 68, 100, 84]);
  q("M6,66 L94,66 L84,72 L74,80 L62,72 L30,72 L20,77 L12,72Z", "#f7c443", null, null);
  q("M2,58 C10,54 16,64 24,59 C32,54 38,64 46,59 C54,54 60,64 68,59 C76,54 84,64 98,58 C102,64 98,70 92,69 L8,69 C2,70 -2,64 2,58Z", "#8cbf5a", "#4f8a4a", null, [0, 54, 100, 70]);
  q("M6,56 C6,26 26,14 50,14 C74,14 94,26 94,56Z", "#eab05a", "#b06a30", "#ffe0a0", [6, 14, 94, 56]);
  for (const [a, b] of [[34, 28], [50, 22], [64, 29], [44, 36], [76, 40], [26, 41], [58, 40]]) q(oval(a, b, 2.4, 1.5), "#fff3d0");
};
const grill = (x, y, s, c) => {
  for (const [a, b] of [[-0.2, -0.33], [0.2, 0.33], [0.02, 0.05]]) line([[x + a * s, y - s * 0.4], [x + b * s, y]], "#4a4258", s * 0.03);
  line([[x - 0.27 * s, y - s * 0.16], [x + 0.27 * s, y - s * 0.16]], "#6a6078", s * 0.022);
  inkOval(x + 0.32 * s, y - 0.02 * s, s * 0.055, s * 0.055, "#4a4258", "#2a2238");
  const q = inkBox(x, y, s);
  // the lid hangs open behind
  q("M52,30 C50,4 68,-10 88,-8 C100,-6 106,2 106,10 C92,10 74,16 62,34Z", c[0], c[1], c[2], [52, -10, 106, 34]);
  q("M84,-13 L92,-15 L94,-8 L86,-7Z", "#4a4258");
  q("M10,40 L90,40 C90,62 72,74 50,74 C28,74 10,62 10,40Z", c[0], c[1], c[2], [10, 34, 90, 74]);
  q("M10,40 L90,40 L89.500,44 L10.500,44Z", c[1]);
  q("M6,36.500 L94,36.500 C95,36.500 95,40 94,40 L6,40 C5,40 5,36.500 6,36.500Z", "#5c546a", "#332b44", null, [5, 36, 95, 40]);
  q("M44,56 L56,56 L56,60 L44,60Z", "#4a4258");
  for (const [a, h] of [[24, 9], [37, 13], [50, 10], [62, 14], [75, 9]]) {
    q(`M${a},${36 - h} C${a + 5},${36 - h * 0.4} ${a + 5},36 ${a},36 C${a - 5},36 ${a - 4},${36 - h * 0.4} ${a},${36 - h}Z`, "#f7a03c");
    q(`M${a},${36 - h * 0.55} C${a + 2.5},${36 - h * 0.2} ${a + 2.500},36 ${a},36 C${a - 2.5},36 ${a - 2},${36 - h * 0.2} ${a},${36 - h * 0.55}Z`, "#ffe08a");
  }
  // sausages and a patty over the flames
  for (const [a, b, w] of [[12, 29.5, 19], [33, 29.5, 19], [69, 29.5, 19]]) {
    q(`M${a + 3},${b} C${a + 7},${b - 2} ${a + w - 7},${b - 2} ${a + w - 3},${b} C${a + w + 1},${b + 1} ${a + w + 1},${b + 7} ${a + w - 3},${b + 7} L${a + 3},${b + 7} C${a - 1},${b + 7} ${a - 1},${b + 1} ${a + 3},${b}Z`, "#c25a38", "#7a2c2c", "#f09a62", [a, b - 2, a + w, b + 7]);
    for (const k of [0.3, 0.5, 0.7]) q(`M${a + w * k},${b + 0.5} L${a + w * k + 1.6},${b + 0.500} L${a + w * k + 0.2},${b + 6} L${a + w * k - 1.4},${b + 6}Z`, "#6a2830");
  }
  q("M54,31 C54,29 67,29 67,31 L67,36 L54,36Z", "#7c4032", "#43202a", null, [54, 29, 67, 36]);
  meta.lights.push([x / W, (y - s * 0.68) / H, (s * 0.34) / H]);
};
const gingham = (p, b, c, e, skew = 0) =>
  inside(p, () => {
    X.fillStyle = css(c, 0.5);
    for (let x = b[0]; x < b[2]; x += 2 * e) {
      X.beginPath();
      X.moveTo(x, b[1]);
      X.lineTo(x + e, b[1]);
      X.lineTo(x + e + skew * (x - (b[0] + b[2]) / 2), b[3]);
      X.lineTo(x + skew * (x - (b[0] + b[2]) / 2), b[3]);
      X.fill();
    }
    for (let y = b[1]; y < b[3]; y += 2 * e) X.fillRect(b[0] - e, y, b[2] - b[0] + 2 * e, e);
  });
const pitcher = (x, y, s) => {
  const q = inkBox(x, y, s);
  X.strokeStyle = "#e6f1ec";
  X.lineWidth = s * 0.055;
  X.beginPath();
  X.ellipse(x + s * 0.3, y - s * 0.5, s * 0.16, s * 0.23, 0, -1.6, 1.6);
  X.stroke();
  q("M22,6 L74,6 L80,94 C80,98 78,100 74,100 L26,100 C22,100 20,98 20,94Z", "#e6f1ec", "#9cc4c4", "#ffffff", [20, 6, 80, 100], 0.6);
  q("M24.500,30 L75,30 L78,93 C78,96 76,97 73,97 L27,97 C24,97 22,96 22.500,93Z", "#f9dc6a", "#e0a43c", "#fff4b8", [22, 30, 78, 97]);
  for (const [a, b] of [[38, 44], [60, 58], [42, 76]]) {
    q(oval(a, b, 9), "#fff0a0");
    q(oval(a, b, 7), "#f4c93c");
    q(oval(a, b, 1.6), "#fff0a0");
  }
  q("M30,20 L44,18 L45,31 L31,32Z", "#f4fbf8");
  q("M50,22 L63,24 L61,36 L48,34Z", "#f4fbf8");
};
const melon = (x, y, s, rot = 0) => {
  const q = inkBox(x, y, s, rot);
  q("M2,40 L98,40 C98,76 78,92 50,92 C22,92 2,76 2,40Z", "#3f8a5c", "#205a4c", "#7cc07c", [2, 40, 98, 92]);
  q("M7,40 L93,40 C93,72 74,86 50,86 C26,86 7,72 7,40Z", "#eef3c8");
  q("M11,40 L89,40 C89,69 72,82 50,82 C28,82 11,69 11,40Z", "#ee5f5f", "#b8364f", "#ff9a8a", [11, 40, 89, 82]);
  for (const [a, b] of [[26, 50], [42, 48], [58, 50], [74, 49], [34, 62], [50, 62], [66, 62], [44, 73], [58, 73]]) q(oval(a, b, 1.7, 2.8), "#4a2330");
};

const popcorn = (x, y, s) => {
  const q = inkBox(x, y, s);
  rs(88);
  const pop = (a, b, r) => {
    for (const [m, n, k] of [[-0.45, 0.1, 0.62], [0.45, 0.15, 0.6], [0.02, -0.42, 0.66], [0.05, 0.3, 0.5]]) {
      const px = x - s / 2 + ((a + m * r) * s) / 100,
        py = y - s + ((b + n * r) * s) / 100,
        pr = (r * k * s) / 100;
      ink(wob(px, py, pr, 0.14), [px - pr, py - pr, px + pr, py + pr], "#fff3cf", "#e3a852", "#ffffff", 0.9);
    }
    q(oval(a, b, r * 0.13), "#d98f3a");
  };
  for (const [a, b, r] of [[50, 10, 9], [34, 17, 9], [66, 17, 9], [22, 27, 8.5], [79, 27, 8.5], [43, 23, 9], [58, 24, 9], [50, 33, 9], [33, 31, 9], [69, 32, 9]]) pop(a, b, r);
  const p = q("M12,34 L88,34 L78,98 C78,100 76,100 75,100 L25,100 C24,100 22,100 22,98Z", "#fff6e2", null, null);
  inside(p, () => {
    for (let i = 0; i < 4; i++) {
      const a = 12 + (i * 2 + 0.5) * 9.5,
        b = 22 + (i * 2 + 0.5) * 7;
      q(`M${a},34 L${a + 9.5},34 L${b + 7},100 L${b},100Z`, "#dd4a50");
    }
    gr(p, "#5a2048", (a) => cl((a - x) / (s * 0.5) - 0.1) * 0.7, { b: [x - s / 2, y - s, x + s / 2, y] });
  });
  q("M9,31 C14,36 18,36 23,31 C28,36 32,36 37,31 C42,36 46,36 50,31 C55,36 59,36 64,31 C69,36 73,36 78,31 C82,36 87,36 91,31 L90,39 L10,39Z", "#fff6e2", "#d9b8a0", null, [9, 31, 91, 39]);
  for (const [a, b, r] of [[2, 94, 7], [96, 95, 7.5]]) pop(a, b, r);
};
/** Someone watching, from behind. Ears: "round", "long" or "point". */
const watcher = (x, y, s, ears, [c, dk, lt]) => {
  const q = inkBox(x, y, s);
  if (ears === "long") {
    q("M34,24 C24,2 26,-18 34,-20 C42,-18 46,4 44,22Z", c, dk, lt, [24, -20, 46, 24]);
    q("M56,22 C54,2 60,-18 68,-18 C76,-14 74,6 66,26Z", c, dk, lt, [54, -20, 76, 26]);
  } else if (ears === "round") for (const a of [27, 73]) q(oval(a, 15, 10), c, dk, lt, [a - 10, 5, a + 10, 25]);
  else {
    q("M22,30 L22,2 L44,16Z", c, dk, lt, [22, 2, 44, 30]);
    q("M78,30 L78,2 L56,16Z", c, dk, lt, [56, 2, 78, 30]);
  }
  q("M14,100 C6,72 24,52 50,52 C76,52 94,72 86,100Z", c, dk, lt, [8, 52, 92, 100]);
  q(oval(50, 35, 28, 24), c, dk, lt, [22, 11, 78, 59]);
};
const projector = (x, y, s) => {
  const q = inkBox(x, y, s);
  // it stands on a crate
  q("M12,58 L88,58 L88,100 L12,100Z", "#b87a4c", "#6a3a3c", "#e6b078", [12, 58, 88, 100]);
  for (const b of [70, 84]) q(`M12,${b} L88,${b} L88,${b + 2} L12,${b + 2}Z`, "#6a3a3c");
  for (const [a, r] of [[38, 17], [72, 14]]) {
    q(oval(a, a === 38 ? 6 : 9, r), "#4c4a78", "#231f48", "#8d8ac0", [a - r, -12, a + r, 24]);
    q(oval(a, a === 38 ? 6 : 9, r * 0.3), "#f4c04c");
    for (let i = 0; i < 5; i++) q(oval(a + Math.cos(i * 1.2566) * r * 0.62, (a === 38 ? 6 : 9) + Math.sin(i * 1.2566) * r * 0.62, r * 0.17), "#231f48");
  }
  q("M24,22 L84,22 C87,22 88,24 88,26 L88,54 C88,57 87,58 84,58 L24,58 C21,58 20,57 20,54 L20,26 C20,24 21,22 24,22Z", "#5f7fa8", "#2c3a6a", "#a8c8dc", [20, 22, 88, 58]);
  q("M4,32 L20,34 L20,48 L4,50Z", "#2c3a6a", null, null);
  q(oval(4, 41, 3.5, 9.500), "#fffbe0");
  q(oval(72, 40, 6), "#f4c04c", "#b8742c", null, [66, 34, 78, 46]);
  q("M34,32 L54,32 L54,35 L34,35Z", "#2c3a6a");
  q("M34,39 L54,39 L54,42 L34,42Z", "#2c3a6a");
};
/** A rug seen from the side, striped. */
const rug = (x, y, w, h, c, st) => {
  const p = shape([[x - w * 0.42, y - h], [x + w * 0.42, y - h], [x + w * 0.5, y], [x - w * 0.5, y]]);
  flat(p, c);
  inside(p, () => {
    st.forEach((k, i) => {
      const t = (i + 0.5) / st.length;
      X.fillStyle = k;
      X.beginPath();
      X.moveTo(x + (t - 0.5) * w * 0.84 - w * 0.02, y - h);
      X.lineTo(x + (t - 0.5) * w * 0.84 + w * 0.02, y - h);
      X.lineTo(x + (t - 0.5) * w + w * 0.025, y);
      X.lineTo(x + (t - 0.5) * w - w * 0.025, y);
      X.fill();
    });
    gr(p, "#1a1a48", (a, b) => cl((a - x) / w + 0.3 + ((b - y + h) / h) * 0.2) * 0.8, { b: [x - w / 2, y - h, x + w / 2, y] });
  });
};

const BOTTLES = [
  "M40,0 L60,0 L60,26 C60,34 74,36 74,48 L74,96 C74,99 72,100 69,100 L31,100 C28,100 26,99 26,96 L26,48 C26,36 40,34 40,26Z",
  "M43,0 L57,0 L57,34 C57,42 68,46 68,58 L68,97 C68,99 66,100 64,100 L36,100 C34,100 32,99 32,97 L32,58 C32,46 43,42 43,34Z",
  "M42,14 L58,14 L58,36 L78,40 C82,41 84,44 84,48 L84,95 C84,98 82,100 79,100 L21,100 C18,100 16,98 16,95 L16,48 C16,44 18,41 22,40 L42,36Z",
  "M43,10 L57,10 L57,36 C74,42 84,56 84,72 C84,90 72,100 50,100 C28,100 16,90 16,72 C16,56 26,42 43,36Z",
];
const bottle = (x, y, s, k, [c, dk, lt], label) => {
  const q = inkBox(x, y, s);
  q(BOTTLES[k], c, dk, lt, [16, 0, 84, 100]);
  const t = k < 2 ? 0 : k === 2 ? 14 : 10;
  q(`M41,${t - 2} L59,${t - 2} L59,${t + 8} L41,${t + 8}Z`, "#f0c46a", "#a86a34", null, [41, t - 2, 59, t + 8]);
  if (label) {
    q(k === 1 ? "M33,66 L67,66 L67,86 L33,86Z" : k === 3 ? oval(50, 72, 19, 14) : "M27,60 L73,60 L73,84 L27,84Z", label);
    q("M42,70 L58,70 L58,72 L42,72Z", mix(label, dk, 0.6));
    q("M45,76 L55,76 L55,78 L45,78Z", mix(label, dk, 0.6));
  }
};
const GLASS = "#dff0e6";
const drinks = {
  martini(x, y, s) {
    const q = inkBox(x, y, s);
    q("M47.800,50 L52.200,50 L52.200,94 L47.800,94Z", GLASS, "#8fbcae", null, [47, 50, 53, 94]);
    q("M28,96 C36,92 64,92 72,96 C74,98 72,100 68,100 L32,100 C28,100 26,98 28,96Z", GLASS, "#8fbcae", "#ffffff", [26, 92, 74, 100]);
    X.save();
    X.globalAlpha = 0.5;
    q("M8,4 L92,4 L52,52 L48,52Z", GLASS);
    X.restore();
    q("M17,14 L83,14 L51.500,50 L48.500,50Z", "#f3e6a4", "#c9a846", "#fffbe0", [17, 14, 83, 50]);
    q("M8,3 L92,3 L92,5 L8,5Z", "#ffffff");
    line([[x - s * 0.22, y - s * 1.08], [x + s * 0.14, y - s * 0.66]], "#c98a4a", s * 0.018);
    for (const [a, b] of [[43, 12], [52, 22]]) {
      q(oval(a, b, 6.5, 5.5), "#8fae4c", "#50762f", "#cfe08a", [a - 7, b - 6, a + 7, b + 6]);
      q(oval(a - 3, b - 2, 2), "#e2513f");
    }
  },
  coupe(x, y, s) {
    const q = inkBox(x, y, s);
    q("M47.800,46 L52.200,46 L52.200,94 L47.800,94Z", GLASS, "#8fbcae", null, [47, 46, 53, 94]);
    q("M28,96 C36,92 64,92 72,96 C74,98 72,100 68,100 L32,100 C28,100 26,98 28,96Z", GLASS, "#8fbcae", "#ffffff", [26, 92, 74, 100]);
    X.save();
    X.globalAlpha = 0.5;
    q("M10,12 L90,12 C90,38 72,50 50,50 C28,50 10,38 10,12Z", GLASS);
    X.restore();
    q("M13,20 L87,20 C84,38 69,47 50,47 C31,47 16,38 13,20Z", "#f08a94", "#b8446a", "#ffd0cc", [13, 20, 87, 47]);
    q("M13,18 C24,14 76,14 87,18 L87,23 C76,26 24,26 13,23Z", "#ffe9e2");
    q("M10,11 L90,11 L90,13 L10,13Z", "#ffffff");
    line([[x + s * 0.12, y - s * 0.86], [x + s * 0.2, y - s * 1.08]], "#7a4a3a", s * 0.014);
    q(oval(60, 13, 6.5), "#d93f4f", "#8a1f42", "#ff9a94", [53, 6, 67, 20]);
  },
  rocks(x, y, s) {
    const q = inkBox(x, y, s);
    X.save();
    X.globalAlpha = 0.5;
    q("M8,24 L92,24 L85,96 C85,99 83,100 80,100 L20,100 C17,100 15,99 15,96Z", GLASS);
    X.restore();
    q("M12,46 L88,46 L83,92 C83,94 81,95 79,95 L21,95 C19,95 17,94 17,92Z", "#e8913c", "#a34a24", "#ffd08a", [12, 46, 88, 95]);
    q("M26,38 L52,34 L56,58 L30,62Z", "#fbe3b4", "#e8a456", "#ffffff", [26, 34, 56, 62]);
    q("M54,50 L76,46 L80,68 L58,72Z", "#f9d79c", "#e8a456", "#ffffff", [54, 46, 80, 72]);
    q("M15,94 L85,94 L85,96 C85,99 83,100 80,100 L20,100 C17,100 15,99 15,96Z", GLASS, "#8fbcae", null, [15, 94, 85, 100]);
    q("M8,23 L92,23 L92,25.500 L8,25.500Z", "#ffffff");
    q(oval(80, 24, 19), "#f39a3c", "#c25f24", null, [61, 5, 99, 43]);
    q(oval(80, 24, 15.500), "#ffe2a4");
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854;
      q(`M80,24 L${80 + Math.cos(a) * 14},${24 + Math.sin(a) * 14} L${80 + Math.cos(a + 0.62) * 14},${24 + Math.sin(a + 0.62) * 14}Z`, "#f7a648");
    }
  },
  highball(x, y, s) {
    const q = inkBox(x, y, s);
    line([[x + s * 0.02, y - s * 0.3], [x + s * 0.16, y - s * 1.22]], "#f2818c", s * 0.028);
    X.save();
    X.globalAlpha = 0.5;
    q("M24,-4 L76,-4 L72,96 C72,99 70,100 68,100 L32,100 C30,100 28,99 28,96Z", GLASS);
    X.restore();
    q("M25.500,14 L74.500,14 L71,92 C71,94 70,95 68,95 L32,95 C30,95 29,94 29,92Z", "#bfe0a0", "#5fa56c", "#f4fbd8", [25, 14, 75, 95]);
    for (const [a, b, t] of [[30, 18, 12], [48, 36, -8], [32, 54, 6], [50, 70, 14]]) q(`M${a},${b} l16,${t / 4} l-1,15 l-16,-${t / 4}Z`, "#f0f9e6", "#a8d49a", null, [a, b, a + 16, b + 16]);
    q(oval(62, 52, 9), "#7fb54a");
    q(oval(62, 52, 7), "#e3f0a4");
    q("M24,-5 L76,-5 L76,-2.500 L24,-2.500Z", "#ffffff");
    for (const [a, l] of [[-2.3, 0.24], [-1.7, 0.28], [-1.15, 0.22], [-2.8, 0.18]]) {
      const [p] = leafP(x - s * 0.1, y - s * 0.98, s * l, s * 0.15, a);
      ink(p, [x - s * 0.4, y - s * 1.3, x + s * 0.1, y - s * 0.9], "#5fa860", "#2a6a4c", "#b4dc88");
    }
  },
  shaker(x, y, s) {
    const q = inkBox(x, y, s);
    q("M30,30 L70,30 L66,96 C66,99 64,100 62,100 L38,100 C36,100 34,99 34,96Z", "#d3dad8", "#6f8a8c", "#ffffff", [30, 30, 70, 100]);
    q("M32,28 C32,14 40,10 50,10 C60,10 68,14 68,28Z", "#e3e8e4", "#7f989a", "#ffffff", [32, 10, 68, 28]);
    q("M43,0 L57,0 L58,11 L42,11Z", "#d3dad8", "#6f8a8c", "#ffffff", [42, 0, 58, 11]);
    q("M29,27 L71,27 L71,32 L29,32Z", "#f0c46a", "#a86a34", null, [29, 27, 71, 32]);
  },
};

Object.assign(PrintScenes, {
  stadium() {
    const hz = port ? 0.66 : 0.63;
    prsky("#2b5484", "#0e1c44", "#9cc9d8", H * (hz + 0.02), { k: 1.05 });
    rs(14);
    for (let i = 0; i < (port ? 50 : 100); i++) flat(wob(R() * W, Math.pow(R(), 1.3) * H * 0.4, rr(0.9, 2.3) * u), "#e6f3ff");
    // the stands curve around the field, full of people
    const bowl = (x) => {
      const t = Math.abs(x / W - 0.5) * 2;
      return H * (hz - 0.035 - (port ? 0.06 : 0.13) * Math.pow(t, 1.7));
    };
    const lights = port ? [[0.1, 0.2, 130, 1], [0.9, 0.2, 130, -1]] : [[0.15, 0.36, 180, 1], [0.85, 0.36, 180, -1], [0.34, 0.2, 100, 1], [0.66, 0.2, 100, -1]];
    for (const [x, h, w, l] of lights) floodlight(W * x, bowl(W * x) + 10 * u, H * h, w * u, l);
    const st = under(bowl);
    flat(st, "#1c2c5a");
    inside(st, () => {
      const CROWD = ["#e2596a", "#f4c04c", "#f6e6d0", "#5f8fc4", "#e2596a", "#d98a6a", "#3f5a94", "#8d7fc4"];
      const rows = port ? 11 : 15;
      for (let j = 0; j < rows; j++)
        for (let x = -10 + (j % 2) * 8 * u; x < W + 10; x += 16 * u * rr(0.9, 1.15)) {
          const t = (j + 0.8) / rows,
            y = lerp(bowl(x), H * (hz + 0.055), t) + rr(-2, 2) * u;
          if (R() < 0.1) continue;
          flat(wob(x, y, rr(4.4, 6) * u, 0.05), mix(pick(CROWD), "#14204a", 0.12 + (1 - t) * 0.28 + rr(0, 0.12)));
        }
      gr(st, "#0e1c44", (a, b) => cl(0.55 - Math.abs(a / W - 0.5) * 0.3 - (b - bowl(a)) / (H * 0.14)) * 0.7);
    });
    X.save();
    X.strokeStyle = "#f6e6d0";
    X.lineWidth = 5 * u;
    X.beginPath();
    for (let x = 0; x <= W; x += 8) X[x ? "lineTo" : "moveTo"](x, bowl(x));
    X.stroke();
    X.restore();
    for (let i = 0; i < (port ? 7 : 13); i++) {
      const x = (W * (i + 0.5)) / (port ? 7 : 13),
        y = bowl(x),
        c = ["#e2596a", "#f4c04c", "#f6e6d0"][i % 3];
      line([[x, y], [x, y - 46 * u]], "#f6e6d0", 3 * u);
      const p = P2();
      p.moveTo(x, y - 46 * u);
      p.quadraticCurveTo(x + 18 * u, y - 54 * u, x + 38 * u, y - 36 * u);
      p.quadraticCurveTo(x + 18 * u, y - 34 * u, x, y - 24 * u);
      flat(p, c);
    }
    // the wall, then the field with its lines running away from us
    const g = H * (hz + 0.055);
    inkRect(-10, g - H * 0.018, W + 20, H * 0.024, 0, "#d8485a", "#8a2348", "#f58a82");
    const F = (x, z) => {
      const k = Math.pow(z, 1.9);
      return [W * (0.5 + (x - 0.5) * lerp(port ? 1.0 : 0.72, port ? 2.3 : 1.75, k)), lerp(g, H * 1.02, k)];
    };
    const grass = rectP(-10, g, W + 20, H);
    flat(grass, "#4c9a68");
    for (let i = 0; i < 9; i += 2) flat(shape([F(-1, i / 9), F(2, i / 9), F(2, (i + 1) / 9), F(-1, (i + 1) / 9)]), "#418a60");
    const ww = (z) => lerp(2.5, 9, z * z) * u;
    for (let i = 0; i <= 9; i++) {
      const z = i / 9;
      line([F(0, z), F(1, z)], "#f4f8e4", ww(z), 0.92);
      for (const x of [0.36, 0.64]) for (const d of [0.028, 0.056, 0.084]) if (z + d < 1.02) line([F(x - 0.012, z + d), F(x + 0.012, z + d)], "#f4f8e4", ww(z) * 0.7, 0.85);
    }
    for (const x of [0, 1]) for (let i = 0; i < 12; i++) line([F(x, i / 12), F(x, (i + 1) / 12)], "#f4f8e4", ww(i / 12) * 1.3, 0.95);
    gr(grass, "#1c5a50", (a, b) => cl(0.2 + Math.abs(a / W - 0.5) * 1.1 + ((b - g) / (H - g)) * 0.35 - 0.3) * 0.75);
    gr(grass, "#b4dc8c", (a, b) => cl(0.55 - Math.hypot((a / W - 0.5) * 1.4, (b - g) / (H * 0.35))) * 0.7);
    // goalposts
    const gy = g + H * 0.004,
      gh = H * (port ? 0.1 : 0.17),
      gw = gh * 0.56,
      gx = W * 0.5;
    const post = (pts) => {
      line(pts, "#a86a1c", gh * 0.05);
      line(pts.map(([a, b]) => [a - gh * 0.008, b]), "#f9cf4a", gh * 0.034);
    };
    post([[gx, gy], [gx, gy - gh * 0.36]]);
    post([[gx - gw, gy - gh], [gx - gw, gy - gh * 0.36], [gx + gw, gy - gh * 0.36], [gx + gw, gy - gh]]);
    const C = [["#d8485a", "#7c1f48", "#ff9c8c"], ["#3f6fb0", "#1c2c64", "#9cc9e8"]];
    if (port) {
      footing(W * 0.27, H * 0.952, 170 * u, 22 * u, "#123c3c");
      football(W * 0.27, H * 0.985, 270 * u, -24);
      footing(W * 0.76, H * 0.952, 150 * u, 22 * u, "#123c3c");
      helmet(W * 0.77, H * 0.96, 230 * u, C[0], true);
    } else {
      footing(W * 0.17, H * 0.925, 230 * u, 30 * u, "#123c3c");
      football(W * 0.17, H * 0.985, 380 * u, -24);
      footing(W * 0.845, H * 0.93, 190 * u, 30 * u, "#123c3c");
      helmet(W * 0.85, H * 0.95, 310 * u, C[0], true);
    }
    prend();
  },
  cookout() {
    const hz = port ? 0.66 : 0.6;
    prsky("#c4e2d8", "#79b8bf", "#fff0c0", H * (hz + 0.05), { k: 0.7 });
    for (const [x, y, w, h] of port
      ? [[0.92, 0.11, 0.5, 0.055], [0.08, 0.36, 0.44, 0.045]]
      : [[0.31, 0.1, 0.2, 0.07], [0.72, 0.2, 0.19, 0.07]])
      prcloud(W * x, H * y, W * w, H * h, "#fffdf2", "#e9cfa4");
    const hill = ridge(H * (hz - 0.02), H * 0.06, 1.8, 6, 3);
    rs(27);
    for (let i = 0; i < (port ? 6 : 14); i++) {
      const x = ((i + rr(0.1, 0.9)) / (port ? 6 : 14)) * W;
      prtree(x, hill(x) + 8 * u, H * (port ? 0.09 : 0.14) * rr(0.8, 1.2), ...pick([["#9ac79a", "#5f9c84", "#e6efae"], ["#b4d08c", "#7da868", "#f4f3b4"]]), i % 3 === 0 ? 1 : 0);
    }
    prhill(hill, "#a5cc98", "#6fa885", "#f0f2b8", { d: H * 0.15 });
    // trees on both sides, then the fence
    const T = (x, y, h, k) => prtree(W * x, H * y, H * h, "#4f9468", "#21594c", "#b8d678", k);
    if (port) {
      T(-0.04, 0.8, 0.42, 0);
      T(1.05, 0.79, 0.38, 0);
    } else {
      T(0.02, 0.8, 0.66, 0);
      T(0.985, 0.8, 0.6, 0);
    }
    const fb = H * (port ? 0.775 : 0.75),
      fh = H * (port ? 0.09 : 0.15),
      bw = 44 * u;
    inkRect(-10, fb - fh * 0.82, W + 20, fh * 0.1, 0, "#b98552", "#7a4a3a");
    inkRect(-10, fb - fh * 0.32, W + 20, fh * 0.1, 0, "#b98552", "#7a4a3a");
    for (let x = -bw * 0.4, i = 0; x < W; x += bw * 1.12, i++) {
      const h = fh * rr(0.97, 1.03),
        p = shape([[x, fb], [x, fb - h + bw * 0.4], [x + bw / 2, fb - h], [x + bw, fb - h + bw * 0.4], [x + bw, fb]]);
      ink(p, [x, fb - h, x + bw, fb], mix("#dca46a", "#c98c58", R()), "#96603f", "#f6d49a", 0.8);
      X.fillStyle = "#7a4a3a";
      for (const b of [0.77, 0.27]) X.fillRect(x + bw * 0.45, fb - fh * b, 4 * u, 4 * u);
    }
    Painted.lamp(
      port
        ? [[-0.03, 0.5, 1.03, 0.46, 0.07]]
        : [[0.06, 0.33, 0.95, 0.35, 0.16]],
      { wire: "#5a4a4a" },
    );
    const lawn = ridge(fb - 6 * u, 10 * u, 2, 12, 2);
    prhill(lawn, "#7fb870", "#3f8462", "#dcea98", { d: H * 0.3 });
    rs(5);
    for (let i = 0; i < (port ? 60 : 130); i++) {
      const x = R() * W,
        z = R(),
        y = lerp(fb + 20 * u, H * 1.01, z),
        h = (9 + z * 16) * u;
      for (const d of [-0.5, 0, 0.5]) line([[x, y], [x + d * h, y - h]], pick(["#4f9468", "#a8cf78", "#3f8462"]), (1.6 + z) * u);
    }
    const table = (x, y, s) => {
      // the bench behind, the crossed legs, the top and its cloth
      footing(x, y, s * 0.72, s * 0.07, "#2a5a4c", 0.7);
      for (const k of [-0.42, 0.42]) {
        line([[x + (k - 0.12) * s, y], [x + (k + 0.1) * s, y - s * 0.46]], "#8a5540", s * 0.035);
        line([[x + (k + 0.12) * s, y], [x + (k - 0.1) * s, y - s * 0.46]], "#a86c4a", s * 0.035);
      }
      inkRect(x - s * 0.68, y - s * 0.25, s * 1.36, s * 0.05, s * 0.01, "#c98c58", "#7a4a3a", "#f0c48a");
      const top = shape([[x - s * 0.58, y - s * 0.52], [x + s * 0.58, y - s * 0.52], [x + s * 0.64, y - s * 0.45], [x - s * 0.64, y - s * 0.45]]),
        drop = P2(),
        n = 10;
      drop.moveTo(x - s * 0.64, y - s * 0.45);
      drop.lineTo(x + s * 0.64, y - s * 0.45);
      for (let i = n; i > 0; i--) {
        const a = x - s * 0.64 + (s * 1.28 * i) / n,
          b = a - (s * 1.28) / n;
        drop.lineTo(a, y - s * 0.31);
        drop.quadraticCurveTo((a + b) / 2, y - s * 0.27, b, y - s * 0.31);
      }
      drop.closePath();
      flat(top, "#fff8ea");
      flat(drop, "#fbeedd");
      gingham(top, [x - s * 0.64, y - s * 0.52, x + s * 0.64, y - s * 0.45], "#e2574e", s * 0.032, 0.1);
      gingham(drop, [x - s * 0.64, y - s * 0.45, x + s * 0.64, y - s * 0.26], "#e2574e", s * 0.032);
      gr(drop, "#8a2f48", (a, b) => cl((a - x) / s + 0.25 + (b - y + s * 0.45) / s) * 0.55, { b: [x - s * 0.66, y - s * 0.46, x + s * 0.66, y - s * 0.25] });
      const t = y - s * 0.47;
      pitcher(x - s * 0.42, t, s * 0.36);
      inkOval(x - s * 0.08, t - s * 0.005, s * 0.2, s * 0.03, "#fffdf4", "#c9b8a8");
      burger(x - s * 0.15, t - s * 0.005, s * 0.15);
      burger(x + s * 0.01, t, s * 0.16);
      melon(x + s * 0.28, t + s * 0.01, s * 0.24, -8);
      melon(x + s * 0.41, t + s * 0.03, s * 0.23, 12);
      for (const [a, c] of [[0.53, "#5fb0b4"], [-0.6, "#f4b23f"]]) inkRect(x + a * s - s * 0.035, t - s * 0.1, s * 0.07, s * 0.11, s * 0.008, c, mix(c, "#2a1a4a", 0.4), mix(c, "#ffffff", 0.5));
    };
    const R0 = ["#d9483f", "#86203f", "#ff9a80"];
    if (port) {
      smokeUp(W * 0.2, H * 0.755, H * 0.2, "#fffdf4");
      footing(W * 0.2, H * 0.9, 130 * u, 18 * u, "#2a5a4c", 0.8);
      grill(W * 0.2, H * 0.9, H * 0.165, R0);
      table(W * 0.66, H * 0.965, 400 * u);
    } else {
      smokeUp(W * 0.165, H * 0.63, H * 0.38, "#fffdf4");
      footing(W * 0.165, H * 0.925, 200 * u, 26 * u, "#2a5a4c", 0.8);
      grill(W * 0.165, H * 0.925, H * 0.35, R0);
      table(W * 0.765, H * 0.945, 540 * u);
    }
    prend();
  },
  movies() {
    const hz = port ? 0.67 : 0.66;
    prsky("#2a5a78", "#0f2147", "#7fc0b4", H * (hz + 0.02), { k: 1 });
    rs(38);
    for (let i = 0; i < (port ? 70 : 150); i++) flat(wob(R() * W, Math.pow(R(), 1.2) * H * 0.56, rr(0.9, 2.6) * u), pick(["#fff6d8", "#d8f0ee"]));
    const mx = W * (port ? 0.84 : 0.83),
      my = H * (port ? 0.1 : 0.17),
      mr = H * (port ? 0.032 : 0.062);
    glow(mx, my, mr * 4, "#fff0c0", 0.35);
    flat(crescent(mx, my, mr, 2.6), "#ffeeb4");
    const back = ridge(H * (hz - 0.015), H * 0.05, 2, 7, 3);
    for (let i = 0; i < (port ? 8 : 18); i++) {
      const x = ((i + rr(0.1, 0.9)) / (port ? 8 : 18)) * W;
      prtree(x, back(x) + 10 * u, H * (port ? 0.09 : 0.15) * rr(0.8, 1.25), "#235062", "#122a4c", "#4f8f8a", i % 3 === 0 ? 1 : 0);
    }
    prhill(back, "#235a5f", "#12314f", "#4f9488", { d: H * 0.14 });
    const ground = ridge(H * (hz + 0.06), H * 0.02, 1.6, 17, 2);
    prhill(ground, "#2c6a5c", "#123450", "#7fb888", { d: H * 0.34 });
    const T = (x, y, h, k) => prtree(W * x, H * y, H * h, "#1b4454", "#0d2140", "#4a8a80", k);
    if (port) {
      T(-0.05, 0.76, 0.4, 0);
      T(1.06, 0.75, 0.36, 0);
    } else {
      T(-0.005, 0.8, 0.62, 0);
      T(0.99, 0.83, 0.7, 0);
      T(0.9, 0.78, 0.3, 1);
    }
    // the screen, with the film just starting
    const [sx, sy, sw] = port ? [W * 0.5, H * 0.79, W * 0.62] : [W * 0.2, H * 0.81, W * 0.27],
      sh = sw * 0.58,
      top = sy - sh * 1.14;
    for (const k of [-1, 1]) {
      line([[sx + k * sw * 0.46, top], [sx + k * sw * 0.47, sy]], "#e9dcc4", sw * 0.014);
      line([[sx + k * sw * 0.465, top + sh * 0.2], [sx + k * sw * 0.6, sy + sh * 0.02]], "#e9dcc4", sw * 0.005, 0.7);
    }
    glow(sx, top + sh / 2, sw * 0.95, "#e8f6e0", 0.5);
    const [qx, qy] = port ? [W * 0.15, H * 0.972] : [W * 0.83, H * 0.93],
      ps = port ? 150 * u : 215 * u;
    // the light from the projector
    const lx = port ? qx + ps * 0.46 : qx - ps * 0.46,
      ly = qy - ps * 0.59;
    if (!port) {
      X.save();
      X.globalCompositeOperation = "screen";
      const g = X.createLinearGradient(lx, 0, sx + sw / 2, 0);
      g.addColorStop(0, "rgba(255,248,210,.5)");
      g.addColorStop(1, "rgba(255,248,210,.1)");
      X.fillStyle = g;
      X.fill(shape([[lx, ly - 8 * u], [sx + sw * 0.5, top], [sx + sw * 0.5, top + sh], [lx, ly + 8 * u]]));
      X.restore();
    }
    const scr = rectP(sx - sw / 2, top, sw, sh, sw * 0.012);
    flat(rectP(sx - sw * 0.515, top - sw * 0.015, sw * 1.03, sh + sw * 0.03, sw * 0.015), "#14264a");
    ink(scr, [sx - sw / 2, top, sx + sw / 2, top + sh], "#fbf3d8", "#e6cfa0", "#ffffff", 0.8);
    inside(scr, () => {
      const cx = sx,
        cy = top + sh / 2,
        r = sh * 0.4;
      X.fillStyle = "rgba(120,96,90,.2)";
      X.beginPath();
      X.moveTo(cx, cy);
      X.arc(cx, cy, sw, -1.5708, 0.6);
      X.fill();
      line([[cx - sw, cy], [cx + sw, cy]], "#4a3f58", sw * 0.005);
      line([[cx, cy - sh], [cx, cy + sh]], "#4a3f58", sw * 0.005);
      X.strokeStyle = "#4a3f58";
      for (const [k, w] of [[1, 0.011], [0.84, 0.006]]) {
        X.lineWidth = sw * w;
        X.beginPath();
        X.arc(cx, cy, r * k, 0, 7);
        X.stroke();
      }
      // a 3, drawn as two bows
      X.lineWidth = sh * 0.085;
      X.lineCap = "round";
      X.strokeStyle = "#d8484e";
      X.beginPath();
      X.arc(cx - sh * 0.012, cy - sh * 0.11, sh * 0.112, -2.5, 1.35);
      X.stroke();
      X.beginPath();
      X.arc(cx - sh * 0.012, cy + sh * 0.118, sh * 0.13, -1.45, 2.5);
      X.stroke();
    });
    meta.lights.push([sx / W, (top + sh / 2) / H, (sw * 0.5) / H]);
    const lit = [sx, sy + H * 0.05, sw * 0.8, H * 0.06],
      pool = ellP(...lit);
    gr(pool, "#d8eeb4", (a, b) => cl(1 - Math.hypot((a - lit[0]) / lit[2], (b - lit[1]) / lit[3])) * 0.75, { b: [lit[0] - lit[2], lit[1] - lit[3], lit[0] + lit[2], lit[1] + lit[3]] });
    const A = [["#d98a5c", "#6a3048", "#ffd8a0"], ["#e9dcd0", "#8a7298", "#ffffff"], ["#b8744c", "#54284a", "#f4b880"], ["#8f88b8", "#3a3268", "#d0caf0"]];
    if (port) {
      rug(W * 0.5, H * 0.892, W * 0.82, H * 0.042, "#c8525e", ["#f4c04c", "#fff0d8", "#f4c04c", "#fff0d8", "#f4c04c"]);
      watcher(W * 0.28, H * 0.882, 112 * u, "point", A[0]);
      watcher(W * 0.43, H * 0.88, 88 * u, "long", A[1]);
      watcher(W * 0.6, H * 0.884, 128 * u, "round", A[2]);
      watcher(W * 0.75, H * 0.88, 80 * u, "round", A[3]);
      footing(qx, qy, ps * 0.6, 16 * u, "#0d2140", 0.8);
      X.save();
      X.translate(2 * qx, 0);
      X.scale(-1, 1);
      projector(qx, qy, ps);
      X.restore();
      footing(W * 0.8, H * 0.975, 110 * u, 16 * u, "#0d2140", 0.8);
      popcorn(W * 0.8, H * 0.978, 170 * u);
    } else {
      rug(sx, H * 0.962, W * 0.31, H * 0.066, "#c8525e", ["#f4c04c", "#fff0d8", "#f4c04c", "#fff0d8", "#f4c04c", "#fff0d8"]);
      watcher(sx - W * 0.098, H * 0.942, 132 * u, "point", A[0]);
      watcher(sx - W * 0.03, H * 0.937, 98 * u, "long", A[1]);
      watcher(sx + W * 0.042, H * 0.947, 150 * u, "round", A[2]);
      watcher(sx + W * 0.106, H * 0.937, 92 * u, "round", A[3]);
      footing(qx, qy, ps * 0.6, 20 * u, "#0d2140", 0.8);
      projector(qx, qy, ps);
      footing(W * 0.695, H * 0.965, 140 * u, 20 * u, "#0d2140", 0.8);
      popcorn(W * 0.695, H * 0.968, 220 * u);
    }
    prend();
  },
  cocktails() {
    const bg = full();
    flat(bg, "#1d5f57");
    gr(bg, "#0e3340", (a, b) => cl(Math.hypot((a / W - 0.5) * 1.25, (b / H - 0.42) * 1.1) * 1.5 - 0.35), { s: 1 });
    gr(bg, "#3f9480", (a, b) => cl(0.62 - Math.hypot((a / W - 0.5) * 1.6, (b / H - 0.34) * 1.7)) * 0.8, { a: 0.6, s: 1 });
    // fans on the wallpaper, fainter in the middle
    const fr = 66 * u;
    for (let j = 0, y = 0; y < H * 0.95; y += fr, j++)
      for (let x = (j % 2) * fr; x < W + fr; x += 2 * fr) {
        const c = Math.hypot((x / W - 0.5) * (port ? 1.5 : 1.7), (y / H - 0.33) * 1.6);
        X.strokeStyle = css("#e6b866", cl(c * 0.75 - 0.2, 0.05, 0.42));
        X.lineWidth = 2 * u;
        for (const k of [0.97, 0.7, 0.43]) {
          X.beginPath();
          X.arc(x, y, fr * k, 3.1416, 0);
          X.stroke();
        }
      }
    const G = [
      [["#b8503c", "#5c1f34", "#f4a07a"], "#fff0d0"],
      [["#4f8a5c", "#1f4a44", "#a8d488"], "#fbe6b8"],
      [["#e2a23c", "#8f4a24", "#ffe08a"], "#fff6e2"],
      [["#4a7fa0", "#1f3558", "#a4d4e0"], "#fff0d0"],
      [["#8a4a7c", "#3a1f4c", "#dca0c0"], "#fbe6b8"],
      [["#e9dcc0", "#a8875c", "#ffffff"], "#d8604c"],
    ];
    const ct = H * (port ? 0.865 : 0.835);
    /** An arched niche with shelves of bottles. */
    const niche = (x, w, y0, shelves, seed) => {
      const arch = (g) => {
        const p = P2(),
          r = w / 2 + g;
        p.moveTo(x - r, ct + 20);
        p.lineTo(x - r, y0 + w / 2);
        p.arc(x, y0 + w / 2, r, 3.1416, 0);
        p.lineTo(x + r, ct + 20);
        p.closePath();
        return p;
      };
      flat(arch(16 * u), "#e6b866");
      gr(arch(16 * u), "#8f5a30", (a) => cl((a - x) / w + 0.35), { b: [x - w, y0 - 40, x + w, ct] });
      const a = arch(0);
      flat(a, "#7a3f3c");
      gr(a, "#f0a860", (m, n) => cl(1.05 - Math.hypot((m - x) / (w * 0.62), (n - (y0 + w * 0.55)) / (ct - y0) / 0.8)) * 0.9, { b: [x - w, y0, x + w, ct] });
      glow(x, y0 + w * 0.45, w * 0.7, "#ffcf80", 0.45);
      rs(seed);
      inside(a, () => {
        shelves.forEach((sy, j) => {
          const b = H * sy,
            s = (port ? 100 : 124) * u * (j ? 1 : 0.94),
            n = Math.floor((w * (j ? 0.94 : 0.8)) / (s * 0.64));
          for (let i = 0; i < n; i++) {
            const q = G[(i * 2 + j * 3 + seed) % G.length];
            bottle(x + (i - (n - 1) / 2) * s * 0.64, b, s * [1, 1.04, 0.84, 0.82][(i + j + seed) % 4], (i + j + seed) % 4, ...q);
          }
          inkRect(x - w, b, 2 * w, 13 * u, 0, "#d89c5c", "#7a4034", "#ffdca0");
        });
      });
      meta.lights.push([x / W, (y0 + w * 0.4) / H, (w * 0.5) / H]);
    };
    if (port) niche(W * 0.5, W * 0.8, H * 0.49, [0.655, 0.765], 3);
    else {
      niche(W * 0.145, W * 0.22, H * 0.25, [0.5, 0.665], 3);
      niche(W * 0.855, W * 0.22, H * 0.25, [0.5, 0.665], 8);
    }
    const globe = (x, y, r) => {
      line([[W * x, 0], [W * x, H * y - r]], "#e6b866", 3.4 * u);
      flat(rectP(W * x - r * 0.3, H * y - r * 1.25, r * 0.6, r * 0.34, r * 0.06), "#e6b866");
      glow(W * x, H * y, r * 4.2, "#ffdc94", 0.5);
      const p = wob(W * x, H * y, r, 0.005);
      flat(p, "#fff2c8");
      gr(p, "#f0b45c", (a, b) => cl((Math.hypot(a - W * x + r * 0.3, b - H * y + r * 0.3) / r - 0.75) * 1.1), { b: [W * x - r, H * y - r, W * x + r, H * y + r] });
      meta.lights.push([x, y, (r * 2.4) / H]);
    };
    if (port) {
      globe(0.08, 0.085, 34 * u);
      globe(0.92, 0.06, 34 * u);
    } else {
      globe(0.06, 0.15, 44 * u);
      globe(0.23, 0.1, 38 * u);
      globe(0.77, 0.1, 38 * u);
      globe(0.94, 0.15, 44 * u);
    }
    // the bar
    const front = rectP(-10, ct, W + 20, H);
    flat(front, "#8f4a3c");
    const bw = 40 * u;
    for (let x = 0; x < W; x += bw) ink(rectP(x + 2 * u, ct, bw - 4 * u, H * 0.3, 0), [x, ct - 60, x + bw, ct + 60], "#a85a44", "#5c2638", "#e69a6a", 0.8);
    gr(front, "#3a1a34", (a, b) => cl((b - ct) / (H - ct) - 0.1) * 0.85);
    inkRect(-10, ct + H * 0.026, W + 20, 9 * u, 0, "#e6b866", "#9a6030");
    inkRect(-10, ct, W + 20, H * 0.03, 0, "#f6ecdc", "#c8ac9c", "#ffffff");
    rs(52);
    for (let i = 0; i < (port ? 10 : 22); i++) {
      const x = R() * W;
      line([[x, ct + 3 * u], [x + rr(10, 50) * u, ct + rr(10, 16) * u], [x + rr(40, 90) * u, ct + H * 0.027]], "#b8a0a0", 1.4 * u, 0.6);
    }
    const b = ct + H * 0.008;
    if (port) {
      drinks.martini(W * 0.16, b, 165 * u);
      drinks.rocks(W * 0.37, b, 100 * u);
      drinks.highball(W * 0.83, b, 135 * u);
      drinks.coupe(W * 0.63, b, 135 * u);
    } else {
      drinks.shaker(W * 0.055, b, 200 * u);
      drinks.martini(W * 0.145, b, 225 * u);
      drinks.rocks(W * 0.245, b, 128 * u);
      drinks.coupe(W * 0.755, b, 185 * u);
      drinks.highball(W * 0.855, b, 190 * u);
      drinks.rocks(W * 0.945, b, 120 * u);
    }
    prend();
  },
});

// ---------- painted: brunch, a reading room and a campfire
/** Fills a path and paints over it in short strokes: light from the upper left, shade at the lower right. `b` is its box. */
const oil = (p, b, c, dk, lt, n = 70, a = 0.5) => {
  flat(p, c);
  const w = b[2] - b[0],
    h = b[3] - b[1],
    z = Math.min(w, h);
  inside(p, () => {
    for (let i = 0; i < n; i++) {
      const s = R(),
        t = R(),
        v = s * 0.6 + t * 0.5 + rr(-0.12, 0.12);
      dab(b[0] + s * w, b[1] + t * h, z * rr(0.06, 0.14), z * rr(0.02, 0.05), rr(-0.7, 0.3), jit(v < 0.5 ? mix(lt, c, v * 2) : mix(c, dk, cl(v * 2 - 1)), 4), a);
    }
  });
  return p;
};
const oilBox = (x, y, s, rot = 0, flip = false) =>
  boxed((p, b, c, dk, lt, z, n, a) => {
    if (!dk) return flat(p, c);
    const e = z ? [x - s / 2 + (z[0] * s) / 100, y - s + (z[1] * s) / 100, x - s / 2 + (z[2] * s) / 100, y - s + (z[3] * s) / 100] : [x - s / 2, y - s, x + s / 2, y];
    oil(p, e, c, dk, lt, n, a);
  })(x, y, s, rot, flip);
const castShade = (x, y, w, h, c, a = 0.1) => {
  for (let i = 0; i < 40; i++) dab(x + rr(-0.6, 0.75) * w, y + rr(-0.4, 0.6) * h, w * rr(0.15, 0.4), h * rr(0.2, 0.5), 0, c, a);
};
const steam = (x, y, s, c = "#ffffff") => {
  for (const [d, o] of [[-0.12, 0], [0.1, 2]])
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      dab(x + (d + Math.sin(t * 6 + o) * 0.07) * s, y - t * s, s * 0.04 * (0.6 + t), s * 0.055, 0.2, c, 0.2 * Math.sin(t * 3.14));
    }
};
const plate = (x, y, w) => {
  castShade(x + w * 0.08, y + w * 0.03, w * 0.6, w * 0.1, "#7a86ac");
  oil(ellP(x, y, w / 2, w * 0.085), [x - w / 2, y - w * 0.09, x + w / 2, y + w * 0.09], "#f3f5f8", "#a9b8d4", "#ffffff", 60);
  oil(ellP(x, y - w * 0.008, w * 0.36, w * 0.052), [x - w * 0.36, y - w * 0.06, x + w * 0.36, y + w * 0.05], "#e4eaf2", "#b4c2da", "#ffffff", 30);
};
const pancakes = (x, y, s) => {
  plate(x, y, s * 1.25);
  for (let i = 0; i < 5; i++) {
    const b = y - s * (0.035 + i * 0.095),
      dx = [0, 0.02, -0.015, 0.012, -0.005][i] * s,
      w = s * [0.43, 0.42, 0.425, 0.41, 0.4][i],
      p = P2();
    p.moveTo(x + dx - w, b - s * 0.05);
    p.ellipse(x + dx, b - s * 0.05, w, s * 0.085, 0, 3.1416, 0);
    p.bezierCurveTo(x + dx + w * 1.04, b + s * 0.02, x + dx + w * 0.8, b + s * 0.055, x + dx, b + s * 0.06);
    p.bezierCurveTo(x + dx - w * 0.8, b + s * 0.055, x + dx - w * 1.04, b + s * 0.02, x + dx - w, b - s * 0.05);
    oil(p, [x - w, b - s * 0.12, x + w, b + s * 0.07], "#efc07a", "#b8743c", "#ffe6b0", 60);
    oil(ellP(x + dx, b - s * 0.05, w * 0.97, s * 0.078), [x - w, b - s * 0.13, x + w, b + s * 0.03], "#d9924a", "#a8602c", "#f2bd74", 50);
  }
  const t = y - s * 0.465;
  const q = oilBox(x, y - s * 0.2, s * 0.8);
  q("M12,62 C20,50 80,50 88,62 C92,68 86,72 86,84 C86,92 79,92 79,84 C79,76 74,74 70,78 L70,96 C70,104 62,104 62,96 L61,80 C54,76 46,78 42,82 L41,90 C41,97 34,97 34,90 L33,80 C28,74 24,76 23,82 C22,88 16,88 16,82 C16,74 8,70 12,62Z", "#b8601f", "#7c3414", "#f0a850", [10, 52, 90, 100], 60);
  const bt = shape([[x - s * 0.1, t - s * 0.03], [x + s * 0.03, t - s * 0.07], [x + s * 0.11, t - s * 0.02], [x - s * 0.02, t + s * 0.025]]);
  flat(shape([[x - s * 0.1, t - s * 0.03], [x - s * 0.02, t + s * 0.025], [x + s * 0.11, t - s * 0.02], [x + s * 0.11, t + s * 0.02], [x - s * 0.02, t + s * 0.068], [x - s * 0.1, t + s * 0.01]]), "#eebd4c");
  oil(bt, [x - s * 0.1, t - s * 0.07, x + s * 0.11, t + s * 0.03], "#fbe08a", "#f0c45c", "#fff6cc", 20);
  for (const [a, b, r, c] of [[-0.24, 0.02, 0.05, 0], [-0.17, -0.035, 0.048, 1], [0.2, -0.02, 0.05, 0], [0.26, 0.04, 0.045, 1], [-0.5, 0.42, 0.05, 1], [-0.43, 0.45, 0.048, 0], [0.52, 0.44, 0.05, 0]]) berry(x + a * s, t + b * s, r * s, c);
};
const berry = (x, y, r, k) => {
  oil(circP(x, y, r), [x - r, y - r, x + r, y + r], ...(k ? ["#4a5a9c", "#26305e", "#9cb0dc"] : ["#d8404e", "#8c1f3c", "#ff9a90"]), 26);
  if (k) flat(starP(x, y - r * 0.2, r * 0.4), "#2c3666");
  else for (let i = 0; i < 6; i++) dab(x + rr(-0.6, 0.6) * r, y + rr(-0.5, 0.6) * r, r * 0.07, r * 0.1, 0, "#ffd9a0", 0.9);
};
const coffee = (x, y, s) => {
  plate(x, y, s * 1.3);
  X.strokeStyle = "#5f9fae";
  X.lineWidth = s * 0.075;
  X.beginPath();
  X.ellipse(x + s * 0.4, y - s * 0.34, s * 0.15, s * 0.14, 0, -1.8, 1.9);
  X.stroke();
  const p = P2();
  p.moveTo(x - s * 0.42, y - s * 0.54);
  p.bezierCurveTo(x - s * 0.4, y - s * 0.16, x - s * 0.24, y - s * 0.02, x, y - s * 0.02);
  p.bezierCurveTo(x + s * 0.24, y - s * 0.02, x + s * 0.4, y - s * 0.16, x + s * 0.42, y - s * 0.54);
  p.closePath();
  oil(p, [x - s * 0.42, y - s * 0.54, x + s * 0.42, y], "#6fb0bc", "#2f6a86", "#c8e8e4", 90);
  oil(ellP(x, y - s * 0.54, s * 0.42, s * 0.085), [x - s * 0.42, y - s * 0.62, x + s * 0.42, y - s * 0.45], "#e8f4f2", "#9cc4cc", "#ffffff", 20);
  oil(ellP(x, y - s * 0.53, s * 0.37, s * 0.066), [x - s * 0.37, y - s * 0.6, x + s * 0.37, y - s * 0.46], "#8a5434", "#5a3020", "#c08a5c", 30);
  flat(heartShape(x, y - s * 0.53, s * 0.13), "#f6e2c4");
  steam(x, y - s * 0.62, s * 0.85);
};
const heartShape = (x, y, r) => {
  const p = P2();
  p.addPath(new Path2D(SUITS.heart), new DOMMatrix([(r * 2) / 100, 0, 0, (r * 0.8) / 100, x - r, y - r * 0.4]));
  return p;
};
const carafe = (x, y, s) => {
  castShade(x + s * 0.12, y, s * 0.4, s * 0.05, "#7a86ac", 0.12);
  const q = oilBox(x, y, s);
  q("M40,2 L62,0 L60,26 C74,36 80,52 80,70 C80,90 74,98 66,100 L34,100 C26,98 20,90 20,70 C20,52 28,36 42,26Z", "#e6f0f0", "#a4bccc", "#ffffff", [20, 0, 80, 100], 80);
  q("M36,40 C42,36 60,36 66,40 C74,50 76,60 76,70 C76,88 71,95 65,96 L35,96 C29,95 24,88 24,70 C24,60 28,50 36,40Z", "#f9b04a", "#d9702c", "#ffe29a", [24, 38, 76, 96], 100);
  q("M36,40 C42,36 60,36 66,40 C60,44 42,44 36,40Z", "#ffd078");
  q("M30,54 C28,64 28,78 32,88 C28,80 26,64 30,54Z", "#fff6dc");
};
const tumbler = (x, y, s) => {
  castShade(x + s * 0.12, y, s * 0.4, s * 0.06, "#7a86ac", 0.12);
  const q = oilBox(x, y, s);
  q("M24,6 L76,6 L70,97 C70,99 68,100 66,100 L34,100 C32,100 30,99 30,97Z", "#e6f0f0", "#a4bccc", "#ffffff", [24, 6, 76, 100], 40);
  q("M27,26 L73,26 L68,93 C68,95 67,96 65,96 L35,96 C33,96 32,95 32,93Z", "#f9b04a", "#d9702c", "#ffe29a", [27, 26, 73, 96], 60);
  q(oval(50, 26, 23, 4), "#ffd078");
  q(oval(76, 12, 17), "#f39a3c");
  q(oval(76, 12, 13.500), "#ffd99a");
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854;
    q(`M76,12 L${76 + Math.cos(a) * 12},${12 + Math.sin(a) * 12} L${76 + Math.cos(a + 0.6) * 12},${12 + Math.sin(a + 0.6) * 12}Z`, "#f7a648");
  }
};
const croissants = (x, y, s) => {
  castShade(x + s * 0.1, y, s * 0.65, s * 0.07, "#7a86ac");
  const one = (a, b, k, rot) => {
    const q = oilBox(a, b, k, rot);
    // rolled layers, the middle one on top
    for (const [d, z] of [
      ["M2,74 C0,60 6,48 16,42 L28,58 C20,62 14,70 10,78 C6,80 3,78 2,74Z", [0, 42, 28, 80]],
      ["M98,74 C100,60 94,48 84,42 L72,58 C80,62 86,70 90,78 C94,80 97,78 98,74Z", [72, 42, 100, 80]],
      ["M12,50 C14,36 24,26 36,24 L42,54 C34,54 26,58 22,64 C16,62 12,56 12,50Z", [12, 24, 42, 64]],
      ["M88,50 C86,36 76,26 64,24 L58,54 C66,54 74,58 78,64 C84,62 88,56 88,50Z", [58, 24, 88, 64]],
      ["M30,30 C36,16 64,16 70,30 C72,42 68,54 60,60 C54,62 46,62 40,60 C32,54 28,42 30,30Z", [30, 16, 70, 62]],
    ]) {
      const p = q(d, "#e0a04c", "#a86230", "#ffe2a4", z, 46, 0.45);
      X.strokeStyle = css("#7e421f", 0.85);
      X.lineWidth = k * 0.02;
      X.stroke(p);
    }
  };
  oil(ellP(x, y - s * 0.34, s * 0.54, s * 0.09), [x - s * 0.54, y - s * 0.43, x + s * 0.54, y - s * 0.25], "#8a5a38", "#5c3828", "#a87848", 20);
  one(x - s * 0.24, y - s * 0.2, s * 0.56, -10);
  one(x + s * 0.25, y - s * 0.19, s * 0.56, 10);
  one(x, y - s * 0.12, s * 0.6, 0);
  const p = P2();
  p.moveTo(x - s * 0.56, y - s * 0.36);
  p.bezierCurveTo(x - s * 0.3, y - s * 0.28, x + s * 0.3, y - s * 0.28, x + s * 0.56, y - s * 0.36);
  p.bezierCurveTo(x + s * 0.54, y - s * 0.1, x + s * 0.44, y, x + s * 0.34, y);
  p.lineTo(x - s * 0.34, y);
  p.bezierCurveTo(x - s * 0.44, y, x - s * 0.54, y - s * 0.1, x - s * 0.56, y - s * 0.36);
  oil(p, [x - s * 0.56, y - s * 0.36, x + s * 0.56, y], "#c08a52", "#7a4c30", "#eec48a", 60);
  inside(p, () => {
    for (let j = 0; j < 7; j++)
      for (let i = -12; i < 13; i++) dab(x + (i + (j % 2) * 0.5) * s * 0.05, y - s * 0.02 - j * s * 0.05, s * 0.026, s * 0.016, 0.15, pick(["#e0b07a", "#cf9c62", "#a8703f"]), 0.95);
  });
};
const fruitBowl = (x, y, s) => {
  castShade(x + s * 0.1, y, s * 0.6, s * 0.07, "#7a86ac");
  for (const [a, b, r, c] of [[-0.26, 0.5, 0.15, 0], [0.02, 0.56, 0.16, 1], [0.28, 0.5, 0.15, 2], [-0.12, 0.68, 0.14, 1], [0.15, 0.7, 0.14, 0]]) {
    const p = circP(x + a * s, y - b * s, r * s);
    oil(p, [x + (a - r) * s, y - (b + r) * s, x + (a + r) * s, y - (b - r) * s], ...[["#e0554a", "#94253c", "#ffb08a"], ["#f6a03c", "#c8622a", "#ffdc8c"], ["#a4c25a", "#5f8a44", "#e6f0a4"]][c], 50);
    if (c !== 1) line([[x + a * s, y - (b + r * 0.75) * s], [x + (a + 0.03) * s, y - (b + r * 1.25) * s]], "#5f4a34", s * 0.014);
  }
  const p = P2();
  p.moveTo(x - s * 0.52, y - s * 0.46);
  p.bezierCurveTo(x - s * 0.48, y - s * 0.14, x - s * 0.28, y - s * 0.05, x - s * 0.17, y - s * 0.04);
  p.lineTo(x - s * 0.2, y);
  p.lineTo(x + s * 0.2, y);
  p.lineTo(x + s * 0.17, y - s * 0.04);
  p.bezierCurveTo(x + s * 0.28, y - s * 0.05, x + s * 0.48, y - s * 0.14, x + s * 0.52, y - s * 0.46);
  p.quadraticCurveTo(x, y - s * 0.38, x - s * 0.52, y - s * 0.46);
  oil(p, [x - s * 0.52, y - s * 0.46, x + s * 0.52, y], "#f1f3f6", "#9caccc", "#ffffff", 90);
  inside(p, () => {
    for (let i = -8; i < 9; i++) dab(x + i * s * 0.065, y - s * (0.33 - Math.abs(i) * 0.002), s * 0.018, s * 0.018, 0, "#5f86b8", 0.9);
    for (let i = -8; i < 9; i++) dab(x + (i + 0.5) * s * 0.065, y - s * 0.27, s * 0.012, s * 0.02, 0, "#5f86b8", 0.7);
  });
};
const bouquet = (x, y, s, cs) => {
  castShade(x + s * 0.06, y, s * 0.24, s * 0.04, "#7a86ac", 0.12);
  for (let i = 0; i < 26; i++) {
    const a = rr(-2.7, -0.45),
      l = s * rr(0.28, 0.5);
    line([[x, y - s * 0.36], [x + Math.cos(a) * l, y - s * 0.36 + Math.sin(a) * l]], "#5f8a5c", s * 0.008);
    dab(x + Math.cos(a) * l, y - s * 0.36 + Math.sin(a) * l, s * 0.05, s * 0.02, a + rr(-0.6, 0.6), jit(pick(["#6f9c62", "#4f8258", "#a4c07c"]), 8), 1);
  }
  const F = [];
  for (let i = 0; i < 17; i++) {
    const a = rr(-2.9, -0.24),
      l = s * rr(0.08, 0.44);
    F.push([x + Math.cos(a) * l * 0.86, y - s * 0.4 + Math.sin(a) * l, s * rr(0.055, 0.085), pick(cs)]);
  }
  F.sort((a, b) => a[1] - b[1]);
  for (const [a, b, r, c] of F) {
    for (let k = 2; k >= 0; k--)
      for (let i = 0; i < 8; i++) {
        const t = i * 0.785 + k * 0.4,
          d = r * (0.28 + k * 0.28);
        dab(a + Math.cos(t) * d, b + Math.sin(t) * d * 0.85, r * 0.42, r * 0.32, t + 1.57, jit(mix(c, k === 2 ? "#fffaf0" : "#8a3a50", k === 2 ? 0.3 : (2 - k) * 0.14), 6), 0.96);
      }
    dab(a, b, r * 0.2, r * 0.17, 0, mix(c, "#8a3a50", 0.4), 1);
  }
  const q = oilBox(x, y, s * 0.44);
  q("M28,4 L72,4 C70,20 82,36 82,62 C82,88 72,100 64,100 L36,100 C28,100 18,88 18,62 C18,36 30,20 28,4Z", "#8fb4c4", "#4a6f94", "#dcf0f0", [18, 4, 82, 100], 80);
};

const SPINES = [
  ["#a8483c", "#5f2034", "#e08a68"],
  ["#3f7a78", "#1f4050", "#8cc0b0"],
  ["#d9a04a", "#8f5a2c", "#ffdc94"],
  ["#4a5a94", "#26305c", "#92a8d8"],
  ["#7a8f56", "#3f5440", "#bccc8c"],
  ["#e2cfae", "#9a8068", "#fff4dc"],
  ["#8a5080", "#482a50", "#c898bc"],
  ["#c8704a", "#7a3430", "#f4ae80"],
];
const bookUpright = (x, y, w, h, k, lean = 0) => {
  X.save();
  X.translate(x, y);
  X.rotate(lean);
  const c = SPINES[k % SPINES.length];
  oil(rectP(0, -h, w, h, w * 0.1), [0, -h, w, 0], ...c, 14, 0.4);
  X.fillStyle = css(k % 3 ? "#f4dca0" : c[1], 0.85);
  for (const b of k % 2 ? [0.14, 0.18, 0.84] : [0.2, 0.76, 0.8]) X.fillRect(w * 0.08, -h * (1 - b), w * 0.84, h * 0.014 + 1);
  if (k % 4 === 1) X.fillRect(w * 0.32, -h * 0.64, w * 0.36, h * 0.24);
  X.fillStyle = "rgba(255,255,255,.14)";
  X.fillRect(w * 0.1, -h, w * 0.14, h);
  X.fillStyle = "rgba(20,10,40,.26)";
  X.fillRect(w * 0.82, -h, w * 0.18, h);
  X.restore();
};
const booksFlat = (x, y, w, n, k) => {
  for (let i = 0; i < n; i++) {
    const h = w * 0.17,
      ww = w * [1, 0.9, 0.96, 0.82][(i + k) % 4],
      dx = [0, 0.03, -0.03, 0.02][(i + k) % 4] * w,
      c = SPINES[(i * 3 + k) % SPINES.length];
    flat(rectP(x - ww / 2 + dx + ww * 0.03, y - h * 0.86, ww * 0.95, h * 0.72), "#f6ead0");
    oil(rectP(x - ww / 2 + dx, y - h, ww, h, h * 0.2), [x - ww / 2, y - h, x + ww / 2, y], ...c, 24, 0.4);
    X.fillStyle = css("#f4dca0", 0.8);
    for (const b of [0.12, 0.84]) X.fillRect(x - ww / 2 + dx + ww * b, y - h, ww * 0.02, h);
    y -= h;
  }
  return y;
};
/** A bookcase from x0 to x1 with its shelves at `ys`, all in pixels. */
const bookcase = (x0, x1, y0, ys, sh) => {
  const bot = ys[ys.length - 1] + 14 * u;
  flat(rectP(x0, y0, x1 - x0, bot - y0), "#2c2430");
  const g = X.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, "rgba(10,8,24,.35)");
  g.addColorStop(0.5, "rgba(120,70,50,.25)");
  g.addColorStop(1, "rgba(10,8,24,.35)");
  X.fillStyle = g;
  X.fillRect(x0, y0, x1 - x0, bot - y0);
  ys.forEach((y, j) => {
    const top = j ? ys[j - 1] + 14 * u : y0 + 16 * u,
      room = y - top;
    inside(rectP(x0, top, x1 - x0, room), () => {
      let x = x0 + rr(2, 8) * u;
      while (x < x1 - 8 * u) {
        const r = R();
        if (r < 0.07 && x + 90 * u < x1) {
          booksFlat(x + 44 * u, y, 78 * u, 2 + ((R() * 2) | 0), (R() * 8) | 0);
          x += 92 * u;
        } else if (r < 0.1 && x + 70 * u < x1) {
          // a small plant in a pot
          for (let i = 0; i < 26; i++) {
            const a = rr(-2.9, -0.25),
              l = rr(16, 44) * u;
            dab(x + 34 * u + Math.cos(a) * l, y - 28 * u + Math.sin(a) * l, 11 * u, 4.6 * u, a, jit(pick(["#5f9a6a", "#86b878", "#3f7458"]), 8), 1);
          }
          oil(shape([[x + 15 * u, y - 34 * u], [x + 53 * u, y - 34 * u], [x + 47 * u, y], [x + 21 * u, y]]), [x + 15 * u, y - 34 * u, x + 53 * u, y], "#d8825a", "#8a4038", "#ffc09a", 16);
          x += 72 * u;
        } else {
          const w = rr(15, 30) * u;
          bookUpright(x, y, w, room * rr(0.6, 0.9), (R() * 16) | 0, R() < 0.06 ? 0.1 : 0);
          x += w + (R() < 0.06 ? 14 : 1.4) * u;
        }
      }
      X.fillStyle = vgrad(top, top + room * 0.4, [[0, "#140c22", 0.55], [1, "#140c22", 0]]);
      X.fillRect(x0, top, x1 - x0, room * 0.4);
    });
    oil(rectP(x0, y, x1 - x0, 14 * u), [x0, y, x1, y + 14 * u], "#8a5a44", "#4a2c34", "#c8926a", 60);
  });
  for (const x of [x0, x1 - 16 * u]) oil(rectP(x, y0, 16 * u, bot - y0), [x, y0, x + 16 * u, bot], "#7c4e3e", "#42262e", "#b8805c", 90);
  oil(rectP(x0 - 8 * u, y0 - 8 * u, x1 - x0 + 16 * u, 24 * u, 3 * u), [x0, y0 - 8 * u, x1, y0 + 16 * u], "#8a5a44", "#4a2c34", "#c8926a", 60);
};
const armchair = (x, y, s, [c, dk, lt], flip) => {
  const q = oilBox(x, y, s, 0, flip);
  castShade(x, y, s * 0.6, s * 0.06, "#120c20", 0.2);
  for (const a of [16, 78]) q(`M${a},90 L${a + 7},90 L${a + 5},101 L${a + 2},101Z`, "#5a3430");
  q("M20,70 C14,40 14,6 32,0 C44,-4 58,-4 70,0 C88,6 88,40 82,70Z", c, dk, lt, [14, -4, 88, 70], 170);
  for (const [a, b] of [[34, 30], [43, 38.500], [59, 63.500], [68, 72]]) {
    const e = (v) => x + ((flip ? 50 - v : v - 50) * s) / 100;
    for (const [o, c1, k] of [[0, dk, 0.55], [0.9, lt, 0.35]]) {
      X.save();
      X.strokeStyle = css(c1, k);
      X.lineWidth = s * 0.008;
      X.beginPath();
      X.moveTo(e((a + b) / 2 + o), y - s * 0.97);
      X.quadraticCurveTo(e(b === 38.5 || b === 63.5 ? (a + b) / 2 + o : a < 50 ? a + o : b + o), y - s * 0.75, e((a + b) / 2 + o), y - s * 0.42);
      X.stroke();
      X.restore();
    }
  }
  q("M18,62 C24,54 78,54 84,62 L84,80 L18,80Z", mix(c, lt, 0.3), dk, lt, [18, 56, 84, 80], 90);
  q("M4,52 C4,42 22,42 23,52 L24,92 L6,92Z", c, dk, lt, [4, 44, 24, 92], 70);
  q("M98,52 C98,42 80,42 79,52 L78,92 L96,92Z", mix(c, dk, 0.2), dk, lt, [78, 44, 98, 92], 70);
  q("M20,78 L82,78 L82,93 L20,93Z", mix(c, dk, 0.25), dk, c, [20, 78, 82, 93], 60);
  // a cushion, and a blanket over one arm
  q("M34,34 C42,38 54,36 60,30 C64,38 66,50 64,58 C54,56 42,58 34,62 C32,52 32,42 34,34Z", "#e9b45c", "#a86a34", "#ffe6a4", [32, 30, 66, 62], 60);
  const b = q("M2,48 C6,39 20,39 24,47 L27,80 L25,82 L22,80 L20,83 L17,81 L14,84 L11,81 L8,84 L5,81 L3,83Z", "#ead9c4", "#a4848c", "#ffffff", [2, 40, 27, 84], 50);
  inside(b, () => {
    for (const k of [56, 60, 70, 74]) q(`M0,${k} L30,${k - 2} L30,${k - 0.500} L0,${k + 1.500}Z`, "#c05c54");
  });
};
const floorLamp = (x, y, h) => {
  line([[x, y], [x, y - h * 0.82]], "#c79a5a", h * 0.014);
  oil(ellP(x, y, h * 0.1, h * 0.018), [x - h * 0.1, y - h * 0.018, x + h * 0.1, y + h * 0.018], "#a8763f", "#5f3c2c", "#f0cf8c", 20);
  glow(x, y - h * 0.84, h * 0.85, "#ffb85c", 0.55);
  const p = shape([[x - h * 0.08, y - h], [x + h * 0.08, y - h], [x + h * 0.145, y - h * 0.78], [x - h * 0.145, y - h * 0.78]]);
  const g = X.createRadialGradient(x, y - h * 0.84, h * 0.01, x, y - h * 0.87, h * 0.18);
  g.addColorStop(0, "#fffbe0");
  g.addColorStop(0.5, "#ffe09a");
  g.addColorStop(1, "#eda85a");
  X.fillStyle = g;
  X.fill(p);
  line([[x - h * 0.145, y - h * 0.78], [x + h * 0.145, y - h * 0.78]], "#c87c3c", h * 0.008);
  line([[x - h * 0.08, y - h], [x + h * 0.08, y - h]], "#c87c3c", h * 0.008);
  meta.lights.push([x / W, (y - h * 0.86) / H, (h * 0.5) / H]);
};
const sleepingCat = (x, y, s, [c, dk, lt]) => {
  const q = oilBox(x, y, s);
  q("M8,82 C4,60 24,44 50,44 C78,44 96,60 94,80 C93,94 82,100 64,100 L30,100 C16,100 9,94 8,82Z", c, dk, lt, [6, 44, 95, 100], 130);
  for (const a of [56, 66, 76]) q(`M${a},45 C${a + 5},52 ${a + 6},60 ${a + 4},68 L${a + 8},66 C${a + 10},58 ${a + 8},52 ${a + 5},47Z`, dk);
  q("M94,78 C98,94 84,104 62,102 C46,101 34,100 28,96 C40,94 54,95 64,93 C78,91 84,86 86,78Z", mix(c, dk, 0.25), dk, lt, [28, 78, 97, 103], 50);
  q("M10,62 L9,42 L22,50 C27,48 33,48 38,50 L50,43 L48,63 C50,76 42,86 29,86 C16,86 8,76 10,62Z", c, dk, lt, [8, 42, 50, 86], 70);
  for (const a of [18, 34]) line([[x + ((a - 50) * s) / 100, y - s * 0.35], [x + ((a - 46.5) * s) / 100, y - s * 0.335], [x + ((a - 43) * s) / 100, y - s * 0.35]], "#4a2c2c", s * 0.014);
  q("M27,72 L32,72 L29.500,75Z", "#c86a68");
};
const teacup = (x, y, s) => {
  oil(ellP(x, y, s * 0.6, s * 0.1), [x - s * 0.6, y - s * 0.1, x + s * 0.6, y + s * 0.1], "#e9e4ea", "#9c94b4", "#ffffff", 24);
  X.strokeStyle = "#d8d2de";
  X.lineWidth = s * 0.07;
  X.beginPath();
  X.ellipse(x + s * 0.42, y - s * 0.32, s * 0.14, s * 0.13, 0, -1.8, 1.9);
  X.stroke();
  const p = P2();
  p.moveTo(x - s * 0.42, y - s * 0.54);
  p.bezierCurveTo(x - s * 0.38, y - s * 0.14, x - s * 0.22, y - s * 0.03, x, y - s * 0.03);
  p.bezierCurveTo(x + s * 0.22, y - s * 0.03, x + s * 0.38, y - s * 0.14, x + s * 0.42, y - s * 0.54);
  p.closePath();
  oil(p, [x - s * 0.42, y - s * 0.54, x + s * 0.42, y], "#f1ecee", "#a498b8", "#ffffff", 50);
  oil(ellP(x, y - s * 0.54, s * 0.41, s * 0.07), [x - s * 0.41, y - s * 0.6, x + s * 0.41, y - s * 0.47], "#b8703c", "#7c4028", "#e8a86a", 20);
  steam(x, y - s * 0.62, s * 1.1, "#ffe9d0");
};

const campfire = (x, y, s) => {
  // stones, logs, then the flames
  glow(x, y - s * 0.4, s * 4.2, "#ff8f3c", 0.42);
  glow(x, y - s * 0.4, s * 1.9, "#ffc26a", 0.5);
  const stones = (from, to) => {
    for (let i = from; i < to; i++) {
      const a = (i / 13) * 6.2832,
        sx = x + Math.cos(a) * s * 0.74,
        sy = y + Math.sin(a) * s * 0.17,
        r = s * (0.105 + ((i * 7) % 5) * 0.008);
      const p = wob(sx, sy, r, 0.14);
      oil(p, [sx - r, sy - r, sx + r, sy + r], "#7c6a64", "#332a34", Math.sin(a) < 0 ? "#ffc084" : "#b8a294", 22);
    }
  };
  stones(7, 13);
  const log = (a, b, c, d, w) => {
    const m = Math.atan2(d - b, c - a),
      p = P2();
    p.addPath(rectP(0, -w / 2, Math.hypot(c - a, d - b), w, w * 0.4), new DOMMatrix().translateSelf(a, b).rotateSelf((m * 180) / 3.1416));
    oil(p, [Math.min(a, c), Math.min(b, d) - w, Math.max(a, c), Math.max(b, d) + w], "#7a4a38", "#2e1c2c", "#f0985a", 50);
    oil(ellP(c, d, w * 0.36, w * 0.5), [c - w * 0.4, d - w * 0.5, c + w * 0.4, d + w * 0.5], "#e0a070", "#9a5c44", "#ffd8a0", 10);
  };
  log(x + s * 0.4, y - s * 0.26, x - s * 0.5, y + s * 0.04, s * 0.15);
  log(x - s * 0.4, y - s * 0.26, x + s * 0.5, y + s * 0.04, s * 0.15);
  const flame = (k, c, dx, w) => {
    const h = s * 1.3 * k,
      p = new Path2D(
        `M${x + dx * s},${y - h} C${x + (dx + 0.1 * w) * s},${y - h * 0.72} ${x + 0.46 * w * k * s},${y - h * 0.56} ${x + 0.42 * w * k * s},${y - h * 0.26} C${x + 0.4 * w * k * s},${y - h * 0.02} ${x + 0.2 * k * s},${y} ${x},${y} C${x - 0.2 * k * s},${y} ${x - 0.42 * w * k * s},${y - h * 0.04} ${x - 0.4 * w * k * s},${y - h * 0.28} C${x - 0.38 * w * k * s},${y - h * 0.44} ${x - 0.28 * w * k * s},${y - h * 0.52} ${x - 0.26 * w * k * s},${y - h * 0.68} C${x - 0.14 * w * k * s},${y - h * 0.58} ${x + (dx - 0.1) * s},${y - h * 0.74} ${x + dx * s},${y - h}Z`,
      );
    X.fillStyle = c;
    X.fill(p);
  };
  flame(1, vgrad(y - s * 1.3, y, [[0, "#e8502c"], [1, "#ff8a34"]]), 0.04, 1);
  flame(0.76, vgrad(y - s, y, [[0, "#ff9a34"], [1, "#ffc04a"]]), -0.02, 0.94);
  flame(0.5, vgrad(y - s * 0.65, y, [[0, "#ffd05a"], [1, "#fff0a8"]]), 0.03, 0.86);
  flame(0.26, "#fffbe0", 0, 0.8);
  stones(0, 7);
  for (let i = 0; i < 22; i++) {
    const t = R(),
      a = x + rr(-0.5, 0.5) * s * (0.5 + t * 1.5),
      b = y - s * (1.1 + t * 1.5);
    glow(a, b, s * 0.06, "#ffb04a", 0.7);
    dab(a, b, s * 0.011, s * 0.011, 0, "#ffe6a0", 1 - t * 0.5);
  }
  meta.lights.push([x / W, (y - s * 0.45) / H, (s * 1.8) / H]);
};
const logBench = (x, y, w) => {
  const h = w * 0.15;
  castShade(x, y, w * 0.5, h * 0.4, "#070a1c", 0.2);
  const p = rectP(x - w / 2, y - h, w, h, h * 0.45);
  oil(p, [x - w / 2, y - h, x + w / 2, y], "#8a5a42", "#33202e", "#e09a62", 90);
  inside(p, () => {
    for (let i = 0; i < 18; i++) {
      const a = x + rr(-0.48, 0.4) * w,
        b = y - rr(0.1, 0.9) * h;
      line([[a, b], [a + rr(0.05, 0.16) * w, b + rr(-1, 1) * u]], "#4a2c30", 1.4 * u, 0.6);
    }
  });
  for (const s of [1]) {
    oil(ellP(x + s * w * 0.47, y - h / 2, h * 0.3, h * 0.48), [x + w * 0.44, y - h, x + w * 0.5, y], "#e0aa78", "#a06a4c", "#ffe0ac", 16);
    X.strokeStyle = "#a06a4c";
    X.lineWidth = 1.6 * u;
    for (const k of [0.6, 0.28]) {
      X.beginPath();
      X.ellipse(x + s * w * 0.47, y - h / 2, h * 0.3 * k, h * 0.48 * k, 0, 0, 7);
      X.stroke();
    }
  }
};
const marshmallow = (x0, y0, x1, y1, r) => {
  line([[x0, y0], [x1, y1]], "#6a4434", r * 0.26);
  const m = Math.atan2(y1 - y0, x1 - x0);
  for (const k of [0.4, 2.1]) {
    const x = x1 - Math.cos(m) * r * k,
      y = y1 - Math.sin(m) * r * k,
      p = P2();
    p.addPath(rectP(-r * 0.75, -r * 0.8, r * 1.5, r * 1.6, r * 0.45), new DOMMatrix().translateSelf(x, y).rotateSelf((m * 180) / 3.1416));
    oil(p, [x - r, y - r, x + r, y + r], "#fff0da", "#d98a4c", "#ffffff", 26);
  }
};

Object.assign(Scenes, {
  brunch() {
    const hz = port ? 0.6 : 0.58,
      P = Painted;
    P.sky([
      [0, "#9fcbdc"],
      [0.25, "#cfe4e4"],
      [0.46, "#fdf0da"],
      [0.6, "#ffdfba"],
      [1, "#ffdfba"],
    ]);
    P.wisps(H * 0.2, port ? 3 : 5, "#ffffff", 0.7);
    glow(W * 0.3, H * 0.42, H * 0.7, "#fff0b8", 0.5);
    P.cloud(W * (port ? 0.85 : 0.72), H * (hz - 0.09), W * (port ? 0.8 : 0.3), H * 0.12, { shade: "#b8c4dc", mid: "#eedfdc", lit: "#fff3e4", hi: "#ffffff", a: 0.8 });
    P.mountains(peaks(H * (hz + 0.02), port ? [[0.2, 0.06, 0.6], [0.85, 0.09, 0.5]] : [[0.1, 0.07, 0.28], [0.45, 0.05, 0.26], [0.85, 0.1, 0.3]], 12, 0.014), {
      shade: "#93b4c4",
      lit: "#e4e6d4",
      haze: "#f4ead4",
      hazeY: H * (hz + 0.02),
      depth: H * 0.14,
      s: 5,
      n: 6000,
    });
    P.forest(ridge(H * (hz + 0.02), H * 0.02, 3, 18, 3), { h: 34, c: "#86b09a", lit: "#dce8b4", haze: "#f0ecd4", ha: 0.5, gap: 9, s: 4 });
    P.grass(ridge(H * (hz + 0.016), H * 0.026, 2, 15, 3), { y0: H * hz, y1: H * (hz + 0.28), pal: ["#4f8f68", "#7fb46c", "#b8d67e", "#f0f2ac"], n: 12000, s: 5, k: 0.8 });
    const grove = { pal: ["#37745c", "#5f9c5c", "#a0c668", "#eaf0a0"], trunk: "#6a4c44", dab: 0.9 };
    (port ? [[0.14, 0.07, 0.15], [0.84, 0.06, 0.17]] : [[0.06, 0.1, 0.3], [0.33, 0.06, 0.13], [0.65, 0.055, 0.12], [0.92, 0.1, 0.28], [0.78, 0.065, 0.17]]).forEach(([x, y, h]) =>
      P.tree(W * x, H * (hz + y), H * h, { ...grove, spread: 1.2 }),
    );
    const pk = { pal: ["#37745c", "#5f9c5c", "#f2a0a4", "#ffe4dc"] };
    for (const x of port ? [0.02, 0.3, 0.66, 0.96] : [0.02, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 0.99]) P.bush(W * x, H * (hz + 0.2), H * 0.2, H * 0.085, pk);
    P.finish({ k: 2.3 });
    // the table, with a linen cloth
    const ty = H * (port ? 0.82 : 0.79);
    oil(rectP(-10, ty, W + 20, H), [0, ty, W, H], "#f6f1ea", "#c4c8de", "#ffffff", port ? 500 : 900, 0.3);
    for (let i = 0; i < (port ? 14 : 30); i++) {
      const x = R() * W;
      for (let k = 0; k < 26; k++) dab(x + (k / 26) * rr(-14, 14) * u, lerp(H * 0.91, H * 1.01, k / 26), rr(5, 13) * u, rr(14, 30) * u, 0.04, i % 2 ? "#b4bcd8" : "#ffffff", 0.16);
    }
    for (let x = 0; x < W; x += 3 * u) dab(x, ty + rr(-1, 1) * u, 6 * u, 2.6 * u, 0, "#ffffff", 0.9);
    for (const [y, c] of [[0.905, "#7fa4c4"], [0.917, "#e8a08c"]])
      for (let x = 0, i = 0; x < W; x += 13 * u, i++) dab(x, H * y + (i % 2) * 5 * u, 4.6 * u, 2.6 * u, i % 2 ? 0.7 : -0.7, c, 0.85);
    const FL = ["#f7b9a4", "#fff0dc", "#f08a88", "#f9d08a", "#fbe0dc"];
    if (port) {
      bouquet(W * 0.13, H * 0.862, 300 * u, FL);
      carafe(W * 0.9, H * 0.862, 205 * u);
      croissants(W * 0.67, H * 0.875, 210 * u);
      pancakes(W * 0.37, H * 0.89, 215 * u);
      coffee(W * 0.82, H * 0.955, 120 * u);
      tumbler(W * 0.1, H * 0.95, 110 * u);
    } else {
      bouquet(W * 0.065, H * 0.87, 440 * u, FL);
      pancakes(W * 0.195, H * 0.9, 290 * u);
      coffee(W * 0.318, H * 0.935, 130 * u);
      carafe(W * 0.945, H * 0.87, 270 * u);
      croissants(W * 0.755, H * 0.915, 250 * u);
      fruitBowl(W * 0.878, H * 0.935, 200 * u);
    }
    const rose = ["#a8485c", "#f0988c", "#fbc8b4", "#fff0e4", "#7fa468"];
    if (port) {
      vine(1.04, -0.02, 0.62, 0.06, 56, rose, "#e0a03c", 11);
      vine(-0.04, 0.0, 0.3, 0.05, 44, rose, "#e0a03c", 10);
    } else {
      vine(1.03, -0.02, 0.76, 0.14, 84, rose, "#e0a03c", 12);
      vine(-0.03, -0.01, 0.22, 0.12, 84, rose, "#e0a03c", 12);
    }
    P.after({ v: 0.1 });
  },
  books() {
    const P = Painted,
      fy = H * (port ? 0.84 : 0.83);
    // the wall
    X.fillStyle = vgrad(0, H, [
      [0, "#24424c"],
      [1, "#2f5250"],
    ]);
    X.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 1100; i++) dab(R() * W, R() * H, rr(14, 50) * u, rr(5, 14) * u, rr(-0.4, 0.4), jit(mix("#1c3640", "#3f6a62", fbm(i * 0.01, 3, 5, 3)), 5), 0.2);
    // the window, with rain outside
    const [x0, x1, y0, y1] = port ? [W * 0.13, W * 0.87, H * 0.05, H * 0.52] : [W * 0.31, W * 0.69, H * 0.055, H * 0.62];
    const glass = rectP(x0, y0, x1 - x0, y1 - y0);
    inside(glass, () => {
      X.fillStyle = vgrad(y0, y1, [
        [0, "#22365f"],
        [0.55, "#3f5f8c"],
        [1, "#8f9cba"],
      ]);
      X.fillRect(0, 0, W, H);
      for (let i = 0; i < 1500; i++) {
        const x = rr(x0, x1),
          t = R();
        dab(x, lerp(y0, y1, t), rr(26, 90) * u, rr(8, 20) * u, -0.1, jit(mix(mix("#22365f", "#5a78a4", t), "#c4b8cc", fbm(x / (150 * u), t * 5, 4, 3) * t * 0.8), 4), 0.22);
      }
      const hills = [ridge(y1 - H * 0.06, H * 0.03, 4, 9, 3), ridge(y1 - H * 0.025, H * 0.03, 4, 14, 3)];
      flat(under(hills[0]), "#35557a");
      P.forest(hills[0], { h: 46, c: "#2c4a66", lit: "#54749a", gap: 10, s: 4 });
      flat(under(hills[1]), "#1f3a58");
      P.forest(hills[1], { h: 60, c: "#1c3450", gap: 12, s: 6 });
      for (let i = 0; i < 12; i++) {
        const x = rr(x0, x1),
          y = y1 - rr(0.02, 0.07) * H;
        glow(x, y, 26 * u, "#ffc878", 0.6);
        dab(x, y, 3 * u, 3 * u, 0, "#ffe6a8", 1);
      }
    });
    P.finish({ k: 2 });
    inside(glass, () => {
      for (let i = 0; i < (port ? 170 : 240); i++) {
        const x = rr(x0, x1),
          y = rr(y0, y1),
          l = rr(14, 46) * u;
        line([[x, y], [x - l * 0.16, y + l]], "#dce8f8", rr(0.8, 1.8) * u, rr(0.14, 0.4));
      }
      for (let i = 0; i < 60; i++) {
        const x = rr(x0, x1),
          y = rr(y0, y1);
        dab(x, y, rr(1.4, 2.4) * u, rr(2.4, 4) * u, 0, "#e6f0fc", 0.3);
      }
    });
    const wood = (x, y, w, h) => oil(rectP(x, y, w, h, 2 * u), [x, y, x + w, y + h], "#e3cfb0", "#8f7468", "#fff6e0", 90, 0.4);
    const fw = 17 * u;
    for (const k of port ? [0.5] : [0.333, 0.667]) wood(lerp(x0, x1, k) - 4 * u, y0, 8 * u, y1 - y0);
    wood(x0, lerp(y0, y1, 0.22) - 4 * u, x1 - x0, 8 * u);
    wood(x0 - fw, y0 - fw, x1 - x0 + 2 * fw, fw);
    wood(x0 - fw, y0 - fw, fw, y1 - y0 + 2 * fw);
    wood(x1, y0 - fw, fw, y1 - y0 + 2 * fw);
    wood(x0 - fw * 2, y1, x1 - x0 + 4 * fw, fw * 1.5);
    const shelf = (a, b, top, ks) => bookcase(W * a, W * b, H * top, ks.map((k) => H * k));
    rs(64);
    if (port) shelf(0.04, 0.96, 0.575, [0.665, 0.75, 0.838]);
    else {
      shelf(0.005, 0.272, 0.04, [0.17, 0.31, 0.45, 0.59, 0.73, 0.83]);
      shelf(0.728, 0.995, 0.04, [0.17, 0.31, 0.45, 0.59, 0.73, 0.83]);
      // a low one under the window
      shelf(0.3, 0.7, 0.675, [0.825]);
    }
    // the floor and its rug
    oil(rectP(-10, fy, W + 20, H), [0, fy, W, H], "#8a5844", "#4a2c34", "#c08a62", 500, 0.35);
    inside(rectP(0, fy, W, H), () => {
      for (let i = 0; i < 6; i++) line([[0, lerp(fy, H, (i / 6) ** 1.4)], [W, lerp(fy, H, (i / 6) ** 1.4)]], "#42262e", 2 * u, 0.5);
      for (let i = 0; i < 44; i++) {
        const j = (R() * 6) | 0,
          x = R() * W;
        line([[x, lerp(fy, H, (j / 6) ** 1.4)], [x, lerp(fy, H, ((j + 1) / 6) ** 1.4)]], "#42262e", 2 * u, 0.5);
      }
    });
    const rx = W * 0.5,
      ry = H * (port ? 0.945 : 0.935),
      rw = W * (port ? 0.56 : 0.44),
      rh = H * (port ? 0.045 : 0.052);
    for (const [k, c, dk, lt] of [[1, "#e9d4b0", "#a88470", "#fff2d4"], [0.94, "#a8443f", "#5c2038", "#e08468"], [0.74, "#e0b060", "#8f5c38", "#ffe2a0"], [0.69, "#2f5a68", "#1a3048", "#78a8a8"], [0.4, "#e9d4b0", "#a88470", "#fff2d4"], [0.34, "#a8443f", "#5c2038", "#e08468"]])
      oil(ellP(rx, ry, rw * k, rh * k), [rx - rw * k, ry - rh * k, rx + rw * k, ry + rh * k], c, dk, lt, 160, 0.4);
    const CH = ["#3f8078", "#1c3f4c", "#9cc8ac"];
    const side = (x, y, s) => {
      castShade(x, y, s * 0.5, s * 0.05, "#120c20", 0.2);
      for (const a of [-0.3, 0.3]) line([[x + a * s * 0.8, y - s * 0.7], [x + a * s * 1.15, y]], "#6a4034", s * 0.05);
      oil(rectP(x - s * 0.5, y - s * 0.76, s, s * 0.08, s * 0.03), [x - s * 0.5, y - s * 0.76, x + s * 0.5, y - s * 0.68], "#a86c4a", "#5c3434", "#eab27c", 40);
      return y - s * 0.76;
    };
    if (port) {
      floorLamp(W * 0.1, H * 0.9, H * 0.31);
      armchair(W * 0.31, H * 0.93, 290 * u, CH);
      const t = side(W * 0.77, H * 0.928, 190 * u);
      const b = booksFlat(W * 0.725, t, 88 * u, 3, 1);
      teacup(W * 0.725, b, 50 * u);
      sleepingCat(W * 0.66, H * 0.975, 150 * u, ["#e09a54", "#94502e", "#ffd9a0"]);
      bookUpright(W * 0.8, t, 17 * u, 92 * u, 3);
      bookUpright(W * 0.8 + 19 * u, t, 15 * u, 80 * u, 2, 0.1);
    } else {
      floorLamp(W * 0.055, H * 0.905, H * 0.56);
      armchair(W * 0.18, H * 0.945, 440 * u, CH);
      const t = side(W * 0.875, H * 0.935, 280 * u);
      const b = booksFlat(W * 0.845, t, 130 * u, 3, 1);
      teacup(W * 0.845, b, 74 * u);
      bookUpright(W * 0.905, t, 24 * u, 132 * u, 3);
      bookUpright(W * 0.905 + 26 * u, t, 20 * u, 116 * u, 2, 0.1);
      sleepingCat(W * 0.735, H * 0.972, 220 * u, ["#e09a54", "#94502e", "#ffd9a0"]);
    }
    glow(W * (port ? 0.16 : 0.1), H * (port ? 0.72 : 0.6), H * 0.5, "#ff9f4c", 0.22);
    P.after({ v: 0.34 });
  },
  campfire() {
    const hz = port ? 0.62 : 0.6,
      P = Painted;
    P.sky([
      [0, "#0c1c3c"],
      [0.26, "#163c60"],
      [0.44, "#2f6c80"],
      [0.56, "#8fa48c"],
      [0.64, "#f2b878"],
      [1, "#f2b878"],
    ]);
    for (let i = 0; i < (port ? 380 : 820); i++) {
      const y = Math.pow(R(), 1.3) * H * 0.5,
        s = Math.pow(R(), 5) * 2.5 + 0.9;
      dab(R() * W, y, s * u, s * u, 0, pick(["#ffffff", "#fff0d0", "#d4ecff"]), rr(0.4, 1) * (1 - y / (H * 0.56)));
    }
    glow(W * 0.55, H * hz, H * 0.5, "#ffc080", 0.45);
    P.mountains(peaks(H * hz, port ? [[0.1, 0.1, 0.5], [0.55, 0.15, 0.45], [1, 0.11, 0.5]] : [[0.05, 0.1, 0.2], [0.28, 0.14, 0.2], [0.5, 0.2, 0.2], [0.68, 0.13, 0.18], [0.9, 0.15, 0.22]], 8, 0.02), {
      shade: "#2c4c68",
      lit: "#c8987c",
      haze: "#d8a47c",
      hazeY: H * (hz + 0.01),
      depth: H * 0.22,
      s: 4,
      n: 9000,
    });
    P.forest(() => H * (hz + 0.004), { h: 40, c: "#1f4450", gap: 7, s: 3 });
    const y0 = H * hz;
    mirror(y0, [
      [0, "#4a7c84", 0.15],
      [0.5, "#1c4658", 0.6],
      [1, "#0f2740", 0.85],
    ]);
    inside(rectP(0, y0, W, H), () => {
      for (let i = 0; i < 2200; i++) {
        const z = Math.pow(R(), 1.5);
        dab(R() * W, y0 + z * H * 0.22, rr(16, 60) * u * (0.4 + z), rr(0.8, 2.2) * u * (0.5 + z), 0, pick(["#ffce94", "#5f98a0", "#143850", "#e8a878"]), 0.26 * (1 - z * 0.5));
      }
    });
    const pn = { dark: "#0c2630", mid: "#1c4a48", light: "#5f9468", trunk: "#1c1a28" };
    const g = ridge(H * (port ? 0.79 : 0.765), H * 0.03, 1.8, 41, 3);
    (port ? [[0.2, 0.8, 0.16], [0.9, 0.8, 0.2]] : [[0.2, 0.78, 0.2], [0.245, 0.785, 0.15], [0.76, 0.78, 0.18], [0.71, 0.785, 0.13]]).forEach(([x, y, h]) => P.pine(W * x, H * y, H * h, pn));
    P.grass(g, { y0: H * 0.75, y1: H, pal: ["#14303a", "#28544a", "#5a7c50", "#b8a868"], n: 15000, s: 4, k: 0.9 });
    // the clearing
    const cx = W * (port ? 0.42 : 0.23),
      cy = H * (port ? 0.925 : 0.905),
      cw = W * (port ? 0.6 : 0.26);
    for (let i = 0; i < 900; i++) {
      const a = R() * 6.2832,
        m = Math.sqrt(R());
      dab(cx + Math.cos(a) * cw * m, cy + Math.sin(a) * H * 0.06 * m, rr(10, 34) * u, rr(3, 8) * u, 0, jit(mix("#d08a58", "#5a4448", m + rr(-0.15, 0.15)), 6), 0.4 * (1.2 - m));
    }
    (port
      ? [[-0.02, 0.87, 0.44], [0.12, 0.83, 0.26], [1.03, 0.88, 0.48], [0.88, 0.84, 0.28]]
      : [[-0.005, 0.89, 0.66], [0.07, 0.86, 0.46], [0.125, 0.83, 0.3], [1.0, 0.9, 0.7], [0.93, 0.87, 0.5], [0.875, 0.83, 0.3]]
    ).forEach(([x, y, h]) => P.pine(W * x, H * y, H * h, pn));
    P.finish({ k: 1.9 });
    const [tx, yy, ts] = port ? [W * 0.79, H * 0.895, H * 0.105] : [W * 0.81, H * 0.925, H * 0.2];
    for (let i = 0; i < 70; i++) dab(tx + rr(-1.3, 1.3) * ts, yy + rr(-0.02, 0.2) * ts, rr(0.1, 0.3) * ts, 0.025 * ts, 0, "#ffb86a", 0.14);
    tent(tx, yy, ts);
    if (port) {
      marshmallow(W * 0.1, H * 0.915, W * 0.3, H * 0.868, 12 * u);
      logBench(W * 0.09, H * 0.925, 190 * u);
      campfire(W * 0.38, H * 0.93, 92 * u);
      logBench(W * 0.72, H * 0.975, 270 * u);
    } else {
      marshmallow(W * 0.06, H * 0.9, W * 0.153, H * 0.8, 17 * u);
      logBench(W * 0.067, H * 0.915, 270 * u);
      campfire(W * 0.205, H * 0.93, 150 * u);
      logBench(W * 0.365, H * 0.945, 300 * u);
      // a guitar left against the other log
      const q = oilBox(W * 0.4, H * 0.945, 300 * u, 16);
      q("M47.500,4 L52.500,4 L52.500,56 L47.500,56Z", "#6a4434", "#33202e", "#b8805c", [47, 4, 53, 56], 20);
      q("M45.500,-6 L54.500,-6 L53.500,6 L46.500,6Z", "#3a2430");
      q("M50,46 C59,44 66,48 65,56 C64,62 62,64 64,69 C66,74 72,76 71,86 C70,96 60,100 50,100 C40,100 30,96 29,86 C28,76 34,74 36,69 C38,64 36,62 35,56 C34,48 41,44 50,46Z", "#d98a44", "#7c3c2c", "#ffd08a", [29, 45, 71, 100], 90);
      q(oval(50, 68, 7), "#3a2028");
      q("M41,84 L59,84 L59,87 L41,87Z", "#4a2830");
      for (const a of [48.500, 49.500, 50.500, 51.500]) q(`M${a - 0.15},0 L${a + 0.15},0 L${a + 0.15},85 L${a - 0.15},85Z`, "#fff0d0");
    }
    P.after({ v: 0.34 });
  },
});
