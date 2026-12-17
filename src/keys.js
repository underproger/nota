'use strict';
// Горячие клавиши. Храним физические клавиши (KeyL, ArrowLeft), поэтому раскладка не важна.
// near — работают в окне Nota, far — везде: в любой программе и в игре, даже когда Nota свёрнута.
const ACTIONS = [
  { id: 'toggle', title: 'Слушать или пауза', near: 'Space' },
  { id: 'next', title: 'Следующий трек', near: 'Ctrl+ArrowRight' },
  { id: 'prev', title: 'Предыдущий трек', near: 'Ctrl+ArrowLeft' },
  { id: 'forward', title: 'Вперёд на 5 секунд', near: 'ArrowRight' },
  { id: 'rewind', title: 'Назад на 5 секунд', near: 'ArrowLeft' },
  { id: 'louder', title: 'Громче', near: 'Ctrl+ArrowUp' },
  { id: 'quieter', title: 'Тише', near: 'Ctrl+ArrowDown' },
  { id: 'mute', title: 'Выключить звук', near: 'Ctrl+KeyM' },
  { id: 'like', title: 'Нравится', near: 'Ctrl+KeyL' },
  { id: 'shuffle', title: 'Перемешать', near: 'Ctrl+KeyS' },
  { id: 'repeat', title: 'Повтор', near: 'Ctrl+KeyR' },
  { id: 'search', title: 'Поиск', near: 'Ctrl+KeyK' },
  { id: 'show', title: 'Открыть или свернуть Nota', near: '' },
];
const DEFAULTS = { near: Object.fromEntries(ACTIONS.map((a) => [a.id, a.near])), far: Object.fromEntries(ACTIONS.map((a) => [a.id, ''])) };
// Что до версии 0.4 стояло в столбце «Во всей Windows» само по себе
const OLD_FAR = { toggle: 'Ctrl+Alt+Space', next: 'Ctrl+Alt+ArrowRight', prev: 'Ctrl+Alt+ArrowLeft', louder: 'Ctrl+Alt+ArrowUp', quieter: 'Ctrl+Alt+ArrowDown', like: 'Ctrl+Alt+KeyL', show: 'Ctrl+Alt+KeyN' };

const NAMED = {
  Space: 'Space', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Enter: 'Return', Tab: 'Tab', Backspace: 'Backspace',
  Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Minus: '-', Equal: '=', Comma: ',', Period: '.',
  Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backquote: '`',
  ScrollLock: 'Scrolllock', NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', NumpadDecimal: 'numdec',
};
const MODS = ['Ctrl', 'Alt', 'Shift', 'Meta'];
const COMBO = /^((Ctrl|Alt|Shift|Meta)\+)*(Key[A-Z]|Digit\d|F([1-9]|1\d|2[0-4])|Numpad\d|[A-Z][A-Za-z]+)$/;

function keyName(code) {
  if (/^Key[A-Z]$/.test(code)) return code[3];
  if (/^Digit\d$/.test(code)) return code[5];
  if (/^F\d+$/.test(code)) return code;
  if (/^Numpad\d$/.test(code)) return 'num' + code[6];
  return NAMED[code] || null;
}
// Эти клавиши можно занять и без Ctrl или Alt: ими не печатают
const SOLO = /^(F\d+|Home|End|PageUp|PageDown|Insert|Delete|ScrollLock|Numpad\w+)$/;
const isSolo = (combo) => SOLO.test(combo || '');
// Сочетание в том виде, в каком его понимает Windows. Буквы, цифры и пробел сами по себе не занимаем: ими нельзя было бы печатать
function accelerator(combo) {
  if (!combo || !COMBO.test(combo)) return null;
  const parts = combo.split('+'), code = parts.pop(), key = keyName(code);
  if (!key || (!parts.some((m) => m !== 'Shift') && !SOLO.test(code))) return null;
  return [...MODS.filter((m) => parts.includes(m)).map((m) => ({ Ctrl: 'Control', Meta: 'Super' }[m] || m)), key].join('+');
}
function clean(saved) {
  const out = { v: 2, near: { ...DEFAULTS.near }, far: { ...DEFAULTS.far } }, fresh = saved?.v === 2;
  for (const side of ['near', 'far']) for (const { id } of ACTIONS) { const v = saved?.[side]?.[id]; if (v === '' || (typeof v === 'string' && COMBO.test(v))) out[side][id] = v; }
  if (fresh || !saved) return out;
  // Настройки до 0.4. Одиночную клавишу, которую назначили для окна (End, F8), переносим в «везде»: ради этого её и выбирали
  for (const { id, near } of ACTIONS) {
    if (!saved.on && out.far[id] === OLD_FAR[id]) out.far[id] = '';
    const mine = out.near[id];
    if (mine !== near && isSolo(mine) && !out.far[id]) { out.far[id] = mine; out.near[id] = Object.values(out.near).includes(near) ? '' : near; }
  }
  return out;
}
module.exports = { ACTIONS, DEFAULTS, accelerator, isSolo, clean, COMBO };
