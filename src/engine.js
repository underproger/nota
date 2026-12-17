// Этот код выполняется внутри страницы music.youtube.com, которая работает в фоне.
// Он только читает состояние плеера и нажимает те же кнопки, что и человек.
(() => {
  if (window.__nota) return;
  const $ = (s) => document.querySelector(s);
  const app = () => $('ytmusic-app');
  const bar = () => $('ytmusic-player-bar');
  const player = () => $('#movie_player');
  const queueEl = () => $('#queue');
  const store = () => { try { return queueEl()?.queue?.store?.store || null; } catch { return null; } };
  const st = () => { try { return store()?.getState() || null; } catch { return null; } };
  const cfg = (k) => { try { return window.ytcfg?.get?.(k); } catch { return undefined; } };
  const tryCall = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch { return d; } };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const unwrap = (e) => e?.playlistPanelVideoRenderer || e?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;

  async function sapisid() {
    const m = document.cookie.match(/(?:^|;\s*)(?:__Secure-3PAPISID|SAPISID)=([^;]+)/);
    if (!m) return null;
    const ts = Math.floor(Date.now() / 1000);
    const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${ts} ${m[1]} ${location.origin}`));
    return `SAPISIDHASH ${ts}_${[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  }

  // Запрос тем же способом, каким данные получает сама страница
  async function request(path, body) {
    const nm = app()?.networkManager;
    if (nm?.fetch) {
      try {
        const r = await nm.fetch('/' + path, body);
        if (r && typeof r === 'object') return r;
      } catch { /* ниже запасной вариант */ }
    }
    const headers = { 'Content-Type': 'application/json', 'X-Origin': location.origin, 'X-Goog-AuthUser': String(cfg('SESSION_INDEX') ?? 0) };
    const visitor = cfg('VISITOR_DATA');
    if (visitor) headers['X-Goog-Visitor-Id'] = visitor;
    const auth = await sapisid();
    if (auth) headers.Authorization = auth;
    const url = `/youtubei/v1/${path}${path.includes('?') ? '&' : '?'}prettyPrint=false`;
    const res = await fetch(url, {
      method: 'POST', credentials: 'include', headers,
      body: JSON.stringify({ context: cfg('INNERTUBE_CONTEXT'), ...body }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  const currentId = () => tryCall(() => player().getVideoData().video_id, '') || '';

  function navigate(endpoint) {
    document.dispatchEvent(new CustomEvent('yt-navigate', { detail: { endpoint } }));
  }

  function watchUrl(ep) {
    const w = ep.watchEndpoint || ep.watchPlaylistEndpoint || {};
    const q = new URLSearchParams();
    if (w.videoId) q.set('v', w.videoId);
    if (w.playlistId) q.set('list', w.playlistId);
    return '/watch?' + q;
  }

  // Новую песню включаем командой страницы; если она не сработала, открываем обычную ссылку
  async function play(ep) {
    const before = currentId();
    const want = ep.watchEndpoint?.videoId;
    if (want && want === before && !ep.watchEndpoint.playlistId) { player().seekTo(0); player().playVideo(); return true; }
    navigate(ep);
    for (let i = 0; i < 24; i++) {
      await wait(250);
      const now = currentId();
      const s = tryCall(() => player().getPlayerState(), -1);
      if (now && (now === want || now !== before) && (s === 1 || s === 3)) return true;
      if (now && (now === want || now !== before) && i > 8) { tryCall(() => player().playVideo()); return true; }
    }
    location.href = watchUrl(ep);
    return false;
  }

  // Громкость задаёт Nota. YouTube иногда начинает трек заглушённым, хотя показывает обычную громкость.
  // Сверяем настоящее состояние плеера с тем, что выбрал человек, и поправляем.
  let want = null, fresh = true, watched = null;
  function nudge(p) { // крошечный сдвиг громкости заставляет звук включиться, на слух он незаметен
    const v = want.volume;
    p.setVolume(v > 1 ? v - 1 : v + 1); setTimeout(() => { if (want && !want.muted) p.setVolume(want.volume); }, 70);
  }
  function keepSound() {
    const p = player(), v = $('video');
    if (!want || !p?.setVolume || !v) return;
    if (watched !== v) { watched = v; v.addEventListener('pause', () => { fresh = true; }); v.addEventListener('emptied', () => { fresh = true; }); }
    const loud = !want.muted && want.volume > 0;
    if (loud && (p.isMuted() || v.muted)) { p.unMute(); if (v.muted) v.muted = false; store()?.dispatch({ type: 'SET_MUTED', payload: false }); fresh = true; }
    if (!loud && !p.isMuted()) { p.mute(); store()?.dispatch({ type: 'SET_MUTED', payload: true }); }
    if (loud && Math.abs(p.getVolume() - want.volume) > 1) { p.setVolume(want.volume); store()?.dispatch({ type: 'SET_VOLUME', payload: want.volume }); }
    if (loud && !v.paused && v.readyState > 2 && (fresh || v.volume === 0)) { fresh = false; nudge(p); }
  }

  const liked = {}; // отметки, поставленные из Nota
  function likeStatus(id, s) {
    const b = $('#like-button-renderer');
    return liked[id] || s?.likeStatus?.videos?.[id] || b?.likeStatus || b?.getAttribute('like-status') || 'INDIFFERENT';
  }

  function state() {
    tryCall(keepSound);
    const p = player(), s = st();
    const out = {
      ready: !!(app() && window.ytcfg), loggedIn: !!cfg('LOGGED_IN'), id: '', playing: false, buffering: false,
      time: 0, duration: 0, volume: 100, muted: false, like: 'INDIFFERENT', repeat: 'NONE', shuffle: false,
      ad: null, asleep: false, meta: null, queueKey: '',
    };
    if (!p?.getPlayerState) return out;
    const code = tryCall(() => p.getPlayerState(), -1);
    const data = tryCall(() => p.getVideoData(), {}) || {};
    out.id = data.video_id || '';
    out.playing = code === 1 || code === 3;
    out.buffering = code === 3;
    out.time = tryCall(() => p.getCurrentTime(), 0) || 0;
    out.duration = tryCall(() => p.getDuration(), 0) || 0;
    out.volume = s?.player?.volume ?? tryCall(() => p.getVolume(), 100);
    out.muted = s?.player?.muted ?? tryCall(() => p.isMuted(), false);
    out.repeat = s?.queue?.repeatMode || bar()?.getAttribute('repeat-mode') || 'NONE';
    out.shuffle = !!(s?.queue?.shuffleEnabled || bar()?.hasAttribute('shuffle-on'));
    out.like = likeStatus(out.id, s);
    if (s?.player?.adPlaying || p.classList?.contains('ad-showing')) {
      const skip = $('.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button');
      out.ad = { canSkip: !!(skip && skip.offsetParent !== null) };
    }
    // Почему песня не включается: «войдите», «недоступно в вашей стране» и так далее, словами самого YouTube
    const can = code === 1 || code === 2 || code === 3 ? null : tryCall(() => p.getPlayerResponse().playabilityStatus, null);
    if (can && can.status && can.status !== 'OK') out.refusal = { signin: can.status === 'LOGIN_REQUIRED', text: String(can.reason || can.messages?.[0] || '').slice(0, 200) };
    out.asleep = !!$('ytmusic-you-there-renderer')?.offsetParent;
    const m = navigator.mediaSession?.metadata;
    const art = m?.artwork?.length ? m.artwork[m.artwork.length - 1].src : '';
    const pics = tryCall(() => p.getPlayerResponse().videoDetails.thumbnail.thumbnails, null);
    out.meta = {
      title: m?.title || data.title || '', artist: m?.artist || data.author || '', album: m?.album || '',
      thumb: art || pics?.at(-1)?.url || '', list: tryCall(() => p.getPlaylistId(), '') || '',
    };
    const q = s?.queue;
    if (q?.items) {
      out.queueKey = q.items.map((e) => { const r = unwrap(e); return (r?.videoId || '') + (r?.selected ? '*' : ''); }).join()
        + '|' + (q.automixItems?.length || 0);
    }
    return out;
  }

  // Столбики: слушаем копию звука, сам звук не трогаем
  let ear = null;
  function listen(v) {
    const stream = v.captureStream();
    stream.getVideoTracks().forEach((t) => t.stop());
    const tracks = stream.getAudioTracks();
    if (!tracks.length) return null;
    const ctx = ear?.ctx || new AudioContext();
    ear?.from?.disconnect();
    const node = ear?.node || Object.assign(ctx.createAnalyser(), { fftSize: 2048, smoothingTimeConstant: 0.55, minDecibels: -82, maxDecibels: -18 });
    const from = ctx.createMediaStreamSource(new MediaStream(tracks));
    from.connect(node);
    return { v, src: v.currentSrc, ctx, node, from, track: tracks[0], data: new Uint8Array(node.frequencyBinCount) };
  }
  function spectrum(n) {
    const v = $('video');
    if (!v || v.paused || !v.captureStream) return null;
    try {
      if (!ear || ear.v !== v || ear.src !== v.currentSrc || ear.track.readyState !== 'live') { ear = listen(v) || ear; if (!ear) return null; }
      if (ear.ctx.state === 'suspended') ear.ctx.resume();
      ear.node.getByteFrequencyData(ear.data);
      const hz = ear.ctx.sampleRate / ear.node.fftSize, out = [];
      for (let i = 0; i < n; i++) {
        const a = 45 * 240 ** (i / n), b = 45 * 240 ** ((i + 1) / n); // от 45 Гц до 11 кГц, шаг как у слуха
        const from = Math.floor(a / hz), to = Math.max(from + 1, Math.ceil(b / hz));
        let m = 0;
        for (let k = from; k < to; k++) m = Math.max(m, ear.data[k] || 0);
        out.push(Math.round(Math.min(255, m * (0.82 + 0.4 * i / n)))); // верх обычно тише, чуть поднимаем
      }
      return out;
    } catch { return null; }
  }

  const visible = (el) => el && el.offsetParent !== null;

  window.__nota = {
    request, play, state, spectrum,
    queue() {
      const q = st()?.queue;
      if (!q) return { items: [], auto: [] };
      const slim = (e) => {
        const r = unwrap(e); if (!r) return null;
        const { videoId, title, longBylineText, shortBylineText, lengthText, thumbnail, selected, navigationEndpoint, unplayableText, menu } = r;
        return { playlistPanelVideoRenderer: { videoId, title, longBylineText, shortBylineText, lengthText, thumbnail, selected, navigationEndpoint, unplayableText, menu: menu?.menuRenderer ? { menuRenderer: { items: menu.menuRenderer.items } } : undefined } };
      };
      return JSON.parse(JSON.stringify({ items: (q.items || []).map(slim), auto: (q.automixItems || []).map(slim) }));
    },
    toggle() {
      const p = player(); if (!p?.getPlayerState) return false;
      const ask = $('ytmusic-you-there-renderer');
      if (visible(ask)) { ask.querySelector('button, yt-button-renderer')?.click(); p.playVideo(); return true; }
      const c = p.getPlayerState();
      if (c === 1 || c === 3) p.pauseVideo(); else p.playVideo();
      return true;
    },
    pause() { player()?.pauseVideo?.(); },
    next() { const b = $('.next-button.ytmusic-player-bar'); if (b) b.click(); else player()?.nextVideo?.(); },
    prev() { const b = $('.previous-button.ytmusic-player-bar'); if (b) b.click(); else player()?.previousVideo?.(); },
    seek(t) { player()?.seekTo?.(t); },
    sound(volume, muted) { want = { volume, muted }; keepSound(); },
    letGo() { want = null; }, // окно YouTube Music открыто: громкостью управляют там
    repeat() {
      const cur = st()?.queue?.repeatMode || 'NONE';
      const to = { NONE: 'ALL', ALL: 'ONE', ONE: 'NONE' }[cur] || 'NONE';
      if (store()) store().dispatch({ type: 'SET_REPEAT', payload: to }); else bar()?.onRepeatButtonClick?.();
    },
    shuffle() { bar()?.queue?.shuffle?.(); },
    async like(id, status) {
      await request({ LIKE: 'like/like', DISLIKE: 'like/dislike' }[status] || 'like/removelike', { target: { videoId: id } });
      liked[id] = status;
      return true;
    },
    async jump(i, auto) {
      const q = st()?.queue; const r = unwrap((auto ? q?.automixItems : q?.items)?.[i]);
      return r?.navigationEndpoint ? play({ watchEndpoint: r.navigationEndpoint.watchEndpoint }) : false;
    },
    // what: { videoIds } или { playlistId }; last — в конец очереди, at — на определённое место
    async enqueue(what, last, at) {
      const s = store(), q = st()?.queue;
      if (!s || !q?.items?.length) return play(what.playlistId ? { watchPlaylistEndpoint: { playlistId: what.playlistId } } : { watchEndpoint: { videoId: what.videoIds[0] } });
      const res = await request('music/get_queue', { queueContextParams: q.queueContextParams, queueInsertPosition: last ? 'INSERT_AT_END' : 'INSERT_AFTER_CURRENT_VIDEO', ...what });
      const items = (res.queueDatas || []).map((d) => d?.content).filter(Boolean);
      if (!items.length) throw new Error('empty queue response');
      const now = st().queue, cur = now.items.findIndex((e) => unwrap(e)?.selected);
      s.dispatch({ type: 'ADD_ITEMS', payload: { nextQueueItemId: now.nextQueueItemId, index: last ? now.items.length : Number.isInteger(at) ? Math.min(at, now.items.length) : cur + 1 || now.items.length, items, shuffleEnabled: false, shouldAssignIds: true } });
      return items.length;
    },
    move(from, to) { store().dispatch({ type: 'MOVE_ITEM', payload: { fromIndex: from, toIndex: to } }); return true; },
    unqueue(i) { store()?.dispatch({ type: 'REMOVE_ITEM', payload: i }); },
    skipAd() { $('.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button')?.click(); },
  };
})();
