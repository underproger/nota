'use strict';
const ICONS = {
  play: '<path d="M6.2 3.9c0-1.2 1.3-2 2.4-1.4l12 7.1c1 .6 1 2.2 0 2.8l-12 9.1c-1 .7-2.4 0-2.4-1.3z" transform="translate(0 -.3)"/>',
  pause: '<rect x="4.6" y="3" width="5.2" height="18" rx="1.5"/><rect x="14.2" y="3" width="5.2" height="18" rx="1.5"/>',
  next: '<path d="M4 5.1c0-1 1.1-1.6 2-1l9.6 6.6c.8.6.8 1.9 0 2.5L6 19.9c-.9.6-2 0-2-1z"/><rect x="17.2" y="4" width="3" height="16" rx="1.2"/>',
  prev: '<path d="M20 5.1c0-1-1.1-1.6-2-1l-9.6 6.600c-.8.6-.8 1.9 0 2.500L18 19.900c.9.6 2 0 2-1z"/><rect x="3.8" y="4" width="3" height="16" rx="1.2"/>',
  shuffle: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.500h2.600c1.7 0 3.2.9 4.1 2.300l4.6 6.400c.9 1.4 2.4 2.3 4.1 2.300H21"/><path d="M3 17.500h2.600c1.7 0 3.2-.9 4.1-2.300l.5-.7M13.8 9.500l.5-.7c.9-1.4 2.4-2.3 4.1-2.300H21"/><path d="M18.3 3.700L21 6.500l-2.7 2.800M18.3 14.700l2.7 2.8-2.7 2.8"/></g>',
  repeat: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V9.500a3.5 3.5 0 013.5-3.500H20"/><path d="M17.2 3.200L20 6l-2.8 2.8"/><path d="M20 13v1.500a3.5 3.5 0 01-3.5 3.500H4"/><path d="M6.8 20.800L4 18l2.8-2.8"/></g>',
  once: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V9.500a3.5 3.5 0 013.5-3.500H20"/><path d="M17.2 3.200L20 6l-2.8 2.8"/><path d="M20 13v1.500a3.5 3.5 0 01-3.5 3.500H4"/><path d="M6.8 20.800L4 18l2.8-2.8"/><path d="M11 10.700l1.5-.9v4.6"/></g>',
  heart: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M12 20.300C6.5 16.2 3 12.9 3 8.9 3 6.1 5.1 4 7.7 4c1.7 0 3.3.9 4.3 2.400C13 4.9 14.6 4 16.3 4 18.9 4 21 6.1 21 8.900c0 4-3.5 7.3-9 11.400z"/>',
  hearted: '<path d="M12 21.500C6 17.1 2 13.5 2 8.9 2 5.6 4.5 3 7.7 3c1.6 0 3.2.7 4.3 2 1.1-1.3 2.7-2 4.3-2C19.5 3 22 5.6 22 8.900c0 4.6-4 8.2-10 12.600z"/>',
  sound: '<path d="M3 9.500c0-.6.4-1 1-1h3.200l4.7-4c.7-.5 1.6-.1 1.6.8v13.400c0 .9-.9 1.3-1.6.8l-4.7-4H4c-.6 0-1-.4-1-1z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.8 8.800a4.6 4.6 0 010 6.400M19.3 6.200a8.2 8.2 0 010 11.6"/>',
  mute: '<path d="M3 9.500c0-.6.4-1 1-1h3.200l4.7-4c.7-.5 1.6-.1 1.6.8v13.400c0 .9-.9 1.3-1.6.8l-4.7-4H4c-.6 0-1-.4-1-1z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M17 9.500l5 5M22 9.500l-5 5"/>',
  mini: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="M9 19H5a2 2 0 01-2-2V7a2 2 0 012-2h14a2 2 0 012 2v3"/><rect x="12" y="13" width="10" height="7.5" rx="1.5"/>',
  full: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M13.5 4H20v6.500M20 4l-7 7M10.5 20H4v-6.500M4 20l7-7"/>',
  search: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.7"/><path d="M15.6 15.600L21 21"/></g>',
  back: '<path fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.500L7 12l7.5 7.5"/>',
  fwd: '<path fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M9.5 4.500L17 12l-7.5 7.5"/>',
  gear: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M3 7h9M18.5 7H21M3 17h2.500M12 17h9"/><circle cx="15.2" cy="7" r="2.9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.7" cy="17" r="2.9" fill="none" stroke="currentColor" stroke-width="2"/>',
  after: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 11.500h7M4 17h7M17 11v9M12.5 15.500h9"/></g>',
  home: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 10.500L12 4l8 6.500V20h-5.500v-5.500h-5V20H4z"/>',
  lib: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 4v16M9 4v16M14 5l5.5 14.5"/>',
  queue: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 6h16M4 12h10M4 18h7"/><path d="M16 12.500v8l5.5-4z"/>',
  more: '<circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/>',
  last: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 11.5h16M4 17h7M17.5 14.500v6M14.5 17.500h6"/>',
  radio: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M7.8 16.200a6 6 0 010-8.400M16.2 7.800a6 6 0 010 8.400M4.9 19.100a10 10 0 010-14.200M19.1 4.900a10 10 0 010 14.2"/></g>',
  dislike: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.300C6.5 16.2 3 12.9 3 8.9 3 6.1 5.1 4 7.7 4c1.7 0 3.3.9 4.3 2.400C13 4.9 14.6 4 16.3 4 18.9 4 21 6.1 21 8.900c0 4-3.5 7.3-9 11.400z"/><path d="M4 3l16 18"/></g>',
  plus: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 5v14M5 12h14"/>',
  check: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.500l5 5L19.5 7"/>',
  save: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 4h12v16l-6-4.500L6 20z"/>',
  saved: '<path d="M6 3h12c.6 0 1 .4 1 1v16.500c0 .8-.9 1.2-1.5.7L12 17l-5.5 4.200c-.6.5-1.5.1-1.5-.7V4c0-.6.4-1 1-1z"/>',
  album: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></g>',
  person: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.500c1-4 4-6 7.5-6s6.5 2 7.5 6"/></g>',
  link: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M10 14a4.5 4.5 0 006.4 0l3-3A4.5 4.5 0 0013 4.600l-1.2 1.200M14 10a4.5 4.5 0 00-6.4 0l-3 3A4.5 4.5 0 0011 19.400l1.2-1.2"/>',
  out: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
  bin: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9.5 7V4.500h5V7M6.5 7l1 13h9l1-13M10.5 11v5M13.5 11v5"/>',
  pen: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20l1-4.500L16.5 4l3.5 3.500L8.5 19z"/>',
  explore: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M15.8 8.200l-2 5.6-5.6 2 2-5.600z"/></g>',
  history: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 12a8 8 0 108-8 8 8 0 00-6.5 3.300M5 3.500v4h4M12 8v4.500l3 2"/>',
  bell: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 16.500V11a6 6 0 0112 0v5.500l1.5 1.500h-15zM10 20.500h4"/>',
  minus: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 11.500h16M4 17h7M14.5 17.500h6"/>',
  mic: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.500 6.500 0 0013 0M12 18v3"/></g>',
  update: '<path fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" d="M12 3.500v11M7.500 10.500l4.500 4.500 4.500-4.500M5 20h14"/>',
  cut: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/>',
};
const $ = (s, el = document) => el.querySelector(s);
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
// Значки — наши собственные строки; всё, что приходит из сети, вставляется только текстом
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const anim = (el, frames, o) => { if (el && !calm.matches) el.animate(frames, { easing: 'cubic-bezier(.2,.8,.2,1)', ...o }); };
const setIcon = (el, n) => {
  if (el.dataset.icon === n) return;
  const had = el.dataset.icon; el.dataset.icon = n; el.innerHTML = svg(n);
  if (had) anim(el.firstElementChild, [{ transform: 'scale(.55)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 190 });
};

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'icon') setIcon(el, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

const clock = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60), hh = Math.floor(m / 60);
  return (hh ? `${hh}:${String(m % 60).padStart(2, '0')}` : m) + ':' + String(s % 60).padStart(2, '0');
};

// Просим у сервера картинку нужного размера
function sized(url, px) {
  if (!url) return '';
  const n = Math.min(1200, Math.ceil((px * Math.min(devicePixelRatio || 1, 2)) / 40) * 40);
  return url.replace(/=w\d+-h\d+/, `=w${n}-h${n}`).replace(/=s\d+/, `=s${n}`);
}
function picture(url, px) {
  if (!url) return null;
  const img = h('img', { src: sized(url, px), alt: '', loading: 'lazy', draggable: 'false' });
  img.addEventListener('error', () => { if (img.src !== url) img.src = url; else img.remove(); });
  return img;
}

async function ask(name, ...args) {
  const r = await window.nota.ask(name, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

const VARS = { sky1: 'sky1', sky2: 'sky2', glow1: 'glow1', glow2: 'glow2', glow3: 'glow3', accent: 'accent', accentInk: 'accent-ink', accentText: 'accent-text' };
function paint(p) {
  const put = (el) => { for (const k in VARS) el.style.setProperty('--' + VARS[k], p[k]); };
  put(document.documentElement);
  inkOf.accent = p.accent;
  // Фон меняем двумя слоями: новый проявляется поверх старого. Это делает видеокарта, без перерасчёта страницы
  const layers = document.querySelectorAll('.sky');
  if (!layers.length) return;
  const old = document.querySelector('.sky.on'), next = [...layers].find((l) => l !== old);
  put(next); next.classList.add('on'); old?.classList.remove('on');
}
const inkOf = { accent: '#facb39' };

// Столбики под звук. Данные приходят примерно 20 раз в секунду, между ними движение сглаживаем
function makeBars(canvas, count, gap) {
  const g = canvas.getContext('2d'), now = new Float32Array(count), want = new Float32Array(count);
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  let frame = 0, last = 0, drawn = 0;
  function draw() {
    if (performance.now() - drawn < 30) { frame = requestAnimationFrame(draw); return; } // 30 кадров в секунду столбикам хватает
    drawn = performance.now();
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth, hh = canvas.clientHeight;
    if (!w) { frame = 0; return; }
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); }
    if (performance.now() - last > 260) want.fill(0); // звук остановился, плавно опускаемся
    let moving = false;
    for (let i = 0; i < count; i++) {
      const d = want[i] - now[i];
      now[i] += d * (calm.matches ? 1 : d > 0 ? 0.72 : 0.3);
      if (Math.abs(d) > 0.004) moving = true;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const bw = (w - gap * (count - 1)) / count, r = Math.min(bw / 2, 2.5);
    const fill = g.createLinearGradient(0, 0, 0, hh); fill.addColorStop(0, inkOf.accent); fill.addColorStop(1, '#ffffff');
    g.fillStyle = fill; g.beginPath();
    for (let i = 0; i < count; i++) { const v = Math.max(3, now[i] * hh); g.roundRect(i * (bw + gap), hh - v, bw, v, r); }
    g.fill();
    frame = moving || performance.now() - last < 400 ? requestAnimationFrame(draw) : 0;
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  new ResizeObserver(() => { canvas.width = 0; wake(); }).observe(canvas);
  return {
    set(v) { for (let i = 0; i < count; i++) { let m = 0; for (let k = Math.floor(i * v.length / count); k < Math.max(Math.floor(i * v.length / count) + 1, Math.floor((i + 1) * v.length / count)); k++) m = Math.max(m, v[k] || 0); want[i] = (m / 255) ** 1.5; } last = performance.now(); wake(); },
    redraw: wake,
  };
}

// Обложка меняется плавно: новая проявляется поверх старой
function coverSwitch(box, px) {
  let cur = null;
  return (url) => {
    if (url === cur) return;
    cur = url;
    const old = [...box.querySelectorAll('img')];
    if (!url) { old.forEach((i) => i.remove()); return; }
    const img = picture(url, px);
    img.loading = 'eager';
    img.addEventListener('load', () => {
      if (cur !== url) { img.remove(); return; }
      img.classList.add('on');
      setTimeout(() => old.forEach((i) => i.remove()), 480);
    });
    box.prepend(img); old.forEach((i) => box.prepend(i));
  };
}

// Шов: ход песни и перемотка. Общий для большого окна и мини-плеера
function makeSeam(el, seek) {
  let s = null, held = null, sentAt = 0, sentTo = 0, prev = 0, glide = 0;
  const now = () => {
    if (!s) return 0;
    if (Date.now() - sentAt < 1200) return sentTo;
    return Math.min(s.duration || 0, s.time + (s.playing && !s.buffering ? (Date.now() - s.at) / 1000 : 0));
  };
  const draw = () => {
    const d = s?.duration || 0, t = held ?? now();
    const p = d ? Math.min(1, t / d) : 0;
    if (held === null && Math.abs(t - prev) > 1.5) { el.classList.add('run'); clearTimeout(glide); glide = setTimeout(() => el.classList.remove('run'), 320); } // плавно едем только при перемотке, обычный ход и так незаметен
    prev = t; el.style.setProperty('--p', p);
    el.classList.toggle('off', !d || !!s?.ad);
    el.setAttribute('aria-valuemax', Math.round(d)); el.setAttribute('aria-valuenow', Math.round(t));
    el.setAttribute('aria-valuetext', `${clock(t)} из ${clock(d)}`);
    return { t, d };
  };
  const at = (e) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (s?.duration || 0); };
  const commit = (t) => { sentAt = Date.now(); sentTo = t; seek(t); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); held = at(e); el.classList.add('held'); api.ondraw?.(draw()); });
  el.addEventListener('pointermove', (e) => { if (held !== null) { held = at(e); api.ondraw?.(draw()); } });
  const up = () => { if (held !== null) { commit(held); held = null; el.classList.remove('held'); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { held = null; el.classList.remove('held'); });
  el.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
    if (step && s?.duration) { e.preventDefault(); e.stopPropagation(); commit(Math.max(0, Math.min(s.duration, now() + step))); }
  });
  const api = { set(v) { s = v; api.ondraw?.(draw()); }, nudge(d) { if (s?.duration) commit(Math.max(0, Math.min(s.duration, now() + d))); }, ondraw: null };
  setInterval(() => { if (s?.playing && !document.hidden) api.ondraw?.(draw()); }, 250);
  return api;
}
