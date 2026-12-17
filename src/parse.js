'use strict';
// Превращает ответы YouTube Music в простые объекты для интерфейса.
// Ищем блоки по названию, а не по точному пути: так приложение переживает
// большинство перестановок в разметке сервиса.

const SHELVES = new Set([
  'musicCarouselShelfRenderer', 'musicImmersiveCarouselShelfRenderer', 'musicShelfRenderer',
  'musicPlaylistShelfRenderer', 'gridRenderer', 'musicCardShelfRenderer',
]);
const HEADERS = [
  'musicResponsiveHeaderRenderer', 'musicImmersiveHeaderRenderer',
  'musicDetailHeaderRenderer', 'musicVisualHeaderRenderer', 'musicHeaderRenderer',
];
const TIME = /^\d{1,2}(:\d{2}){1,2}$/;
const SEP = /^\s*[•·]\s*$/;
// Слова-типы, которые сервис ставит первыми в подписи («Композиция • Артист • 3:20»)
const TYPE_WORDS = new Set([
  'song', 'video', 'single', 'album', 'ep', 'artist', 'playlist', 'profile', 'episode', 'podcast',
  'композиция', 'песня', 'трек', 'видео', 'клип', 'сингл', 'альбом', 'исполнитель', 'артист',
  'плейлист', 'профиль', 'выпуск', 'подкаст', 'мини-альбом',
  'пісня', 'композиція', 'відео', 'альбом', 'сингл', 'виконавець', 'список відтворення',
  'плейліст', 'профіль', 'випуск',
]);

const txt = (t) => (t?.runs ? t.runs.map((r) => r.text).join('') : t?.simpleText || t?.content || '');

function find(o, key, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 40) return undefined;
  if (!Array.isArray(o) && o[key] !== undefined) return o[key];
  for (const k in o) {
    const hit = find(o[k], key, depth + 1);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function thumb(node) {
  const list = find(node, 'thumbnails');
  if (!Array.isArray(list) || !list.length) return '';
  const best = list.reduce((a, b) => ((b.width || 0) > (a.width || 0) ? b : a), list[0]);
  const url = best?.url || '';
  return url.startsWith('//') ? 'https:' + url : url;
}

// Оставляем от команды воспроизведения только нужное
function playOf(ep) {
  if (!ep) return null;
  if (ep.watchEndpoint) {
    const w = ep.watchEndpoint;
    const out = {};
    for (const k of ['videoId', 'playlistId', 'params', 'index', 'playlistSetVideoId', 'watchEndpointMusicSupportedConfigs']) {
      if (w[k] !== undefined) out[k] = w[k];
    }
    return out.videoId || out.playlistId ? { watchEndpoint: out } : null;
  }
  if (ep.watchPlaylistEndpoint?.playlistId) {
    const { playlistId, params } = ep.watchPlaylistEndpoint;
    return { watchPlaylistEndpoint: params ? { playlistId, params } : { playlistId } };
  }
  return null;
}

const pageType = (b) =>
  b?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || '';

function browseOf(ep) {
  const b = ep?.browseEndpoint;
  if (!b?.browseId) return null;
  const t = pageType(b);
  let kind = 'page';
  if (/ALBUM|AUDIOBOOK/.test(t) || b.browseId.startsWith('MPREb')) kind = 'album';
  else if (/ARTIST|USER_CHANNEL/.test(t) || /^(MPLA)?UC/.test(b.browseId)) kind = 'artist';
  else if (/PODCAST/.test(t)) kind = 'podcast';
  else if (/PLAYLIST/.test(t) || b.browseId.startsWith('VL')) kind = 'playlist';
  return b.params ? { id: b.browseId, params: b.params, kind } : { id: b.browseId, kind };
}

function segments(runs) {
  const out = [];
  let cur = '';
  for (const r of runs || []) {
    if (SEP.test(r.text)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += r.text;
  }
  if (cur.trim()) out.push(cur.trim());
  // Иногда вся подпись приходит одной строкой
  return out.flatMap((s) => s.split(/\s+[•·]\s+/)).map((s) => s.trim()).filter(Boolean);
}
const dropType = (segs) => (segs.length > 1 && TYPE_WORDS.has(segs[0].toLowerCase()) ? segs.slice(1) : segs);

function credits(runs) {
  const artists = [];
  let album = null;
  for (const r of runs || []) {
    const b = browseOf(r.navigationEndpoint);
    if (b?.kind === 'artist') artists.push({ name: r.text, id: b.id });
    else if (b?.kind === 'album') album = { name: r.text, id: b.id };
  }
  return { artists, album };
}

// Меню предмета: сервис присылает его вместе с каждым треком, альбомом и плейлистом
function menuOf(node) {
  const list = node?.menuRenderer?.items;
  if (!Array.isArray(list)) return undefined;
  const out = {};
  for (const i of list) {
    const nav = i.menuNavigationItemRenderer, svc = i.menuServiceItemRenderer, tog = i.toggleMenuServiceItemRenderer;
    const icon = (nav?.icon || svc?.icon || tog?.defaultIcon)?.iconType || '';
    if (nav) {
      const ep = nav.navigationEndpoint || {}, b = browseOf(ep);
      if (icon === 'MIX') out.radio ||= playOf(ep);
      else if (icon === 'MUSIC_SHUFFLE') out.shuffle ||= playOf(ep);
      else if (b?.kind === 'artist') out.artist ||= b.id;
      else if (b?.kind === 'album') out.album ||= b.id;
      else if (icon === 'DELETE') out.own = true;
      else if (icon === 'ADD_TO_PLAYLIST' && ep.addToPlaylistEndpoint?.playlistId) out.list ||= ep.addToPlaylistEndpoint.playlistId;
    } else if (svc) {
      const ep = svc.serviceEndpoint || {};
      if (ep.queueAddEndpoint?.queueTarget?.playlistId) out.list ||= ep.queueAddEndpoint.queueTarget.playlistId;
      if (ep.playlistEditEndpoint && /REMOVE/.test(icon)) out.inMine = true;
      if (ep.feedbackEndpoint && /REMOVE_FROM_HISTORY|DELETE/.test(icon)) out.forget = ep.feedbackEndpoint.feedbackToken;
    } else if (tog) {
      const now = change(tog.defaultServiceEndpoint), then = change(tog.toggledServiceEndpoint), on = /SAVED|REMOVE|^BOOKMARK$|UNFAVORITE|KEEP_OFF/.test(icon) !== !!tog.isToggled;
      const pair = tog.isToggled ? { on, add: on ? now : then, remove: on ? then : now } : { on, add: on ? then : now, remove: on ? now : then };
      if (/LIBRARY|BOOKMARK/.test(icon) && (now || then)) out.lib = pair;
      else if (/KEEP/.test(icon) && now && then) out.pin = pair;
      else if (/SUBSCRIBE/.test(icon)) out.channel = (tog.defaultServiceEndpoint?.subscribeEndpoint || tog.toggledServiceEndpoint?.subscribeEndpoint)?.channelIds?.[0];
    }
  }
  const like = node.menuRenderer.topLevelButtons?.map((b) => b.likeButtonRenderer?.likeStatus).find(Boolean);
  if (like) out.like = like;
  return Object.keys(out).length ? out : undefined;
}
function change(ep) {
  if (ep?.feedbackEndpoint?.feedbackToken) return { token: ep.feedbackEndpoint.feedbackToken };
  if (ep?.likeEndpoint?.target) return { status: ep.likeEndpoint.status, target: ep.likeEndpoint.target };
  return null;
}

function listItem(r) {
  const cols = (r.flexColumns || []).map((c) => c.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []);
  const title = (cols[0] || []).map((x) => x.text).join('');
  if (!title) return null;
  const rest = cols.slice(1).flat();
  const overlay = r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer;
  const play = playOf(cols[0]?.[0]?.navigationEndpoint) || playOf(overlay?.playNavigationEndpoint);
  const videoId = r.playlistItemData?.videoId || (r.navigationEndpoint?.browseEndpoint ? null : play?.watchEndpoint?.videoId);
  const browse = browseOf(r.navigationEndpoint);
  const segs = cols.slice(1).flatMap((c) => segments(c));
  const { artists, album } = credits(rest);
  const fixed = (r.fixedColumns || []).map((c) => txt(c.musicResponsiveListItemFixedColumnRenderer?.text));
  const duration = [...fixed, ...segs].find((s) => TIME.test(s)) || '';

  if (!videoId && browse) {
    return {
      kind: browse.kind, title, subtitle: dropType(segs).join(', '), artists, thumb: thumb(r.thumbnail),
      browse, play: playOf(overlay?.playNavigationEndpoint), round: browse.kind === 'artist', menu: menuOf(r.menu),
    };
  }
  if (!videoId && !play) {
    // Недоступный трек: показываем приглушённо
    return { kind: 'song', title, subtitle: dropType(segs).join(', '), artists, thumb: thumb(r.thumbnail), duration, off: true };
  }
  let subtitle = artists.map((a) => a.name).join(', ');
  if (!subtitle) subtitle = dropType(segments(cols[1])).filter((s) => !TIME.test(s))[0] || '';
  return {
    kind: 'song', id: videoId, title, subtitle, artists, album, duration, thumb: thumb(r.thumbnail),
    play: play || { watchEndpoint: { videoId } },
    setId: r.playlistItemData?.playlistSetVideoId, menu: menuOf(r.menu),
    off: /GREY_OUT/.test(r.musicItemRendererDisplayPolicy || ''),
  };
}

function coverItem(r) {
  const title = txt(r.title);
  if (!title) return null;
  const ep = r.navigationEndpoint || r.title?.runs?.[0]?.navigationEndpoint;
  const browse = browseOf(ep);
  const direct = playOf(ep);
  const overlay = r.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer;
  const { artists } = credits(r.subtitle?.runs);
  const segs = dropType(segments(r.subtitle?.runs));
  if (!browse && !direct) return null;
  const isSong = !browse && !!direct?.watchEndpoint?.videoId;
  return {
    kind: browse ? browse.kind : isSong ? 'song' : 'playlist',
    id: direct?.watchEndpoint?.videoId,
    title, artists, thumb: thumb(r.thumbnailRenderer || r.thumbnail),
    subtitle: isSong && artists.length ? artists.map((a) => a.name).join(', ') : segs.join(', '),
    browse, play: playOf(overlay?.playNavigationEndpoint) || direct,
    round: browse?.kind === 'artist', menu: menuOf(r.menu),
    wide: /16_9/.test(r.aspectRatio || ''),
  };
}

function cardItem(c) {
  const ep = c.title?.runs?.[0]?.navigationEndpoint || c.onTap;
  const browse = browseOf(ep);
  const play = playOf(ep) || playOf((c.buttons || []).map((b) => b.buttonRenderer?.command || b.buttonRenderer?.navigationEndpoint).find(playOf));
  if (!browse && !play) return null;
  const segs = dropType(segments(c.subtitle?.runs));
  const { artists } = credits(c.subtitle?.runs);
  const isSong = !browse && !!play?.watchEndpoint?.videoId;
  return {
    kind: browse ? browse.kind : isSong ? 'song' : 'playlist', id: isSong ? play.watchEndpoint.videoId : undefined,
    title: txt(c.title), artists, thumb: thumb(c.thumbnail),
    subtitle: isSong && artists.length ? artists.map((a) => a.name).join(', ') : segs.filter((s) => !TIME.test(s)).join(', '),
    duration: segs.find((s) => TIME.test(s)) || '', browse, play, round: browse?.kind === 'artist', menu: menuOf(c.menu),
  };
}

function items(list) {
  const out = [];
  for (const e of list || []) {
    let it = null;
    if (e.musicResponsiveListItemRenderer) it = listItem(e.musicResponsiveListItemRenderer);
    else if (e.musicTwoRowItemRenderer) it = coverItem(e.musicTwoRowItemRenderer);
    else if (e.musicNavigationButtonRenderer) {
      const n = e.musicNavigationButtonRenderer, b = browseOf(n.clickCommand), c = n.solid?.leftStripeColor;
      if (b) it = { kind: 'mood', title: txt(n.buttonText), browse: b, tint: Number.isFinite(c) ? '#' + (c >>> 0 & 0xffffff).toString(16).padStart(6, '0') : '' };
    }
    if (it && it.kind !== 'podcast') out.push(it);
  }
  return out;
}

function nextOf(shelf, list) {
  const old = shelf?.continuations?.[0];
  const token = old?.nextContinuationData?.continuation || old?.reloadContinuationData?.continuation;
  if (token) return { type: 'query', token };
  const last = (list || []).at(-1)?.continuationItemRenderer;
  const cmd = last && find(last, 'continuationCommand');
  return cmd?.token ? { type: 'body', token: cmd.token } : null;
}

function section(key, s) {
  if (key === 'musicCardShelfRenderer') {
    const top = cardItem(s);
    return { title: '', layout: 'list', top: true, items: [top, ...items(s.contents)].filter(Boolean), more: null, next: null };
  }
  const list = s.contents || s.items || [];
  const parsed = items(list);
  const head = s.header && (find(s.header, 'musicCarouselShelfBasicHeaderRenderer') || find(s.header, 'gridHeaderRenderer'));
  const titleNode = head?.title || s.title;
  const isList = list.some((e) => e.musicResponsiveListItemRenderer), moods = parsed.length > 0 && parsed.every((i) => i.kind === 'mood');
  const more = browseOf(titleNode?.runs?.[0]?.navigationEndpoint)
    || browseOf(head && find(head.moreContentButton, 'navigationEndpoint')) || browseOf(s.bottomEndpoint);
  return {
    title: txt(titleNode),
    layout: moods ? 'moods' : key === 'gridRenderer' ? 'grid' : isList ? 'list' : 'row',
    items: parsed, more, next: nextOf(s, list),
  };
}

function sections(root) {
  const out = [];
  (function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 30) return;
    if (Array.isArray(o)) { o.forEach((x) => walk(x, depth + 1)); return; }
    for (const k in o) {
      if (SHELVES.has(k)) {
        const s = section(k, o[k]);
        if (s.items.length) out.push(s);
      } else if (!/^(menu|overlay|header|frameworkUpdates|background)$/.test(k)) walk(o[k], depth + 1);
    }
  })(root, 0);
  return out;
}

// Кнопки настроения над главной и фильтры сервиса
function chips(list) {
  return (list?.header?.chipCloudRenderer?.chips || []).map((c) => c.chipCloudChipRenderer).filter(Boolean).map((c) => {
    const on = !!c.isSelected, b = browseOf(c.navigationEndpoint) || browseOf(c.onDeselectedCommand);
    return b && txt(c.text) ? { title: txt(c.text), on, id: b.id, params: b.params } : null;
  }).filter(Boolean);
}

function suggestions(res) {
  return (find(res, 'searchSuggestionsSectionRenderer')?.contents || [])
    .map((c) => txt((c.searchSuggestionRenderer || c.historySuggestionRenderer)?.suggestion)).filter(Boolean);
}

// Плейлисты, в которые человек может добавлять
function targets(res) {
  return (find(res, 'addToPlaylistRenderer')?.playlists || []).map((p) => p.playlistAddToOptionRenderer).filter(Boolean)
    .map((p) => ({ id: p.playlistId, title: txt(p.title), has: p.containsSelectedVideos === 'ALL' }));
}

function header(res) {
  let h = null;
  for (const k of HEADERS) { h = find(res.header, k) || find(res.contents, k); if (h) break; }
  if (!h) return null;
  const by = h.straplineTextOne || null, sub = find(h.subscriptionButton, 'subscribeButtonRenderer');
  const own = !!find(res, 'musicEditablePlaylistDetailHeaderRenderer');
  const menu = [...(h.buttons || []), h].map((b) => menuOf(b.menuRenderer ? b : b.menu)).find(Boolean) || {};
  const save = (h.buttons || []).map((b) => b.toggleButtonRenderer).find((b) => b?.defaultServiceEndpoint?.likeEndpoint || b?.toggledServiceEndpoint?.likeEndpoint);
  if (save && !menu.lib) { const add = change(save.defaultServiceEndpoint), remove = change(save.toggledServiceEndpoint); menu.lib = { on: !!save.isToggled, add, remove }; }
  const { artists } = credits([...(by?.runs || []), ...(h.subtitle?.runs || [])]);
  const facts = [...dropType(segments(h.subtitle?.runs)), ...segments(h.secondSubtitle?.runs)];
  const buttons = [...(h.buttons || []), h.playButton, h.startRadioButton].filter(Boolean);
  if (h.startRadioButton) menu.radio ||= playOf(h.startRadioButton.buttonRenderer?.navigationEndpoint || h.startRadioButton.buttonRenderer?.command);
  let play = null;
  for (const b of buttons) {
    play = playOf(b.musicPlayButtonRenderer?.playNavigationEndpoint)
      || playOf(b.buttonRenderer?.navigationEndpoint || b.buttonRenderer?.command);
    if (play) break;
  }
  return {
    title: txt(h.title), by: txt(by), artists, facts: facts.filter((f) => !artists.some((a) => a.name === f)),
    about: txt(h.description?.musicDescriptionShelfRenderer?.description || (h.description?.runs ? h.description : null)),
    thumb: thumb(h.thumbnail || h.foregroundThumbnail), play, menu: own || menu.own ? { ...menu, own: true } : menu,
    channel: sub?.channelId ? { id: sub.channelId, on: !!sub.subscribed } : null,
  };
}

function page(res) {
  const head = header(res);
  const secs = sections(res.contents);
  const list = find(res.contents, 'sectionListRenderer');
  return { head, sections: secs, chips: chips(list), next: nextOf(list, list?.contents) };
}

// Продолжение: либо новые разделы (главная), либо новые строки (плейлист)
function more(res) {
  const cc = res.continuationContents || {};
  const sl = cc.sectionListContinuation;
  if (sl) return { sections: sections(sl.contents), next: nextOf(sl, sl.contents) };
  const sh = cc.musicPlaylistShelfContinuation || cc.musicShelfContinuation || cc.gridContinuation;
  if (sh) { const l = sh.contents || sh.items; return { items: items(l), next: nextOf(sh, l) }; }
  const app = find(res.onResponseReceivedActions || res.onResponseReceivedEndpoints, 'continuationItems');
  if (app) {
    const secs = sections(app);
    return secs.length ? { sections: secs, next: nextOf(null, app) } : { items: items(app), next: nextOf(null, app) };
  }
  return { items: [], next: null };
}

function queueItem(e, i) {
  const r = e?.playlistPanelVideoRenderer || e?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;
  if (!r) return null;
  const { artists, album } = credits(r.longBylineText?.runs);
  return {
    kind: 'song', index: i, id: r.videoId, title: txt(r.title), artists, album,
    subtitle: artists.map((a) => a.name).join(', ') || segments(r.longBylineText?.runs)[0] || txt(r.shortBylineText),
    duration: txt(r.lengthText), thumb: thumb(r.thumbnail), selected: !!r.selected,
    play: playOf(r.navigationEndpoint), off: !!r.unplayableText, menu: menuOf(r.menu),
  };
}

// Текст песни. Если сервис прислал время строк, берём и его
function lyricsId(res) {
  for (const t of find(res, 'tabs') || []) {
    const b = t.tabRenderer?.endpoint?.browseEndpoint;
    if (b && !t.tabRenderer.unselectable && /LYRICS/.test(pageType(b))) return b.browseId;
  }
  return null;
}
function lyrics(res) {
  const timed = find(res, 'timedLyricsModel')?.lyricsData;
  if (Array.isArray(timed?.timedLyricsData)) {
    const lines = timed.timedLyricsData.map((l) => ({ text: l.lyricLine || '', at: Number(l.cueRange?.startTimeMilliseconds) / 1000 }));
    if (lines.length && lines.every((l) => Number.isFinite(l.at))) return { lines, timed: true, source: timed.sourceMessage || '' };
  }
  const s = find(res, 'musicDescriptionShelfRenderer');
  const text = txt(s?.description).replace(/\r/g, '').trim();
  return text ? { lines: text.split('\n').map((t) => ({ text: t.trim() })), timed: false, source: txt(s.footer) } : null;
}

module.exports = { suggestions, targets, menuOf, lyricsId, lyrics, page, more, queueItem, sections, header, items, txt, find };
