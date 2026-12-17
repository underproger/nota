'use strict';
const search = $('#search');
const view = $('#view'), page = $('#page'), body = document.body;
let S = null, Q = { items: [], auto: [] }, SET = {}, pending = null;

/* ---------- Что играет ---------- */
const cover = coverSwitch($('#cover'), 320), cover2 = coverSwitch($('#cover2'), 44);
const seam = makeSeam($('#seam'), (t) => run('seek', t));
const bars = makeBars($('#bars'), 46, 3);
seam.ondraw = ({ t, d }) => { $('#t-now').textContent = d ? clock(t) : ''; $('#t-all').textContent = d ? clock(d) : ''; follow(t); };
for (const [id, n] of Object.entries({ shuffle: 'shuffle', prev: 'prev', next: 'next', play: 'play', repeat: 'repeat', like: 'heart', mute: 'sound', 'now-more': 'more', 'new-list': 'plus' })) setIcon($('#' + id), n);
for (const i of document.querySelectorAll('[data-ic]')) setIcon(i, i.dataset.ic);
// Когда большая обложка ушла наверх, название и обложка переезжают в панель управления
new IntersectionObserver(([e]) => { const on = !e.isIntersecting; if (body.classList.contains('stuck') !== on) body.classList.toggle('stuck', on); }, { root: view, threshold: 0 }).observe($('#hero'));

function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200);
}
async function run(name, ...args) {
  try { return await ask(name, ...args); } catch (e) {
    toast(S?.phase === 'offline' ? 'Нет связи с YouTube Music' : 'Не получилось. Попробуйте ещё раз');
    return undefined;
  }
}

function showState(v) {
  const was = S; S = v;
  if (v.refusal && pending && Date.now() - pending.since > 1500 && v.track?.id === pending.item.id) pending = null;
  if (pending && (Date.now() - pending.since > 9000 || (v.track && !v.track.resume && v.track.id !== pending.before) || v.track?.id === pending.item.id)) pending = null;
  const t = pending ? { ...pending.item, like: false, artists: pending.item.artists?.length ? pending.item.artists : [{ name: pending.item.subtitle }] } : v.track;
  body.classList.toggle('idle', !t);
  cover(t?.thumb || ''); cover2(t?.thumb || '');
  seam.set(pending ? { ...v, time: 0, duration: 0, playing: false } : v);
  const ad = pending ? null : v.ad, name = ad ? 'Реклама' : t?.title || 'Выберите, что послушать';
  if ($('#title').textContent !== name) {
    $('#title').textContent = name; $('#title').classList.toggle('long', name.length > 34); $('#title').title = name; $('#title2').textContent = name;
    if (was) { const rise = [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }]; anim($('#title'), rise, { duration: 420 }); anim($('#artist'), rise, { duration: 420, delay: 70, fill: 'backwards' }); anim($('.mini-text'), rise, { duration: 320 }); }
  }
  const no = !ad && !pending && v.refusal;
  const a = $('#artist'), key = ad ? 'ad' : JSON.stringify([t?.artists, t?.album, no]);
  if (a.dataset.key !== key) {
    a.dataset.key = key;
    $('#artist2').textContent = ad ? '' : (t?.artists || []).map((x) => x.name).join(', ');
    a.classList.toggle('refusal', !!no);
    if (ad) a.textContent = 'Музыка продолжится после неё';
    else if (no) { a.replaceChildren(`YouTube не включает эту песню${no.text ? `: ${no.text}` : ''}`, no.signin && !v.loggedIn ? btn('Войти', () => run('login'), true) : ''); if (!was?.refusal || was.track?.id !== v.track?.id) toast(no.signin && !v.loggedIn ? 'YouTube просит войти в аккаунт' : 'YouTube не включает эту песню'); }
    else a.replaceChildren(...(t?.artists || []).flatMap((x, i) => [i ? ', ' : '', x.id ? h('button', { onclick: () => go({ type: 'page', id: x.id, kind: 'artist', title: x.name }) }, x.name) : x.name]));
  }
  body.classList.toggle('ad', !!ad);
  $('#skip').hidden = !ad?.canSkip; $('#transport').hidden = !!ad?.canSkip;
  const playing = pending ? true : v.playing;
  if (was?.playing && !playing) for (const i of page.querySelectorAll('.eq i')) i.style.transform = '';
  setIcon($('#play'), playing ? 'pause' : 'play'); $('#play').setAttribute('aria-label', playing ? 'Пауза' : 'Слушать');
  if (Date.now() - likeAt > 1500) setIcon($('#like'), t?.like ? 'hearted' : 'heart'); $('#like').setAttribute('aria-pressed', !!t?.like);
  $('#shuffle').setAttribute('aria-pressed', v.shuffle);
  setIcon($('#repeat'), v.repeat === 'ONE' ? 'once' : 'repeat'); $('#repeat').setAttribute('aria-pressed', v.repeat !== 'NONE');
  $('#repeat').title = { NONE: 'Повтор выключен', ALL: 'Повторять всё', ONE: 'Повторять один трек' }[v.repeat] || '';
  if (!$('#volume').matches(':active') && Date.now() - volAt > 900) setVol(v.muted ? 0 : v.volume);
  if (!was || was.track?.id !== v.track?.id) { markLive(); sideQueue(true); }
  words(t?.id, v);
  if (was && (was.phase !== v.phase || was.refused !== v.refused || was.loggedIn !== v.loggedIn)) { refresh(); mine(); }
}
// Живые столбики на обложке играющего трека
function setLive(el, on) {
  el.classList.toggle('live', on);
  const place = $('.art,.num', el), eq = $('.eq', el);
  if (on && !eq) place?.append(h('span', { class: 'eq', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))); else if (!on) eq?.remove();
}
function markLive() { for (const el of page.querySelectorAll('.track[data-id]')) setLive(el, !!S?.track && el.dataset.id === S.track.id); }
let volAt = 0, likeAt = 0;
function setVol(v) { const r = $('#volume'); r.value = v; r.style.setProperty('--v', v / 100); setIcon($('#mute'), +v ? 'sound' : 'mute'); }
$('#volume').oninput = (e) => { volAt = Date.now(); if (S) { S.muted = false; S.volume = +e.target.value; } setVol(e.target.value); run('volume', +e.target.value); };
$('.right').addEventListener('wheel', (e) => { e.preventDefault(); louder(e.deltaY < 0 ? 4 : -4); }, { passive: false });
const louder = (d) => { const v = Math.max(0, Math.min(100, +$('#volume').value + d)); volAt = Date.now(); if (S) { S.muted = false; S.volume = v; } setVol(v); run('volume', v); };
function mute() { const on = !S?.muted; volAt = Date.now(); if (S) S.muted = on; setVol(on ? 0 : S?.volume || 50); run('mute', on); }
$('#mute').onclick = mute;
const toggle = () => { if (!S?.track) return; setIcon($('#play'), S.playing ? 'play' : 'pause'); run('toggle'); };
$('#play').onclick = toggle;
for (const id of ['prev', 'next', 'shuffle', 'repeat']) $('#' + id).onclick = () => run(id);
$('#mini-now').onclick = () => { if (cur().type !== 'home') go({ type: 'home' }); else view.scrollTo({ top: 0, behavior: 'smooth' }); };
$('#skip').onclick = () => run('skipAd');
async function likeNow() {
  const t = S?.track; if (!t) return;
  if (!signed()) return;
  const on = !t.like; likeAt = Date.now(); setIcon($('#like'), on ? 'hearted' : 'heart');
  if (on) anim($('#like'), [{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 380 });
  t.like = on; $('#like').setAttribute('aria-pressed', on);
  if (await run('like', t.id, on ? 'LIKE' : '')) toast(on ? 'Добавлено в понравившиеся' : 'Убрано из понравившихся'); else likeAt = 0;
}
$('#like').onclick = likeNow;
const signed = () => { if (S?.loggedIn) return true; toast('Сначала войдите в аккаунт YouTube Music'); return false; };
// Трек, который играет сейчас, в том же виде, что и трек из списка
const nowItem = () => { const t = S?.track; return t && { kind: 'song', id: t.id, title: t.title, subtitle: t.artists.map((a) => a.name).join(', '), artists: t.artists, album: t.album, thumb: t.thumb, menu: t.menu, like: t.like ? 'LIKE' : t.dislike ? 'DISLIKE' : '', play: { watchEndpoint: { videoId: t.id } } }; };
$('#now-more').onclick = (e) => { const it = nowItem(); if (it) itemMenu(e, it, { now: true }); };
for (const id of ['#hero', '#mini-now']) $(id).addEventListener('contextmenu', (e) => { const it = nowItem(); if (it) itemMenu(e, it, { now: true }); });

/* ---------- Очередь ---------- */
const queueAct = (auto) => (e) => run('jump', auto ? e.currentTarget.ctx.auto : e.currentTarget.ctx.queue, auto);
function queueRow(it, auto) {
  const el = track(it, { live: false, auto: true, queue: auto ? undefined : it.index, act: queueAct(auto) });
  if (!auto) el.addEventListener('keydown', (e) => { // с клавиатуры: Alt и стрелка
    if (!e.altKey || !/^Arrow(Up|Down)$/.test(e.key)) return;
    e.preventDefault(); e.stopPropagation(); reorder(el.ctx.queue, el.ctx.queue + (e.key === 'ArrowUp' ? -1 : 1)); el.focus();
  });
  return el;
}
// Обновляем список на месте: строки не создаются заново, прокрутка не сбивается, а сдвинувшиеся плавно доезжают
function fillRows(box, items, auto, flip) {
  const had = box.rows || new Map(), now = new Map(), seen = {}, was = new Map();
  for (const it of items) {
    const k = `${it.id}#${seen[it.id] = (seen[it.id] || 0) + 1}`, el = had.get(k) || queueRow(it, auto);
    if (auto) el.ctx.auto = it.index; else el.ctx.queue = it.index;
    el.ctx.it = it; setLive(el, !auto && !!it.selected); now.set(k, el);
  }
  const next = [...now.values()]; box.rows = now;
  if (next.length === box.children.length && next.every((el, i) => box.children[i] === el)) return;
  if (flip) for (const el of box.children) was.set(el, el.offsetTop);
  const sc = box.closest('.side-body,.stage'), top = sc?.scrollTop;
  box.replaceChildren(...next);
  if (sc) sc.scrollTop = top;
  if (!flip || calm.matches || next.length > 400) return;
  for (const el of next) { const d = was.has(el) ? was.get(el) - el.offsetTop : 0; if (d && Math.abs(d) < 900) anim(el, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 300 }); }
}
const sideList = h('div', { class: 'list qlist' }), sideAuto = h('div', { class: 'list qlist' });
$('#upnext').append(sideList, h('h2', { class: 'then', hidden: true }, 'Потом похожее'), sideAuto, h('p', { class: 'empty', hidden: true }, 'Пока пусто. Включите песню или перетащите её сюда.'));
function sideQueue(flip) {
  const at = Q.items.findIndex((i) => i.selected), next = Q.items.slice(at + 1);
  fillRows(sideList, next, false, flip); fillRows(sideAuto, Q.auto, true, flip);
  $('#upnext .then').hidden = !Q.auto.length; $('#upnext .empty').hidden = next.length + Q.auto.length > 0;
}
let qList = null, qAuto = null; // те же списки на странице «Очередь»
function showQueue(flip) {
  sideQueue(flip);
  if (cur().type !== 'queue') return;
  if (!qList?.isConnected || !Q.items.length) { cur().top = view.scrollTop; render(true); return; }
  fillRows(qList, Q.items, false, flip); fillRows(qAuto, Q.auto, true, flip); qAuto.parentElement.hidden = !Q.auto.length;
}
const renumber = () => Q.items.forEach((i, n) => { i.index = n; });
// Порядок меняем сразу на экране, а YouTube Music узнаёт о нём следом
async function reorder(from, to, flip = true) {
  to = Math.max(0, Math.min(Q.items.length - 1, to)); if (from === to || !Q.items[from]) return;
  Q.items.splice(to, 0, ...Q.items.splice(from, 1)); renumber(); showQueue(flip);
  if (!await run('move', from, to)) resync();
}
async function resync() { const q = await run('queue'); if (q) { Q = q; showQueue(true); } } // не вышло: показываем очередь как есть
async function insert(it, at) {
  const song = it.kind === 'song';
  if (song && Q.items.length) { Q.items.splice(at, 0, { ...it, selected: false }); renumber(); showQueue(); }
  if (await run('enqueue', what(it), false, at)) { toast(song ? 'Добавлено в очередь' : `«${it.title}» в очереди`); return; }
  resync();
}
// Куда положили: место между строками на экране переводим в номер в очереди
const sortable = (box) => ({
  box,
  put(l, { next, prev }) {
    let at = next ? next.ctx.queue : prev ? prev.ctx.queue + 1 : l.queue ?? Q.items.findIndex((i) => i.selected) + 1;
    if (l.queue === undefined) { insert(l.it, at); return; }
    if (l.queue < at) at--;
    reorder(l.queue, at, false);
  },
});
$('#upnext').sort = sortable(() => sideList);

/* ---------- Текст песни: только по кнопке ---------- */
let showWords = false, wordsFor = null, verses = null, verseNow = -1;
$('#words-on').onclick = () => {
  showWords = !showWords; wordsFor = null;
  const b = $('#words-on'); b.setAttribute('aria-pressed', showWords); b.title = showWords ? 'Вернуться к очереди' : 'Текст песни'; b.setAttribute('aria-label', b.title);
  $('#side-title').textContent = showWords ? 'Текст песни' : 'Дальше';
  $('#verses').hidden = !showWords; $('#upnext').hidden = showWords;
  if (showWords) { $('#verses').replaceChildren(); words(S?.track?.id, S); } else verses = null;
};
async function words(id, v) {
  if (!showWords || id === wordsFor || v?.phase !== 'ready' || pending) return;
  wordsFor = id; verses = null; verseNow = -1;
  const box = $('#verses'), say = (t) => { box.className = 'side-body verses'; box.replaceChildren(h('p', { class: 'empty' }, t)); };
  if (!id) { say('Включите песню, и здесь появится её текст.'); return; }
  say('Ищу текст…');
  let got = null;
  try { got = await ask('lyrics', id); } catch { /* текста нет, это нормально */ }
  if (wordsFor !== id || !showWords) return;
  if (!got) { say('Для этой песни текста в YouTube Music нет.'); return; }
  verses = got;
  box.className = 'side-body verses' + (got.timed ? ' timed' : '');
  box.replaceChildren(...got.lines.map((l) => h('p', got.timed ? { onclick: () => run('seek', l.at) } : {}, l.text)), got.source && h('small', {}, got.source));
  box.scrollTop = 0;
}
function follow(t) {
  if (!verses?.timed) return;
  const i = verses.lines.findLastIndex((l) => l.at <= t + 0.25);
  if (i === verseNow) return;
  const box = $('#verses'); box.children[verseNow]?.classList.remove('now'); verseNow = i;
  const el = box.children[i]; if (!el) return;
  el.classList.add('now'); box.scrollTo({ top: el.offsetTop - box.offsetTop - box.clientHeight * 0.3, behavior: 'smooth' });
}

/* ---------- Плейлисты слева ---------- */
async function mine() {
  if (S?.phase !== 'ready' || !S.loggedIn) { $('#mine').hidden = true; return; }
  try {
    const list = (await ask('library')).sections.find((s) => s.title === 'Плейлисты')?.items || [];
    $('#mine-list').replaceChildren(...list.map((it) => {
      const b = h('button', { class: 'can-drop', title: it.title, onclick: () => { stack = [{ type: 'home' }]; activate(it); }, oncontextmenu: (e) => itemMenu(e, it) }, h('div', { class: 'pic' }, picture(it.thumb, 38)), h('span', {}, it.title));
      b.drop = intoList(it); return b;
    }));
    $('#mine').hidden = false; return;
  } catch { /* попробуем в следующий раз */ }
  $('#mine').hidden = !$('#mine-list').children.length;
}
$('#new-list').onclick = () => newList();
// В свой плейлист можно положить что угодно, в понравившиеся только песню, в чужой ничего
function intoList(p) {
  const id = listId(p), liked = id === 'LM';
  const can = (l) => (liked ? l.it.kind === 'song' : p.menu?.own && listId(l.it) !== id);
  return {
    say: (l) => (!can(l) ? '' : liked ? 'Нравится' : `Добавить в «${p.title}»`),
    async act(l) {
      if (await run(...(liked ? ['like', l.it.id, 'LIKE'] : ['addTo', id, what(l.it)]))) {
        toast(liked ? 'Добавлено в понравившиеся' : `Добавлено в «${p.title}»`);
        if (liked && S?.track?.id === l.it.id) { S.track.like = true; showState(S); }
      }
    },
  };
}
$('.mine-head').drop = { say: () => 'Новый плейлист', act: (l) => newList(l.it) };
$('[data-tab=queue]').drop = { say: (l) => (l.queue === undefined ? 'Добавить в конец очереди' : ''), act: (l) => enqueue(l.it, true) };
const canGrab = (it) => !it.off && (it.kind === 'song' ? !!it.id : it.kind !== 'artist' && it.kind !== 'mood' && !!listId(it));
for (const id of ['#cover', '#mini-now']) $(id).grab = () => { const it = nowItem(); return it && { it }; };

/* ---------- Элементы полки ---------- */
function playItem(it) {
  if (it.kind === 'song' && it.id) { pending = { item: it, since: Date.now(), before: S?.track?.resume ? null : S?.track?.id }; if (S) showState(S); setTimeout(() => S && showState(S), 9200); }
  run('play', it.play);
}
function activate(it, from) {
  if (it.browse) go({ from, type: 'page', id: it.browse.id, params: it.browse.params, kind: it.kind, title: it.title, thumb: it.thumb, play: it.play, menu: it.menu });
  else if (it.play) playItem(it);
}
const press = (fn) => ({ role: 'button', tabindex: '0', onclick: fn, onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) fn(e); } });
const only = (fn) => (e) => { e.stopPropagation(); fn(e); };

function tile(it, o = {}) {
  if (it.kind === 'mood') { const b = h('button', { class: 'mood', onclick: () => activate(it) }, it.title); if (it.tint) b.style.setProperty('--tint', it.tint); return b; }
  const el = h('div', { class: `tile${it.round ? ' round' : ''}${it.wide ? ' wide' : ''}`, 'aria-label': it.title, 'data-key': it.browse?.id, ...press((e) => activate(it, $('.pic', e.currentTarget))), oncontextmenu: (e) => itemMenu(e, it, o) },
    h('div', { class: 'pic' }, picture(it.thumb, it.wide ? 232 : 200),
      h('button', { class: 'dots', icon: 'more', 'aria-label': `Действия: ${it.title}`, 'aria-haspopup': 'menu', onclick: (e) => itemMenu(e, it, o) }),
      it.play && h('button', { class: 'go', icon: 'play', 'aria-label': `Слушать: ${it.title}`, onclick: only(() => playItem(it)) })),
    h('h3', {}, it.title), it.subtitle && h('p', {}, it.subtitle));
  if (canGrab(it)) el.grab = () => ({ it });
  return el;
}
function track(it, o = {}) {
  const song = it.kind === 'song', live = o.live ?? (song && !!it.id && it.id === S?.track?.id), ctx = { queue: o.queue, list: o.list };
  const el = h('div', {
    class: `track${it.round ? ' round' : ''}${it.off ? ' off' : ''}${o.big ? ' big' : ''}`, 'data-key': it.browse?.id,
    'data-id': song && !('live' in o) && it.id, 'aria-label': it.title, ...press(o.act || ((e) => activate(it, $('.art', e.currentTarget)))), oncontextmenu: (e) => itemMenu(e, it, { ...ctx, row: el }),
  },
  o.num ? h('span', { class: 'num' }, h('b', {}, String(o.num))) : h('div', { class: 'art' }, picture(it.thumb, o.big ? 88 : 46)),
  h('div', { class: 'txt' }, h('h3', {}, it.title), it.subtitle && !o.plain && h('p', {}, it.subtitle)),
  song && it.id && !o.auto && o.queue === undefined && h('button', { class: 'ic', icon: 'after', title: 'Включить следующим', 'aria-label': `Включить следующим: ${it.title}`, onclick: only(() => enqueue(it, false)) }),
  h('button', { class: 'ic', icon: 'more', title: 'Действия', 'aria-label': `Действия: ${it.title}`, 'aria-haspopup': 'menu', onclick: (e) => itemMenu(e, it, { ...ctx, row: el }) }),
  it.duration && h('span', { class: 'len' }, it.duration));
  el.ctx = ctx; if (canGrab(it)) el.grab = () => ({ it: ctx.it || it, queue: ctx.queue });
  if (live) setLive(el, true);
  return el;
}

/* ---------- Действия ---------- */
const listId = (it) => it.menu?.list || (it.play?.watchPlaylistEndpoint || (it.kind !== 'song' && it.play?.watchEndpoint))?.playlistId || (it.kind === 'playlist' && it.browse?.id.replace(/^VL/, '')) || null;
const what = (it) => (it.kind === 'song' ? { videoIds: [it.id] } : { playlistId: listId(it) });
const pathOf = (it) => (it.kind === 'song' ? 'watch?v=' + it.id : it.kind === 'artist' ? 'channel/' + it.browse.id.replace(/^MPLA/, '') : it.kind === 'playlist' || !it.browse ? 'playlist?list=' + listId(it) : 'browse/' + it.browse.id);
async function enqueue(it, last) { if (await run('enqueue', what(it), last)) toast(last ? 'Добавлено в конец очереди' : 'Сыграет следующим'); }
// Убираем строку со списка плавно
function leave(row) {
  if (!row) return;
  const hh = row.offsetHeight; row.style.overflow = 'hidden';
  if (calm.matches) { row.remove(); return; }
  row.animate([{ height: hh + 'px', opacity: 1 }, { height: 0, opacity: 0, paddingBlock: 0 }], { duration: 240, easing: 'ease' }).onfinish = () => row.remove();
}
async function newList(it) {
  if (!signed()) return null;
  const title = await question({ title: 'Новый плейлист', text: it ? `Добавим туда «${it.title}». Плейлист увидите только вы.` : 'Его увидите только вы.', value: '', ok: 'Создать' });
  if (!title) return null;
  const id = await run('create', title, it && what(it));
  if (id) { toast(`Плейлист «${title}» создан`); changed(); }
  return id;
}
function changed() { mine(); if (cur().type === 'library') refresh(); } // список плейлистов изменился
async function listTargets(it) {
  const list = await ask('targets', what(it));
  return [{ icon: 'plus', label: 'Новый плейлист', act: () => newList(it) }, list.length > 0 && '-', ...list.slice(0, 40).map((p) => ({ icon: 'queue', label: p.title, on: p.has, off: p.has, act: async () => { if (await run('addTo', p.id, what(it))) toast(`Добавлено в «${p.title}»`); } }))];
}
const flip = (it, pair, yes, no, after) => async () => {
  if (!signed()) return;
  const on = !pair.on, c = on ? pair.add : pair.remove;
  if (c && await run('change', c)) { pair.on = on; toast(on ? yes : no); after?.(on); }
};
function itemMenu(e, it, o = {}) {
  const song = it.kind === 'song', m = it.menu || {}, list = listId(it), me = it.like ?? m.like ?? '', live = song && it.id === S?.track?.id;
  const rate = (st, text) => async () => {
    if (!signed() || !await run('like', it.id, st)) return;
    m.like = st || 'INDIFFERENT'; it.menu = m; if (live && S.track) { S.track.like = st === 'LIKE'; S.track.dislike = st === 'DISLIKE'; showState(S); }
    toast(text);
  };
  const artists = (it.artists || []).filter((a) => a.id), open = (id, kind, title) => () => go({ type: 'page', id, kind, title });
  const items = song && it.id ? [
    !live && { icon: 'play', label: 'Слушать', act: () => (o.queue !== undefined ? run('jump', o.queue, false) : playItem(it)) },
    !live && { icon: 'after', label: 'Включить следующим', act: () => enqueue(it, false) },
    { icon: 'last', label: 'Добавить в конец очереди', act: () => enqueue(it, true) },
    { icon: 'radio', label: 'Радио по этому треку', act: () => { run('play', m.radio || { watchEndpoint: { videoId: it.id, playlistId: 'RDAMVM' + it.id } }); toast('Включаю похожую музыку'); } }, '-',
    me === 'LIKE' ? { icon: 'hearted', label: 'Убрать из понравившихся', act: rate('', 'Убрано из понравившихся') } : { icon: 'heart', label: 'Нравится', act: rate('LIKE', 'Добавлено в понравившиеся') },
    me === 'DISLIKE' ? { icon: 'dislike', label: 'Вернуть в рекомендации', act: rate('', 'Снова будет в рекомендациях') } : { icon: 'dislike', label: 'Не нравится', act: rate('DISLIKE', 'Такого будет меньше') },
    { icon: 'plus', label: 'Добавить в плейлист', sub: () => (S?.loggedIn ? listTargets(it) : [{ label: 'Сначала войдите в аккаунт', off: true }]) },
    m.lib && (m.lib.add || m.lib.remove) && { icon: m.lib.on ? 'saved' : 'save', label: m.lib.on ? 'Убрать из медиатеки' : 'Сохранить в медиатеку', act: flip(it, m.lib, 'Сохранено в медиатеку', 'Убрано из медиатеки') },
    o.list && it.setId && { icon: 'minus', label: 'Убрать из этого плейлиста', act: async () => { if (await run('removeFrom', o.list, it.id, it.setId)) { leave(o.row); toast('Убрано из плейлиста'); } } },
    o.queue !== undefined && !live && { icon: 'minus', label: 'Убрать из очереди', act: () => { leave(o.row); run('unqueue', o.queue); } },
    m.forget && { icon: 'minus', label: 'Убрать из истории', act: async () => { if (await run('change', { token: m.forget })) { leave(o.row); toast('Убрано из истории'); } } }, '-',
    ...(artists.length ? artists.slice(0, 4).map((a) => ({ icon: 'person', label: artists.length > 1 ? `К артисту: ${a.name}` : 'К артисту', act: open(a.id, 'artist', a.name) })) : m.artist ? [{ icon: 'person', label: 'К артисту', act: open(m.artist, 'artist', it.subtitle) }] : []),
    (it.album?.id || m.album) && { icon: 'album', label: 'К альбому', act: open(it.album?.id || m.album, 'album', it.album?.name || '') },
    { icon: 'link', label: 'Скопировать ссылку', act: async () => { if (await run('copy', pathOf(it))) toast('Ссылка скопирована'); } },
    { icon: 'out', label: 'Открыть в браузере', act: () => run('outside', pathOf(it)) },
  ] : [
    it.browse && !o.page && { icon: 'fwd', label: 'Открыть', act: () => activate(it) },
    it.play && { icon: 'play', label: it.kind === 'artist' ? 'Слушать вперемешку' : 'Слушать', act: () => run('play', it.play) },
    it.kind !== 'artist' && (m.shuffle || list) && { icon: 'shuffle', label: 'Перемешать', act: () => run('play', m.shuffle || mixed(list)) },
    list && it.kind !== 'artist' && { icon: 'after', label: 'Включить следующим', act: () => enqueue(it, false) },
    list && it.kind !== 'artist' && { icon: 'last', label: 'Добавить в конец очереди', act: () => enqueue(it, true) },
    m.radio && { icon: 'radio', label: it.kind === 'artist' ? 'Радио артиста' : 'Радио похожей музыки', act: () => { run('play', m.radio); toast('Включаю похожую музыку'); } }, '-',
    m.lib && (m.lib.add || m.lib.remove) && { icon: m.lib.on ? 'saved' : 'save', label: m.lib.on ? 'Убрать из медиатеки' : 'Сохранить в медиатеку', act: flip(it, m.lib, 'Сохранено в медиатеку', 'Убрано из медиатеки', () => { changed(); o.after?.(); }) },
    list && it.kind !== 'artist' && { icon: 'plus', label: 'Добавить всё в плейлист', sub: () => (S?.loggedIn ? listTargets(it) : [{ label: 'Сначала войдите в аккаунт', off: true }]) },
    m.own && { icon: 'pen', label: 'Переименовать', act: async () => { const t = await question({ title: 'Как назвать плейлист?', value: it.title, ok: 'Сохранить' }); if (t && t !== it.title && await run('rename', list, t)) { it.title = t; toast('Название изменено'); changed(); if (o.page) { o.page.title = t; refresh(); } } } },
    m.own && { icon: 'bin', label: 'Удалить плейлист', danger: true, act: async () => { if (await question({ title: `Удалить «${it.title}»?`, text: 'Плейлист исчезнет и из YouTube Music. Вернуть его не получится.', ok: 'Удалить', danger: true }) && await run('remove', list)) { toast('Плейлист удалён'); if (o.page) back(); changed(); } } }, '-',
    (artists[0]?.id || m.artist) && it.kind !== 'artist' && { icon: 'person', label: 'К артисту', act: open(artists[0]?.id || m.artist, 'artist', artists[0]?.name || '') },
    { icon: 'link', label: 'Скопировать ссылку', act: async () => { if (await run('copy', pathOf(it))) toast('Ссылка скопирована'); } },
    { icon: 'out', label: 'Открыть в браузере', act: () => run('outside', pathOf(it)) },
  ];
  openMenu(e, items, { title: it.title, subtitle: it.subtitle, thumb: it.thumb, round: it.round || it.kind === 'artist' });
}
const mixed = (list) => ({ watchPlaylistEndpoint: { playlistId: list, params: 'wAEB8gECKAE%3D' } });
function scroller(box) {
  const step = (d) => box.scrollBy({ left: d * box.clientWidth * 0.8, behavior: 'smooth' });
  const l = h('button', { class: 'ic', icon: 'back', 'aria-label': 'Прокрутить назад', onclick: () => step(-1) });
  const r = h('button', { class: 'ic', icon: 'fwd', 'aria-label': 'Прокрутить вперёд', onclick: () => step(1) });
  const upd = () => { const over = box.scrollWidth > box.clientWidth + 4; l.hidden = r.hidden = !over; l.disabled = box.scrollLeft < 4; r.disabled = box.scrollLeft + box.clientWidth > box.scrollWidth - 4; };
  box.addEventListener('scroll', upd, { passive: true }); new ResizeObserver(upd).observe(box);
  return [l, r];
}
function section(s, o = {}) {
  let box, arrows = [];
  if (s.layout === 'list') {
    const cols = o.home && s.items.length > 5;
    box = h('div', { class: 'list' + (cols ? ' cols' : '') }, s.items.map((it, i) => track(it, { list: o.own, big: s.top && i === 0, num: o.album && i + 1, plain: o.album && (!it.subtitle || it.subtitle === o.by) })));
    if (cols) arrows = scroller(box);
  } else if (s.layout === 'moods') box = h('div', { class: 'moods' }, s.items.map((it) => tile(it)));
  else if (s.layout === 'grid' || o.grid) box = h('div', { class: 'grid' }, s.items.map((it) => tile(it)));
  else { box = h('div', { class: 'row' }, s.items.map((it) => tile(it))); arrows = scroller(box); }
  const head = (s.title || arrows.length > 0) && h('div', { class: 'sec-head' }, h('h2', {}, s.title),
    s.more && !o.album && h('button', { class: 'all', onclick: () => go({ type: 'page', id: s.more.id, params: s.more.params, kind: s.more.kind, title: s.title }) }, 'Все'), arrows);
  const el = h('section', { class: 'sec' }, head, box);
  if (s.next && !o.home) endless(el, s.next, (r) => { box.append(...(r.items || []).map((it) => (s.layout === 'list' ? track(it, { list: o.own }) : tile(it)))); return r.next; });
  return el;
}
// Подгружаем продолжение, когда до конца остаётся немного
function endless(after, next, add) {
  const mark = h('div'); after.append(mark);
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting || !next) return;
    const cur = next; next = null;
    try { const r = await ask('more', cur); if (!mark.isConnected) return; next = add(r) || null; } catch { /* остаёмся с тем, что есть */ }
    io.disconnect(); if (next) io.observe(mark); else mark.remove();
  }, { root: view, rootMargin: '600px' });
  io.observe(mark);
}
const note = (title, text, ...acts) => h('div', { class: 'note' }, h('h2', {}, title), text && h('p', {}, text), acts.length > 0 && h('div', { class: 'acts' }, acts));
const btn = (label, fn, main) => h('button', { class: 'btn' + (main ? ' main' : ''), onclick: fn }, label);
const chip = (label, on, fn) => h('button', { class: 'chip', 'aria-pressed': String(!!on), onclick: fn }, label);
const ghosts = () => h('div', { class: 'waiting', 'aria-label': 'Загрузка' }, [0, 1].map(() => h('div', { class: 'sec' }, h('div', { class: 'sec-head' }, h('div', { class: 'ghost ln s' })),
  h('div', { class: 'row' }, Array.from({ length: 6 }, () => h('div', { class: 'tile' }, h('div', { class: 'pic ghost' }), h('div', { class: 'ghost ln' }), h('div', { class: 'ghost ln s' })))))));

/* ---------- Переходы ---------- */
const ROOTS = ['home', 'explore', 'library', 'history', 'queue'];
let stack = [{ type: 'home' }], ticket = 0, flying = null;
const cur = () => stack.at(-1);
// Плавный переход: обложка перелетает из списка на страницу, остальное мягко сменяется
function morph(change, from, toKey) {
  if (!document.startViewTransition || calm.matches || document.hidden) { change(); return; }
  flying?.skipTransition();
  if (from) { const old = $('.lead .pic'); if (old) old.style.viewTransitionName = 'none'; from.style.viewTransitionName = 'pic'; }
  let target = null;
  const t = document.startViewTransition(() => {
    if (from) from.style.viewTransitionName = '';
    change();
    if (toKey) { target = [...page.querySelectorAll('[data-key]')].find((x) => x.dataset.key === toKey)?.querySelector('.pic,.art'); if (target && !$('.lead .pic')) target.style.viewTransitionName = 'pic'; }
  });
  flying = t; t.ready.catch(() => {});
  t.finished.catch(() => {}).finally(() => { if (target) target.style.viewTransitionName = ''; if (flying === t) flying = null; });
}
function go({ from, ...v }) {
  cur().top = view.scrollTop;
  if (v.type !== 'search') { search.value = ''; search.blur(); }
  const same = v.type === 'search' && cur().type === 'search';
  if (same) stack[stack.length - 1] = v;
  else if (ROOTS.includes(v.type)) stack = [v];
  else stack.push(v);
  if (same) render(); else morph(() => render(), from?.isConnected ? from : null);
}
function back() {
  if (stack.length < 2) return;
  const left = stack.pop();
  search.value = cur().type === 'search' ? cur().q : '';
  morph(() => render(true), null, left.id);
}
function refresh() { const v = cur(); if (v.type !== 'queue') delete v.data; render(true); }
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => go({ type: b.dataset.tab });
addEventListener('mouseup', (e) => { if (e.button === 3) { e.preventDefault(); back(); } });

const LOAD = { home: (v) => ask('home', v.params), explore: () => ask('explore'), history: () => ask('history'), library: () => ask('library'), search: (v) => ask('search', v.q, v.filter), page: (v) => ask('open', v.id, v.params) };

async function render(keep) {
  const v = cur(), my = ++ticket;
  for (const b of document.querySelectorAll('[data-tab]')) { if (b.dataset.tab === stack[0].type && stack.length === 1) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  const on = $('[data-tab][aria-current]'), pill = $('#pill');
  pill.classList.toggle('off', !on); if (on) pill.style.transform = `translateY(${on.offsetTop}px)`;
  body.classList.toggle('away', v.type !== 'home'); // большая обложка живёт только на главной
  search.parentElement.classList.toggle('on', v.type === 'search');
  const up = stack.length > 1 && v.type !== 'search' && h('button', { class: 'back', onclick: back }, h('i', { icon: 'back' }), 'Назад');
  let fresh = false; // загруженное содержимое появляется плавно, но только один раз
  const put = (...els) => { page.replaceChildren(...[up, ...els].filter(Boolean)); view.scrollTop = keep ? v.top || 0 : 0; page.classList.remove('arrive'); if (fresh) { void page.offsetWidth; page.classList.add('arrive'); } };
  if (v.type === 'queue') { if (!keep) fresh = true; put(...queueView()); return; }
  if (S?.phase === 'attention' && S.refused) { put(note('Google не пустил в аккаунт', 'Попробуйте войти ещё раз. Поиск и музыка работают и без входа, только без ваших плейлистов.', btn('Войти ещё раз', () => run('login'), true), btn('Слушать без входа', () => run('retry')))); return; }
  if (S?.phase === 'attention') { put(note('YouTube Music ждёт вас', 'Сервис просит войти или подтвердить условия. Откройте его окно, ответьте, и музыка появится здесь.', btn('Открыть окно', () => run('service'), true), btn('Начать заново', () => run('retry')))); return; }
  if (S?.phase === 'offline') { put(note('Нет связи с YouTube Music', 'Проверьте интернет. Nota сама попробует подключиться ещё раз через несколько секунд.', btn('Подключиться сейчас', () => run('retry'), true))); return; }
  if (['library', 'history'].includes(v.type) && S?.phase === 'ready' && !S.loggedIn) { put(note(v.type === 'history' ? 'Здесь будет всё, что вы слушали' : 'Здесь будут ваши плейлисты, альбомы и артисты', 'Войдите в аккаунт Google, которым пользуетесь в YouTube Music. Вход проходит на странице Google, Nota не видит пароль.', btn('Войти', () => run('login'), true))); return; }
  if (S?.phase !== 'ready') { put(v.type === 'page' && lead(v, null), ghosts()); return; }
  if (!v.data) {
    put(v.type === 'page' && lead(v, null), ghosts());
    try { v.data = await LOAD[v.type](v); } catch { if (my === ticket) put(note('Не удалось загрузить', 'Попробуйте ещё раз. Если не поможет, перезапустите связь с YouTube Music.', btn('Попробовать ещё раз', () => refresh(), true), btn('Перезапустить связь', () => run('retry')))); return; }
    if (my !== ticket) return;
    fresh = true;
  }
  const d = v.data;
  if (v.type === 'page') { put(lead(v, d.head), ...pageBody(v, d)); return; }
  const top = v.type === 'search' ? filters(v) : v.type === 'home' && d.chips?.length > 0 && h('div', { class: 'chips' }, d.chips.map((c) => chip(c.title, c.on, () => { Object.assign(v, { params: c.on ? undefined : c.params, data: null }); render(); })));
  if (!d.sections.length) {
    put(top, v.type === 'search' ? note('Ничего не нашлось', `По запросу «${v.q}» пусто. Проверьте написание или введите только имя артиста.`)
      : v.type === 'library' ? note('В медиатеке пока пусто', 'Отмечайте треки сердцем и сохраняйте альбомы, они появятся здесь.')
        : v.type === 'history' ? note('История пуста', 'Послушайте что-нибудь, и оно появится здесь. Если история выключена в аккаунте Google, список останется пустым.')
          : note('Здесь пока пусто', 'Найдите любую песню, и здесь появятся рекомендации.'));
    return;
  }
  const secs = d.sections.map((s) => section(s, { home: v.type === 'home' }));
  const wrap = h('div', {}, secs);
  put(v.type === 'home' && !S.loggedIn && h('div', { class: 'signin' }, h('p', {}, 'Войдите, чтобы увидеть свои плейлисты и рекомендации'), btn('Войти', () => run('login'), true)), top, wrap);
  if (v.type === 'home' && d.next) endless(wrap, d.next, (r) => { (r.sections || []).forEach((s) => { d.sections.push(s); wrap.insertBefore(section(s, { home: true }), wrap.lastChild); }); d.next = r.next; return r.next; });
}
const FILTERS = [['', 'Всё'], ['songs', 'Треки'], ['videos', 'Видео'], ['albums', 'Альбомы'], ['artists', 'Артисты'], ['playlists', 'Плейлисты']];
function filters(v) {
  const hints = h('div', { class: 'hints' }), box = h('div', { class: 'finder' }, h('div', { class: 'chips' }, FILTERS.map(([k, l]) => chip(l, (v.filter || '') === k, () => go({ type: 'search', q: v.q, filter: k || undefined })))), hints);
  const draw = () => hints.replaceChildren(...v.hints.map((t) => h('button', { onclick: () => { search.value = t; go({ type: 'search', q: t, filter: v.filter }); } }, t)));
  if (v.hints) draw(); else ask('suggest', v.q).then((l) => { v.hints = l.filter((t) => t.toLowerCase() !== v.q.toLowerCase()).slice(0, 5); draw(); }, () => {});
  return box;
}
function lead(v, head) {
  const round = v.kind === 'artist', thumb = v.thumb || head?.thumb, menu = { ...v.menu, ...head?.menu }, play = head?.play || v.play;
  const it = { kind: v.kind, title: head?.title || v.title || '', subtitle: head?.by || '', artists: head?.artists, thumb, browse: { id: v.id, kind: v.kind }, play, menu, round };
  const list = listId(it), facts = (head?.facts || []).slice(round ? 0 : -3).join(', ');
  const by = head?.artists?.length ? head.artists.flatMap((a, i) => [i > 0 && ', ', h('button', { onclick: () => go({ type: 'page', id: a.id, kind: 'artist', title: a.name }) }, a.name)]).filter(Boolean) : [head?.by].filter(Boolean);
  const keep = h('button', { class: 'btn icon' }), lib = menu.lib, ch = head?.channel;
  const mark = () => { if (ch) { keep.replaceChildren(h('i', { icon: ch.on ? 'check' : 'bell' }), ch.on ? 'Вы подписаны' : 'Подписаться'); keep.setAttribute('aria-pressed', ch.on); } else if (lib) { keep.replaceChildren(h('i', { icon: lib.on ? 'saved' : 'save' }), lib.on ? 'В медиатеке' : 'Сохранить'); keep.setAttribute('aria-pressed', lib.on); } };
  keep.onclick = ch ? async () => { if (signed() && await run('subscribe', ch.id, !ch.on)) { ch.on = !ch.on; mark(); toast(ch.on ? 'Вы подписались' : 'Подписка отменена'); } } : lib && flip(it, lib, 'Сохранено в медиатеку', 'Убрано из медиатеки', () => { mark(); mine(); });
  mark();
  const known = ['album', 'artist', 'playlist'].includes(v.kind);
  return h('div', { class: 'lead' + (round ? ' round' : ''), oncontextmenu: known && ((e) => itemMenu(e, it, { page: v, after: mark })) },
    (thumb || !head) && h('div', { class: 'pic' }, picture(thumb, 200)),
    h('div', { class: 'words-of' }, h('h1', {}, it.title),
      (by.length > 0 || facts) && h('p', {}, by, by.length > 0 && facts ? ', ' : '', facts),
      (play || ch) && h('div', { class: 'acts' }, play && btn(round ? 'Слушать вперемешку' : 'Слушать', () => run('play', play), true),
        list && !round && btn('Перемешать', () => run('play', menu.shuffle || mixed(list))),
        (ch || (lib && (lib.add || lib.remove) && !menu.own)) && keep,
        known && h('button', { class: 'btn dot', icon: 'more', 'aria-label': 'Ещё действия', 'aria-haspopup': 'menu', onclick: (e) => itemMenu(e, it, { page: v, after: mark }) }))));
}
function pageBody(v, d) {
  if (!d.sections.length) return [note('Здесь пока пусто')];
  const album = v.kind === 'album', by = d.head?.by || '';
  const own = v.kind === 'playlist' && (d.head?.menu?.own || v.menu?.own) && v.id.replace(/^VL/, '');
  return d.sections.map((s, i) => section(s, { own, album: album && i === 0 && s.layout === 'list', by, grid: d.sections.length === 1 && s.layout !== 'list' }));
}
function queueView() {
  if (!Q.items.length) return [note('Очередь пуста', 'Включите песню, и здесь появится всё, что сыграет следом.')];
  const tools = h('div', { class: 'acts tools' }, btn('Перемешать', async () => { if (await run('shuffle') !== null) toast('Очередь перемешана'); }), btn('Сохранить как плейлист', async () => {
    if (!signed()) return;
    const title = await question({ title: 'Сохранить очередь', text: `${Q.items.length} треков станут новым плейлистом. Его увидите только вы.`, value: '', ok: 'Сохранить' });
    if (title && await run('create', title, { videoIds: Q.items.map((i) => i.id) })) { toast(`Плейлист «${title}» создан`); changed(); }
  }));
  qList = h('div', { class: 'list qlist' }); qAuto = h('div', { class: 'list qlist' });
  fillRows(qList, Q.items); fillRows(qAuto, Q.auto, true);
  const own = h('section', { class: 'sec' }, qList); own.sort = sortable(() => qList);
  return [tools, own, h('section', { class: 'sec', hidden: !Q.auto.length }, h('div', { class: 'sec-head' }, h('h2', {}, 'Потом похожее')), qAuto)];
}

/* ---------- Поиск и клавиши ---------- */
let typing;
search.addEventListener('input', () => {
  clearTimeout(typing);
  const q = search.value.trim();
  if (!q) { if (cur().type === 'search') { stack.pop(); if (!stack.length) stack = [{ type: 'home' }]; render(true); } return; }
  typing = setTimeout(() => go({ type: 'search', q }), 320);
});
search.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { clearTimeout(typing); const q = search.value.trim(); if (q && cur().q !== q) go({ type: 'search', q }); }
  if (e.key === 'Escape') { search.value = ''; search.dispatchEvent(new Event('input')); search.blur(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); $('[role=button]', page)?.focus(); }
});
const NEAR = {
  toggle: () => toggle(), forward: () => seam.nudge(5), rewind: () => seam.nudge(-5), louder: () => louder(5), quieter: () => louder(-5), mute, like: likeNow,
  search: () => { search.focus(); search.select(); },
};
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || $('dialog[open]')) return;
  const inText = e.target === search, combo = comboOf(e), near = SET.keys?.near || {}, far = SET.keys?.far || {}, id = combo && (Object.keys(near).find((k) => near[k] === combo) || Object.keys(far).find((k) => far[k] === combo));
  const typing = inText && (!(e.ctrlKey || e.altKey || e.metaKey) || /^Ctrl\+Key[ACVXZ]$/.test(combo));
  const onButton = combo === 'Space' && e.target.closest('button,input,[role=switch]');
  if (id && !typing && !onButton && !(combo.startsWith('Arrow') && e.target.closest('input,.seam'))) { e.preventDefault(); if (NEAR[id]) NEAR[id](); else run('hot', id); return; }
  if (inText) return;
  if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') { const el = document.activeElement.closest('.track,.tile'); if (el) { e.preventDefault(); $('[aria-haspopup=menu]', el)?.click(); } return; }
  if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); return; }
  if (e.key === 'Escape') { if (!$('#panel').hidden) panel(false); else back(); return; }
  if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1 && /\S/.test(e.key)) search.focus(); // просто начните печатать
});

/* ---------- Настройки ---------- */
function panel(open) {
  const p = $('#panel'); p.hidden = !open; $('#gear').setAttribute('aria-expanded', open);
  if (!open) return;
  const sw = (key, label) => h('button', { class: 'opt', role: 'switch', 'aria-checked': String(!!SET[key]), onclick: () => run('set', key, !SET[key]) }, label, h('span', { class: 'sw' }));
  const line = (label, fn) => h('button', { class: 'opt', onclick: () => { panel(false); fn(); } }, label);
  p.replaceChildren(
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Фон' }, [['color', 'Цветной фон'], ['dark', 'Тёмный фон']].map(([k, l]) => h('button', { 'aria-pressed': String(SET.look === k), onclick: () => run('set', 'look', k) }, l))),
    SET.win ? sw('strip', 'Плеер на панели задач') : '',
    sw('tray', 'Закрывать в трей'), SET.win ? sw('autostart', 'Запускать вместе с Windows') : '',
    h('hr'), line('Горячие клавиши', () => keysSheet(() => SET)), line('Открыть окно YouTube Music', () => run('service')), line('Показать журнал ошибок', () => run('logFile')),
    S?.loggedIn ? line('Выйти из аккаунта', () => run('logout')) : line('Войти в аккаунт', () => run('login')),
    SET.update?.can ? line(UPDATE[SET.update.phase]?.() || 'Проверить обновления', checkUpdate) : '',
    h('small', {}, `Nota ${SET.version || ''}. Музыку играет YouTube Music`));
}
/* ---------- Обновления ---------- */
const UPDATE = { found: () => `Обновить до ${SET.update.version}`, loading: () => `Скачиваю, ${SET.update.percent}%`, installing: () => 'Перезапускаю…', error: () => 'Попробовать обновить ещё раз' };
function showUpdate() {
  const u = SET.update, text = u?.can && UPDATE[u.phase]?.(), b = $('#update'), was = b.hidden;
  b.hidden = !text; if (!text) return;
  $('#update-text').textContent = u.phase === 'error' ? 'Не вышло. Ещё раз?' : u.phase === 'found' ? 'Обновить' : text;
  $('#update-note').textContent = u.phase === 'found' ? `Вышла версия ${u.version}` : u.phase === 'error' ? 'Проверьте интернет' : u.phase === 'loading' ? 'Музыка не прервётся' : 'Nota сейчас вернётся';
  b.disabled = ['loading', 'installing'].includes(u.phase); b.style.setProperty('--done', (u.phase === 'loading' ? u.percent : u.phase === 'installing' ? 100 : 0) / 100);
  if (was) anim(b, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420 });
}
$('#update').onclick = () => run('update');
async function checkUpdate() {
  if (['found', 'error'].includes(SET.update.phase)) { run('update'); return; }
  toast('Проверяю обновления'); const v = await run('checkUpdate');
  toast(v ? `Вышла версия ${v}. Кнопка «Обновить» слева внизу` : v === '' ? 'У вас последняя версия' : 'Не удалось проверить. Посмотрите, есть ли интернет');
}

$('#gear').onclick = (e) => { e.stopPropagation(); panel($('#panel').hidden); };
addEventListener('pointerdown', (e) => { if (!$('#panel').hidden && !e.target.closest('#panel,#gear')) panel(false); });

/* ---------- Старт ---------- */
window.nota.onState(showState);
window.nota.onColor((p) => { paint(p); bars.redraw(); });
let beat = 0;
window.nota.onSpectrum((v) => {
  bars.set(v);
  if (beat++ % 2) return; // столбикам на обложке в списке хватает 10 кадров в секунду
  const part = (a, b) => 0.22 + 0.78 * (Math.max(...v.slice(a, b)) / 255) ** 1.4;
  const size = [part(0, 8), part(10, 22), part(24, 40)];
  for (const eq of page.querySelectorAll('.eq')) size.forEach((k, i) => { eq.children[i].style.transform = `scaleY(${k.toFixed(2)})`; });
});
window.nota.onFlash(toast);
window.nota.onSearch(() => NEAR.search());
let late = null; // пока песню несут, списки под ней не трогаем
window.nota.onQueue((q) => { if (carrying()) { late = q; return; } Q = q; showQueue(true); });
window.ondropped = () => { const q = late; late = null; if (q) { Q = q; showQueue(); } };
const dress = () => body.classList.toggle('dark', SET.look === 'dark');
window.nota.onSettings((s) => { SET = s; dress(); showUpdate(); if (!$('#panel').hidden) panel(true); });
(async () => {
  const i = await ask('init');
  SET = i.settings; Q = i.queue; dress(); showUpdate(); paint(i.color); showState(i.state); sideQueue(); render(); mine();
})();
