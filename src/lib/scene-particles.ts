// The small things that move over an invitation's scene, drawn on a canvas:
// falling snow, petals and leaves, floating seeds, fireflies, twinkling stars
// and glints on the water, and the burst when a guest replies
// (src/components/invitation-scene.tsx and invitation-motion.tsx). The phone
// app draws its own with native views (mobile/src/components/invitation/motion.tsx).

import { FALLING_COLORS, type SceneMotion } from "@/lib/event-scenes";

export type BurstKind = "snow" | "petals" | "leaves" | "confetti";

interface Particle {
  x: number;
  y: number;
  /** Two random numbers from 0 to 1, for size, speed and color. */
  a: number;
  b: number;
  /** Where in its sway or twinkle it starts, in radians. */
  phase: number;
}

const TURN = Math.PI * 2;

// One for every so many square pixels, and the fewest to show.
const AMOUNT: Record<SceneMotion, [number, number]> = {
  snow: [8200, 22],
  petals: [42000, 7],
  leaves: [62000, 5],
  seeds: [52000, 7],
  fireflies: [24000, 10],
  stars: [6500, 24],
  glints: [5200, 24],
};

const pick = (colors: string[], n: number) => colors[Math.min(colors.length - 1, Math.floor(n * colors.length))];

export function startParticles(motion: SceneMotion, width: number, height: number): Particle[] {
  const [area, fewest] = AMOUNT[motion];
  const count = Math.max(fewest, Math.round((width * height) / area));
  // Spread evenly, so there are no empty patches.
  return Array.from({ length: count }, (_, i) => ({
    x: ((i + Math.random()) / count) * width,
    y: ((i * 0.618) % 1) * height,
    a: Math.random(),
    b: Math.random(),
    phase: Math.random() * TURN,
  }));
}

/** One flake, petal, leaf or piece of confetti, around 0, 0. */
function drawPiece(ctx: CanvasRenderingContext2D, kind: BurstKind, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (kind === "snow") {
    ctx.arc(0, 0, size, 0, TURN);
    ctx.fill();
  } else if (kind === "petals") {
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.95, -size * 0.6, size * 0.7, size * 0.7, 0, size);
    ctx.bezierCurveTo(-size * 0.7, size * 0.7, -size * 0.95, -size * 0.6, 0, -size);
    ctx.fill();
  } else if (kind === "leaves") {
    ctx.moveTo(0, -size * 1.2);
    ctx.bezierCurveTo(size * 0.9, -size * 0.5, size * 0.75, size * 0.5, 0, size);
    ctx.bezierCurveTo(-size * 0.75, size * 0.5, -size * 0.9, -size * 0.5, 0, -size * 1.2);
    ctx.fill();
    ctx.strokeStyle = "rgb(70 30 10 / 0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(0, size * 1.45);
    ctx.stroke();
  } else {
    ctx.fillRect(-size * 0.55, -size * 0.9, size * 1.1, size * 1.8);
  }
}

/** How fast each falls (slowest, and how much faster the fastest), how big, and how far it sways. */
const FALL = {
  snow: { speed: [14, 26], size: [1.1, 2.4], sway: 7 },
  petals: { speed: [17, 14], size: [5, 4], sway: 15 },
  leaves: { speed: [22, 16], size: [7, 5], sway: 15 },
} as const;

/**
 * Moves every particle by `step` seconds and draws it. `time` is seconds
 * since the page opened. `glint` is where the light meets the water.
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  motion: SceneMotion,
  particles: Particle[],
  width: number,
  height: number,
  time: number,
  step: number,
  glint: [number, number] = [0.5, 0.6],
) {
  ctx.clearRect(0, 0, width, height);
  for (const p of particles) {
    ctx.save();
    switch (motion) {
      case "stars": {
        const y = p.y * 0.56;
        ctx.globalAlpha = (0.35 + 0.65 * Math.sin(time * (0.5 + p.a) + p.phase) ** 2) * (1 - (y / height) * 0.9);
        ctx.translate(p.x, y);
        drawPiece(ctx, "snow", 0.7 + p.a * 1.3, "#ffffff");
        break;
      }
      case "fireflies": {
        const x = p.x + Math.sin(time * 0.35 + p.phase) * 46 + Math.sin(time * 0.8 + p.b * 9) * 14;
        const y = height * 0.42 + p.y * 0.54 + Math.cos(time * 0.42 + p.phase) * 26;
        const size = 15;
        ctx.globalAlpha = Math.max(0, Math.sin(time * (0.7 + p.a * 0.6) + p.phase));
        const light = ctx.createRadialGradient(x, y, 0, x, y, size);
        light.addColorStop(0, "#fffbd0");
        light.addColorStop(0.18, "#f7e97a");
        light.addColorStop(1, "rgb(240 225 90 / 0)");
        ctx.fillStyle = light;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
        break;
      }
      case "glints": {
        // Further down the water is nearer, so glints are bigger and wider apart.
        const near = p.b * p.b;
        const x = width * glint[0] + (p.a - 0.5) * width * (0.12 + near * 0.34);
        const y = height * (glint[1] + near * 0.2);
        const shine = Math.max(0, Math.sin(time * (1.1 + p.b * 1.4) + p.phase * 3));
        ctx.globalAlpha = shine * shine * 0.95;
        ctx.fillStyle = "#fffdf0";
        ctx.beginPath();
        ctx.ellipse(x, y, (2 + near * 6) * (0.5 + shine * 0.5), 0.7 + near * 0.9, 0, 0, TURN);
        ctx.fill();
        break;
      }
      case "seeds": {
        p.x += step * (9 + p.a * 13);
        p.y += step * Math.sin(time * 0.5 + p.phase) * 7;
        if (p.x > width + 12) {
          p.x = -12;
          p.y = p.b * height;
        }
        const size = 2.6 + p.a * 2.6;
        ctx.translate(p.x, p.y + Math.sin(time * 0.7 + p.phase) * 8);
        ctx.rotate(0.5 + Math.sin(time * 0.6 + p.phase) * 0.3);
        ctx.globalAlpha = 0.5 + p.a * 0.45;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const angle = -2.6 + i * 0.35;
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(angle) * size * 1.7, Math.sin(angle) * size * 1.7);
        }
        ctx.moveTo(0, 0);
        ctx.lineTo(0, size * 1.8);
        ctx.stroke();
        break;
      }
      default: {
        const fall = FALL[motion];
        p.y += step * (fall.speed[0] + p.a * fall.speed[1]);
        p.x += step * Math.sin(time * 0.6 + p.phase) * fall.sway;
        if (p.y > height + 16) {
          p.y = -16;
          p.x = (p.x + width * 0.37) % width;
        }
        ctx.translate(p.x, p.y);
        if (motion === "snow") {
          ctx.globalAlpha = 0.55 + p.a * 0.45;
        } else {
          // Petals and leaves turn over as they fall.
          ctx.rotate(time * (0.25 + p.a * 0.5) * (p.b > 0.5 ? 1 : -1) + p.phase);
          ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(time * (0.5 + p.a * 0.7) + p.phase)));
          ctx.globalAlpha = 0.9;
        }
        const color = pick(FALLING_COLORS[motion], p.b);
        drawPiece(ctx, motion, fall.size[0] + p.a * fall.size[1], color);
      }
    }
    ctx.restore();
  }
}

interface BurstPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  phase: number;
  spin: number;
  /** Seconds before it appears, and how long it lasts after. */
  delay: number;
  life: number;
}

/**
 * Plays one burst on a canvas and calls `done` after the last piece is gone.
 * Confetti bursts out from `from`; snow, petals and leaves come down over the
 * whole canvas, as if the scene joined in. `amount` is 1 for Going and less
 * for a smaller one. Hands back a function that stops it.
 */
export function playBurst(
  canvas: HTMLCanvasElement,
  kind: BurstKind,
  { from, amount = 1, colors = FALLING_COLORS.confetti, done }: { from?: { x: number; y: number }; amount?: number; colors?: string[]; done?: () => void },
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    done?.();
    return () => {};
  }
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const random = (from: number, to: number) => from + Math.random() * (to - from);
  const falls = kind !== "confetti";
  // A wide window needs more to look full.
  const count = Math.round((falls ? (kind === "snow" ? 190 : 70) * Math.min(1.5, Math.max(0.6, width / 1000)) : 60) * amount);
  const pieces: BurstPiece[] = Array.from({ length: count }, () => {
    const size = { snow: random(1.6, 4.6), petals: random(6, 10), leaves: random(8, 13), confetti: random(4, 7.5) }[kind];
    const color = pick(kind === "confetti" ? colors : FALLING_COLORS[kind], Math.random());
    const shared = { size, color, phase: Math.random() * TURN, spin: random(-4, 4) };
    if (falls) {
      return { ...shared, x: random(-0.1, 1) * width, y: random(-44, -14), vx: random(30, 100), vy: random(120, 310), delay: random(0, 1.3), life: 5 };
    }
    const angle = Math.random() * TURN;
    const speed = random(170, 590);
    return {
      ...shared,
      x: from?.x ?? width / 2,
      y: from?.y ?? height / 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 130,
      delay: 0,
      life: random(1.5, 2.6),
    };
  });

  const gravity = falls ? 50 : 430;
  const drag = falls ? 0.25 : 1.9;
  let time = 0;
  let last = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    const step = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += step;
    ctx.clearRect(0, 0, width, height);
    let moving = false;
    for (const p of pieces) {
      if (time < p.delay) {
        moving = true;
        continue;
      }
      const slow = Math.exp(-step * drag);
      p.vx *= slow;
      p.vy = (p.vy + step * gravity) * slow;
      p.x += p.vx * step;
      p.y += p.vy * step;
      const left = 1 - (time - p.delay) / p.life;
      if (left <= 0 || p.y > height + 20) continue;
      moving = true;
      ctx.save();
      ctx.translate(p.x + Math.sin(time * 3 + p.phase) * 6, p.y);
      if (kind !== "snow") {
        ctx.rotate(p.phase + time * p.spin);
        ctx.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(time * 4 + p.phase)));
      }
      ctx.globalAlpha = Math.min(1, left * 2.5);
      drawPiece(ctx, kind, p.size, p.color);
      ctx.restore();
    }
    if (moving) frame = requestAnimationFrame(draw);
    else done?.();
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
