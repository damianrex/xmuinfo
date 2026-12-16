// Música: elegís un estilo y suena dentro de la app (YouTube), con novedades primero.
// Los datos los arma scripts/update-music.mjs (GitHub Actions) en data/music.json.

const STYLES = [
  { id: '', name: 'Argentina' },
  { id: 'mundo', name: 'Mundo' },
  { id: 'latina', name: 'Latina' },
  { id: 'pop', name: 'Pop' },
  { id: 'rock', name: 'Rock' },
  { id: 'hiphop', name: 'Hip-Hop' },
  { id: 'electronica', name: 'Electrónica' },
  { id: 'rnb', name: 'R&B' },
  { id: 'country', name: 'Country' }
];

const NEW_DAYS = 60;

// Una lista de YT Music por estilo. Se guarda en el teléfono; data/playlists.json trae las de arranque.
const Playlists = {
  defaults: {},
  async load() {
    try { this.defaults = await (await fetch('data/playlists.json', { cache: 'no-cache' })).json(); } catch {}
  },
  mine() { return JSON.parse(localStorage.getItem('xmu:playlists') || '{}'); },
  get(style) { return this.mine()[style || 'todo'] || this.defaults[style || 'todo'] || ''; },
  set(style, id) { const m = this.mine(); m[style || 'todo'] = id; localStorage.setItem('xmu:playlists', JSON.stringify(m)); },
  parse(url) {
    const m = String(url).match(/[?&]list=([\w-]+)/) || String(url).trim().match(/^((?:PL|RD|OL|VL)[\w-]+)$/);
    return m ? m[1] : '';
  }
};

const Music = {
  el: document.getElementById('music-list'),
  chips: document.getElementById('music-styles'),
  current: localStorage.getItem('xmu:style2') || '',
  songs: [],
  view: { fresh: [], top: [] },

  async init() {
    this.chips.innerHTML = STYLES.map(s => `<button class="chip" data-id="${s.id}">${s.name}</button>`).join('');
    this.chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (b) this.select(b.dataset.id);
    });
    this.el.addEventListener('click', e => this.onClick(e));
    this.el.addEventListener('submit', e => {
      e.preventDefault();
      const id = Playlists.parse(e.target.url.value);
      if (!id) return alertBox('Ese enlace no parece una lista. Tiene que tener "list=" adentro.');
      Playlists.set(this.current, id);
      this.select(this.current);
      alertBox('Lista guardada.');
    });
    this.el.innerHTML = UI.loading();
    await Playlists.load();
    try {
      const r = await fetch('data/music.json', { cache: 'no-cache' });
      this.songs = (await r.json()).songs;
      this.select(this.current);
    } catch {
      this.el.innerHTML = UI.error('No se pudo cargar la música.', () => this.init());
    }
  },

  select(id) {
    this.current = id;
    localStorage.setItem('xmu:style2', id);
    this.chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.id === id));
    this.chips.querySelector('.chip.active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });

    // "Todo" = top de Argentina; un estilo = ese estilo en Argentina y el mundo.
    const pool = id === 'mundo' ? this.songs.filter(s => Object.keys(s.charts).length >= 4)
      : id ? this.songs.filter(s => s.style === id)
      : this.songs.filter(s => s.charts.ar).sort((a, b) => a.charts.ar - b.charts.ar);
    const cutoff = Date.now() - NEW_DAYS * 864e5;
    // Variedad: máximo 2 temas nuevos por artista.
    const per = {};
    const fresh = pool.filter(s => new Date(s.released) > cutoff)
      .filter(s => { const a = s.artist.split(/,|&| feat/i)[0].trim(); per[a] = (per[a] || 0) + 1; return per[a] <= 2; })
      .slice(0, 15);
    const top = pool.filter(s => !fresh.includes(s)).slice(0, 50);
    this.view = { fresh, top };
    const name = STYLES.find(s => s.id === id)?.name || 'Argentina';

    if (!pool.length) {
      this.el.innerHTML = '<div class="placeholder"><span class="dot"></span><p>Todavía no hay temas de este estilo en los rankings.</p></div>';
      return;
    }
    const pl = Playlists.get(id);
    this.el.innerHTML = `
      ${pl ? `<div class="actions">
        <button class="cta" data-play-list><span>▶</span> Escuchar ${UI.esc(name)}</button>
        <button class="ghost" data-send-list title="Para escuchar con la pantalla apagada">Pantalla apagada</button>
      </div>
      <button class="link" data-edit-list>Cambiar lista de ${UI.esc(name)}</button>`
      : this.listForm(name)}
      ${fresh.length ? `<h2>Nuevos y buenos</h2>${this.rows(fresh, 'fresh', true)}` : ''}
      <h2>${id ? `Top ${UI.esc(name)}` : 'Top en Argentina'}</h2>
      ${this.rows(top, 'top')}`;
  },

  queue() { return [...this.view.fresh, ...this.view.top]; },

  listForm(name, value = '') {
    return `<form class="list-form" data-list-form>
      <label>Pegá el enlace de una lista de YT Music para <b>${UI.esc(name)}</b></label>
      <p>En YT Music abrí la lista, tocá <b>Compartir</b> → <b>Copiar enlace</b> y pegalo acá.</p>
      <input class="search" name="url" type="url" placeholder="https://music.youtube.com/playlist?list=..." value="${UI.esc(value)}" autocomplete="off">
      <button class="cta" type="submit">Guardar lista</button>
    </form>`;
  },

  rows(list, group, isNew = false) {
    return `<ol class="list">${list.map((s, i) => `
      <li class="row" data-group="${group}" data-i="${i}">
        ${isNew ? '<span class="badge">NUEVO</span>' : `<span class="rank">${i + 1}</span>`}
        <img src="${s.image}" alt="" loading="lazy">
        <div class="meta"><strong>${UI.esc(s.title)}</strong><span>${UI.esc(s.artist)}</span></div>
      </li>`).join('')}</ol>`;
  },

  onClick(e) {
    const pl = Playlists.get(this.current);
    const name = STYLES.find(s => s.id === this.current)?.name || 'Argentina';
    if (e.target.closest('[data-play-list]')) return MusicPlayer.startPlaylist(pl);
    if (e.target.closest('[data-send-list]')) {
      MusicPlayer.pause();
      window.location.href = `https://music.youtube.com/playlist?list=${encodeURIComponent(pl)}`;
      return;
    }
    if (e.target.closest('[data-edit-list]')) {
      e.target.closest('[data-edit-list]').outerHTML = this.listForm(name, `https://music.youtube.com/playlist?list=${pl}`);
      return;
    }
    const row = e.target.closest('[data-group]');
    if (!row) return;
    const i = Number(row.dataset.i) + (row.dataset.group === 'top' ? this.view.fresh.length : 0);
    MusicPlayer.start(this.queue(), i);
  }
};

// Reproductor de YouTube embebido (sin pantalla apagada: es un límite de iPhone).
const MusicPlayer = {
  yt: null,
  ready: null,
  list: [],
  i: 0,

  load() {
    if (this.ready) return this.ready;
    this.ready = new Promise(resolve => {
      window.onYouTubeIframeAPIReady = () => {
        this.yt = new YT.Player('yt', {
          width: '100%', height: '100%',
          playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, iv_load_policy: 3 },
          events: {
            onReady: () => resolve(),
            onStateChange: e => this.onState(e.data),
            onError: () => (this.mode === 'playlist' ? this.yt.nextVideo() : this.next())
          }
        });
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
    return this.ready;
  },

  async start(songs, index) {
    const s = songs[index];
    if (!s) return;
    if (!s.yt) {
      // Buscamos el video con la clave (si hay) y suena acá mismo.
      if (!YTKey.get()) {
        Search.input.value = `${s.title} ${s.artist}`;
        window.scrollTo(0, 0);
        return Search.run(Search.input.value);
      }
      try {
        const [hit] = await ytSearch(`${s.title} ${s.artist}`, 1);
        if (!hit) return alertBox('No encontré ese tema en YouTube.');
        s.yt = hit.yt;
      } catch { return alertBox('No se pudo buscar ese tema.'); }
    }
    this.list = songs.filter(x => x.yt);
    this.i = this.list.indexOf(s);
    Player.useMusic();
    await this.load();
    this.playCurrent();
  },

  mode: 'songs',

  async startPlaylist(listId) {
    this.mode = 'playlist';
    Player.useMusic();
    Player.setNowPlaying('Cargando lista…', 'YouTube Music');
    await this.load();
    this.yt.loadPlaylist({ list: listId, listType: 'playlist', index: 0 });
    this.yt.setShuffle?.(false);
  },

  playCurrent() {
    this.mode = 'songs';
    const s = this.list[this.i];
    if (!s) return;
    this.yt.loadVideoById(s.yt);
    Player.setNowPlaying(s.title, s.artist, s.image);
  },

  next() {
    if (this.mode === 'playlist') return this.yt.nextVideo();
    if (this.i < this.list.length - 1) { this.i++; this.playCurrent(); }
  },
  prev() {
    if (this.mode === 'playlist') return this.yt.previousVideo();
    if (this.i > 0) { this.i--; this.playCurrent(); }
  },
  toggle() {
    if (!this.yt) return;
    this.yt.getPlayerState() === YT.PlayerState.PLAYING ? this.yt.pauseVideo() : this.yt.playVideo();
  },
  pause() { this.yt?.pauseVideo?.(); },

  onState(state) {
    if (this.mode === 'playlist') {
      if (state === YT.PlayerState.PLAYING) {
        const d = this.yt.getVideoData();
        const id = d.video_id;
        Player.setNowPlaying(d.title || 'YouTube Music', d.author || '', id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');
      }
    } else if (state === YT.PlayerState.ENDED) this.next();
    Player.setPlaying(state === YT.PlayerState.PLAYING);
  },

  // Lista temporal de YouTube con hasta 50 temas: suena con tu Premium y la pantalla apagada.
  sendToYouTube(songs) {
    const ids = songs.filter(s => s.yt).slice(0, 50).map(s => s.yt);
    if (!ids.length) {
      alertBox('Todavía no hay videos listos para este estilo. Probá en un rato.');
      return;
    }
    this.pause();
    window.location.href = `https://www.youtube.com/watch_videos?video_ids=${ids.join(',')}`;
  }
};

function alertBox(msg) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 3500);
}
