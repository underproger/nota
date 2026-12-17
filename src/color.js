'use strict';
// Краски окна: главный цвет обложки становится фоном, второй по яркости — акцентом.
// Белый текст должен читаться на любом фоне, поэтому слишком светлый фон затемняем.

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function toLch(r, g, b) {
  r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}

function toLinear(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

// Если цвет не помещается в sRGB, снижаем насыщенность, а не искажаем оттенок
function rgb(L, C, H) {
  let c = C, v = toLinear(L, c, H);
  while (c > 0 && v.some((x) => x < -0.0005 || x > 1.0005)) { c -= 0.004; v = toLinear(L, Math.max(c, 0), H); }
  return v.map((x) => Math.min(1, Math.max(0, x)));
}
const hex = (v) => '#' + v.map((x) => Math.round(gam(x) * 255).toString(16).padStart(2, '0')).join('');
const lum = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };


const WHITE = [1, 1, 1];
const over = (top, a, base) => base.map((b, i) => { const x = gam(b) * (1 - a) + gam(top[i]) * a; return lin(x); }); // как смешивает браузер

// base и accent: { H, C }
function build(base, accent) {
  let { H, C } = base;
  if (H > 68 && H < 122) { H = H < 95 ? 52 : 140; C = Math.min(C, 0.1); } // тёмный жёлтый выглядит грязно: уводим в янтарь или зелень
  C = C < 0.03 ? 0.018 : Math.min(0.16, Math.max(0.07, C));
  const g = C < 0.03 ? 0.4 : 1;
  const near = (d) => { const h = (H + d + 360) % 360; return h > 64 && h < 124 ? H - d * 1.2 : H + d; }; // соседний оттенок, но не болотный
  let l = 0.5, sky1, sky2, glow1, glow2, glow3;
  do {
    l -= 0.01;
    sky1 = rgb(l, C, H); sky2 = rgb(l - 0.15, C * 0.85, near(8));
    glow1 = rgb(l + 0.17, C * 0.85 + 0.01 * g, near(-26)); glow2 = rgb(l + 0.08, C * 1.05, near(30)); glow3 = rgb(l + 0.1, C * 0.8, near(-44));
  } while (l > 0.2 && Math.min(contrast(WHITE, over(glow1, 0.55, sky1)), contrast(WHITE, over(glow2, 0.55, sky1)), contrast(WHITE, over(WHITE, 0.14, sky1))) < 5.4);
  const aC = accent ? Math.min(0.16, Math.max(0.08, accent.C)) : C < 0.03 ? 0.02 : 0.09, aH = accent ? accent.H : H;
  const bright = rgb(0.86, aC, aH);
  return {
    sky1: hex(sky1), sky2: hex(sky2), glow1: hex(glow1), glow2: hex(glow2), glow3: hex(glow3),
    accent: hex(bright), accentInk: hex(rgb(0.25, Math.min(0.08, C), H)), accentText: hex(rgb(0.955, aC * 0.45, aH)),
  };
}

const IDLE = build({ H: 262, C: 0.16 }, { H: 90, C: 0.16 });

// bitmap: BGRA, как его отдаёт nativeImage
function fromBitmap(buf) {
  const bins = Array.from({ length: 36 }, () => ({ n: 0, w: 0, C: 0, x: 0, y: 0 }));
  let n = 0;
  for (let i = 0; i < buf.length; i += 4) {
    const [L, C, H] = toLch(buf[i + 2], buf[i + 1], buf[i]);
    n++;
    if (C < 0.045 || L < 0.14 || L > 0.97) continue;
    const b = bins[Math.floor(H / 10) % 36], w = C ** 1.2;
    b.n++; b.w += w; b.C += C * w; b.x += Math.cos(H * Math.PI / 180) * w; b.y += Math.sin(H * Math.PI / 180) * w;
  }
  const cluster = (i) => {
    const p = [bins[(i + 35) % 36], bins[i], bins[(i + 1) % 36]], sum = (k) => p.reduce((a, b) => a + b[k], 0), w = sum('w');
    return { share: sum('n') / Math.max(1, n), w, C: w ? sum('C') / w : 0, H: w ? (Math.atan2(sum('y'), sum('x')) * 180 / Math.PI + 360) % 360 : 0 };
  };
  const all = bins.map((_b, i) => cluster(i)).sort((a, b) => b.w - a.w);
  const away = (a, b) => { const d = Math.abs(a.H - b.H) % 360; return Math.min(d, 360 - d); };
  const first = all[0];
  if (!first || first.share < 0.04) return build({ H: 255, C: 0 }, null);
  const second = all.find((c) => c.share > 0.03 && c.C > 0.07 && away(c, first) > 30);
  const yellow = (c) => c.H > 68 && c.H < 122;
  // Жёлтый лучше работает акцентом, чем фоном
  if (second && yellow(first) && !yellow(second)) return build(second, first);
  return build(first, second || null);
}

module.exports = { fromBitmap, build, IDLE, contrast, rgb, over };
