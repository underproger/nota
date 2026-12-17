'use strict';
(async () => {
  const cover = coverSwitch($('#cover'), 34), bars = makeBars($('#bars'), 7, 2);
  let s = null;
  setIcon($('#prev'), 'prev'); setIcon($('#next'), 'next'); setIcon($('#play'), 'play');
  for (const id of ['prev', 'next']) $('#' + id).onclick = () => ask(id).catch(() => {});
  $('#play').onclick = () => { if (!s?.track) { ask('full'); return; } setIcon($('#play'), s.playing ? 'play' : 'pause'); ask('toggle').catch(() => {}); };

  const line = () => {
    const d = s?.duration || 0, t = s ? s.time + (s.playing && !s.buffering ? (Date.now() - s.at) / 1000 : 0) : 0;
    $('#done').style.setProperty('--p', d ? Math.min(1, t / d) : 0);
  };
  let text = ['Nota', ''], said = 0;
  const say = (a, b) => {
    if ($('#title').textContent === a && $('#artist').textContent === b) return;
    $('#title').textContent = a; $('#artist').textContent = b;
    anim($('.txt'), [{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], { duration: 280 });
  };
  // Короткое сообщение вместо названия: громкость, лайк с клавиатуры
  const flash = (m) => { clearTimeout(said); $('#title').textContent = m; $('#artist').textContent = text[0]; said = setTimeout(() => { said = 0; say(...text); }, 1300); };
  const show = (v) => {
    s = v; const t = v.track;
    $('#strip').classList.toggle('quiet', !t);
    cover(t?.thumb || '');
    text = [v.ad ? 'Реклама' : t?.title || 'Nota', v.ad ? 'Музыка скоро продолжится' : t ? t.artists.map((a) => a.name).join(', ') : 'Ничего не играет'];
    if (!said) say(...text);
    setIcon($('#play'), v.playing ? 'pause' : 'play'); $('#play').setAttribute('aria-label', v.playing ? 'Пауза' : 'Слушать');
    line();
  };
  setInterval(line, 500);

  // Щелчок открывает большое окно, а если потянуть — плеер сдвигается вдоль панели
  const open = $('#open'); let from = null, moved = false, saw = false;
  const take = (e) => { from = e.screenX; moved = false; try { open.setPointerCapture(e.pointerId); } catch { /* нажатия страница не видела */ } };
  // Окну, которое не забирает фокус, Windows не передаёт само нажатие, приходит только отпускание. Тогда щелчок собираем сами
  addEventListener('pointerdown', () => { saw = true; }, true);
  addEventListener('pointerup', (e) => {
    const whole = saw; saw = false; if (whole || e.button) return;
    const b = e.target.closest('button'); if (b) b.click(); else if (from === null && open.contains(e.target)) ask('window').catch(() => {});
  }, true);
  open.addEventListener('pointerdown', (e) => { if (!e.button) take(e); });
  open.addEventListener('pointermove', (e) => {
    if (from === null) { if (!(e.buttons & 1)) return; take(e); }
    if (!moved && Math.abs(e.screenX - from) < 5) return;
    if (!moved) { moved = true; ask('stripMove', 'start'); }
    ask('stripMove', 'go');
  });
  const up = () => { if (from === null) return; from = null; ask(...(moved ? ['stripMove', 'end'] : ['window'])).catch(() => {}); };
  open.addEventListener('pointerup', up); open.addEventListener('pointercancel', () => { if (moved) ask('stripMove', 'end'); from = null; });
  // Колесо меняет громкость
  let vol = null, volAt = 0;
  addEventListener('wheel', (e) => { if (Date.now() - volAt > 1500) vol = s?.muted ? 0 : s?.volume ?? 100; volAt = Date.now(); vol = Math.max(0, Math.min(100, vol - Math.sign(e.deltaY) * 4)); ask('volume', vol).catch(() => {}); flash(`Громкость ${vol}%`); }, { passive: true });

  window.nota.onState(show); window.nota.onFlash(flash); window.nota.onColor((p) => { paint(p); bars.redraw(); }); window.nota.onSpectrum((v) => bars.set(v));
  const i = await ask('init'); paint(i.color); show(i.state);
})();
