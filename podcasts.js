// Podcasts: ranking por categoría, episodios y seguir donde lo dejaste.

const CATEGORIES = [
  { id: '', name: 'Todos' },
  { id: 1303, name: 'Comedia' },
  { id: 1489, name: 'Noticias' },
  { id: 1318, name: 'Tecnología' },
  { id: 1324, name: 'Sociedad' },
  { id: 1545, name: 'Deportes' },
  { id: 1321, name: 'Negocios' },
  { id: 1488, name: 'True crime' },
  { id: 1487, name: 'Historia' },
  { id: 1533, name: 'Ciencia' },
  { id: 1512, name: 'Salud' },
  { id: 1304, name: 'Educación' },
  { id: 1310, name: 'Música' },
  { id: 1309, name: 'Cine y TV' },
  { id: 1483, name: 'Ficción' },
  { id: 1502, name: 'Ocio' },
  { id: 1301, name: 'Arte' },
  { id: 1305, name: 'Infantil' },
  { id: 1314, name: 'Espiritualidad' }
];

const Progress = {
  get(id) { return JSON.parse(localStorage.getItem(`xmu:pos:${id}`) || 'null'); },
  set(id, pos, dur) { localStorage.setItem(`xmu:pos:${id}`, JSON.stringify({ pos, dur })); },
  last() { return JSON.parse(localStorage.getItem('xmu:lastEpisode') || 'null'); },
  setLast(ep) { localStorage.setItem('xmu:lastEpisode', JSON.stringify(ep)); }
};

const Podcasts = {
  el: document.getElementById('podcast-list'),
  chips: document.getElementById('podcast-cats'),
  current: JSON.parse(localStorage.getItem('xmu:pcat') || 'null') ?? '',
  shows: [],

  init() {
    const form = document.getElementById('podcast-search');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = form.q.value.trim();
      form.q.blur();
      q ? this.search(q) : this.select(this.current);
    });
    form.q.addEventListener('input', () => { if (!form.q.value) this.select(this.current); });
    this.chips.innerHTML = CATEGORIES.map(c =>
      `<button class="chip" data-id="${c.id}">${c.name}</button>`).join('');
    this.chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (b) this.select(b.dataset.id === '' ? '' : Number(b.dataset.id));
    });
    this.el.addEventListener('click', e => this.onClick(e));
    this.select(this.current);
  },

  resumeCard() {
    const ep = Progress.last();
    if (!ep) return '';
    const p = Progress.get(ep.id);
    if (!p || p.dur - p.pos < 30) return '';
    const left = Math.round((p.dur - p.pos) / 60);
    return `<button class="resume" data-resume>
      <img src="${ep.image}" alt="">
      <div class="meta"><small>SEGUÍ ESCUCHANDO</small><strong>${UI.esc(ep.title)}</strong><span>${UI.esc(ep.podcast)} · quedan ${left} min</span></div>
    </button>`;
  },

  async select(id) {
    this.current = id;
    localStorage.setItem('xmu:pcat', JSON.stringify(id));
    this.chips.hidden = false;
    this.chips.querySelectorAll('.chip').forEach(c =>
      c.classList.toggle('active', String(c.dataset.id) === String(id)));
    this.el.innerHTML = UI.loading();
    try {
      this.shows = (await API.topPodcasts(id)).filter(s => s.id);
      this.el.innerHTML = `${this.resumeCard()}
        <div class="grid">${this.shows.map(s => `
          <button class="tile" data-show="${s.id}">
            <img src="${s.image}" alt="" loading="lazy">
            <strong>${UI.esc(s.title)}</strong>
            <span>${UI.esc(s.artist || '')}</span>
          </button>`).join('')}</div>`;
    } catch {
      this.el.innerHTML = UI.error('No se pudieron cargar los podcasts.', () => this.select(id));
    }
  },

  async search(q) {
    this.chips.hidden = true;
    this.el.innerHTML = UI.loading();
    try {
      this.shows = await API.searchPodcasts(q);
      this.el.innerHTML = this.shows.length ? `
        <button class="back" data-back>‹ Volver a categorías</button>
        <div class="grid">${this.shows.map(s => `
          <button class="tile" data-show="${s.id}">
            <img src="${s.image}" alt="" loading="lazy">
            <strong>${UI.esc(s.title)}</strong>
            <span>${UI.esc(s.artist || '')}</span>
          </button>`).join('')}</div>`
        : '<button class="back" data-back>‹ Volver</button><p class="lead">No encontré podcasts con eso.</p>';
    } catch {
      this.el.innerHTML = UI.error('No se pudo buscar.', () => this.search(q));
    }
  },

  async openShow(id) {
    const show = this.shows.find(s => s.id === id);
    this.chips.hidden = true;
    this.el.innerHTML = UI.loading();
    window.scrollTo(0, 0);
    try {
      this.episodes = await API.episodes(id);
      this.el.innerHTML = `
        <button class="back" data-back>‹ Volver</button>
        <div class="show-head">
          <img src="${show?.image || this.episodes[0]?.image}" alt="">
          <div><strong>${UI.esc(show?.title || this.episodes[0]?.podcast || '')}</strong><span>${UI.esc(show?.artist || '')}</span></div>
        </div>
        <ol class="list">${this.episodes.map(ep => {
          const p = Progress.get(ep.id);
          const pct = p && p.dur ? Math.min(100, Math.round(p.pos / p.dur * 100)) : 0;
          return `<li class="row ep" data-ep="${ep.id}">
            <button class="mini-play" aria-label="Reproducir">▶</button>
            <div class="meta"><strong>${UI.esc(ep.title)}</strong>
              <span>${ep.date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}${ep.minutes ? ` · ${ep.minutes} min` : ''}${pct > 0 ? ` · ${pct >= 97 ? 'escuchado' : `${pct}%`}` : ''}</span>
              ${pct > 0 && pct < 97 ? `<i class="bar"><b style="width:${pct}%"></b></i>` : ''}
            </div></li>`;
        }).join('')}</ol>`;
    } catch {
      this.el.innerHTML = UI.error('No se pudieron cargar los episodios.', () => this.openShow(id));
    }
  },

  playEpisode(ep) {
    Progress.setLast(ep);
    const p = Progress.get(ep.id);
    Player.play({
      src: ep.url, title: ep.title, subtitle: ep.podcast, artwork: ep.image,
      startAt: p && p.dur - p.pos > 30 ? p.pos : 0,
      onTime: (pos, dur) => Progress.set(ep.id, pos, dur)
    });
  },

  onClick(e) {
    const t = e.target;
    if (t.closest('[data-back]')) return this.select(this.current);
    if (t.closest('[data-resume]')) return this.playEpisode(Progress.last());
    const show = t.closest('[data-show]');
    if (show) return this.openShow(show.dataset.show);
    const ep = t.closest('[data-ep]');
    if (ep) this.playEpisode(this.episodes.find(x => x.id === ep.dataset.ep));
  }
};
