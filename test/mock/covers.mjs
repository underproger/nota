import { execFileSync } from 'child_process'; import fs from 'fs';
const S = (b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${b}</svg>`;
const r = (f) => `<rect width="600" height="600" fill="${f}"/>`;
const A = {
  prichal: r('#e2502f') + '<circle cx="300" cy="300" r="170" fill="#f8d9a0"/><path d="M0 330h600v270H0z" fill="#1d2b53"/><g stroke="#f8d9a0" stroke-width="9"><path d="M170 372h260M205 410h190M240 448h120M270 486h60"/></g>',
  myata: r('#9fd8b4') + '<g fill="#12503c"><path d="M300 70c120 90 120 330 0 460C180 400 180 160 300 70z"/></g><path d="M300 110v420" stroke="#9fd8b4" stroke-width="8"/><g stroke="#9fd8b4" stroke-width="6" fill="none"><path d="M300 220l62-50M300 300l80-62M300 380l66-52M300 220l-62-50M300 300l-80-62M300 380l-66-52"/></g>',
  kite: r('#2f6fe0') + '<path d="M390 90L510 250 350 360 250 200z" fill="#ffd23f"/><path d="M390 90L350 360M510 250L250 200" stroke="#2f6fe0" stroke-width="6"/><path d="M350 360c-40 60 20 90-30 140s-110 10-150 70" stroke="#fff" stroke-width="7" fill="none"/>',
  rayon: r('#1a1626') + Array.from({ length: 42 }, (_, i) => `<rect x="${60 + (i % 6) * 84}" y="${50 + Math.floor(i / 6) * 74}" width="58" height="50" fill="${[3, 10, 15, 22, 31, 38].includes(i) ? '#f4a72c' : '#352d4d'}"/>`).join(''),
  apteka: r('#f3f1ea') + '<path d="M245 110h110v135h135v110H355v135H245V355H110V245h135z" fill="#0c8f63"/><circle cx="300" cy="300" r="46" fill="#f3f1ea"/>',
  soroka: r('#b9a3e3') + '<path d="M90 430c90-210 250-260 420-240-60 60-90 70-110 130s-110 150-310 110z" fill="#251b3d"/><circle cx="420" cy="240" r="14" fill="#f3f0ff"/><path d="M500 188l70 22-74 20z" fill="#f0a22e"/>',
  tide: r('#0f6b78') + Array.from({ length: 9 }, (_, i) => `<path d="M-20 ${130 + i * 52}q80-60 160 0t160 0 160 0 160 0" fill="none" stroke="${i % 3 ? '#8fdcd5' : '#ff8f70'}" stroke-width="${6 + i * 2}"/>`).join(''),
  steklo: r('#d9dde1') + '<g fill="#8d979f" opacity=".8"><circle cx="210" cy="230" r="120"/><circle cx="380" cy="350" r="150" fill="#5c666e"/></g>',
  yantar: r('#c2700f') + '<path d="M300 90l170 120-40 220-130 90-150-90-30-210z" fill="#f2b134"/><path d="M300 90l-20 190 150 150M280 280l-160-60M280 280l20 240" stroke="#c2700f" stroke-width="8" fill="none"/>',
  orbit: r('#f4c9d6') + '<g fill="none" stroke="#b3204f" stroke-width="14"><ellipse cx="300" cy="300" rx="220" ry="80" transform="rotate(-28 300 300)"/><ellipse cx="300" cy="300" rx="220" ry="80" transform="rotate(38 300 300)"/></g><circle cx="300" cy="300" r="62" fill="#b3204f"/>',
  pole: r('#f2e14c') + '<path d="M0 380q150-70 300 0t300 0v220H0z" fill="#4a8f2a"/><path d="M0 460q150-70 300 0t300 0v140H0z" fill="#2c6318"/>',
  noch: r('#101114') + '<circle cx="390" cy="210" r="96" fill="#e9e9e4"/><circle cx="350" cy="190" r="92" fill="#101114"/>',
  liniya: r('#e8e4dc') + '<path d="M80 480L220 160l90 220 80-150 130 250" fill="none" stroke="#d0312d" stroke-width="34" stroke-linejoin="round" stroke-linecap="round"/>',
  gorod: r('#5a3fc0') + '<g fill="#ff7bac"><rect x="70" y="250" width="90" height="350"/><rect x="180" y="150" width="110" height="450"/><rect x="310" y="310" width="80" height="290"/><rect x="410" y="200" width="120" height="400"/></g><circle cx="450" cy="110" r="46" fill="#ffe27a"/>',
};
const out = {};
for (const [k, b] of Object.entries(A)) {
  fs.writeFileSync(`/tmp/c_${k}.svg`, S(b));
  execFileSync('rsvg-convert', ['-w', '640', '-h', '640', `/tmp/c_${k}.svg`, '-o', `/tmp/c_${k}.png`]);
  execFileSync('convert', [`/tmp/c_${k}.png`, '-quality', '84', `/tmp/c_${k}.jpg`]);
  out[k] = 'data:image/jpeg;base64,' + fs.readFileSync(`/tmp/c_${k}.jpg`).toString('base64');
}
fs.writeFileSync(new URL('./covers.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, (JSON.stringify(out).length / 1024 | 0) + ' KB');
