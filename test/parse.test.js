// Проверка разбора на записанных ответах сервиса (тестовые данные проекта ytmusicapi)
const fs = require('fs'), path = require('path');
const P = require('../src/parse');
const dir = process.argv[2];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const p = P.page(JSON.parse(fs.readFileSync(path.join(dir, f))));
  console.log('\n# ' + f, '| next:', p.next?.type);
  if (p.head) console.log('  head:', JSON.stringify({ ...p.head, about: p.head.about?.length, thumb: !!p.head.thumb, play: p.head.play && Object.keys(p.head.play)[0], artists: p.head.artists.map(a => a.name) }));
  for (const s of p.sections) {
    const bad = s.items.filter((i) => !i.thumb).length, noplay = s.items.filter((i) => !i.play && !i.browse).length, off = s.items.filter(i => i.off).length;
    const a = s.items[0];
    console.log(`  [${s.layout}] "${s.title}" ${s.items.length} шт. без обложки:${bad} без действия:${noplay} недоступно:${off} more:${s.more?.id || '-'} next:${s.next?.type || '-'}`);
    console.log('     ', a.kind, '|', a.title, '|', a.subtitle, '|', a.duration || '', '|', a.album?.name || '', '|', JSON.stringify(a.play || a.browse).slice(0, 90));
  }
}
