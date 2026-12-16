// Música: elegís un estilo y suena dentro de la app (YouTube), con novedades primero.
// Los datos los arma scripts/update-music.mjs (GitHub Actions) en data/music.json.

const STYLES = [
  { id: '', name: 'Todo' },
  { id: 'latina', name: 'Latina' },
  { id: 'pop', name: 'Pop' },
  { id: 'rock', name: 'Rock' },
  { id: 'hiphop', name: 'Hip-Hop' },
  { id: 'electronica', name: 'Electrónica' },
  { id: 'rnb', name: 'R&B' },
  { id: 'country', name: 'Country' }
];

const NEW_DAYS = 60;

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
    this.el.innerHTML = UI.loading();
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
    const pool = id ? this.songs.filter(s => s.style === id) : this.songs.filter(s => s.charts.ar).sort((a, b) => a.charts.ar - b.charts.ar);
    const cutoff = Date.now() - NEW_DAYS * 864e5;
    // Variedad: máximo 2 temas nuevos por artista.
    const per = {};
    const fresh = pool.filter(s => new Date(s.released) > cutoff)
      .filter(s => { const a = s.artist.split(/,|&| feat/i)[0].trim(); per[a] = (per[a] || 0) + 1; return per[a] <= 2; })
      .slice(0, 15);
    const top = pool.filter(s => !fresh.includes(s)).slice(0, 50);
    this.view = { fresh, top };
    const name = STYLES.find(s => s.id === id)?.name || 'Todo';

    if (!pool.length) {
      this.el.innerHTML = '<div class="placeholder"><span class="dot"></span><p>Todavía no hay temas de este estilo en los rankings.</p></div>';
      return;
    }
    this.el.innerHTML = `
      <div class="actions">
        <button class="cta" data-play-all><span>▶</span> Escuchar ${id ? UI.esc(name) : 'todo'}</button>
        <button class="ghost" data-send title="Para escuchar con la pantalla apagada">Mandar a YouTube</button>
      </div>
      ${fresh.length ? `<h2>Nuevos y buenos</h2>${this.rows(fresh, 'fresh', true)}` : ''}
      <h2>${id ? `Top ${UI.esc(name)}` : 'Top en Argentina'}</h2>
      ${this.rows(top, 'top')}`;
  },

  queue() { return [...this.view.fresh, ...this.view.top]; },

  rows(list, group, isNew = false) {
    return `<ol class="list">${list.map((s, i) => `
      <li class="row" data-group="${group}" data-i="${i}">
        ${isNew ? '<span class="badge">NUEVO</span>' : `<span class="rank">${i + 1}</span>`}
        <img src="${s.image}" alt="" loading="lazy">
        <div class="meta"><strong>${UI.esc(s.title)}</strong><span>${UI.esc(s.artist)}</span></div>
      </li>`).join('')}</ol>`;
  },

  onClick(e) {
    if (e.target.closest('[data-play-all]')) return MusicPlayer.start(this.queue(), 0);
    if (e.target.closest('[data-send]')) return MusicPlayer.sendToYouTube(this.queue());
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
            onError: () => this.next()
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
      // Todavía sin video encontrado: lo abrimos en YT Music.
      window.location.href = `https://music.youtube.com/search?q=${encodeURIComponent(`${s.title} ${s.artist}`)}`;
      return;
    }
    this.list = songs.filter(x => x.yt);
    this.i = this.list.indexOf(s);
    Player.useMusic();
    await this.load();
    this.playCurrent();
  },

  playCurrent() {
    const s = this.list[this.i];
    if (!s) return;
    this.yt.loadVideoById(s.yt);
    Player.setNowPlaying(s.title, s.artist, s.image);
  },

  next() { if (this.i < this.list.length - 1) { this.i++; this.playCurrent(); } },
  prev() { if (this.i > 0) { this.i--; this.playCurrent(); } },
  toggle() {
    if (!this.yt) return;
    this.yt.getPlayerState() === YT.PlayerState.PLAYING ? this.yt.pauseVideo() : this.yt.playVideo();
  },
  pause() { this.yt?.pauseVideo?.(); },

  onState(state) {
    if (state === YT.PlayerState.ENDED) this.next();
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
