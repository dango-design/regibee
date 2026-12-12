// Shared tools: seeded random numbers, noise, color, brush dabs, glows, and the
// filter that makes dabs look like paint. See README.md.
// ---------- shared: random, noise, color, canvas
let seed = 1;
const rs = (s) => {
  seed = s >>> 0;
};
const R = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rr = (a, b) => a + R() * (b - a),
  pick = (a) => a[(R() * a.length) | 0],
  cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  ss = (a, b, x) => {
    x = cl((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  },
  lerp = (a, b, t) => a + (b - a) * t;
const h2 = (x, y, s = 0) => {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const vn = (x, y, s = 0) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j, s), h2(i + 1, j, s), u), lerp(h2(i, j + 1, s), h2(i + 1, j + 1, s), u), v);
};
const fbm = (x, y, s = 0, o = 5) => {
  let a = 0.5,
    r = 0,
    n = 0;
  for (let i = 0; i < o; i++) {
    r += a * vn(x, y, s + i);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 17;
    y = y * 2.03 + 9;
  }
  return r / n;
};
const hex = (c) => (Array.isArray(c) ? c : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
const mix = (a, b, t) => {
  a = hex(a);
  b = hex(b);
  return a.map((v, i) => Math.sqrt(lerp(v * v, b[i] * b[i], t)));
};
const css = (c, a = 1) => {
  c = hex(c);
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
};
const jit = (c, k = 8) => {
  c = hex(c);
  const l = (R() - 0.5) * 2 * k;
  return c.map((v) => cl(v + l + (R() - 0.5) * k * 0.9, 0, 255));
};
const ramp = (st, t) => {
  t = cl(t);
  for (let i = 1; i < st.length; i++)
    if (t <= st[i][0]) {
      const a = st[i - 1],
        b = st[i];
      return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0] || 1));
    }
  return hex(st[st.length - 1][1]);
};
const cv = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
let W, H, u, X, port; // size, unit, context, portrait
const onLayer = (fn, after) => {
  const o = X,
    c = cv(W, H);
  X = c.getContext("2d", { willReadFrequently: false });
  fn();
  if (after) after(X);
  const l = c;
  X = o;
  return l;
};
const put = (l, a = 1, op = "source-over") => {
  X.save();
  X.globalAlpha = a;
  X.globalCompositeOperation = op;
  X.drawImage(l, 0, 0);
  X.restore();
};
// irregular dab of paint
const dab = (x, y, rx, ry, an, c, a = 1) => {
  X.fillStyle = css(c, a);
  X.beginPath();
  const ca = Math.cos(an),
    sa = Math.sin(an),
    n = 7;
  let pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 6.2832,
      k = 0.78 + R() * 0.42,
      px = Math.cos(t) * rx * k,
      py = Math.sin(t) * ry * k;
    pts.push([x + px * ca - py * sa, y + px * sa + py * ca]);
  }
  X.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      q = pts[(i + 1) % n];
    X.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  X.fill();
};
const glow = (x, y, r, c, a, op = "screen") => {
  const g = X.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(0.35, css(c, a * 0.42));
  g.addColorStop(0.7, css(c, a * 0.1));
  g.addColorStop(1, css(c, 0));
  X.save();
  X.globalCompositeOperation = op;
  X.fillStyle = g;
  X.fillRect(x - r, y - r, 2 * r, 2 * r);
  X.restore();
};
const ridge =
  (y, amp, f, s, o = 4) =>
  (x) =>
    y - amp * (fbm((x / W) * f * (port ? 0.55 : 1) + s * 3.7, s, s, o) - 0.5) * 2;
const under = (fy, step = 4) => {
  const p = new Path2D();
  p.moveTo(-5, H + 5);
  for (let x = -5; x <= W + 5; x += step) p.lineTo(x, fy(x));
  p.lineTo(W + 5, H + 5);
  p.closePath();
  return p;
};
const vgrad = (y0, y1, st) => {
  const g = X.createLinearGradient(0, y0, 0, y1);
  st.forEach(([t, c, a = 1]) => g.addColorStop(t, css(c, a)));
  return g;
};
// ---------- painterly smoothing: an 8-sector Kuwahara filter on the GPU
const kuwahara = (src, rad) => {
  const c = cv(W, H),
    g = c.getContext("webgl2", { preserveDrawingBuffer: true });
  const sh = (t, s) => {
    const o = g.createShader(t);
    g.shaderSource(o, s);
    g.compileShader(o);
    if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw g.getShaderInfoLog(o);
    return o;
  };
  const p = g.createProgram();
  g.attachShader(
    p,
    sh(
      g.VERTEX_SHADER,
      `#version 300 es
 in vec2 a;out vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0,1);}`,
    ),
  );
  g.attachShader(
    p,
    sh(
      g.FRAGMENT_SHADER,
      `#version 300 es
 precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;uniform vec2 px;uniform float R;
 void main(){vec3 m[8];vec3 s[8];float n[8];for(int i=0;i<8;i++){m[i]=vec3(0);s[i]=vec3(0);n[i]=0.;}
 int r=int(ceil(R));for(int y=-r;y<=r;y++)for(int x=-r;x<=r;x++){vec2 d=vec2(x,y);float l=length(d);if(l>R)continue;vec3 c=texture(t,v+d*px).rgb;float w=exp(-l*l/(R*R*.5));
 float a=atan(d.y,d.x)+3.14159265;int k=int(floor(a/.78539816))%8;if(l<.5){for(int i=0;i<8;i++){m[i]+=c*w;s[i]+=c*c*w;n[i]+=w;}}else{m[k]+=c*w;s[k]+=c*c*w;n[k]+=w;int k2=(k+1)%8;m[k2]+=c*w*.3;s[k2]+=c*c*w*.3;n[k2]+=w*.3;}}
 vec3 A=vec3(0);float B=0.;for(int i=0;i<8;i++){vec3 q=m[i]/n[i];vec3 z=abs(s[i]/n[i]-q*q);float e=z.r+z.g+z.b;float w=1./(1.+pow(e*900.,4.));A+=q*w;B+=w;}o=vec4(A/B,1);}`,
    ),
  );
  g.linkProgram(p);
  g.useProgram(p);
  const b = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, b);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const l = g.getAttribLocation(p, "a");
  g.enableVertexAttribArray(l);
  g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
  for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
  g.viewport(0, 0, W, H);
  g.uniform2f(g.getUniformLocation(p, "px"), 1 / W, 1 / H);
  g.uniform1f(g.getUniformLocation(p, "R"), rad);
  g.drawArrays(g.TRIANGLES, 0, 3);
  g.finish();
  return c;
};
// paper or canvas tooth, lit from the upper left
let _tile = {};
const tile = (k) => {
  if (_tile[k]) return _tile[k];
  const n = 512,
    c = cv(n, n),
    x = c.getContext("2d"),
    d = x.createImageData(n, n),
    f = (i, j) => {
      i = (i + n) % n;
      j = (j + n) % n;
      if (k === "canvas")
        return (
          0.5 +
          0.32 * Math.sin(i * 0.9 + vn(i / 30, j / 30) * 3) * Math.sin(j * 0.9 + vn(i / 30, j / 30, 2) * 3) +
          (h2(i, j) - 0.5) * 0.5
        );
      return fbm(i / 3.2, j / 3.2, 3, 2) * 0.7 + fbm(i / 22, j / 5, 9, 3) * 0.75 + h2(i, j, 4) * 0.16;
    };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const e = (f(i, j) - f(i + 1, j + 1)) * (k === "canvas" ? 55 : 95),
        q = (j * n + i) * 4,
        v = cl(128 + e, 0, 255);
      d.data[q] = d.data[q + 1] = d.data[q + 2] = v;
      d.data[q + 3] = 255;
    }
  x.putImageData(d, 0, 0);
  return (_tile[k] = c);
};
const tooth = (k, a) => {
  X.save();
  X.globalCompositeOperation = "soft-light";
  X.globalAlpha = a;
  X.fillStyle = X.createPattern(tile(k), "repeat");
  X.fillRect(0, 0, W, H);
  X.restore();
};
