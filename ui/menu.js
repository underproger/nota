'use strict';
/* ---------- Контекстное меню ---------- */
// Пункт: { icon, label, act, sub, on, danger } или '-' для разделителя. sub — функция, которая вернёт пункты вложенного меню
const menus = [];
let menuBack = null; // куда вернуть фокус
function closeMenus(from = 0) {
  while (menus.length > from) {
    const m = menus.pop(); m.owner?.setAttribute('aria-expanded', 'false');
    m.classList.add('bye'); setTimeout(() => m.remove(), calm.matches ? 0 : 130);
  }
  if (!from && menuBack?.isConnected) { if (menuBack.matches(':focus-within,:focus') || document.activeElement === document.body) menuBack.focus({ preventScroll: true }); menuBack = null; }
}
function buildMenu(items, head) {
  const level = menus.length, box = h('div', { class: 'menu', role: 'menu', tabindex: '-1' });
  if (head) box.append(h('div', { class: 'menu-head' }, h('div', { class: 'pic' + (head.round ? ' round' : '') }, picture(head.thumb, 44)), h('div', {}, h('b', {}, head.title), head.subtitle && h('span', {}, head.subtitle))));
  const scroll = h('div', { class: 'menu-list' }); box.append(scroll);
  let wait = null;
  const fill = (list) => {
    scroll.replaceChildren(...list.filter(Boolean).filter((x, i, a) => x !== '-' || (i > 0 && a[i - 1] !== '-' && i < a.length - 1)).map((it) => {
      if (it === '-') return h('hr');
      const b = h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', tabindex: '-1', disabled: it.off, 'aria-haspopup': it.sub && 'menu', 'aria-expanded': it.sub && 'false' },
        h('i', { icon: it.icon || undefined }), h('span', {}, it.label), it.sub ? h('i', { class: 'arrow', icon: 'fwd' }) : it.on && h('i', { class: 'arrow', icon: 'check' }));
      const open = async () => {
        if (b.getAttribute('aria-expanded') === 'true') return;
        closeMenus(level + 1); b.setAttribute('aria-expanded', 'true');
        const m = buildMenu([{ label: 'Загружаю…', off: true }]); m.owner = b; show(m, b.getBoundingClientRect(), true);
        let got; try { got = await it.sub(); } catch { got = [{ label: 'Не получилось загрузить', off: true }]; }
        if (m.isConnected) { m.fill(got); fit(m, b.getBoundingClientRect(), true); if (b.matches(':focus')) m.focusFirst(); }
      };
      b.onclick = () => { if (it.sub) { b.focus(); open(); } else { closeMenus(); it.act(); } };
      // Именно движение мыши: меню могло открыться прямо под неподвижным курсором
      b.onpointermove = () => { if (document.activeElement === b) return; b.focus({ preventScroll: true }); clearTimeout(wait); wait = setTimeout(() => (it.sub ? open() : closeMenus(level + 1)), 140); };
      b.onkeydown = (e) => { if (e.key === 'ArrowRight' && it.sub) { e.preventDefault(); e.stopPropagation(); open(); } };
      return b;
    }));
  };
  box.fill = fill; box.focusFirst = () => $('.menu-item:not(:disabled)', box)?.focus({ preventScroll: true });
  box.onpointerleave = () => clearTimeout(wait);
  box.addEventListener('contextmenu', (e) => e.preventDefault());
  box.addEventListener('keydown', (e) => {
    const all = [...box.querySelectorAll('.menu-item:not(:disabled)')], i = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenus(); }
    else if (e.key === 'ArrowLeft' && level) { e.preventDefault(); const o = box.owner; closeMenus(level); o?.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); closeMenus(); } else return;
    e.stopPropagation();
  });
  fill(items);
  return box;
}
function fit(m, at, side) {
  const { offsetWidth: w, offsetHeight: hh } = m, gap = 8;
  let x = side ? at.right + 4 : at.x, y = side ? at.top - 8 : at.y, ox = 'left', oy = 'top';
  if (x + w > innerWidth - gap) { x = side ? at.left - w - 4 : Math.max(gap, at.x - w); ox = 'right'; }
  if (y + hh > innerHeight - gap) { y = Math.max(gap, side ? innerHeight - gap - hh : Math.min(at.y - hh, innerHeight - gap - hh)); if (!side) { y = Math.max(gap, at.y - hh); oy = 'bottom'; } }
  m.style.left = Math.max(gap, x) + 'px'; m.style.top = y + 'px'; m.style.transformOrigin = `${oy} ${ox}`;
}
function show(m, at, side) { document.body.append(m); menus.push(m); fit(m, at, side); }
function openMenu(e, items, head) {
  e.preventDefault(); e.stopPropagation();
  closeMenus(); menuBack = document.activeElement;
  // С кнопки меню открывается под ней, правой кнопкой мыши — у курсора
  const r = e.type === 'click' || !e.clientX ? e.currentTarget.getBoundingClientRect() : null;
  const m = buildMenu(items, head); show(m, r ? { x: r.left, y: r.bottom + 6 } : { x: e.clientX + 2, y: e.clientY + 2 });
  if (e.detail === 0 || e.type === 'keydown') m.focusFirst(); else m.focus({ preventScroll: true });
}
addEventListener('pointerdown', (e) => { if (menus.length && !e.target.closest('.menu')) closeMenus(); }, true);
addEventListener('blur', () => closeMenus()); addEventListener('resize', () => closeMenus());
addEventListener('wheel', (e) => { if (menus.length && !e.target.closest('.menu')) closeMenus(); }, { passive: true });

/* ---------- Диалоги ---------- */
function sheet(cls, ...kids) {
  const d = h('dialog', { class: 'sheet ' + cls }, kids);
  document.body.append(d);
  d.addEventListener('close', () => setTimeout(() => d.remove(), 240));
  d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
  d.showModal();
  return d;
}
// Вопрос с полем ввода или без него. Возвращает текст, true или null
function question({ title, text, value, ok, danger }) {
  return new Promise((done) => {
    const input = value !== undefined && h('input', { type: 'text', class: 'field', value, maxlength: '150', 'aria-label': title, spellcheck: 'false' });
    let out = null;
    const form = h('form', { method: 'dialog', onsubmit: (e) => { if (input && !input.value.trim()) { e.preventDefault(); input.focus(); return; } out = input ? input.value.trim() : true; } },
      h('h2', {}, title), text && h('p', {}, text), input,
      h('div', { class: 'acts' }, h('button', { class: 'btn main' + (danger ? ' danger' : ''), type: 'submit' }, ok), h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Отмена')));
    const d = sheet('ask', form); if (input) input.select();
    d.addEventListener('close', () => done(out), { once: true });
  });
}

/* ---------- Горячие клавиши ---------- */
const KEY_LABEL = { Space: 'Пробел', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Enter: 'Enter', Minus: '−', Equal: '=', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backquote: '`', Meta: 'Win', PageUp: 'PgUp', PageDown: 'PgDn', Delete: 'Del', Insert: 'Ins' };
const comboText = (c) => c.split('+').map((k) => KEY_LABEL[k] || k.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ')).join(' + ');
function comboOf(e) {
  if (/^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(e.code) || !e.code) return null;
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', e.code].filter(Boolean).join('+');
}
function keysSheet(get) {
  const body = h('div', { class: 'keys-list' });
  let stop = null;
  const draw = (fresh) => {
    stop?.();
    if (fresh?.actions) get().keys = fresh; // ответ приходит раньше общей рассылки настроек
    const K = get().keys;
    const cell = (side, a) => {
      const c = K[side][a.id], taken = side === 'far' && K.busy.includes(a.id);
      const b = h('button', { class: 'key' + (c ? '' : ' none') + (taken ? ' taken' : ''), title: taken ? 'Это сочетание уже занято другой программой' : 'Нажмите, чтобы изменить', 'aria-label': `${a.title}, ${side === 'near' ? 'в окне Nota' : 'везде'}: ${c ? comboText(c) : 'не назначено'}` }, c ? comboText(c) : 'назначить');
      b.onclick = () => {
        stop?.(); ask('holdKeys', true);
        b.classList.add('wait'); b.textContent = 'Нажмите клавиши';
        const catchKey = (e) => {
          e.preventDefault(); e.stopImmediatePropagation();
          if (e.code === 'Escape') { stop(); draw(); return; }
          if (e.code === 'Backspace' && !e.ctrlKey && !e.altKey) { stop(); ask('keys', { side, id: a.id, combo: '' }).then(draw); return; }
          const combo = comboOf(e); if (!combo) return;
          stop(); ask('keys', { side, id: a.id, combo }).then((r) => {
            draw(r); const K2 = get().keys; if (K2.busy.length) return;
            if (side === 'far' && !/Ctrl|Alt|Meta/.test(combo)) hint.textContent = `Готово: ${comboText(combo)} теперь управляет музыкой отовсюду. Пока Nota запущена, в других программах эта клавиша своё обычное дело не делает.`;
          }, () => { draw(); hint.textContent = side === 'far' ? 'Буквы, цифры, пробел и стрелки сами по себе занять нельзя, иначе ими не получится печатать. Добавьте Ctrl или Alt либо возьмите End, Home, Insert, F1–F12 или цифровой блок.' : 'Эту клавишу назначить нельзя.'; });
        };
        const away = (e) => { if (e.target !== b) { stop(); draw(); } };
        addEventListener('keydown', catchKey, true); addEventListener('pointerdown', away, true);
        stop = () => { removeEventListener('keydown', catchKey, true); removeEventListener('pointerdown', away, true); stop = null; ask('holdKeys', false); };
      };
      return b;
    };
    body.replaceChildren(h('span', {}), h('b', {}, 'Везде, даже в игре'), h('b', {}, 'В окне Nota'), ...K.actions.flatMap((a) => [h('span', {}, a.title), cell('far', a), cell('near', a)]));
    hint.textContent = K.busy.length ? 'Красным отмечены клавиши, которые уже заняла другая программа. Выберите вместо них другие.' : 'Чтобы изменить, щёлкните по сочетанию и нажмите новое. Backspace убирает его, Esc отменяет.';
  };
  const hint = h('p', { class: 'hint' });
  const d = sheet('keys-sheet', h('h2', {}, 'Горячие клавиши'), h('p', {}, 'Клавиши из первого столбца работают в любой программе и в игре, даже когда Nota свёрнута. Мультимедийные кнопки клавиатуры работают и без настройки.'), body, hint,
    h('div', { class: 'acts' }, h('button', { class: 'btn main', autofocus: true, onclick: () => d.close() }, 'Готово'), h('button', { class: 'btn', onclick: () => ask('keys', 'reset').then(draw) }, 'Вернуть как было')));
  d.addEventListener('close', () => stop?.());
  draw();
}
