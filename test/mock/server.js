// Имитация YouTube Music: те же форматы ответов и те же элементы страницы, вымышленная музыка.
const http = require('http'); const C = require('./covers.json');
const AR = { a1: 'Северный причал', a2: 'Мята и медь', a3: 'Kite Weather', a4: 'Тихий район', a5: 'Лена Сорока', a6: 'Low Tide Radio', a7: 'Янтарная комната 7', a8: 'Орбита Анны' };
const AL = { prichal: ['Последний паром', 'a1', 2024], myata: ['Холодный чай', 'a2', 2025], kite: ['Попутный ветер', 'a3', 2023], rayon: ['Окна напротив', 'a4', 2026], apteka: ['Без рецепта', 'a4', 2022], soroka: ['Птичий язык', 'a5', 2025], tide: ['Salt & Static', 'a6', 2024], steklo: ['Соль на стекле', 'a1', 2021], yantar: ['Смола', 'a7', 2020], orbit: ['Малые планеты', 'a8', 2026], pole: ['Июльский поезд', 'a2', 2023], noch: ['Половина луны', 'a5', 2022], liniya: ['Пульс', 'a7', 2025], gorod: ['Neon for Nobody', 'a6', 2026] };
const SONGS = [['Маяк не спит', 'prichal'], ['Холодный чай', 'myata'], ['Попутный ветер', 'kite'], ['Свет на кухне', 'rayon'], ['Учи меня молчать', 'soroka'], ['Undertow', 'tide'], ['Церера', 'orbit'], ['Июльский поезд', 'pole'], ['Без рецепта', 'apteka'], ['Половина луны', 'noch'], ['Кардиограмма', 'liniya'], ['Neon for Nobody', 'gorod'], ['Соль на стекле', 'steklo'], ['Смола', 'yantar'], ['Пять минут до отплытия, и никто не машет нам с берега', 'prichal'], ['Мелисса', 'myata'], ['String and Sail', 'kite'], ['Лифт застрял между нами', 'rayon'], ['Сорочья почта', 'soroka'], ['Harbour Lights Are Out', 'tide']]
  .map(([t, al], i) => ({ id: 'vid' + String(i).padStart(8, '0'), t, al, ar: AL[al][1], d: 150 + (i * 47) % 160 }));
const run = (text, ep) => (ep ? { text, navigationEndpoint: ep } : { text });
const br = (id, type) => ({ browseEndpoint: { browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_' + type } } } });
const arRun = (a) => run(AR[a], br('UC' + a, 'ARTIST')), alRun = (k) => run(AL[k][0], br('MPREb_' + k, 'ALBUM'));
const th = (k) => ({ musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: C[k], width: 544, height: 544 }] } } });
const time = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const dot = run(' • ');
const watch = (s, list) => ({ clickTrackingParams: 'x', watchEndpoint: { videoId: s.id, playlistId: list, params: 'wAEB' } });
// Меню в том же виде, в каком его присылает сервис
const L = {}, LIB = {}, SUB = {}, LOG = [];
const nv = (icon, ep) => ({ menuNavigationItemRenderer: { icon: { iconType: icon }, navigationEndpoint: ep } });
const sv = (icon, ep) => ({ menuServiceItemRenderer: { icon: { iconType: icon }, serviceEndpoint: ep } });
const songMenu = (s, o = {}) => ({ menuRenderer: { items: [
  nv('MIX', { watchEndpoint: { videoId: s.id, playlistId: 'RDAMVM' + s.id, params: 'wAEB' } }),
  sv('QUEUE_PLAY_NEXT', { queueAddEndpoint: { queueTarget: { videoId: s.id } } }),
  { toggleMenuServiceItemRenderer: { defaultIcon: { iconType: LIB[s.id] ? 'LIBRARY_SAVED' : 'LIBRARY_ADD' }, toggledIcon: { iconType: LIB[s.id] ? 'LIBRARY_ADD' : 'LIBRARY_SAVED' }, defaultServiceEndpoint: { feedbackEndpoint: { feedbackToken: (LIB[s.id] ? 'del:' : 'add:') + s.id } }, toggledServiceEndpoint: { feedbackEndpoint: { feedbackToken: (LIB[s.id] ? 'add:' : 'del:') + s.id } } } },
  ...(o.mine ? [sv('REMOVE_FROM_PLAYLIST', { playlistEditEndpoint: { playlistId: o.mine } })] : []), ...(o.history ? [sv('REMOVE_FROM_HISTORY', { feedbackEndpoint: { feedbackToken: 'forget:' + s.id } })] : []),
  nv('ALBUM', br('MPREb_' + s.al, 'ALBUM')), nv('ARTIST', br('UC' + s.ar, 'ARTIST')), nv('SHARE', { shareEntityEndpoint: {} }),
], topLevelButtons: [{ likeButtonRenderer: { likeStatus: L[s.id] || 'INDIFFERENT' } }] } });
const setMenu = (id, o = {}) => ({ menuRenderer: { items: [nv('MUSIC_SHUFFLE', { watchPlaylistEndpoint: { playlistId: id, params: 'shuf' } }), nv('MIX', { watchPlaylistEndpoint: { playlistId: 'RDAMPL' + id } }), sv('QUEUE_PLAY_NEXT', { queueAddEndpoint: { queueTarget: { playlistId: id } } }),
  ...(o.own ? [nv('EDIT', {}), nv('DELETE', { confirmDialogEndpoint: {} })] : [{ toggleMenuServiceItemRenderer: { defaultIcon: { iconType: 'BOOKMARK_BORDER' }, toggledIcon: { iconType: 'BOOKMARK' }, isToggled: !!LIB[id], defaultServiceEndpoint: { likeEndpoint: { status: 'LIKE', target: { playlistId: id } } }, toggledServiceEndpoint: { likeEndpoint: { status: 'INDIFFERENT', target: { playlistId: id } } } } }]),
] } });
const col = (runs) => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs } } });
const li = (s, list, o = {}) => ({ musicResponsiveListItemRenderer: {
  ...(o.noThumb ? {} : { thumbnail: th(s.al) }), playlistItemData: { videoId: s.id, ...(o.setId ? { playlistSetVideoId: o.setId } : {}) }, menu: songMenu(s, o),
  overlay: { musicItemThumbnailOverlayRenderer: { content: { musicPlayButtonRenderer: { playNavigationEndpoint: watch(s, list) } } } },
  flexColumns: [col([run(s.t, watch(s, list))]), col(o.typed ? [run('Композиция'), dot, arRun(s.ar), dot, alRun(s.al), dot, run(time(s.d))] : [arRun(s.ar)]), col(o.noThumb ? [] : [alRun(s.al)])],
  ...(o.typed ? {} : { fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: { runs: [run(time(s.d))] } } }] }) } });
const two = (title, sub, k, nav, play, own) => ({ musicTwoRowItemRenderer: { ...(play ? { menu: setMenu(play, { own }) } : {}), title: { runs: [run(title, nav)] }, subtitle: { runs: sub }, thumbnailRenderer: th(k), navigationEndpoint: nav,
  ...(play ? { thumbnailOverlay: { musicItemThumbnailOverlayRenderer: { content: { musicPlayButtonRenderer: { playNavigationEndpoint: { watchPlaylistEndpoint: { playlistId: play } } } } } } } : {}) } });
const album = (k) => two(AL[k][0], [run('Альбом'), dot, arRun(AL[k][1])], k, br('MPREb_' + k, 'ALBUM'), 'OLAK' + k);
const artist = (a) => two(AR[a], [run((a.charCodeAt(1) * 7 % 90) + ' тыс. подписчиков')], Object.keys(AL).find((k) => AL[k][1] === a), br('UC' + a, 'ARTIST'));
let PL = [['Вечер без людей', 'rayon', 'PL1'], ['Дорога домой', 'tide', 'PL2'], ['Понравившиеся', 'orbit', 'LM'], ['Работа в тишине', 'steklo', 'PL3'], ['Утро, кофе, окно', 'yantar', 'PL4'], ['Громко и быстро', 'liniya', 'PL5']];
const plist = ([t, k, id]) => two(t, [run('Плейлист'), dot, run('84 трека')], k, br('VL' + id, 'PLAYLIST'), id, id !== 'LM');
const IN = {}; const inside = (id) => (IN[id] ??= SONGS.map((s, i) => ({ s, setId: id + '-' + i })));
const carousel = (title, contents, more) => ({ musicCarouselShelfRenderer: { header: { musicCarouselShelfBasicHeaderRenderer: { title: { runs: [run(title, more)] } } }, contents } });
const single = (contents, extra) => ({ contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents, ...extra } } } }] } } });
const ks = Object.keys(AL);
const CHIPS = ['Энергия', 'Расслабиться', 'В дорогу', 'Сосредоточиться', 'Грусть'];
const mood = (t, c) => ({ musicNavigationButtonRenderer: { buttonText: { runs: [run(t)] }, solid: { leftStripeColor: c }, clickCommand: { browseEndpoint: { browseId: 'FEmusic_moods_and_genres_category', params: t } } } });
function browse(b) {
  const id = b.browseId;
  if (id === 'FEmusic_explore') return single([carousel('Новые альбомы', ['rayon', 'orbit', 'gorod', 'soroka', 'myata'].map(album)), carousel('Настроения и жанры', [mood('Бодрое утро', 4294951175), mood('Для работы', 4282682111), mood('Вечеринка', 4294919577), mood('Сон', 4286275327), mood('Тренировка', 4283215696), mood('Украинская музыка', 4294956800)]), carousel('Популярное', SONGS.slice(4, 14).map((s) => li(s, 'PLtop')))]);
  if (id === 'FEmusic_moods_and_genres_category') return single([carousel(b.params, PL.map(plist))]);
  if (id === 'FEmusic_history') return single([['Сегодня', 0, 4], ['Вчера', 4, 10]].map(([t, a, z]) => ({ musicShelfRenderer: { title: { runs: [run(t)] }, contents: SONGS.slice(a, z).map((s) => li(s, undefined, { history: true })) } })));
  if (id === 'FEmusic_home' && b.params) return single([carousel(b.params + ': подборка', ['tide', 'noch', 'steklo', 'yantar'].map(album))], { header: { chipCloudRenderer: { chips: CHIPS.map((t) => ({ chipCloudChipRenderer: { text: { runs: [run(t)] }, isSelected: t === b.params, navigationEndpoint: { browseEndpoint: { browseId: 'FEmusic_home', params: t } } } })) } } });
  if (id === 'FEmusic_home') return single([
    carousel('Послушать ещё раз', ['orbit', 'kite', 'prichal', 'soroka', 'myata', 'gorod', 'apteka'].map(album)),
    carousel('Быстрый выбор', SONGS.slice(0, 16).map((s) => li(s, 'RDAMVM' + s.id))),
    carousel('Ваши плейлисты', PL.map(plist), br('FEmusic_liked_playlists', 'X')),
  ], { header: { chipCloudRenderer: { chips: CHIPS.map((t) => ({ chipCloudChipRenderer: { text: { runs: [run(t)] }, navigationEndpoint: { browseEndpoint: { browseId: 'FEmusic_home', params: t } } } })) } }, continuations: [{ nextContinuationData: { continuation: 'home2' } }] });
  if (id === 'FEmusic_liked_playlists') return single([{ gridRenderer: { items: PL.map(plist) } }]);
  if (id === 'FEmusic_liked_albums') return single([{ gridRenderer: { items: ks.map(album) } }]);
  if (id === 'FEmusic_library_corpus_track_artists') return single([{ musicShelfRenderer: { contents: Object.keys(AR).map((a) => ({ musicResponsiveListItemRenderer: { thumbnail: th(ks.find((k) => AL[k][1] === a)), navigationEndpoint: br('UC' + a, 'ARTIST'), flexColumns: [col([run(AR[a])]), col([run('12 композиций')])] } })) } }]);
  const head = (o) => ({ musicResponsiveHeaderRenderer: o });
  const twoCol = (h, shelf) => ({ contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [head(h)] } } } }], secondaryContents: { sectionListRenderer: { contents: shelf } } } } });
  if (id.startsWith('MPREb_')) {
    const k = id.slice(6), [t, a, y] = AL[k], list = 'OLAK' + k;
    const songs = [...SONGS.filter((s) => s.al === k), ...SONGS.filter((s) => s.al !== k).slice(0, 8)].map((s) => ({ ...s, ar: a }));
    return twoCol({ title: { runs: [run(t)] }, straplineTextOne: { runs: [arRun(a)] }, subtitle: { runs: [run('Альбом'), dot, run(String(y))] }, secondSubtitle: { runs: [run(songs.length + ' треков'), dot, run('38 минут')] }, thumbnail: th(k), buttons: [{ musicPlayButtonRenderer: { playNavigationEndpoint: watch(songs[0], list) } }, setMenu(list)] },
      [{ musicShelfRenderer: { contents: songs.map((s) => li(s, list, { noThumb: true })) } }, carousel('Похожие релизы', ks.filter((x) => x !== k).slice(0, 8).map(album))]);
  }
  if (id.startsWith('VL')) {
    const p = PL.find((x) => x[2] === id.slice(2)), mine = p[2] !== 'LM';
    return twoCol({ title: { runs: [run(p[0])] }, subtitle: { runs: [run('Плейлист'), dot, run('2026')] }, secondSubtitle: { runs: [run('84 трека'), dot, run('5 часов')] }, thumbnail: th(p[1]), buttons: [{ musicPlayButtonRenderer: { playNavigationEndpoint: watch(SONGS[0], p[2]) } }, setMenu(p[2], { own: mine })] },
      [{ musicPlaylistShelfRenderer: { contents: [...inside(p[2]).map(({ s, setId }) => li(s, p[2], { setId, mine: mine && p[2] })), { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'pl:1' } } } }] } }]);
  }
  if (id.startsWith('UC')) {
    const a = id.slice(2), k = ks.find((x) => AL[x][1] === a);
    return { header: { musicImmersiveHeaderRenderer: { title: { runs: [run(AR[a])] }, thumbnail: th(k), subscriptionButton: { subscribeButtonRenderer: { channelId: 'UC' + a, subscribed: !!SUB['UC' + a] } }, startRadioButton: { buttonRenderer: { navigationEndpoint: { watchPlaylistEndpoint: { playlistId: 'RDRADIO' + a } } } }, playButton: { buttonRenderer: { navigationEndpoint: { watchPlaylistEndpoint: { playlistId: 'RDEM' + a } } } } } },
      ...single([{ musicShelfRenderer: { title: { runs: [run('Популярное', br('VLPL1', 'PLAYLIST'))] }, contents: SONGS.filter((s) => s.ar === a).concat(SONGS.filter((s) => s.ar !== a).slice(0, 3)).map((s) => li({ ...s, ar: a }, 'PL1')) } }, carousel('Альбомы', ks.filter((x) => AL[x][1] === a).map(album)), carousel('Похожие артисты', Object.keys(AR).filter((x) => x !== a).map(artist))]) };
  }
  return single([]);
}
function search({ query, params }) {
  const F = { EgWKAQII: 'Композиции', EgWKAQIY: 'Альбомы', EgWKAQIg: 'Исполнители' }[String(params).slice(0, 8)];
  const wrap = (c) => ({ contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: c } } } }] } } });
  if (F === 'Композиции') return wrap([{ musicShelfRenderer: { title: { runs: [run(F)] }, contents: SONGS.map((s) => li(s, 'RDAMVM' + s.id, { typed: true })), continuations: [{ nextContinuationData: { continuation: 'more-songs' } }] } }]);
  if (F) return wrap([{ musicShelfRenderer: { title: { runs: [run(F)] }, contents: ks.map((k) => ({ musicResponsiveListItemRenderer: { thumbnail: th(k), navigationEndpoint: br('MPREb_' + k, 'ALBUM'), flexColumns: [col([run(AL[k][0])]), col([run('Альбом'), dot, arRun(AL[k][1]), dot, run(String(AL[k][2]))])] } })) } }]);
  const q = query.toLowerCase(), hit = SONGS.filter((s) => (s.t + AR[s.ar] + AL[s.al][0]).toLowerCase().includes(q));
  if (!hit.length) return { contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: [{ messageRenderer: {} }] } }] } } } }] } } };
  const top = hit[0];
  return { contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [
    { musicCardShelfRenderer: { title: { runs: [run(top.t, watch(top, 'RDAMVM' + top.id))] }, subtitle: { runs: [run('Композиция'), dot, arRun(top.ar), dot, alRun(top.al), dot, run(time(top.d))] }, thumbnail: th(top.al), buttons: [], contents: hit.slice(1, 4).map((s) => li(s, 'RDAMVM' + s.id, { typed: true })) } },
    { musicShelfRenderer: { title: { runs: [run('Композиции')] }, contents: hit.concat(SONGS.slice(0, 2)).map((s) => li(s, 'RDAMVM' + s.id, { typed: true })) } },
    { musicShelfRenderer: { title: { runs: [run('Исполнители')] }, contents: [...new Set(hit.map((s) => s.ar))].map((a) => ({ musicResponsiveListItemRenderer: { thumbnail: th(ks.find((k) => AL[k][1] === a)), navigationEndpoint: br('UC' + a, 'ARTIST'), flexColumns: [col([run(AR[a])]), col([run('Исполнитель'), dot, run('61 тыс. подписчиков')])] } })) } },
  ] } } } }] } } };
}
const panel = (s, list, sel) => ({ playlistPanelVideoRenderer: { videoId: s.id, title: { runs: [run(s.t)] }, longBylineText: { runs: [arRun(s.ar), dot, alRun(s.al), dot, run(String(AL[s.al][2]))] }, lengthText: { runs: [run(time(s.d))] }, thumbnail: { thumbnails: [{ url: C[s.al], width: 544 }] }, selected: !!sel, navigationEndpoint: watch(s, list) } });
const WORDS = ['Отпусти на три метра выше,', 'пусть увидит за крышей крышу.', 'Я держу, но держать не значит', 'не пускать.', '', 'Нитка тянется через поле,', 'ветер спрашивает: ты чей?', 'Я молчу. Я сегодня воля', 'для бумажных своих вещей.', '', 'И когда ты совсем устанешь,', 'опускайся ко мне сама,', 'будем пить на крыльце чай с нами', 'и смотреть, как стоят дома.'];
function api(path, b) {
  LOG.push([path.split('?')[0], b]);
  const good = { status: 'STATUS_SUCCEEDED' };
  if (/^like\//.test(path)) { const v = { 'like/like': 'LIKE', 'like/dislike': 'DISLIKE' }[path.split('?')[0]]; if (b.target.videoId) L[b.target.videoId] = v; else LIB[b.target.playlistId] = v === 'LIKE'; return {}; }
  if (path.startsWith('feedback')) { for (const t of b.feedbackTokens) { const [k, v] = t.split(':'); if (k !== 'forget') LIB[v] = k === 'add'; } return { feedbackResponses: [{ isProcessed: true }] }; }
  if (path.startsWith('subscription/')) { SUB[b.channelIds[0]] = /\/subscribe/.test(path); return {}; }
  if (path.startsWith('playlist/get_add_to_playlist')) return { contents: [{ addToPlaylistRenderer: { playlists: PL.filter((p) => p[2] !== 'LM').map((p) => ({ playlistAddToOptionRenderer: { playlistId: p[2], title: { runs: [run(p[0])] }, containsSelectedVideos: p[2] === 'PL3' ? 'ALL' : 'NONE' } })) } }] };
  if (path.startsWith('playlist/create')) { const id = 'PLN' + PL.length; PL = [[b.title, 'pole', id], ...PL]; IN[id] = (b.videoIds || []).map((v, i) => ({ s: SONGS.find((x) => x.id === v), setId: id + i })); return { playlistId: id }; }
  if (path.startsWith('playlist/delete')) { PL = PL.filter((p) => p[2] !== b.playlistId); return {}; }
  if (path.startsWith('browse/edit_playlist')) { for (const a of b.actions) { if (a.action === 'ACTION_ADD_VIDEO') inside(b.playlistId).push({ s: SONGS.find((x) => x.id === a.addedVideoId), setId: 'n' + Math.random() }); if (a.action === 'ACTION_REMOVE_VIDEO') IN[b.playlistId] = inside(b.playlistId).filter((x) => x.setId !== a.setVideoId); if (a.action === 'ACTION_SET_PLAYLIST_NAME') PL.find((p) => p[2] === b.playlistId)[0] = a.playlistName; } return good; }
  if (path.startsWith('music/get_search_suggestions')) return { contents: [{ searchSuggestionsSectionRenderer: { contents: ['попутный ветер', 'последний паром', 'половина луны'].map((t) => ({ searchSuggestionRenderer: { suggestion: { runs: [run(t.slice(0, 2)), run(t.slice(2))] } } })) } }] };
  if (path.includes('more-songs')) return { continuationContents: { musicShelfContinuation: { contents: SONGS.map((s) => li(s, 'RDAMVM' + s.id, { typed: true })) } } };
  if (path.startsWith('next')) { const s = SONGS.find((x) => x.id === b.videoId); return { contents: { x: { tabs: [{ tabRenderer: { title: 'Далее' } }, { tabRenderer: { ...(s?.al === 'kite' || s?.al === 'soroka' ? {} : { unselectable: true }), endpoint: { browseEndpoint: { browseId: 'MPLYt_' + (s?.al || ''), browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_TRACK_LYRICS' } } } } } }] } } }; }
  if (b.browseId === 'MPLYt_soroka') return { contents: { elementRenderer: { newElement: { type: { componentType: { model: { timedLyricsModel: { lyricsData: { sourceMessage: 'Источник: выдуманный', timedLyricsData: WORDS.filter(Boolean).map((t, i) => ({ lyricLine: t, cueRange: { startTimeMilliseconds: String(i * 4000) } })) } } } } } } } } };
  if (String(b.browseId).startsWith('MPLYt')) return { contents: { sectionListRenderer: { contents: [{ musicDescriptionShelfRenderer: { description: { runs: [run(WORDS.join('\r\n'))] }, footer: { runs: [run('Источник: выдуманный')] } } }] } } };
  if (path.startsWith('browse')) {
    if (path.includes('ctoken=home2')) return { continuationContents: { sectionListContinuation: { contents: [carousel('Новые релизы', ['rayon', 'tide', 'pole', 'liniya', 'noch', 'steklo', 'yantar'].map(album)), carousel('Похоже на Kite Weather', Object.keys(AR).map(artist))] } } };
    if (b.continuation) return { onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: SONGS.map((s) => li(s, 'PL1')) } }] };
    return browse(b);
  }
  if (path.startsWith('search')) return search(b);
  if (path.startsWith('music/get_queue')) return { queueDatas: (b.videoIds || SONGS.slice(0, 3).map((s) => s.id)).map((id) => ({ content: panel(SONGS.find((s) => s.id === id), 'RD') })) };
  return {};
}
const PAGE = `<!doctype html><title>mock</title><ytmusic-app></ytmusic-app><div id="movie_player"><video src="/tone.wav" loop></video></div><div id="queue"></div>
<ytmusic-player-bar><button class="next-button ytmusic-player-bar"></button><button class="previous-button ytmusic-player-bar"></button></ytmusic-player-bar>
<script>
const SONGS=${JSON.stringify(SONGS)}, META=${JSON.stringify({ AR, AL })}, C=${JSON.stringify(C)}, Q=new URLSearchParams(location.search);
window.ytcfg={get:k=>({LOGGED_IN:!Q.has('out'),SESSION_INDEX:0,INNERTUBE_CONTEXT:{client:{}}})[k]};
const post=(p,b)=>fetch('/youtubei/v1'+p,{method:'POST',body:JSON.stringify(b)}).then(r=>r.json());
if(!Q.has('nonm')) document.querySelector('ytmusic-app').networkManager={fetch:post};
let t0=0,base=0,code=-1,cur=null,vol=70,quiet=false;window.__quietStart=false;const MN=${JSON.stringify(Object.fromEntries(SONGS.map((s) => [s.id, songMenu(s)])))}; const P=document.querySelector('#movie_player');
const V=document.querySelector('video');const now=()=>code===1?Math.min(cur.d,base+(performance.now()-t0)/1000):base;
const S={queue:{items:[],automixItems:[],nextQueueItemId:1,repeatMode:'NONE',shuffleEnabled:false},player:{volume:vol,muted:false,adPlaying:false},likeStatus:{videos:{}}};
window.__S=S; window.__log=[];
const store={getState:()=>S,dispatch(a){__log.push(a.type);const q=S.queue;if(a.type==='SET_VOLUME')S.player.volume=a.payload;else if(a.type==='SET_REPEAT')q.repeatMode=a.payload;else if(a.type==='MOVE_ITEM'){const l=[...q.items],[x]=l.splice(a.payload.fromIndex,1);l.splice(a.payload.toIndex,0,x);q.items=l}else if(a.type==='REMOVE_ITEM')q.items=q.items.filter((_,i)=>i!==a.payload);else if(a.type==='ADD_ITEMS')q.items=[...q.items.slice(0,a.payload.index),...a.payload.items,...q.items.slice(a.payload.index)]}};
document.querySelector('#queue').queue={store:{store}};
document.querySelector('ytmusic-player-bar').queue={shuffle(){S.queue.shuffleEnabled=!S.queue.shuffleEnabled}};
const PV=${panel.toString().replace(/arRun\(s\.ar\)/, "{text:META.AR[s.ar],navigationEndpoint:{browseEndpoint:{browseId:'UC'+s.ar}}}").replace(/alRun\(s\.al\)/, "{text:META.AL[s.al][0],navigationEndpoint:{browseEndpoint:{browseId:'MPREb_'+s.al}}}").replace(/\bdot\b/g, "{text:' • '}").replace(/run\(/g, '((x)=>({text:x}))(').replace(/time\(/g, '((s)=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0"))(').replace(/\bAL\[/g, (m, i, str) => (str.slice(i - 5, i) === 'META.' ? m : 'META.AL[')).replace(/watch\(s, list\)/, '{watchEndpoint:{videoId:s.id,playlistId:list}}')};
function load(s){cur=s;if(window.__quietStart)quiet=true;base=0;t0=performance.now();code=3;V.play();setTimeout(()=>{if(code===3){code=1;t0=performance.now()}},300);
 navigator.mediaSession.metadata=new MediaMetadata({title:s.t,artist:META.AR[s.ar],album:META.AL[s.al][0]});
 S.queue.items=S.queue.items.map(e=>({playlistPanelVideoRenderer:{...e.playlistPanelVideoRenderer,selected:e.playlistPanelVideoRenderer.videoId===s.id}}))}
document.addEventListener('yt-navigate',e=>{const w=e.detail.endpoint.watchEndpoint||e.detail.endpoint.watchPlaylistEndpoint;if(window.__deaf)return;const s=SONGS.find(x=>x.id===w.videoId)||SONGS[3];
 if(!S.queue.items.some(i=>i.playlistPanelVideoRenderer.videoId===s.id)){const i=SONGS.indexOf(s);S.queue.items=[...SONGS.slice(i),...SONGS.slice(0,i)].slice(0,14).map(x=>PV(x,w.playlistId));S.queue.automixItems=SONGS.slice(5,11).map(x=>PV(x,'RD'))}
 S.queue.items.concat(S.queue.automixItems).forEach(e=>{const r=e.playlistPanelVideoRenderer;r.menu??=MN[r.videoId]});load(s)});
const step=d=>{const it=S.queue.items,i=it.findIndex(e=>e.playlistPanelVideoRenderer.selected);const n=it[(i+d+it.length)%it.length];if(n)load(SONGS.find(s=>s.id===n.playlistPanelVideoRenderer.videoId))};
document.querySelector('.next-button').onclick=()=>step(1);document.querySelector('.previous-button').onclick=()=>step(-1);
Object.assign(P,{getPlayerState:()=>code,getVideoData:()=>cur?{video_id:cur.id,title:cur.t,author:META.AR[cur.ar]}:{},getCurrentTime:now,getDuration:()=>cur?.d||0,getVolume:()=>vol,setVolume:v=>vol=v,isMuted:()=>quiet,unMute(){quiet=false;V.muted=false},mute(){quiet=true},playVideo(){if(cur&&code!==1){t0=performance.now();code=1;V.play()}},pauseVideo(){base=now();code=2;V.pause()},seekTo(t){base=t;t0=performance.now()},getPlaylistId:()=>'PL1',getPlayerResponse:()=>({videoDetails:{thumbnail:{thumbnails:[{url:C[cur.al]}]}}})});
if(location.pathname==='/watch'){window.__viaUrl=true;const s=SONGS.find(x=>x.id===Q.get('v'));if(s)document.dispatchEvent(new CustomEvent('yt-navigate',{detail:{endpoint:{watchEndpoint:{videoId:s.id,playlistId:Q.get('list')}}}}))}
</script>`;
module.exports = (port) => new Promise((ok) => {
  const srv = http.createServer((q, s) => {
    if (q.url.startsWith('/youtubei/v1/')) { let d = ''; q.on('data', (c) => d += c); q.on('end', () => { srv.hits.push(q.url); s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(api(q.url.slice(13).replace('prettyPrint=false', ''), d ? JSON.parse(d) : {}))); }); return; }
    if (q.url.startsWith('/feed/')) { // витрина обновлений: файл отдаётся не сразу, чтобы был виден ход скачивания
      const exe = FEED; if (q.url.startsWith('/feed/latest')) { s.end(`version: 9.9.9\nfiles:\n  - url: Nota-Setup-9.9.9.exe\n    sha512: ${require('crypto').createHash('sha512').update(exe).digest('base64')}\n    size: ${exe.length}\npath: Nota-Setup-9.9.9.exe\nsha512: ${require('crypto').createHash('sha512').update(exe).digest('base64')}\nreleaseDate: '2026-12-17T00:00:00.000Z'\n`); return; }
      if (!q.url.endsWith('.exe')) { s.statusCode = 404; s.end(); return; }
      s.setHeader('content-length', exe.length); let i = 0; const t = setInterval(() => { s.write(exe.subarray(i, i += 300000)); if (i >= exe.length) { clearInterval(t); s.end(); } }, 150); return;
    }
    if (q.url === '/log') { s.end(JSON.stringify(LOG)); return; }
    if (q.url === '/tone.wav') { const d = require('fs').readFileSync(__dirname + '/tone.wav'), m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''); const a = m ? +m[1] : 0, e = m && m[2] ? +m[2] : d.length - 1; s.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': e - a + 1, ...(m ? { 'content-range': `bytes ${a}-${e}/${d.length}` } : {}) }); s.end(d.subarray(a, e + 1)); return; }
    s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(PAGE);
  });
  srv.hits = [];  srv.listen(port, '127.0.0.1', () => ok(srv));
});
const FEED = Buffer.alloc(6e6, 'Nota');
module.exports.SONGS = SONGS;
