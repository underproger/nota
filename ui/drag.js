'use strict';
/* ---------- Перетаскивание песен ----------
   Взять можно любой элемент, у которого есть grab() → { it, queue }.
   Положить можно на элемент с drop = { say(load), act(load) } или на список с sort = { box(), put(load, place) }.
   say возвращает подпись к действию или пустую строку, если сюда нельзя. */
let load = null;
const carrying = () => !!load;
addEventListener('dragstart', (e) => e.preventDefault());

addEventListener('pointerdown', (e) => {
  if (e.button || load || e.pointerType === 'touch' || e.target.closest('input,.seam,.menu,dialog')) return;
  let el = e.target; while (el && !el.grab) el = el.parentElement;
  const got = el?.grab(); if (!got) return;
  const x = e.clientX, y = e.clientY, stop = new AbortController(), o = { signal: stop.signal };
  const end = () => stop.abort();
  const cancel = () => { end(); if (load) putBack(); };
  addEventListener('pointermove', (m) => {
    if (!(m.buttons & 1)) { cancel(); return; }
    if (!load) { if (Math.hypot(m.clientX - x, m.clientY - y) < 6) return; lift(el, got); }
    load.x = m.clientX; load.y = m.clientY; carry();
  }, o);
  addEventListener('pointerup', () => { end(); if (load) release(); }, o);
  addEventListener('pointercancel', cancel, o); addEventListener('blur', cancel, o);
  addEventListener('keydown', (k) => { if (load && k.key === 'Escape') { k.preventDefault(); k.stopImmediatePropagation(); cancel(); } }, { ...o, capture: true });
});

function lift(el, got) {
  closeMenus(); document.activeElement?.blur?.();
  const say = h('span', {}), ghost = h('div', { class: 'ghost-card', 'aria-hidden': 'true' }, h('div', { class: 'pic' }, picture(got.it.thumb, 44)), h('div', {}, h('b', {}, got.it.title), say));
  document.body.append(ghost); document.body.classList.add('carrying');
  load = { ...got, el, ghost, say, from: el.getBoundingClientRect(), x: 0, y: 0, spot: null };
  el.classList.add('taken');
  anim(ghost.firstElementChild, [{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220 });
  for (const t of document.querySelectorAll('.can-drop')) t.classList.toggle('no', !t.drop?.say(load));
  load.tick = requestAnimationFrame(edges);
}
// У края списка он прокручивается сам
function edges() {
  if (!load) return;
  const box = document.elementFromPoint(load.x, load.y)?.closest('.side-body,.mine-list,.stage');
  if (box) {
    const r = box.getBoundingClientRect(), zone = Math.min(64, r.height / 4), up = r.top + zone - load.y, down = load.y - (Math.min(r.bottom, innerHeight) - zone);
    const d = up > 0 ? -up : down > 0 ? down : 0;
    if (d) { const was = box.scrollTop; box.scrollTop += Math.sign(d) * Math.max(1, Math.min(16, Math.abs(d) / 3.5)); if (box.scrollTop !== was) carry(); }
  }
  load.tick = requestAnimationFrame(edges);
}
function carry() {
  const { ghost, x, y } = load;
  ghost.style.transform = `translate(${Math.min(x + 12, innerWidth - 250)}px,${Math.min(y + 10, innerHeight - 70)}px)`;
  let el = document.elementFromPoint(x, y); while (el && !el.drop && !el.sort) el = el.parentElement;
  const text = el?.sort ? aim(el, y) : el?.drop?.say(load) || '';
  if (!text) el = null;
  if (load.spot !== el) { if (load.spot?.sort) calmRows(load.spot); load.spot?.classList.remove('over'); load.spot = el; if (el?.drop) el.classList.add('over'); }
  load.say.textContent = text || load.it.subtitle || ''; ghost.classList.toggle('yes', !!text);
}
// Строки раздвигаются и показывают, куда встанет песня
const rowsOf = (box) => [...box.children].filter((r) => r.ctx);
function aim(el, y) {
  const box = el.sort.box(), rows = rowsOf(box), mine = load.queue === undefined ? -1 : rows.findIndex((r) => r.ctx.queue === load.queue);
  const top = box.getBoundingClientRect().top, size = rows[0]?.offsetHeight || 56;
  let s = 0; while (s < rows.length && y - top > rows[s].offsetTop + rows[s].offsetHeight / 2) s++;
  if (mine >= 0 && s > mine) s--; // номер места без учёта самой песни
  const rest = rows.filter((_, i) => i !== mine);
  load.place = { s, mine, next: rest[s], prev: rest[s - 1] };
  box.classList.add('sorting'); load.el.classList.toggle('gap', mine >= 0 && rows[mine] === load.el);
  if (mine < 0) box.style.paddingBottom = size + 'px';
  rows.forEach((r, i) => {
    if (i === mine) return;
    const k = mine >= 0 && i > mine ? i - 1 : i, to = k >= s ? k + 1 : k, d = mine >= 0 ? to - i : to - k;
    const t = d ? `translateY(${d * size}px)` : ''; if (r.style.transform !== t) r.style.transform = t;
  });
  return mine >= 0 ? 'Поставить сюда' : rows.length ? 'Добавить сюда' : 'Добавить в очередь';
}
function calmRows(el, now) {
  const box = el.sort.box();
  if (now) box.classList.remove('sorting'); else setTimeout(() => { if (load?.spot !== el) box.classList.remove('sorting'); }, 220);
  box.style.paddingBottom = ''; for (const r of rowsOf(box)) r.style.transform = '';
  load?.el.classList.remove('gap');
}
function finish() {
  const l = load; load = null; cancelAnimationFrame(l.tick);
  document.body.classList.remove('carrying'); l.el.classList.remove('taken', 'gap'); l.spot?.classList.remove('over');
  for (const t of document.querySelectorAll('.can-drop.no')) t.classList.remove('no');
  // Щелчок, который браузер пришлёт следом за отпусканием, песню включать не должен
  const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 60);
  return l;
}
function fly(ghost, to, small) {
  if (calm.matches || !to) { ghost.remove(); return; }
  const g = ghost.getBoundingClientRect(), x = to.left + (small ? to.width / 2 - g.width / 2 : 0), y = to.top + (small ? to.height / 2 - g.height / 2 : 0);
  ghost.animate([{}, { transform: `translate(${x}px,${y}px) scale(${small ? 0.25 : 1})`, opacity: 0 }], { duration: small ? 260 : 200, easing: 'cubic-bezier(.3,.7,.3,1)' }).onfinish = () => ghost.remove();
}
function putBack() { if (load.spot?.sort) calmRows(load.spot); const l = finish(); fly(l.ghost, l.from); window.ondropped?.(); }
function release() {
  const { spot, place } = load;
  if (!spot) { putBack(); return; }
  if (spot.sort) {
    calmRows(spot, true); const l = finish(); window.ondropped?.();
    spot.sort.put(l, place);
    fly(l.ghost, rowsOf(spot.sort.box())[place.s]?.getBoundingClientRect());
  } else {
    const l = finish(); fly(l.ghost, spot.getBoundingClientRect(), true);
    anim(spot, [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 340, delay: 160 });
    spot.drop.act(l); window.ondropped?.();
  }
}
